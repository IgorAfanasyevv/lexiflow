import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { ArrowLeft, Clock, Flag, RotateCcw, Trophy } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { AnswerEvent, SessionConfig, SessionResult, TrainingMode, WordItem } from '../../types';
import { percent } from '../../utils/statsHelpers';
import type { ModeState, SavedSession } from '../../hooks/useSavedSessions';
import { MODE_INFO, type ModeProps } from './modeTypes';
import { AnagramMode } from './modes/AnagramMode';
import { BlitzMode } from './modes/BlitzMode';
import { FlashcardsMode } from './modes/FlashcardsMode';
import { FogMode } from './modes/FogMode';
import { GapFillMode } from './modes/GapFillMode';
import { SurvivalMode } from './modes/SurvivalMode';
import { WritingMode } from './modes/WritingMode';
import { ListeningMode } from './modes/ListeningMode';
import { PronunciationMode } from './modes/PronunciationMode';

import { t } from '../../i18n';
const MODE_COMPONENTS: Readonly<Record<TrainingMode, ComponentType<ModeProps>>> = {
  flashcards: FlashcardsMode,
  writing: WritingMode,
  gapfill: GapFillMode,
  anagram: AnagramMode,
  blitz: BlitzMode,
  survival: SurvivalMode,
  fog: FogMode,
  listening: ListeningMode,
  pronunciation: PronunciationMode,
};

interface SessionRunnerProps {
  config: SessionConfig;
  /** Сохранённый прогресс этой же сессии (тот же id) — продолжаем с него. */
  saved: SavedSession | null;
  /** Сохранить прогресс (null — сессия завершена, сохранение больше не нужно). */
  onSave: (session: SavedSession | null) => void;
  onExit: () => void;
  onRestart: () => void;
  /** Источник дистракторов вместо словаря (например, грамматические слова). */
  pool?: WordItem[];
  /** Дополнительная обработка ответа (например, SRS грамматики). Статистика дня пишется всегда. */
  onAnswer?: (event: AnswerEvent) => void;
  /** Подпись кнопки «назад». */
  exitLabel?: string;
}

