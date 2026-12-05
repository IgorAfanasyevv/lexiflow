import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Camera, CheckCircle2, Download, ListPlus, Loader2, Plus, Search, SearchX, Sparkles, Upload, Users } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { AutoDetailsState } from '../../hooks/useAutoDetails';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { useOtherWords } from '../../hooks/useSharedWords';
import { PROFILES, profileKey } from '../../profiles';
import { WORD_TAGS, type WordDraft, type WordItem, type WordStatus, type WordTag } from '../../types';
import { getWordStatus, normalizeAnswer } from '../../utils/learningHelpers';
import { toDateKey } from '../../utils/statsHelpers';
import { createBackup, parseBackup, type ParsedBackup } from '../../utils/validators';
import { EmptyState, Modal } from '../ui';
import { BulkImportModal } from './BulkImportModal';
import { PhotoImportModal } from './PhotoImportModal';
import { SharedWordsModal } from './SharedWordsModal';
import { WordCard } from './WordCard';
import { WordForm } from './WordForm';

type StatusFilter = WordStatus | 'all';
type TagFilter = WordTag | 'all';

const parseStringList = (v: unknown): string[] | null =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;

const STATUS_FILTERS: ReadonlyArray<StatusFilter> = ['all', 'new', 'learning', 'learned', 'hard'];

const STATUS_FILTER_LABEL: Readonly<Record<StatusFilter, string>> = {
  all: 'Все',
  new: 'Новые',
  learning: 'В процессе',
  learned: 'Выученные',
  hard: 'Трудные',
};

