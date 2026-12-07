import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Brain, CalendarClock, CalendarDays, History, Play, StepForward, Tag, TriangleAlert, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { WORD_TAGS, type SessionConfig, type TrainingMode, type WordFilter, type WordTag } from '../../types';
import { eligibleForMode, filterWords, lessonLabel, OPTION_MODES, prepareSessionWords } from '../../utils/learningHelpers';
import { isWordTag } from '../../utils/validators';
import type { SavedSession } from '../../hooks/useSavedSessions';
import { MODE_INFO, MODE_ORDER } from './modeTypes';

import { t } from '../../i18n';
interface TrainingSetupProps {
  presetFilter: WordFilter | null;
  onPresetConsumed: () => void;
  onStart: (config: SessionConfig) => void;
  /** Незавершённые тренировки, новые первыми. */
  saved: SavedSession[];
  onResume: (session: SavedSession) => void;
  onDiscard: (session: SavedSession) => void;
}

/** «Пройдено 4 из 10» или для бесконечных режимов — число ответов. */
function savedProgress(s: SavedSession): string {
  const answered = s.tally.correct + s.tally.wrong;
  if (MODE_INFO[s.mode]?.endless) return t('ответов: {0}', [answered]);
  return t('пройдено {0} из {1}', [s.doneIds.length, s.wordIds.length]);
}

