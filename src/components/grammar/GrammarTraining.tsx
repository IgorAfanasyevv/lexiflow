import { useMemo, useState } from 'react';
import { Play, TriangleAlert } from 'lucide-react';
import type { GrammarWord } from '../../data/grammarWords';
import { isGrammarDue, type GrammarProgress } from '../../hooks/useGrammarProgress';
import type { AnswerEvent, SessionConfig, TrainingMode, WordItem } from '../../types';
import { eligibleForMode, OPTION_MODES, shuffle } from '../../utils/learningHelpers';
import { SessionRunner } from '../training/SessionRunner';
import { MODE_INFO, MODE_ORDER } from '../training/modeTypes';
import { Modal } from '../ui';

import { t } from '../../i18n';

/** Грамматическое слово в формате, который понимают режимы тренировки. */
export function grammarToWordItem(item: GrammarWord, progress: GrammarProgress): WordItem {
  const entry = progress[item.id];
  return {
    id: item.id,
    english: item.word,
    transcription: item.transcription,
    translations: item.translation
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean),
    association: `${t(item.subCategory)}: ${item.grammarNote}`,
    example: item.exampleEn,
    related: '',
    tag: 'Linking Words',
    level: entry?.level ?? 0,
    nextReview: entry?.nextReview ?? 0,
    lastReviewed: entry?.lastReviewed ?? null,
    correctCount: 0,
    wrongCount: 0,
    createdAt: 0,
    lessonIds: [],
  };
}

const SIZES: ReadonlyArray<{ value: number; label: string }> = [
  { value: 10, label: '10' },
  { value: 20, label: '20' },
  { value: 0, get label() { return t('Все'); } },
];

interface PickerProps {
  title: string;
  /** Слова, которые сейчас показаны во вкладке (с учётом фильтров). */
  words: readonly GrammarWord[];
  /** Все грамматические слова — источник вариантов ответа. */
  pool: readonly GrammarWord[];
  progress: GrammarProgress;
  onStart: (config: SessionConfig) => void;
  onClose: () => void;
}

/** Окно выбора режима тренировки для грамматических слов. */
export function GrammarModePicker({ title, words, pool, progress, onStart, onClose }: PickerProps) {
  const [mode, setMode] = useState<TrainingMode>('writing');
  const [size, setSize] = useState(10);
  const [dueOnly, setDueOnly] = useState(false);

  const source = useMemo(
    () => (dueOnly ? words.filter((w) => isGrammarDue(progress, w.id)) : words).map((w) => grammarToWordItem(w, progress)),
    [words, progress, dueOnly],
  );
  const eligible = useMemo(() => eligibleForMode(source, mode), [source, mode]);
  const info = MODE_INFO[mode];
  const needsPool = OPTION_MODES.has(mode) && pool.length < 2;
  const canStart = eligible.length > 0 && !needsPool;

  const start = (): void => {
    if (!canStart) return;
    const ordered = shuffle(eligible);
    const selected = info.endless || size === 0 ? ordered : ordered.slice(0, size);
    onStart({ id: Date.now(), mode, words: selected, title: `${info.title} · ${title}` });
  };

  return (
    <Modal
      open
      title={t('Тренировка грамматики · {0}', [title])}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('Отмена')}
          </button>
          <button type="button" className="btn-primary" onClick={start} disabled={!canStart}>
            <Play className="h-4 w-4" /> {t('Начать тренировку')}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2">
          {MODE_ORDER.map((id) => {
            const m = MODE_INFO[id];
            const Icon = m.icon;
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMode(id)}
                aria-pressed={active}
                className={`flex items-start gap-3 rounded-xl border-2 p-3 text-left transition ${
                  active
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10'
                    : 'border-slate-200 hover:border-indigo-300 dark:border-slate-700'
                }`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    active ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold leading-snug">{m.title}</div>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{m.description}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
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
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={dueOnly} onChange={(e) => setDueOnly(e.target.checked)} />
            {t('Только новые и те, что пора повторить')}
          </label>
        </div>

        <p className="text-sm text-slate-500">
          {t('Подходит для режима:')} <b className="text-slate-800 dark:text-slate-200">{eligible.length}</b> {t('из')}{' '}
          {source.length}
        </p>
        {!canStart && (
          <p className="flex items-center gap-1.5 text-sm text-coral-600 dark:text-coral-400">
            <TriangleAlert className="h-4 w-4" />
            {mode === 'gapfill'
              ? t('Нет слов с примером, в котором встречается само слово.')
              : dueOnly
                ? t('Сейчас нет слов, которые пора повторить. Отличная работа!')
                : t('Нет подходящих слов для этого фильтра.')}
          </p>
        )}
      </div>
    </Modal>
  );
}

interface SessionProps {
  config: SessionConfig;
  pool: readonly GrammarWord[];
  progress: GrammarProgress;
  onAnswer: (event: AnswerEvent) => void;
  onExit: () => void;
}

/** Запущенная тренировка по грамматическим словам: те же режимы, свой SRS-прогресс. */
export function GrammarSession({ config, pool, progress, onAnswer, onExit }: SessionProps) {
  const [runKey, setRunKey] = useState(0);
  const poolItems = useMemo(() => pool.map((w) => grammarToWordItem(w, progress)), [pool]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SessionRunner
      key={runKey}
      config={config}
      saved={null}
      onSave={() => undefined}
      onExit={onExit}
      onRestart={() => setRunKey((k) => k + 1)}
      pool={poolItems}
      onAnswer={onAnswer}
      exitLabel={t('Грамматика')}
    />
  );
}
