import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Camera, CheckCircle2, Download, ListPlus, Loader2, Plus, Search, SearchX, Sparkles, Upload, Users } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { AutoDetailsState } from '../../hooks/useAutoDetails';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useOtherWords } from '../../hooks/useSharedWords';
import { PROFILES, profileKey } from '../../profiles';
import { WORD_TAGS, type Lesson, type WordDraft, type WordFilter, type WordItem, type WordStatus, type WordTag } from '../../types';
import { getWordStatus, lessonLabel, normalizeAnswer, wordKey } from '../../utils/learningHelpers';
import { toDateKey } from '../../utils/statsHelpers';
import { createBackup, parseBackup, type ParsedBackup } from '../../utils/validators';
import { EmptyState, Modal } from '../ui';
import { BulkImportModal } from './BulkImportModal';
import { LessonBar, WordLessonPicker } from './LessonBar';
import { PhotoImportModal } from './PhotoImportModal';
import { SharedWordsModal } from './SharedWordsModal';
import { WordCard } from './WordCard';
import { WordForm } from './WordForm';

import { t } from '../../i18n';
type StatusFilter = WordStatus | 'all';
type TagFilter = WordTag | 'all';

const parseStringList = (v: unknown): string[] | null =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;

const STATUS_FILTERS: ReadonlyArray<StatusFilter> = ['all', 'new', 'learning', 'learned', 'hard'];

const STATUS_FILTER_LABEL: Readonly<Record<StatusFilter, string>> = {
  get all() { return t('Все'); },
  get new() { return t('Новые'); },
  get learning() { return t('В процессе'); },
  get learned() { return t('Выученные'); },
  get hard() { return t('Трудные'); },
};

interface DictionaryTabProps {
  details: AutoDetailsState;
  /** Перейти к тренировке с готовым фильтром (например, слова урока). */
  onTrain: (filter: WordFilter) => void;
}

