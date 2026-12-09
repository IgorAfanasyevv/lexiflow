import { useMemo, useState, type ReactNode } from 'react';
import { Dumbbell, Eye, EyeOff, Layers, LayoutGrid, Plus, Puzzle, Search, SearchX } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { isGrammarDue, useGrammarProgress } from '../../hooks/useGrammarProgress';
import type { SessionConfig, SRSLevel, WordDraft } from '../../types';
import {
  GRAMMAR_CATEGORIES,
  GRAMMAR_WORDS,
  categoryLabel,
  type GrammarCategory,
  type GrammarLevel,
  type GrammarWord,
} from '../../data/grammarWords';
import { wordKey } from '../../utils/learningHelpers';
import { EmptyState, SpeakButton, Stars } from '../ui';
import { GrammarFlashcards } from './GrammarFlashcards';
import { GrammarQuiz } from './GrammarQuiz';
import { GrammarModePicker, GrammarSession } from './GrammarTraining';

import { t } from '../../i18n';
type CategoryFilter = 'all' | GrammarCategory;
type LevelFilter = 'all' | 'A' | 'B' | 'C';

const LEVEL_FILTERS: ReadonlyArray<{ id: LevelFilter; label: string }> = [
  { id: 'all', get label() { return t('Все уровни'); } },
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

/** Карточка грамматики → черновик слова для словаря. */
export const grammarToDraft = (item: GrammarWord): WordDraft => ({
  english: item.word,
  transcription: item.transcription,
  translations: item.translation,
  association: `${item.subCategory}: ${item.grammarNote}`,
  example: item.exampleEn,
  related: '',
  tag: 'Linking Words',
});

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition md:min-h-0 ${
        active
          ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
          : 'border-slate-300 bg-white text-slate-600 hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500'
      }`}
    >
      {children}
    </button>
  );
}

function GrammarCard({ item, srsLevel }: { item: GrammarWord; srsLevel: SRSLevel | null }) {
  const store = useStore();
  const [showRu, setShowRu] = useState(false);
  const inDictionary = store.words.find((w) => wordKey(w.english) === wordKey(item.word));

  const addToDictionary = (): void => {
    store.addWord(grammarToDraft(item));
  };

  return (
    <article className="card flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-1 sm:gap-x-2">
            <h3 className="text-lg font-bold">{item.word}</h3>
            <SpeakButton text={item.word} size="sm" />
            <SpeakButton text={item.word} size="sm" slow />
          </div>
          <div className="text-sm text-slate-500 dark:text-slate-400">{item.transcription}</div>
          {srsLevel !== null && <Stars level={srsLevel} className="mt-1" />}
        </div>
        <div className="order-first flex flex-wrap gap-1 sm:order-none sm:shrink-0 sm:justify-end">
          <span className="chip bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">{t(item.subCategory)}</span>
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
          <SpeakButton text={item.exampleEn} size="sm" title={t('Озвучить пример')} />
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
            <Eye className="h-3.5 w-3.5" />{' '}{t('Показать перевод')}</button>
        )}
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="text-xs text-slate-500 dark:text-slate-400">{categoryLabel(item.category)}</span>
        {!inDictionary && (
          <button type="button" className="btn-secondary px-3 py-1.5" onClick={addToDictionary}>
            <Plus className="h-4 w-4" />{' '}{t('В словарь')}</button>
        )}
      </div>
    </article>
  );
}

/** extra — служебные слова, которые нашлись в словаре: показываются как обычные карточки. */
export function GrammarTab({ extra }: { extra: readonly GrammarWord[] }) {
  const store = useStore();
  const { progress, grade, record } = useGrammarProgress(store.profile);
  const [modesOpen, setModesOpen] = useState(false);
  const [session, setSession] = useState<SessionConfig | null>(null);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const source = useMemo(() => [...extra, ...GRAMMAR_WORDS], [extra]);
  const countFor = (id: CategoryFilter): number => source.filter((w) => id === 'all' || w.category === id).length;
  const [level, setLevel] = useState<LevelFilter>('all');
  const [query, setQuery] = useState('');
  const [quizOpen, setQuizOpen] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);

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
  const dueCount = filtered.filter((w) => isGrammarDue(progress, w.id)).length;
  const quizTitle = category === 'all' ? t('Все категории') : categoryLabel(category);

  if (session) {
    return (
      <GrammarSession
        key={session.id}
        config={session}
        pool={source}
        progress={progress}
        onAnswer={record}
        onExit={() => setSession(null)}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Puzzle className="h-5 w-5 text-indigo-500" />{' '}{t('Грамматические слова')}</h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{t('Слова-связки, предлоги, наречия степени и маркеры речи, которые делают английский естественным')}</p>
          </div>
          <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setCardsOpen(true)}
              disabled={filtered.length === 0}
              title={t('Умные карточки по словам, которые сейчас показаны: новые и те, что пора повторить')}
            >
              <Layers className="h-4 w-4 shrink-0" /> <span className="sm:hidden">{t('Карточки')}</span>
              <span className="hidden sm:inline">{t('Умные карточки')}</span>
              {dueCount > 0 && <span className="rounded-full bg-indigo-600 px-1.5 text-xs text-white">{dueCount}</span>}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setModesOpen(true)}
              disabled={filtered.length === 0}
              title={t('Все режимы из «Тренировок» по словам, которые сейчас показаны')}
            >
              <LayoutGrid className="h-4 w-4 shrink-0" /> <span className="sm:hidden">{t('Режимы')}</span>
              <span className="hidden sm:inline">{t('Режимы тренировки')}</span>
            </button>
            <button type="button" className="btn-primary" onClick={() => setQuizOpen(true)}>
              <Dumbbell className="h-4 w-4" /> <span className="sm:hidden">{t('Квиз')}</span>
              <span className="hidden sm:inline">{t('Тренировать:')}{' '}{quizTitle.toLowerCase()}</span>
            </button>
          </div>
        </div>

        <div className="scroll-strip -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-1 sm:px-1">
          <Chip active={category === 'all'} onClick={() => setCategory('all')}>{t('Все')}{' '}<span className="opacity-70">{countFor('all')}</span>
          </Chip>
          {GRAMMAR_CATEGORIES.map((c) => (
            <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
              {categoryLabel(c.id)} <span className="opacity-70">{countFor(c.id)}</span>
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
              placeholder={t('Поиск по английскому слову или переводу…')}
            />
          </div>
          <div className="flex rounded-xl bg-slate-200 p-0.5 dark:bg-slate-800" role="group" aria-label={t('Уровень')}>
            {LEVEL_FILTERS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLevel(l.id)}
                aria-pressed={level === l.id}
                className={`min-h-[36px] flex-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium transition sm:px-3 md:min-h-0 ${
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
        <EmptyState icon={SearchX} title={t('Ничего не нашлось')} text={t('Попробуйте другую категорию, уровень или запрос.')} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => (
            <GrammarCard key={item.id} item={item} srsLevel={progress[item.id]?.level ?? null} />
          ))}
        </div>
      )}

      {cardsOpen && (
        <GrammarFlashcards
          title={category === 'all' ? t('Все категории') : categoryLabel(category)}
          words={filtered}
          progress={progress}
          onGrade={grade}
          onClose={() => setCardsOpen(false)}
        />
      )}
      {modesOpen && (
        <GrammarModePicker
          title={quizTitle}
          words={filtered}
          pool={source}
          progress={progress}
          onClose={() => setModesOpen(false)}
          onStart={(config) => {
            setModesOpen(false);
            setSession(config);
          }}
        />
      )}
      {quizOpen && <GrammarQuiz title={quizTitle} words={quizWords} pool={source} onClose={() => setQuizOpen(false)} />}
    </div>
  );
}