function SavedSessions({ items, onResume, onDiscard }: { items: SavedSession[]; onResume: (s: SavedSession) => void; onDiscard: (s: SavedSession) => void }) {
  if (!items.length) return null;
  return (
    <section className="card space-y-3 p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <History className="h-5 w-5 text-indigo-500" />{' '}{t('Незавершённые тренировки')}</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((s) => {
          const Icon = MODE_INFO[s.mode]?.icon ?? Play;
          return (
            <div key={s.id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 dark:border-slate-700">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300">
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{s.title}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {savedProgress(s)} · <span className="text-emerald-600 dark:text-emerald-400">✓ {s.tally.correct}</span>{' '}
                  <span className="text-coral-600 dark:text-coral-400">✗ {s.tally.wrong}</span>
                </div>
              </div>
              <button type="button" className="btn-primary px-3 py-1.5" onClick={() => onResume(s)}>
                <StepForward className="h-4 w-4" />{' '}{t('Продолжить')}</button>
              <button type="button" className="icon-btn h-8 w-8" onClick={() => onDiscard(s)} aria-label={t('Удалить незавершённую тренировку')} title={t('Удалить')}>
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

const SIZES: ReadonlyArray<{ value: number; label: string }> = [
  { value: 10, label: '10' },
  { value: 20, label: '20' },
  { value: 0, get label() { return t('Все'); } },
];

export function TrainingSetup({ presetFilter, onPresetConsumed, onStart, saved, onResume, onDiscard }: TrainingSetupProps) {
  const { words, lessons } = useStore();
  const [filter, setFilter] = useState<WordFilter>(presetFilter ?? { kind: 'all' });
  const [tag, setTag] = useState<WordTag>('Linking Words');
  const [lessonId, setLessonId] = useState<string | null>(presetFilter?.kind === 'lesson' ? presetFilter.lessonId : null);
  const lesson = lessons.find((l) => l.id === lessonId) ?? lessons[0] ?? null;
  const [mode, setMode] = useState<TrainingMode>('flashcards');
  const [size, setSize] = useState(10);

  useEffect(() => {
    if (presetFilter) {
      setFilter(presetFilter);
      if (presetFilter.kind === 'lesson') setLessonId(presetFilter.lessonId);
      onPresetConsumed();
    }
  }, [presetFilter, onPresetConsumed]);

  const now = Date.now();
  const counts = useMemo(
    () => ({
      all: words.length,
      srs: filterWords(words, { kind: 'srs' }, now).length,
      hard: filterWords(words, { kind: 'hard' }).length,
      tag: filterWords(words, { kind: 'tag', tag }).length,
      lesson: lesson ? filterWords(words, { kind: 'lesson', lessonId: lesson.id }).length : 0,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [words, tag, lesson],
  );

  const filtered = useMemo(() => filterWords(words, filter, now), [words, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const eligible = useMemo(() => eligibleForMode(filtered, mode), [filtered, mode]);
  const needsPool = OPTION_MODES.has(mode) && words.length < 2;
  const canStart = eligible.length > 0 && !needsPool;
  const info = MODE_INFO[mode];

  const start = (): void => {
    if (!canStart) return;
    const selected = prepareSessionWords(eligible, filter, info.endless ? 0 : size);
    const current = filter.kind === 'lesson' ? lessons.find((l) => l.id === filter.lessonId) : undefined;
    onStart({ id: Date.now(), mode, words: selected, title: current ? `${info.title} · ${lessonLabel(current)}` : info.title });
  };

  const filterButtons: ReadonlyArray<{ f: WordFilter; label: string; short: string; count: number; icon: typeof BookOpen }> = [
    { f: { kind: 'all' }, label: t('Все слова'), short: t('Все слова'), count: counts.all, icon: BookOpen },
    { f: { kind: 'srs' }, label: t('По алгоритму (SRS)'), short: t('По SRS'), count: counts.srs, icon: CalendarClock },
    { f: { kind: 'hard' }, label: t('Только трудные'), short: t('Трудные'), count: counts.hard, icon: Brain },
    { f: { kind: 'tag', tag }, label: t('По тегу'), short: t('По тегу'), count: counts.tag, icon: Tag },
    ...(lesson
      ? [{ f: { kind: 'lesson', lessonId: lesson.id } as WordFilter, label: t('По уроку'), short: t('По уроку'), count: counts.lesson, icon: CalendarDays }]
      : []),
  ];

  const savedForMode = saved.find((s) => s.mode === mode && !s.timeLimitSec);

  return (
    <div className="space-y-6 pb-16 md:pb-0">
      <SavedSessions items={saved} onResume={onResume} onDiscard={onDiscard} />
      <section className="card p-5">
        <h2 className="mb-3 font-semibold">{t('1. Какие слова тренируем?')}</h2>
        {filter.kind === 'custom' && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
            <span>
              <b>{filter.label}</b> · {filtered.length}{' '}{t('слов')}</span>
            <button type="button" className="icon-btn h-7 w-7" onClick={() => setFilter({ kind: 'all' })} aria-label={t('Сбросить подборку')}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className={`grid grid-cols-2 gap-2 ${filterButtons.length > 4 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
          {filterButtons.map(({ f, label, short, count, icon: Icon }) => {
            const active = filter.kind === f.kind;
            return (
              <button
                key={f.kind}
                type="button"
                onClick={() => setFilter(f)}
                className={`flex min-h-[52px] items-center gap-2 rounded-xl border-2 px-3 py-2 text-left transition sm:gap-3 sm:px-4 sm:py-3 ${
                  active
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10'
                    : 'border-slate-200 hover:border-indigo-300 dark:border-slate-700'
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-400'}`} />
                <span className="min-w-0 flex-1 text-sm font-medium leading-snug">
                  <span className="whitespace-nowrap sm:hidden">{short}</span>
                  <span className="hidden sm:inline">{label}</span>
                </span>
                <span className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{count}</span>
              </button>
            );
          })}
        </div>
        {filter.kind === 'tag' && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {WORD_TAGS.map((tg) => (
              <button
                key={tg}
                type="button"
                onClick={() => {
                  if (!isWordTag(tg)) return;
                  setTag(tg);
                  setFilter({ kind: 'tag', tag: tg });
                }}
                className={`chip border py-1 ${
                  tag === tg
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {t(tg)}
              </button>
            ))}
          </div>
        )}
        {filter.kind === 'lesson' && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {lessons.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  setLessonId(l.id);
                  setFilter({ kind: 'lesson', lessonId: l.id });
                }}
                className={`chip border py-1 ${
                  filter.lessonId === l.id
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {lessonLabel(l)}
              </button>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">{t('2. Выберите режим')}</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODE_ORDER.map((id, i) => {
            const m = MODE_INFO[id];
            const Icon = m.icon;
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                className={`card flex items-start gap-3 p-3 text-left transition hover:-translate-y-0.5 sm:flex-col sm:gap-2 sm:p-4 ${
                  active ? '!border-indigo-500 ring-2 ring-indigo-500/20' : 'hover:border-indigo-300'
                }`}
              >
                <div className="flex shrink-0 items-center justify-between sm:w-full">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="hidden text-xs font-semibold text-slate-300 sm:inline dark:text-slate-600">
                    {i + 1}/{MODE_ORDER.length}
                  </span>
                </div>
                <div className="min-w-0 space-y-1 sm:space-y-2">
                  <div className="font-semibold leading-snug">{m.title}</div>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{m.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Телефон: кнопка запуска всегда под рукой, над нижней панелью разделов */}
      <div className="fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-30 border-t border-slate-200 bg-white/95 px-4 py-2 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <div className="flex gap-2">
          {savedForMode && (
            <button type="button" className="btn-secondary flex-1" onClick={() => onResume(savedForMode)}>
              <StepForward className="h-4 w-4" />{' '}{t('Продолжить')}</button>
          )}
          <button type="button" className="btn-primary flex-1 truncate" onClick={start} disabled={!canStart}>
            <Play className="h-4 w-4 shrink-0" />
            <span className="truncate">{savedForMode ? t('Заново') : t('Начать · {0}', [info.title])}</span>
          </button>
        </div>
      </div>

      <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          {!info.endless ? (
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-500">{t('Слов в сессии:')}</span>
              <div className="seg">
                {SIZES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    className={`seg-item ${size === s.value ? 'seg-item-active' : ''}`}
                    onClick={() => setSize(s.value)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">{t('Бесконечный режим: слова будут чередоваться случайно.')}</p>
          )}
          <p className="text-sm text-slate-500">{t('Подходит для режима:')}{' '}<b className="text-slate-800 dark:text-slate-200">{eligible.length}</b>{' '}{t('из')}{' '}{filtered.length}
          </p>
          {!canStart && (
            <p className="flex items-center gap-1.5 text-sm text-coral-600 dark:text-coral-400">
              <TriangleAlert className="h-4 w-4" />
              {needsPool
                ? t('Нужно минимум 2 слова в словаре для вариантов ответа.')
                : mode === 'gapfill'
                  ? t('Нет слов с примером, в котором встречается само слово.')
                  : filter.kind === 'srs'
                    ? t('Сейчас нет слов, которые пора повторить. Отличная работа!')
                    : t('Нет подходящих слов для этого фильтра.')}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:items-end">
          {savedForMode && (
            <button type="button" className="btn-secondary px-6 py-3 text-base" onClick={() => onResume(savedForMode)}>
              <StepForward className="h-5 w-5" />{' '}{t('Продолжить (')}{savedProgress(savedForMode)})
            </button>
          )}
          <button type="button" className="btn-primary px-6 py-3 text-base" onClick={start} disabled={!canStart}>
            <Play className="h-5 w-5" /> {savedForMode ? t('Начать заново') : t('Начать тренировку')}
          </button>
        </div>
      </section>
    </div>
  );
}