export function DictionaryTab({ details, onTrain }: DictionaryTabProps) {
  const store = useStore();
  const { words, lessons } = store;
  const [lessonId, setLessonId] = useState<string | null>(null);
  const activeLesson: Lesson | null = lessons.find((l) => l.id === lessonId) ?? null;
  const lessonCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of words) for (const id of w.lessonIds) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [words]);
  const lessonNames = useMemo(() => new Map(lessons.map((l) => [l.id, lessonLabel(l)])), [lessons]);
  // Слова выбранного урока — основа для счётчиков и списка.
  const scoped = useMemo(
    () => (activeLesson ? words.filter((w) => w.lessonIds.includes(activeLesson.id)) : words),
    [words, activeLesson],
  );
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [editing, setEditing] = useState<WordItem | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [formOpenMobile, setFormOpenMobile] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<ParsedBackup | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // ---- Слова другого профиля (Соня ↔ Игорь) ----
  const other = PROFILES.find((p) => p.id !== store.profile) ?? PROFILES[0];
  const [sharedOpen, setSharedOpen] = useState(false);
  const otherWords = useOtherWords(other.id);
  const [seenList, setSeenList] = useLocalStorage<string[]>(profileKey(store.profile, `shared.seen.${other.id}`), [], parseStringList);
  const seen = useMemo(() => new Set(seenList), [seenList]);
  const mine = useMemo(() => new Set(words.map((w) => wordKey(w.english))), [words]);
  const freshFromOther = useMemo(
    () =>
      otherWords.words.filter((w) => {
        const key = normalizeAnswer(w.english);
        return !mine.has(wordKey(w.english)) && !seen.has(key);
      }).length,
    [otherWords.words, mine, seen],
  );
  const closeShared = (): void => {
    setSharedOpen(false);
    // Всё, что было в списке, считаем просмотренным — счётчик «новых» обнуляется.
    setSeenList((prev) => [...new Set([...prev, ...otherWords.words.map((w) => normalizeAnswer(w.english))])]);
  };

  useEffect(() => {
    if (!notice) return undefined;
    const id = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(id);
  }, [notice]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = { all: scoped.length, new: 0, learning: 0, learned: 0, hard: 0 };
    for (const w of scoped) counts[getWordStatus(w)] += 1;
    return counts;
  }, [scoped]);

  const filtered = useMemo(() => {
    const q = normalizeAnswer(query);
    return scoped.filter((w) => {
      if (tagFilter !== 'all' && w.tag !== tagFilter) return false;
      if (statusFilter !== 'all' && getWordStatus(w) !== statusFilter) return false;
      if (!q) return true;
      const haystack = normalizeAnswer(
        [w.english, w.translations.join(' '), w.association, w.example, w.related].join(' '),
      );
      return haystack.includes(q);
    });
  }, [scoped, query, tagFilter, statusFilter]);

  const handleAdd = (draft: WordDraft): void => {
    const name = draft.english.trim();
    const result = store.addWord(draft, activeLesson?.id);
    const where = activeLesson ? t(' в {0}', [lessonLabel(activeLesson)]) : '';
    setNotice(
      result === 'added'
        ? t('Слово «{0}» добавлено{1}', [name, where])
        : result === 'linked'
          ? t('Слово «{0}» уже было в словаре — отмечено{1}', [name, where])
          : t('Слово «{0}» уже есть {1}', [name, activeLesson ? t('в этом уроке') : t('в словаре')]),
    );
    setFormOpenMobile(false);
  };

  const handleBulk = (drafts: WordDraft[]): void => {
    const { added, linked, skipped } = store.addWords(drafts, activeLesson?.id);
    const parts = [t('Добавлено слов: {0}', [added])];
    if (linked) parts.push(t('уже были в словаре, отмечены в уроке: {0}', [linked]));
    if (skipped) parts.push(t('пропущено дубликатов: {0}', [skipped]));
    setNotice(parts.join(' · '));
  };

  const trainLesson = (lesson: Lesson): void => onTrain({ kind: 'lesson', lessonId: lesson.id });

  const handleDelete = (word: WordItem): void => {
    store.deleteWord(word.id);
    setNotice(t('Слово «{0}» удалено', [word.english]));
  };

  const applyImport = (mode: 'replace' | 'merge'): void => {
    if (!pendingImport) return;
    if (mode === 'replace') {
      store.replaceWords(pendingImport.words);
      store.replaceLessons(pendingImport.lessons);
      setLessonId(null);
      if (pendingImport.stats) store.replaceStats(pendingImport.stats);
      if (pendingImport.dailyGoal) store.setDailyGoal(pendingImport.dailyGoal);
      setNotice(t('Словарь восстановлен: {0} слов', [pendingImport.words.length]));
    } else {
      store.mergeLessons(pendingImport.lessons);
      const added = store.mergeWords(pendingImport.words);
      setNotice(t('Добавлено новых слов: {0}', [added]));
    }
    setPendingImport(null);
  };

  const exportJson = (): void => {
    const backup = createBackup(store.words, store.stats, store.dailyGoal, store.lessons);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lexiflow-${store.profile}-${toDateKey()}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const importJson = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const backup = parseBackup(parsed);
      if (!backup || backup.words.length === 0) {
        setNotice(t('Файл не похож на резервную копию словаря'));
        return;
      }
      setPendingImport(backup);
    } catch {
      setNotice(t('Не удалось прочитать JSON-файл'));
    }
  };

  const form = <WordForm existingWords={scoped} inLesson={Boolean(activeLesson)} onSubmit={handleAdd} />;

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      {/* ---- Левая колонка: форма ---- */}
      <aside className="space-y-4 lg:sticky lg:top-[13.5rem] lg:max-h-[calc(100dvh-14.5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:pb-2 lg:pr-1">
        <div className="card hidden p-5 lg:block">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <Plus className="h-4 w-4 text-indigo-500" />{' '}{t('Новое слово')}{activeLesson && (
              <span className="chip ml-auto truncate bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
                → {lessonLabel(activeLesson)}
              </span>
            )}
          </h2>
          {form}
        </div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          <button type="button" className="btn-primary lg:hidden" onClick={() => setFormOpenMobile(true)}>
            <Plus className="h-4 w-4" />{' '}{t('Добавить слово')}</button>
          <button type="button" className="btn-secondary" onClick={() => setBulkOpen(true)}>
            <ListPlus className="h-4 w-4" />{' '}{t('Импорт списком')}</button>
          <button type="button" className="btn-secondary" onClick={() => setPhotoOpen(true)}>
            <Camera className="h-4 w-4" />{' '}{t('Слова с фото')}</button>
          <button type="button" className="btn-secondary relative whitespace-nowrap" onClick={() => setSharedOpen(true)}>
            <Users className="h-4 w-4" />{' '}{t('Слова {0}', [t(other.nameGenitive)])} {other.emoji}
            {freshFromOther > 0 && (
              <span className="ml-1 rounded-full bg-emerald-500 px-2 py-0.5 text-xs font-semibold text-white">
                +{freshFromOther}
              </span>
            )}
          </button>
          <div className="col-span-2 grid grid-cols-2 gap-2 lg:col-span-1">
            <button type="button" className="btn-ghost border border-slate-300 bg-white dark:border-slate-700 dark:bg-transparent" onClick={exportJson}>
              <Download className="h-4 w-4" />{' '}{t('Экспорт JSON')}</button>
            <button
              type="button"
              className="btn-ghost border border-slate-300 bg-white dark:border-slate-700 dark:bg-transparent"
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="h-4 w-4" />{' '}{t('Импорт JSON')}</button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void importJson(e)}
          />
        </div>
        {words.length > 0 && (
          <div className="card space-y-2 p-4 text-sm">
            {details.missing === 0 ? (
              <p className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />{' '}{t('У всех карточек есть пример, транскрипция и антоним')}</p>
            ) : (
              <>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  {details.running ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />
                  ) : (
                    <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  <span>{t('Неполных карточек:')}{' '}<b>{details.missing}</b>
                    {(details.missingExamples > 0 || details.missingRelated > 0) && (
                      <>
                        {' '}
                        ({[
                          details.missingExamples > 0 && t('без примера: {0}', [details.missingExamples]),
                          details.missingRelated > 0 && t('без антонима: {0}', [details.missingRelated]),
                        ]
                          .filter(Boolean)
                          .join(', ')})
                      </>
                    )}
                    {details.running && <>{' '}{t('— заполняю…')}</>}
                  </span>
                </p>
                {!details.running && (
                  <button type="button" className="btn-secondary w-full" onClick={details.fillNow}>
                    <Sparkles className="h-4 w-4" />{' '}{t('Заполнить пустые')}</button>
                )}
              </>
            )}
          </div>
        )}
      </aside>

      {/* ---- Правая колонка: список ---- */}
      <section className="min-w-0 space-y-4">
        <LessonBar
          lessons={lessons}
          counts={lessonCounts}
          total={words.length}
          active={activeLesson?.id ?? null}
          onSelect={setLessonId}
          onCreate={(date, title) => {
            const lesson = store.createLesson(date, title);
            setLessonId(lesson.id);
            setNotice(t('Создан {0} — добавляйте слова, они попадут в этот урок', [lessonLabel(lesson)]));
          }}
          onUpdate={(id, date, title) => store.updateLesson(id, { date, title })}
          onDelete={(id) => {
            store.deleteLesson(id);
            setLessonId(null);
            setNotice(t('Урок удалён, слова остались в словаре'));
          }}
          onTrain={trainLesson}
        />
        <div className="card space-y-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Поиск по слову, переводу, ассоциации…')}
              type="search"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`chip min-h-[34px] border py-1 transition sm:min-h-0 ${
                  statusFilter === s
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {STATUS_FILTER_LABEL[s]}
                <span className="opacity-70">{statusCounts[s]}</span>
              </button>
            ))}
            <span className="mx-1 hidden w-px bg-slate-200 sm:block dark:bg-slate-700" />
            <select
              className="input min-h-[34px] w-auto py-1 text-xs sm:min-h-0"
              value={tagFilter}
              onChange={(e) => {
                const v = e.target.value;
                setTagFilter(v === 'all' ? 'all' : (WORD_TAGS.find((t) => t === v) ?? 'all'));
              }}
              aria-label={t('Фильтр по тегу')}
            >
              <option value="all">{t('Все теги')}</option>
              {WORD_TAGS.map((tg) => (
              <option key={tg} value={tg}>
                {t(tg)}
              </option>
              ))}
            </select>
          </div>
        </div>

        {notice && (
          <div className="animate-pop rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            {notice}
          </div>
        )}

        <div className="flex items-center justify-between text-sm text-slate-500">
          <span>{t('Показано:')}{' '}<b className="text-slate-800 dark:text-slate-200">{filtered.length}</b>{' '}{t('из')}{' '}{scoped.length}
          </span>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={activeLesson && !scoped.length ? t('В уроке пока нет слов') : words.length ? t('Ничего не найдено') : t('Словарь пуст')}
            text={
              activeLesson && !scoped.length
                ? t('Добавьте слова через форму, импорт списком или фото — они попадут в этот урок.')
                : words.length
                  ? t('Измените запрос или фильтры.')
                  : t('Добавьте первое слово или импортируйте список.')
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((w) => (
              <WordCard
                key={w.id}
                word={w}
                lessonNames={w.lessonIds.map((id) => lessonNames.get(id)).filter((n): n is string => Boolean(n))}
                onEdit={setEditing}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}
      </section>

      <Modal open={formOpenMobile} title={t('Новое слово')} onClose={() => setFormOpenMobile(false)}>
        {form}
      </Modal>

      <Modal open={editing !== null} title={t('Редактирование: {0}', [editing?.english ?? ''])} onClose={() => setEditing(null)}>
        {editing && (
          <WordLessonPicker
            lessons={lessons}
            selected={words.find((w) => w.id === editing.id)?.lessonIds ?? editing.lessonIds}
            onToggle={(id) => store.toggleWordLesson(editing.id, id)}
          />
        )}
        {editing && (
          <WordForm
            key={editing.id}
            initial={editing}
            existingWords={words}
            onCancel={() => setEditing(null)}
            onSubmit={(draft) => {
              store.editWord(editing.id, draft);
              setEditing(null);
              setNotice(t('Изменения сохранены'));
            }}
          />
        )}
      </Modal>

      <Modal
        open={pendingImport !== null}
        title={t('Импорт резервной копии')}
        onClose={() => setPendingImport(null)}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setPendingImport(null)}>{t('Отмена')}</button>
            <button type="button" className="btn-secondary" onClick={() => applyImport('merge')}>{t('Добавить только новые')}</button>
            <button type="button" className="btn-danger" onClick={() => applyImport('replace')}>{t('Заменить словарь')}</button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('В файле')}{' '}<b>{pendingImport?.words.length ?? 0}</b>{' '}{t('слов')}{pendingImport?.stats ? t(' и статистика') : ''}{t('. «Заменить» полностью перезапишет текущий словарь')}{pendingImport?.stats ? t(' и прогресс') : ''}{t('; «Добавить только новые» сохранит ваши слова и добавит те, которых ещё нет.')}</p>
      </Modal>

      <BulkImportModal open={bulkOpen} onClose={() => setBulkOpen(false)} onImport={handleBulk} />
      <SharedWordsModal
        open={sharedOpen}
        other={other}
        state={otherWords}
        mine={mine}
        seen={seen}
        onClose={closeShared}
        onImport={handleBulk}
      />
      <PhotoImportModal
        open={photoOpen}
        existingWords={scoped.map((w) => w.english)}
        onClose={() => setPhotoOpen(false)}
        onImport={handleBulk}
      />
    </div>
  );
}
