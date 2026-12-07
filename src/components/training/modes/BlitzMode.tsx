import { useCallback, useEffect, useRef, useState } from 'react';
import { Heart, Play, Timer, Zap } from 'lucide-react';
import { useStore } from '../../../context/StoreContext';
import { useHotkeys } from '../../../hooks/useHotkeys';
import { buildChoices, comboMultiplier, pickRandom, type ChoiceSet } from '../../../utils/learningHelpers';
import type { WordItem } from '../../../types';
import { HotkeyHint, OptionGrid, ProgressBar } from '../../ui';
import type { ModeProps } from '../modeTypes';

import { t } from '../../../i18n';
const DURATION_SEC = 60;
const LIVES = 3;
const BASE_POINTS = 10;

interface Question {
  word: WordItem;
  choices: ChoiceSet;
}

/** Режим 5. Блиц-спринт на 60 секунд: 3 жизни, комбо ×2/×3. */
export function BlitzMode({ words, pool, onAnswer, onFinish, resumeState, onStateChange }: ModeProps) {
  const { stats, updateRecord } = useStore();
  const [recordAtStart] = useState(stats.blitzRecord);

  const makeQuestion = useCallback(
    (prevId?: string): Question => {
      const candidates = words.length > 1 ? words.filter((w) => w.id !== prevId) : words;
      const word = pickRandom(candidates) ?? words[0];
      return { word, choices: buildChoices(word, pool, (w) => w.translations[0] ?? '') };
    },
    [words, pool],
  );

  const [started, setStarted] = useState(false);
  const [question, setQuestion] = useState<Question>(() => makeQuestion());
  const [timeLeft, setTimeLeft] = useState(resumeState?.timeLeft ?? DURATION_SEC);
  const [lives, setLives] = useState(resumeState?.lives ?? LIVES);
  const [combo, setCombo] = useState(resumeState?.combo ?? 0);
  const [score, setScore] = useState(resumeState?.score ?? 0);
  const [picked, setPicked] = useState<number | null>(null);
  const [lastGain, setLastGain] = useState<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const ended = started && (timeLeft <= 0 || lives <= 0);

  useEffect(() => {
    if (!started || ended) return undefined;
    const id = window.setInterval(() => setTimeLeft((t) => Math.max(0, t - 1)), 1000);
    return () => window.clearInterval(id);
  }, [started, ended]);

  // Сохраняем таймер, жизни, комбо и очки, чтобы после выхода продолжить с того же места
  useEffect(() => {
    if (started) onStateChange?.({ timeLeft, lives, combo, score });
  }, [started, timeLeft, lives, combo, score]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!ended) return;
    updateRecord('blitz', score);
    const id = window.setTimeout(onFinish, 900);
    return () => window.clearTimeout(id);
  }, [ended]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    },
    [],
  );

  const select = (index: number): void => {
    if (!started || ended || picked !== null) return;
    const correct = index === question.choices.correctIndex;
    setPicked(index);
    let points = 0;
    if (correct) {
      const nextCombo = combo + 1;
      points = BASE_POINTS * comboMultiplier(nextCombo);
      setCombo(nextCombo);
      setScore((s) => s + points);
      setLastGain(points);
    } else {
      setCombo(0);
      setLives((l) => l - 1);
      setLastGain(null);
    }
    onAnswer({ wordId: question.word.id, correct, direction: 'en-ru', points });
    timeoutRef.current = window.setTimeout(
      () => {
        setPicked(null);
        setQuestion((q) => makeQuestion(q.word.id));
      },
      correct ? 350 : 900,
    );
  };

  useHotkeys((e) => {
    if (!started && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      setStarted(true);
    }
  });

  if (!started) {
    return (
      <div className="card space-y-5 p-10 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white">
          <Zap className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold">{t('Блиц-спринт: 60 секунд')}</h2>
        <p className="mx-auto max-w-md text-sm text-slate-500">{t('Выбирайте перевод как можно быстрее. 3 жизни. Серия из 3 верных — множитель ×2, из 6 — ×3.')}{recordAtStart > 0 && (
            <>
              <br />{t('Ваш рекорд:')}{' '}<b>{recordAtStart}</b>
            </>
          )}
        </p>
        {resumeState && (
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">{t('Продолжение: осталось')}{' '}{timeLeft}{' '}{t('с · жизней')}{' '}{lives}{' '}{t('· очков')}{' '}{score}
          </p>
        )}
        <button type="button" className="btn-primary px-8 py-3 text-base" onClick={() => setStarted(true)} autoFocus>
          <Play className="h-5 w-5" /> {resumeState ? t('Продолжить (Enter)') : t('Старт (Enter)')}
        </button>
      </div>
    );
  }

  const multiplier = comboMultiplier(combo);

  return (
    <div className="space-y-5">
      <div className="card grid grid-cols-3 items-center gap-3 p-4">
        <div className="flex items-center gap-2">
          <Timer className={`h-5 w-5 ${timeLeft <= 10 ? 'text-coral-500' : 'text-indigo-500'}`} />
          <span className={`text-2xl font-bold tabular-nums ${timeLeft <= 10 ? 'text-coral-600' : ''}`}>{timeLeft}</span>
        </div>
        <div className="text-center">
          <div className="text-xs text-slate-500">{t('Очки')}</div>
          <div className="relative text-2xl font-bold tabular-nums">
            {score}
            {lastGain !== null && picked !== null && (
              <span className="absolute -right-2 -top-3 animate-pop text-sm font-semibold text-emerald-500">+{lastGain}</span>
            )}
          </div>
        </div>
        <div className="flex justify-end gap-1">
          {Array.from({ length: LIVES }, (_, i) => (
            <Heart
              key={i}
              className={`h-6 w-6 transition ${i < lives ? 'fill-coral-500 text-coral-500' : 'text-slate-300 dark:text-slate-700'}`}
            />
          ))}
        </div>
        <ProgressBar
          className="col-span-3"
          value={timeLeft}
          max={DURATION_SEC}
          tone={timeLeft <= 10 ? 'coral' : 'indigo'}
        />
      </div>

      <div className="card space-y-6 p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('Выберите перевод')}</span>
          <span
            className={`chip py-1 text-sm transition ${
              multiplier > 1
                ? 'animate-pop bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />{' '}{t('Комбо')}{' '}{combo} · ×{multiplier}
          </span>
        </div>
        <h2 className="text-center text-4xl font-bold tracking-tight">{question.word.english}</h2>
        <OptionGrid
          key={`${question.word.id}-${score}-${lives}`}
          options={question.choices.options}
          picked={picked}
          correctIndex={question.choices.correctIndex}
          onSelect={select}
          disabled={ended}
        />
        {ended && (
          <p className="text-center text-lg font-semibold text-coral-600">{lives <= 0 ? t('Жизни закончились!') : t('Время вышло!')}</p>
        )}
      </div>
      <HotkeyHint items={[['1–4', t('выбрать перевод')]]} />
    </div>
  );
}
