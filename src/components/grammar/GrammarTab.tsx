import { useMemo, useState, type ReactNode } from 'react';
import { BookMarked, Check, Dumbbell, Eye, EyeOff, Loader2, Plus, Puzzle, Search, SearchX } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { AutoGrammarState } from '../../hooks/useAutoGrammar';
import {
  GRAMMAR_CATEGORIES,
  GRAMMAR_WORDS,
  categoryLabel,
  type GrammarCategory,
  type GrammarLevel,
  type GrammarWord,
} from '../../data/grammarWords';
import { getWordStatus, normalizeAnswer } from '../../utils/learningHelpers';
import { EmptyState, SpeakButton, StatusBadge } from '../ui';
import { GrammarQuiz } from './GrammarQuiz';

type CategoryFilter = 'all' | GrammarCategory;
type LevelFilter = 'all' | 'A' | 'B' | 'C';

const LEVEL_FILTERS: ReadonlyArray<{ id: LevelFilter; label: string }> = [
  { id: 'all', label: 'Все уровни' },
  { id: 'A', label: 'A1–A2' },
  { id: 'B', label: 'B1–B2' },
  { id: 'C', label: 'C1' },
];

const LEVEL_STYLE: Readonly<Record<GrammarLevel, string>> = {
  A2: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  B1: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  B2: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300',
  C1: 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300',
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Выделяет изучаемое слово в примере. */
export function highlight(sentence: string, word: string): ReactNode {
  const parts = sentence.split(new RegExp(`(\\b${escapeRegExp(word)}\\b)`, 'i'));
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rounded bg-indigo-100 px-0.5 font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition ${
        active
          ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
          : 'border-slate-300 bg-white text-slate-600 hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500'
      }`}
    >
      {children}
    </button>
  );
}

function GrammarCard({ item }: { item: GrammarWord }) {
  const store = useStore();
  const [showRu, setShowRu] = useState(false);
  const inDictionary = store.words.find((w) => normalizeAnswer(w.english) === normalizeAnswer(item.word));

  const addToDictionary = (): void => {
    store.addWord({
      english: item.word,
      transcription: item.transcription,
      translations: item.translation,
      association: `${item.subCategory}: ${item.grammarNote}`,
      example: item.exampleEn,
      related: '',
      tag: 'Linking Words',
    });
  };

  return (
    <article className="card flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2">
            <h3 className="text-lg font-bold">{item.word}</h3>
            <SpeakButton text={item.word} size="sm" />
            <SpeakButton text={item.word} size="sm" slow />
          </div>
          <div className="text-sm text-slate-500 dark:text-slate-400">{item.transcription}</div>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {item.fromDictionary && (
            <span className="chip bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300" title="Найдено в вашем словаре и разобрано автоматически">
              <BookMarked className="mr-1 h-3 w-3" /> Из словаря
            </span>
          )}
          <span className="chip bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">{item.subCategory}</span>
          <span className={`chip ${LEVEL_STYLE[item.level]}`}>{item.level}</span>
        </div>
      </div>

      <div>
        <div className="font-medium">{item.translation}</div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{item.grammarNote}</p>
      </div>

      <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
        <div className="flex items-start gap-2">
          <p className="flex-1">{highlight(item.exampleEn, item.word)}</p>
          <SpeakButton text={item.exampleEn} size="sm" title="Озвучить пример" />
        </div>
        {showRu ? (
          <button
            type="button"
            className="mt-2 flex items-center gap-1.5 text-left text-slate-600 dark:text-slate-400"
            onClick={() => setShowRu(false)}
          >
            <EyeOff className="h-3.5 w-3.5 shrink-0" /> {item.exampleRu}
          </button>
        ) : (
          <button
            type="button"
            className="mt-2 flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            onClick={() => setShowRu(true)}
          >
            <Eye className="h-3.5 w-3.5" /> Показать перевод
          </button>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="text-xs text-slate-500 dark:text-slate-400">{categoryLabel(item.category)}</span>
        {inDictionary ? (
          <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Check className="h-4 w-4 text-emerald-500" /> В словаре <StatusBadge status={getWordStatus(inDictionary)} />
          </span>
        ) : (
          <button type="button" className="btn-secondary px-3 py-1.5" onClick={addToDictionary}>
            <Plus className="h-4 w-4" /> В словарь
          </button>
        )}
      </div>
    </article>
  );
}

export function GrammarTab({ auto }: { auto: AutoGrammarState }) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [onlyMine, setOnlyMine] = useState(false);
  const allWords = useMemo(() => [...auto.items, ...GRAMMAR_WORDS], [auto.items]);
  const source = useMemo(() => (onlyMine ? auto.items : allWords), [onlyMine, auto.items, allWords]);
  const countFor = (id: CategoryFilter): number => source.filter((w) => id === 'all' || w.category === id).length;
  const [level, setLevel] = useState<LevelFilter>('all');
  const [query, setQuery] = useState('');
  const [quizOpen, setQuizOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return source.filter(
      (w) =>
        (category === 'all' || w.category === category) &&
        (level === 'all' || w.level.startsWith(level)) &&
        (!q || [w.word, w.translation, w.subCategory].some((s) => s.toLowerCase().includes(q))),
    );
  }, [source, category, level, query]);

  const quizWords = useMemo(
    () => source.filter((w) => category === 'all' || w.category === category),
    [source, category],
  );
  const quizTitle = category === 'all' ? 'Все категории' : categoryLabel(category);

  return (
    <div className="space-y-4">
      <div className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Puzzle className="h-5 w-5 text-indigo-500" /> Грамматические слова
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Слова-связки, предлоги, наречия степени и маркеры речи, которые делают английский естественным
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              {auto.running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" /> Ищу служебные слова в вашем словаре… осталось
                  разобрать: {auto.pending}
                </>
              ) : (
                <>
                  <BookMarked className="h-3.5 w-3.5 text-amber-500" /> Из вашего словаря сюда попало слов: {auto.items.length}
                  {auto.pending > 0 && <> · ещё не разобрано: {auto.pending}</>}
                </>
              )}
            </p>
          </div>
          <button type="button" className="btn-primary" onClick={() => setQuizOpen(true)}>
            <Dumbbell className="h-4 w-4" /> Тренировать: {quizTitle.toLowerCase()}
          </button>
        </div>

        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Chip active={category === 'all'} onClick={() => setCategory('all')}>
            Все <span className="opacity-70">{countFor('all')}</span>
          </Chip>
          {GRAMMAR_CATEGORIES.map((c) => (
            <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
              {c.label} <span className="opacity-70">{countFor(c.id)}</span>
            </Chip>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск по английскому слову или переводу…"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyMine((v) => !v)}
            aria-pressed={onlyMine}
            disabled={auto.items.length === 0 && !onlyMine}
            className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ${
              onlyMine
                ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
                : 'border-slate-300 bg-white text-slate-600 hover:border-amber-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            <BookMarked className="h-4 w-4" /> Только из моего словаря
          </button>
          <div className="flex rounded-xl bg-slate-200 p-0.5 dark:bg-slate-800" role="group" aria-label="Уровень">
            {LEVEL_FILTERS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLevel(l.id)}
                aria-pressed={level === l.id}
                className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  level === l.id
                    ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-700 dark:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={SearchX} title="Ничего не нашлось" text="Попробуйте другую категорию, уровень или запрос." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <GrammarCard key={item.id} item={item} />
          ))}
        </div>
      )}

      {quizOpen && <GrammarQuiz title={quizTitle} words={quizWords} pool={allWords} onClose={() => setQuizOpen(false)} />}
    </div>
  );
}
