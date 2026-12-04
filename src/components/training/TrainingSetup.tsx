import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Brain, CalendarClock, Play, Tag, TriangleAlert, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { WORD_TAGS, type SessionConfig, type TrainingMode, type WordFilter, type WordTag } from '../../types';
import { eligibleForMode, filterWords, OPTION_MODES, prepareSessionWords } from '../../utils/learningHelpers';
import { isWordTag } from '../../utils/validators';
import { MODE_INFO, MODE_ORDER } from './modeTypes';

interface TrainingSetupProps {
  presetFilter: WordFilter | null;
  onPresetConsumed: () => void;
  onStart: (config: SessionConfig) => void;
}

const SIZES: ReadonlyArray<{ value: number; label: string }> = [
  { value: 10, label: '10' },
  { value: 20, label: '20' },
  { value: 0, label: 'Все' },
];

export function TrainingSetup({ presetFilter, onPresetConsumed, onStart }: TrainingSetupProps) {
  const { words } = useStore();
  const [filter, setFilter] = useState<WordFilter>(presetFilter ?? { kind: 'all' });
  const [tag, setTag] = useState<WordTag>('Linking Words');
  const [mode, setMode] = useState<TrainingMode>('flashcards');
  const [size, setSize] = useState(10);

  useEffect(() => {
    if (presetFilter) {
      setFilter(presetFilter);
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
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [words, tag],
  );

  const filtered = useMemo(() => filterWords(words, filter, now), [words, filter]); // eslint-disable-line react-hooks/exhaustive-deps
  const eligible = useMemo(() => eligibleForMode(filtered, mode), [filtered, mode]);
  const needsPool = OPTION_MODES.has(mode) && words.length < 2;
  const canStart = eligible.length > 0 && !needsPool;
  const info = MODE_INFO[mode];

  const start = (): void => {
    if (!canStart) return;
    const selected = prepareSessionWords(eligible, filter, info.endless ? 0 : size);
    onStart({ id: Date.now(), mode, words: selected, title: info.title });
  };

  const filterButtons: ReadonlyArray<{ f: WordFilter; label: string; count: number; icon: typeof BookOpen }> = [
    { f: { kind: 'all' }, label: 'Все слова', count: counts.all, icon: BookOpen },
    { f: { kind: 'srs' }, label: 'По алгоритму (SRS)', count: counts.srs, icon: CalendarClock },
    { f: { kind: 'hard' }, label: 'Только трудные', count: counts.hard, icon: Brain },
    { f: { kind: 'tag', tag }, label: 'По тегу', count: counts.tag, icon: Tag },
  ];

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="mb-3 font-semibold">1. Какие слова тренируем?</h2>
        {filter.kind === 'custom' && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-200">
            <span>
              <b>{filter.label}</b> · {filtered.length} слов
            </span>
            <button type="button" className="icon-btn h-7 w-7" onClick={() => setFilter({ kind: 'all' })} aria-label="Сбросить подборку">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {filterButtons.map(({ f, label, count, icon: Icon }) => {
            const active = filter.kind === f.kind;
            return (
              <button
                key={f.kind}
                type="button"
                onClick={() => setFilter(f)}
                className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3 text-left transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10'
                    : 'border-slate-200 hover:border-indigo-300 dark:border-slate-700'
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-400'}`} />
                <span className="flex-1 text-sm font-medium">{label}</span>
                <span className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{count}</span>
              </button>
            );
          })}
        </div>
        {filter.kind === 'tag' && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {WORD_TAGS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  if (!isWordTag(t)) return;
                  setTag(t);
                  setFilter({ kind: 'tag', tag: t });
                }}
                className={`chip border py-1 ${
                  tag === t
                    ? 'border-indigo-500 bg-indigo-600 text-white'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">2. Выберите режим</h2>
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
                className={`card flex flex-col gap-2 p-4 text-left transition hover:-translate-y-0.5 ${
                  active ? '!border-indigo-500 ring-2 ring-indigo-500/20' : 'hover:border-indigo-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-300 dark:text-slate-600">{i + 1}/7</span>
                </div>
                <div className="font-semibold">{m.title}</div>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{m.description}</p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          {!info.endless ? (
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-500">Слов в сессии:</span>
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
            <p className="text-sm text-slate-500">Бесконечный режим: слова будут чередоваться случайно.</p>
          )}
          <p className="text-sm text-slate-500">
            Подходит для режима: <b className="text-slate-800 dark:text-slate-200">{eligible.length}</b> из {filtered.length}
          </p>
          {!canStart && (
            <p className="flex items-center gap-1.5 text-sm text-coral-600 dark:text-coral-400">
              <TriangleAlert className="h-4 w-4" />
              {needsPool
                ? 'Нужно минимум 2 слова в словаре для вариантов ответа.'
                : mode === 'gapfill'
                  ? 'Нет слов с примером, в котором встречается само слово.'
                  : filter.kind === 'srs'
                    ? 'Сейчас нет слов, которые пора повторить. Отличная работа!'
                    : 'Нет подходящих слов для этого фильтра.'}
            </p>
          )}
        </div>
        <button type="button" className="btn-primary px-6 py-3 text-base" onClick={start} disabled={!canStart}>
          <Play className="h-5 w-5" /> Начать тренировку
        </button>
      </section>
    </div>
  );
}