const formatTime = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export function SessionRunner({ config, saved, onSave, onExit, onRestart, pool: customPool, onAnswer, exitLabel }: SessionRunnerProps) {
  const { words: allWords, recordAnswer } = useStore();
  const [pool] = useState(() => customPool ?? allWords);
  const onAnswerRef = useRef(onAnswer);
  onAnswerRef.current = onAnswer;
  // Снимок сохранения на момент входа: дальше сессия живёт своим состоянием
  const [resume] = useState(() => (saved && saved.id === config.id ? saved : null));
  const [modeWords] = useState(() =>
    resume ? config.words.filter((w) => !resume.doneIds.includes(w.id)) : config.words,
  );
  const doneIds = useRef(new Set<string>(resume?.doneIds ?? []));
  const modeState = useRef<ModeState | undefined>(resume?.modeState);
  const [tally, setTally] = useState<SessionResult>(resume?.tally ?? { correct: 0, wrong: 0, score: 0 });
  const [finished, setFinished] = useState(() => !MODE_INFO[config.mode].endless && modeWords.length === 0);
  const [timeLeft, setTimeLeft] = useState<number | null>(resume ? resume.timeLeft : (config.timeLimitSec ?? null));
  /** Счётчик изменений внутреннего состояния режима — повод пересохранить. */
  const [stateVersion, setStateVersion] = useState(0);

  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  // Сохраняем прогресс после каждого ответа, тика таймера и изменения состояния режима
  useEffect(() => {
    if (finished) {
      onSaveRef.current(null);
      return;
    }
    const answered = tally.correct + tally.wrong;
    if (answered === 0 && doneIds.current.size === 0 && !modeState.current) return;
    onSaveRef.current({
      id: config.id,
      mode: config.mode,
      title: config.title,
      timeLimitSec: config.timeLimitSec,
      wordIds: config.words.map((w) => w.id),
      doneIds: [...doneIds.current],
      tally,
      timeLeft,
      modeState: modeState.current,
      savedAt: Date.now(),
    });
  }, [tally, timeLeft, stateVersion, finished, config]);

  const handleStateChange = useCallback((state: ModeState) => {
    modeState.current = state;
    setStateVersion((v) => v + 1);
  }, []);

  const handleAnswer = useCallback(
    (event: AnswerEvent) => {
      // «Не помню» в карточках возвращает слово в очередь — оно ещё не пройдено
      if (event.grade !== 'again') doneIds.current.add(event.wordId);
      recordAnswer(event);
      onAnswerRef.current?.(event);
      setTally((t) => ({
        correct: t.correct + (event.correct ? 1 : 0),
        wrong: t.wrong + (event.correct ? 0 : 1),
        score: t.score + (event.points ?? 0),
      }));
    },
    [recordAnswer],
  );

  const handleFinish = useCallback(() => setFinished(true), []);

  useEffect(() => {
    if (timeLeft === null || finished) return undefined;
    if (timeLeft <= 0) {
      setFinished(true);
      return undefined;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => (t === null ? null : t - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [timeLeft, finished]);

  const info = MODE_INFO[config.mode];
  const Mode = MODE_COMPONENTS[config.mode];

  if (finished) {
    return <SessionSummary config={config} result={tally} timedOut={timeLeft === 0} onExit={onExit} onRestart={onRestart} />;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <button type="button" className="btn-ghost -ml-2 px-2" onClick={onExit}>
          <ArrowLeft className="h-4 w-4" />{' '}{exitLabel ?? t('Режимы')}</button>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <info.icon className="h-4 w-4 text-indigo-500" />
          {config.title}
        </div>
        <div className="flex items-center gap-2">
          {timeLeft !== null && (
            <span
              className={`chip py-1 text-sm tabular-nums ${
                timeLeft <= 30
                  ? 'bg-coral-50 text-coral-700 dark:bg-coral-500/10 dark:text-coral-300'
                  : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300'
              }`}
            >
              <Clock className="h-3.5 w-3.5" /> {formatTime(timeLeft)}
            </span>
          )}
          <span className="chip bg-emerald-50 py-1 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">✓ {tally.correct}</span>
          <span className="chip bg-coral-50 py-1 text-coral-700 dark:bg-coral-500/10 dark:text-coral-300">✗ {tally.wrong}</span>
          <button type="button" className="btn-secondary px-3 py-1.5" onClick={handleFinish} title={t('Завершить сессию')}>
            <Flag className="h-4 w-4" />{' '}{t('Завершить')}</button>
        </div>
      </div>
      <Mode
        words={modeWords}
        pool={pool}
        onAnswer={handleAnswer}
        onFinish={handleFinish}
        resumeState={resume?.modeState}
        onStateChange={handleStateChange}
      />
    </div>
  );
}

function SessionSummary({
  config,
  result,
  timedOut,
  onExit,
  onRestart,
}: {
  config: SessionConfig;
  result: SessionResult;
  timedOut: boolean;
  onExit: () => void;
  onRestart: () => void;
}) {
  const { stats } = useStore();
  const total = result.correct + result.wrong;
  const accuracy = percent(result.correct, total);
  const record =
    config.mode === 'blitz'
      ? { label: t('Рекорд блица'), value: stats.blitzRecord }
      : config.mode === 'survival'
        ? { label: t('Рекорд серии'), value: stats.survivalRecord }
        : null;

  return (
    <div className="mx-auto max-w-xl">
      <div className="card animate-pop space-y-6 p-8 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-lg">
          <Trophy className="h-8 w-8" />
        </div>
        <div>
          <h2 className="text-2xl font-bold">{timedOut ? t('Время вышло!') : t('Сессия завершена')}</h2>
          <p className="mt-1 text-sm text-slate-500">{config.title}</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-500/10">
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{result.correct}</div>
            <div className="text-xs text-slate-500">{t('верно')}</div>
          </div>
          <div className="rounded-xl bg-coral-50 p-3 dark:bg-coral-500/10">
            <div className="text-2xl font-bold text-coral-600 dark:text-coral-400">{result.wrong}</div>
            <div className="text-xs text-slate-500">{t('ошибок')}</div>
          </div>
          <div className="rounded-xl bg-indigo-50 p-3 dark:bg-indigo-500/10">
            <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400">{accuracy}%</div>
            <div className="text-xs text-slate-500">{t('точность')}</div>
          </div>
        </div>
        {(result.score > 0 || record) && (
          <div className="flex justify-center gap-6 text-sm">
            {result.score > 0 && (
              <span>{t('Очки:')}{' '}<b className="text-lg">{result.score}</b>
              </span>
            )}
            {record && (
              <span>
                {record.label}: <b className="text-lg">{record.value}</b>
              </span>
            )}
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <button type="button" className="btn-primary" onClick={onRestart} autoFocus>
            <RotateCcw className="h-4 w-4" />{' '}{t('Ещё раз')}</button>
          <button type="button" className="btn-secondary" onClick={onExit}>
            <ArrowLeft className="h-4 w-4" />{' '}{t('Выбрать режим')}</button>
        </div>
      </div>
    </div>
  );
}
