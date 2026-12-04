import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useHotkeys } from '../../../hooks/useHotkeys';
import { useSpeech } from '../../../hooks/useSpeech';
import { buildChoices, checkAnswer, createGap, GAP, type GapResult } from '../../../utils/learningHelpers';
import type { WordItem } from '../../../types';
import { FeedbackBox, HotkeyHint, OptionGrid, ProgressBar } from '../../ui';
import type { ModeProps } from '../modeTypes';

interface GapItem {
  word: WordItem;
  gap: GapResult;
}

interface GapResultState {
  correct: boolean;
  typo: boolean;
  picked: number | null;
}

/** Режим 3. Контекст с пропуском (Sentence Gap-Fill). */
export function GapFillMode({ words, pool, onAnswer, onFinish }: ModeProps) {
  const items = useMemo<GapItem[]>(
    () =>
      words.flatMap((word) => {
        const gap = createGap(word.example, word.english);
        return gap ? [{ word, gap }] : [];
      }),
    [words],
  );
  const [index, setIndex] = useState(0);
  const [inputMode, setInputMode] = useState<'choice' | 'type'>('choice');
  const [input, setInput] = useState('');
  const [result, setResult] = useState<GapResultState | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { speak } = useSpeech();

  const item = items[index];
  const choices = useMemo(() => (item ? buildChoices(item.word, pool, (w) => w.english) : null), [item, pool]);

  useEffect(() => {
    if (inputMode === 'type') inputRef.current?.focus();
  }, [index, inputMode, result]);

  useHotkeys((e) => {
    if (e.key === 'Enter' && result) {
      e.preventDefault();
      next();
    }
  });

  if (!item || !choices) return null;

  const answer = (correct: boolean, picked: number | null, typo = false): void => {
    if (result) return;
    setResult({ correct, picked, typo });
    onAnswer({
      wordId: item.word.id,
      correct,
      direction: inputMode === 'type' ? 'ru-en' : 'other',
      points: correct ? (inputMode === 'type' ? 15 : 10) : 0,
    });
    speak(item.word.example);
  };

  const next = (): void => {
    if (!result) return;
    if (index + 1 >= items.length) {
      onFinish();
      return;
    }
    setIndex((i) => i + 1);
    setInput('');
    setResult(null);
  };

  const submitTyped = (e: FormEvent): void => {
    e.preventDefault();
    if (result) {
      next();
      return;
    }
    if (!input.trim()) return;
    const check = checkAnswer(input, [item.gap.answer, item.word.english]);
    answer(check.verdict !== 'wrong', null, check.verdict === 'typo');
  };

  const [before, after] = item.gap.sentence.split(GAP);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="seg">
          <button
            type="button"
            className={`seg-item ${inputMode === 'choice' ? 'seg-item-active' : ''}`}
            onClick={() => setInputMode('choice')}
            disabled={result !== null}
          >
            4 варианта
          </button>
          <button
            type="button"
            className={`seg-item ${inputMode === 'type' ? 'seg-item-active' : ''}`}
            onClick={() => setInputMode('type')}
            disabled={result !== null}
          >
            Вписать слово
          </button>
        </div>
        <span className="text-sm text-slate-500">
          {index + 1} / {items.length}
        </span>
      </div>
      <ProgressBar value={index} max={items.length} />

      <div className="card space-y-6 p-6 sm:p-10">
        <div className="text-center text-sm text-slate-500">
          Подсказка: <b className="text-indigo-700 dark:text-indigo-300">{item.word.translations.join(', ')}</b>
        </div>
        <p className="text-center text-xl leading-relaxed sm:text-2xl">
          {before}
          <span
            className={`mx-1 inline-block min-w-[6rem] rounded-lg border-b-2 px-2 font-semibold ${
              result
                ? result.correct
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                  : 'border-coral-500 bg-coral-50 text-coral-700 dark:bg-coral-500/10 dark:text-coral-300'
                : 'border-indigo-400 text-indigo-400'
            }`}
          >
            {result ? item.gap.answer : '______'}
          </span>
          {after}
        </p>

        {inputMode === 'choice' ? (
          <OptionGrid
            options={choices.options}
            picked={result ? (result.picked ?? choices.correctIndex) : null}
            correctIndex={choices.correctIndex}
            onSelect={(i) => answer(i === choices.correctIndex, i)}
          />
        ) : (
          <form onSubmit={submitTyped} className="flex gap-2">
            <input
              ref={inputRef}
              className="input py-3 text-center text-lg"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              readOnly={result !== null}
              placeholder="Впишите пропущенное слово"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              lang="en"
            />
            {!result && (
              <button type="submit" className="btn-primary" disabled={!input.trim()}>
                <Check className="h-4 w-4" />
              </button>
            )}
          </form>
        )}

        {result && (
          <div className="space-y-3">
            {result.correct ? (
              <FeedbackBox tone={result.typo ? 'warning' : 'success'} title={result.typo ? 'Засчитано с опечаткой' : 'Верно!'}>
                {result.typo && (
                  <>
                    Правильно: <b>{item.gap.answer}</b>
                  </>
                )}
              </FeedbackBox>
            ) : (
              <FeedbackBox tone="error" title="Неверно">
                Правильно: <b>{item.gap.answer}</b> ({item.word.english})
              </FeedbackBox>
            )}
            <button type="button" className="btn-primary w-full" onClick={next}>
              Далее <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      <HotkeyHint
        items={[
          ['1–4', 'выбрать вариант'],
          ['Enter', 'проверить / далее'],
        ]}
      />
    </div>
  );
}