export function DictionaryTab({ details }: { details: AutoDetailsState }) {
  const store = useStore();
  const { words } = store;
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
  const mine = useMemo(() => new Set(words.map((w) => normalizeAnswer(w.english))), [words]);
  const freshFromOther = useMemo(
    () =>
      otherWords.words.filter((w) => {
        const key = normalizeAnswer(w.english);
        return !mine.has(key) && !seen.has(key);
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
    const counts: Record<StatusFilter, number> = { all: words.length, new: 0, learning: 0, learned: 0, hard: 0 };
    for (const w of words) counts[getWordStatus(w)] += 1;
    return counts;
  }, [words]);

  const filtered = useMemo(() => {
    const q = normalizeAnswer(query);
    return words.filter((w) => {
      if (tagFilter !== 'all' && w.tag !== tagFilter) return false;
      if (statusFilter !== 'all' && getWordStatus(w) !== statusFilter) return false;
      if (!q) return true;
      const haystack = normalizeAnswer(
        [w.english, w.translations.join(' '), w.association, w.example, w.related].join(' '),
      );
      return haystack.includes(q);
    });
  }, [words, query, tagFilter, statusFilter]);

  const handleAdd = (draft: WordDraft): void => {
    store.addWord(draft);
    setNotice(`Слово «${draft.english.trim()}» добавлено`);
    setFormOpenMobile(false);
  };

  const handleBulk = (drafts: WordDraft[]): void => {
    const { added, skipped } = store.addWords(drafts);
    setNotice(`Добавлено слов: ${added}${skipped ? ` · пропущено дубликатов: ${skipped}` : ''}`);
  };

  const handleDelete = (word: WordItem): void => {
    store.deleteWord(word.id);
    setNotice(`Слово «${word.english}» удалено`);
  };

  const applyImport = (mode: 'replace' | 'merge'): void => {
    if (!pendingImport) return;
    if (mode === 'replace') {
      store.replaceWords(pendingImport.words);
      if (pendingImport.stats) store.replaceStats(pendingImport.stats);
      if (pendingImport.dailyGoal) store.setDailyGoal(pendingImport.dailyGoal);
      setNotice(`Словарь восстановлен: ${pendingImport.words.length} слов`);
    } else {
      const added = store.mergeWords(pendingImport.words);
      setNotice(`Добавлено новых слов: ${added}`);
    }
    setPendingImport(null);
  };

  const exportJson = (): void => {
    const backup = createBackup(store.words, store.stats, store.dailyGoal);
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
        setNotice('Файл не похож на резервную копию словаря');
        return;
      }
      setPendingImport(backup);
    } catch {
      setNotice('Не удалось прочитать JSON-файл');
    }
  };

  const form = <WordForm existingWords={words} onSubmit={handleAdd} />;

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
      {/* ---- Левая колонка: форма ---- */}
      <aside className="space-y-4 lg:sticky lg:top-[13.5rem] lg:max-h-[calc(100dvh-14.5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:pb-2 lg:pr-1">
        <div className="card hidden p-5 lg:block">
          <h2 className="mb-4 flex items-center gap-2 font-semibold">
            <Plus className="h-4 w-4 text-indigo-500" /> Новое слово
          </h2>
          {form}
        </div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          <button type="button" className="btn-primary lg:hidden" onClick={() => setFormOpenMobile(true)}>
            <Plus className="h-4 w-4" /> Добавить слово
          </button>
          <button type="button" className="btn-secondary" onClick={() => setBulkOpen(true)}>
            <ListPlus className="h-4 w-4" /> Импорт списком
          </button>
          <button type="button" className="btn-secondary" onClick={() => setPhotoOpen(true)}>
            <Camera className="h-4 w-4" /> Слова с фото
          </button>
          <button type="button" className="btn-secondary relative whitespace-nowrap" onClick={() => setSharedOpen(true)}>
            <Users className="h-4 w-4" /> Слова {other.nameGenitive} {other.emoji}
            {freshFromOther > 0 && (
              <span className="ml-1 rounded-full bg-emerald-500 px-2 py-0.5 text-xs font-semibold text-white">
                +{freshFromOther}
              </span>
            )}
          </button>
          <div className="col-span-2 grid grid-cols-2 gap-2 lg:col-span-1">
            <button type="button" className="btn-ghost border border-slate-300 bg-white dark:border-slate-700 dark:bg-transparent" onClick={exportJson}>
              <Download className="h-4 w-4" /> Экспорт JSON
            </button>
            <button
              type="button"
              className="btn-ghost border border-slate-300 bg-white dark:border-slate-700 dark:bg-transparent"
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="h-4 w-4" /> Импорт JSON
            </button>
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
                <CheckCircle2 className="h-4 w-4 shrink-0" /> У всех карточек есть пример, транскрипция и антоним
              </p>
            ) : (
              <>
                <p className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  {details.running ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />
                  ) : (
                    <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  <span>
                    Неполных карточек: <b>{details.missing}</b>
                    {(details.missingExamples > 0 || details.missingRelated > 0) && (
                      <>
                        {' '}
                        ({[
                          details.missingExamples > 0 && `без примера: ${details.missingExamples}`,
                          details.missingRelated > 0 && `без антонима: ${details.missingRelated}`,
                        ]
                          .filter(Boolean)
                          .join(', ')})
                      </>
                    )}
                    {details.running && <> — заполняю…</>}
                  </span>
                </p>
                {!details.running && (
                  <button type="button" className="btn-secondary w-full" onClick={details.fillNow}>
                    <Sparkles className="h-4 w-4" /> Заполнить пустые
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </aside>

      {/* ---- Правая колонка: список ---- */}
      <section className="min-w-0 space-y-4">
        <div className="card space-y-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по слову, переводу, ассоциации…"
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
              aria-label="Фильтр по тегу"
            >
              <option value="all">Все теги</option>
              {WORD_TAGS.map((t) => (
                <option key={t} value={t}>
                  {t}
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
          <span>
            Показано: <b className="text-slate-800 dark:text-slate-200">{filtered.length}</b> из {words.length}
          </span>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title={words.length ? 'Ничего не найдено' : 'Словарь пуст'}
            text={words.length ? 'Измените запрос или фильтры.' : 'Добавьте первое слово или импортируйте список.'}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((w) => (
              <WordCard key={w.id} word={w} onEdit={setEditing} onDelete={handleDelete} />
            ))}
          </div>
        )}
      </section>

      <Modal open={formOpenMobile} title="Новое слово" onClose={() => setFormOpenMobile(false)}>
        {form}
      </Modal>

      <Modal open={editing !== null} title={`Редактирование: ${editing?.english ?? ''}`} onClose={() => setEditing(null)}>
        {editing && (
          <WordForm
            key={editing.id}
            initial={editing}
            existingWords={words}
            onCancel={() => setEditing(null)}
            onSubmit={(draft) => {
              store.editWord(editing.id, draft);
              setEditing(null);
              setNotice('Изменения сохранены');
            }}
          />
        )}
      </Modal>

      <Modal
        open={pendingImport !== null}
        title="Импорт резервной копии"
        onClose={() => setPendingImport(null)}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setPendingImport(null)}>
              Отмена
            </button>
            <button type="button" className="btn-secondary" onClick={() => applyImport('merge')}>
              Добавить только новые
            </button>
            <button type="button" className="btn-danger" onClick={() => applyImport('replace')}>
              Заменить словарь
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          В файле <b>{pendingImport?.words.length ?? 0}</b> слов
          {pendingImport?.stats ? ' и статистика' : ''}. «Заменить» полностью перезапишет текущий словарь
          {pendingImport?.stats ? ' и прогресс' : ''}; «Добавить только новые» сохранит ваши слова и добавит те, которых ещё нет.
        </p>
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
        existingWords={words.map((w) => w.english)}
        onClose={() => setPhotoOpen(false)}
        onImport={handleBulk}
      />
    </div>
  );
}
