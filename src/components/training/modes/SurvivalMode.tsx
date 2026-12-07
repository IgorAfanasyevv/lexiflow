import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Crown, Flame, HeartCrack } from 'lucide-react';
import { useStore } from '../../../context/StoreContext';
import { useHotkeys } from '../../../hooks/useHotkeys';
import { useSpeech } from '../../../hooks/useSpeech';
import { buildChoices, pickRandom, type ChoiceSet } from '../../../utils/learningHelpers';
import type { WordItem } from '../../../types';
import { HotkeyHint, OptionGrid, SpeakButton } from '../../ui';
import type { ModeProps } from '../modeTypes';

import { t } from '../../../i18n';
type Direction = 'en-ru' | 'ru-en';

interface Question {
  word: WordItem;
  direction: Direction;
  choices: ChoiceSet;
}

/** Режим 6. «Выживание»: без таймера, ошибка обнуляет серию. */
export function SurvivalMode({ words, pool, onAnswer, resumeState, onStateChange }: ModeProps) {
  const { stats, updateRecord } = useStore();
  const { speak } = useSpeech();
  const [recordAtStart] = useState(stats.survivalRecord);

  const makeQuestion = useCallback(
    (prevId?: string): Question => {
      const candidates = words.length > 1 ? words.filter((w) => w.id !== prevId) : words;
      const word = pickRandom(candidates) ?? words[0];
      const direction: Direction = Math.random() < 0.5 ? 'en-ru' : 'ru-en';
      const label = direction === 'en-ru' ? (w: WordItem) => w.translations[0] ?? '' : (w: WordItem) => w.english;
      return { word, direction, choices: buildChoices(word, pool, label) };
    },
    [words, pool],
  );

  const [question, setQuestion] = useState<Question>(() => makeQuestion());
  const [streak, setStreak] = useState(resumeState?.streak ?? 0);
  const [bestRun, setBestRun] = useState(resumeState?.bestRun ?? 0);
  const [picked, setPicked] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [round, setRound] = useState(0);
  const timeoutRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    },
    [],
  );

  // Сохраняем серию, чтобы после выхода из режима она не обнулилась
  useEffect(() => {
    if (streak > 0 || bestRun > 0 || resumeState) onStateChange?.({ streak, bestRun });
  }, [streak, bestRun]); // eslint-disable-line react-hooks/exhaustive-deps

  const advance = (): void => {
    setPicked(null);
    setFailed(false);
    setRound((r) => r + 1);
    setQuestion((q) => makeQuestion(q.word.id));
  };

  const select = (index: number): void => {
    if (picked !== null) return;
    const correct = index === question.choices.correctIndex;
    setPicked(index);
    onAnswer({ wordId: question.word.id, correct, direction: question.direction, points: correct ? 1 : 0 });
    if (correct) {
      const next = streak + 1;
      setStreak(next);
      setBestRun((b) => Math.max(b, next));
      updateRecord('survival', next);
      timeoutRef.current = window.setTimeout(advance, 450);
    } else {
      setStreak(0);
      setFailed(true);
      speak(question.word.english);
    }
  };

  useHotkeys((e) => {
    if (e.key === 'Enter' && failed) {
      e.preventDefault();
      advance();
    } else if (e.key === ' ' && (question.direction === 'en-ru' || picked !== null)) {
      e.preventDefault();
      speak(question.word.english);
    }
  });

  const isNewRecord = streak > recordAtStart && streak > 0;
  const record = Math.max(stats.survivalRecord, streak);

  return (
    <div className="space-y-5">
      <div className="card grid grid-cols-3 items-center gap-3 p-4 text-center">
        <div>
          <div className="text-xs text-slate-500">{t('Серия')}</div>
          <div className="flex items-center justify-center gap-1 text-3xl font-bold tabular-nums">
            <Flame className={`h-6 w-6 ${streak > 0 ? 'text-orange-500' : 'text-slate-300'}`} />
            {streak}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500">{t('Лучшая в сессии')}</div>
          <div className="text-2xl font-bold tabular-nums">{bestRun}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500">{t('Личный рекорд')}</div>
          <div className="flex items-center justify-center gap-1 text-2xl font-bold tabular-nums">
            <Crown className="h-5 w-5 text-amber-500" />
            {record}
          </div>
        </div>
      </div>

      {isNewRecord && (
        <div className="animate-pop rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-center text-sm font-semibold text-white">{t('🏆 Новый личный рекорд!')}</div>
      )}

      <div className="card space-y-6 p-6 sm:p-10">
        <div className="text-center">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {question.direction === 'en-ru' ? t('Выберите перевод') : t('Выберите английское слово')}
          </div>
          {question.direction === 'en-ru' ? (
            <div className="flex items-center justify-center gap-2">
              <h2 className="text-4xl font-bold tracking-tight">{question.word.english}</h2>
              <SpeakButton text={question.word.english} />
            </div>
          ) : (
            <h2 className="text-3xl font-bold text-indigo-700 dark:text-indigo-300">{question.word.translations.join(', ')}</h2>
          )}
        </div>
        <OptionGrid
          key={round}
          options={question.choices.options}
          picked={picked}
          correctIndex={question.choices.correctIndex}
          onSelect={select}
        />
        {failed && (
          <div className="animate-pop space-y-3">
            <div className="flex items-center gap-2 rounded-xl border border-coral-200 bg-coral-50 px-4 py-3 text-sm text-coral-900 dark:border-coral-500/30 dark:bg-coral-500/10 dark:text-coral-200">
              <HeartCrack className="h-5 w-5 shrink-0" />
              <span>{t('Серия сброшена.')}{' '}<b>{question.word.english}</b> — {question.word.translations.join(', ')}
              </span>
            </div>
            <button type="button" className="btn-primary w-full" onClick={advance}>{t('Продолжить')}{' '}<ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      <HotkeyHint
        items={[
          ['1–4', t('выбрать')],
          ['Enter', t('продолжить после ошибки')],
          ['Space', t('озвучить')],
        ]}
      />
    </div>
  );
}
