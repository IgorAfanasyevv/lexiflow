import { useEffect, useMemo, useState } from 'react';
import { CloudOff, ListPlus, LoaderCircle, RotateCcw, Search } from 'lucide-react';
import { WORD_TAGS, type WordDraft, type WordTag } from '../../types';
import type { Profile } from '../../profiles';
import type { OtherWordsState } from '../../hooks/useSharedWords';
import { normalizeAnswer } from '../../utils/learningHelpers';
import { sharedToDraft } from '../../utils/sharing';
import { Modal } from '../ui';

interface SharedWordsModalProps {
  open: boolean;
  other: Profile;
  state: OtherWordsState;
  /** Нормализованные слова, которые уже есть в своём словаре. */
  mine: ReadonlySet<string>;
  /** Слова, которые были в списке при прошлом открытии (для пометки «новое»). */
  seen: ReadonlySet<string>;
  onClose: () => void;
  onImport: (drafts: WordDraft[]) => void;
}

type TagFilter = WordTag | 'all';

export function SharedWordsModal({ open, other, state, mine, seen, onClose, onImport }: SharedWordsModalProps) {
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState<TagFilter>('all');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  // Каждый раз при открытии — свежий список и чистый выбор.
  useEffect(() => {
    if (!open) return;
    state.reload();
    setPicked(new Set());
    setQuery('');
    setTag('all');
  }, [open]);

  const available = useMemo(
    () =>
      state.words
        .filter((w) => !mine.has(normalizeAnswer(w.english)))
        .sort((a, b) => {
          // Сначала новые (ещё не виденные), потом по алфавиту.
          const na = seen.has(normalizeAnswer(a.english)) ? 1 : 0;
          const nb = seen.has(normalizeAnswer(b.english)) ? 1 : 0;
          return na - nb || a.english.localeCompare(b.english);
        }),
    [state.words, mine, seen],
  );
  const alreadyHave = state.words.length - available.length;

  const visible = useMemo(() => {
    const q = normalizeAnswer(query);
    return available.filter((w) => {
      if (tag !== 'all' && w.tag !== tag) return false;
      if (!q) return true;
      return normalizeAnswer(`${w.english} ${w.translations.join(' ')}`).includes(q);
    });
  }, [available, query, tag]);

  const toggle = (key: string, on: boolean): void =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const setVisible = (on: boolean): void =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const w of visible) {
        const key = normalizeAnswer(w.english);
        if (on) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  const selected = available.filter((w) => picked.has(normalizeAnswer(w.english)));

  const submit = (): void => {
    if (!selected.length) return;
    onImport(selected.map(sharedToDraft));
    onClose();
  };

  const title = `Слова ${other.nameGenitive} ${other.emoji}`;

  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Закрыть
          </button>
          <button type="button" className="btn-primary" onClick={submit} disabled={!selected.length}>
            <ListPlus className="h-4 w-4" />
            {selected.length ? `Добавить себе ${selected.length}` : 'Отметьте слова'}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
        Отметьте слова, которые хотите учить, — они добавятся в ваш словарь с переводом, транскрипцией и ассоциацией.
        Прогресс не переносится: у вас слова начнутся с нуля. Слова, которые у вас уже есть, здесь не показаны
        {alreadyHave > 0 ? ` (${alreadyHave})` : ''}.
      </p>

      {!state.serverOk && !state.loading && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
          <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
          Сервер недоступен — показаны только слова из этого браузера. Проверьте интернет и нажмите «Обновить».
        </p>
      )}

      {state.loading && state.words.length === 0 ? (
        <p className="flex items-center gap-2 py-8 text-sm text-slate-500">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Загружаю слова…
        </p>
      ) : available.length === 0 ? (
        <div className="py-6 text-center text-sm text-slate-500">
          {state.words.length === 0
            ? `Пока пусто. Слова появятся, когда ${other.name} добавит их в свой словарь (на любом устройстве).`
            : 'Все слова уже есть в вашем словаре 🎉'}
          <div className="mt-3">
            <button type="button" className="btn-ghost text-xs" onClick={state.reload}>
              <RotateCcw className="h-3.5 w-3.5" /> Обновить
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Поиск по слову или переводу"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['all', ...WORD_TAGS] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTag(t)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  tag === t
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {t === 'all' ? 'Все' : t}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 text-sm text-slate-500">
            <span>
              Доступно: <b className="text-slate-800 dark:text-slate-200">{available.length}</b>
              {visible.length !== available.length && ` · показано: ${visible.length}`}
            </span>
            <span className="flex gap-1">
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setVisible(true)}>
                Выбрать все
              </button>
              <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setVisible(false)}>
                Снять все
              </button>
            </span>
          </div>
          <ul className="max-h-[45dvh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {visible.map((w) => {
              const key = normalizeAnswer(w.english);
              const checked = picked.has(key);
              return (
                <li key={key}>
                  <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0 accent-indigo-600"
                      checked={checked}
                      onChange={(e) => toggle(key, e.target.checked)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-medium">{w.english}</span>
                        {w.transcription && <span className="text-xs text-slate-400">{w.transcription}</span>}
                        {!seen.has(key) && (
                          <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] font-semibold uppercase text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                            новое
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-sm text-slate-600 dark:text-slate-300">
                        {w.translations.join(', ') || '—'}
                      </span>
                      {w.association && (
                        <span className="block truncate text-xs text-amber-600 dark:text-amber-400">{w.association}</span>
                      )}
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400">{w.tag}</span>
                  </label>
                </li>
              );
            })}
            {visible.length === 0 && <li className="px-3 py-4 text-center text-sm text-slate-500">Ничего не найдено</li>}
          </ul>
        </div>
      )}
    </Modal>
  );
}
