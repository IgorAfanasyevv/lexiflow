import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Languages, Lightbulb, Loader2 } from 'lucide-react';
import { useHotkeys } from '../../../hooks/useHotkeys';
import { useSpeech } from '../../../hooks/useSpeech';
import { buildChoices, checkAnswer, createGap, GAP, type GapResult } from '../../../utils/learningHelpers';
import type { WordItem } from '../../../types';
import { translate } from '../../../utils/phonetics';
import { FeedbackBox, HotkeyHint, OptionGrid, ProgressBar } from '../../ui';
import type { ModeProps } from '../modeTypes';

import { t } from '../../../i18n';
interface GapItem {
  word: WordItem;
  gap: GapResult;
}

/** Пропуск с открытыми первыми буквами: «re_____». Пробелы и дефисы видны сразу. */
function maskAnswer(answer: string, revealed: number): string {
  let shown = 0;
  return [...answer]
    .map((ch) => {
      if (!/[a-z]/i.test(ch)) return ch;
      shown += 1;
      return shown <= revealed ? ch : '_';
    })
    .join('');
}

const letterCount = (answer: string): number => answer.replace(/[^a-z]/gi, '').length;

/** Переводы предложений на время сессии, чтобы не запрашивать одно и то же дважды. */
const translationCache = new Map<string, string>();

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
  const indexRef = useRef(0);
  indexRef.current = index;
  const [inputMode, setInputMode] = useState<'choice' | 'type'>('choice');
  const [input, setInput] = useState('');
  const [result, setResult] = useState<GapResultState | null>(null);
  /** 0 — подсказок нет; дальше каждая подсказка открывает ещё одну букву. */
  const [hints, setHints] = useState(0);
  const [showTranslation, setShowTranslation] = useState(false);
  const [translation, setTranslation] = useState<string | null>(null);
  const [translating, setTranslating] = useState(false);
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
    } else if (e.code === 'KeyH') {
      e.preventDefault();
      takeHint();
    } else if (e.code === 'KeyT') {
      e.preventDefault();
      toggleTranslation();
    }
  });

  if (!item || !choices) return null;

  const maxHints = letterCount(item.gap.answer);

  function takeHint(): void {
    if (result || !item) return;
    setHints((h) => Math.min(h + 1, maxHints));
  }

  function toggleTranslation(): void {
    if (!item) return;
    if (showTranslation) {
      setShowTranslation(false);
      return;
    }
    setShowTranslation(true);
    const sentence = item.word.example;
    const cached = translationCache.get(sentence);
    if (cached) {
      setTranslation(cached);
      return;
    }
    setTranslating(true);
    void translate(sentence, 'en', 'ru').then((tr) => {
      const text = tr?.main ?? null;
      if (text) translationCache.set(sentence, text);
      // Пользователь мог уже перейти к следующему предложению
      if (items[indexRef.current]?.word.example === sentence) {
        setTranslation(text);
        setTranslating(false);
      }
    });
  }

  const answer = (correct: boolean, picked: number | null, typo = false): void => {
    if (result) return;
    setResult({ correct, picked, typo });
    onAnswer({
      wordId: item.word.id,
      correct,
      direction: inputMode === 'type' ? 'ru-en' : 'other',
      // Каждая открытая буква снижает очки, но не ниже 2
      points: correct ? Math.max(2, (inputMode === 'type' ? 15 : 10) - hints * 3) : 0,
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
    setHints(0);
    setShowTranslation(false);
    setTranslation(null);
    setTranslating(false);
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
          >{t('4 варианта')}</button>
          <button
            type="button"
            className={`seg-item ${inputMode === 'type' ? 'seg-item-active' : ''}`}
            onClick={() => setInputMode('type')}
            disabled={result !== null}
          >{t('Вписать слово')}</button>
        </div>
        <span className="text-sm text-slate-500">
          {index + 1} / {items.length}
        </span>
      </div>
      <ProgressBar value={index} max={items.length} />

      <div className="card space-y-6 p-6 sm:p-10">
        <div className="text-center text-sm text-slate-500">{t('Подсказка:')}{' '}<b className="text-indigo-700 dark:text-indigo-300">{item.word.translations.join(', ')}</b>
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
            {result ? item.gap.answer : hints > 0 ? maskAnswer(item.gap.answer, hints - 1) : '______'}
          </span>
          {after}
        </p>

        {hints > 0 && !result && (
          <p className="-mt-3 flex items-start justify-center gap-1.5 text-center text-sm text-amber-700 dark:text-amber-300">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t('Букв:')}{' '}{maxHints}
              {item.word.association && hints >= 2 && <> · {item.word.association}</>}
            </span>
          </p>
        )}

        {showTranslation && (
          <p className="-mt-3 flex items-start justify-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 text-center text-sm text-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
            <Languages className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            {translating ? (
              <span className="flex items-center gap-1.5">
                <Loader2 className="h-4 w-4 animate-spin" />{' '}{t('Перевожу…')}</span>
            ) : (
              <span>{translation ?? t('Не удалось получить перевод — проверьте интернет.')}</span>
            )}
          </p>
        )}

        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            className="btn-ghost text-amber-600 dark:text-amber-400"
            onClick={takeHint}
            disabled={result !== null || hints >= maxHints}
            title={t('Каждая подсказка открывает ещё одну букву (очков за ответ меньше)')}
          >
            <Lightbulb className="h-4 w-4" />
            {hints === 0 ? t('Подсказка') : hints >= maxHints ? t('Больше подсказок нет') : t('Ещё буква')}
          </button>
          <button type="button" className="btn-ghost text-indigo-600 dark:text-indigo-400" onClick={toggleTranslation}>
            <Languages className="h-4 w-4" /> {showTranslation ? t('Скрыть перевод') : t('Перевод предложения')}
          </button>
        </div>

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
              placeholder={t('Впишите пропущенное слово')}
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
              <FeedbackBox tone={result.typo ? 'warning' : 'success'} title={result.typo ? t('Засчитано с опечаткой') : t('Верно!')}>
                {result.typo && (
                  <>{t('Правильно:')}{' '}<b>{item.gap.answer}</b>
                  </>
                )}
              </FeedbackBox>
            ) : (
              <FeedbackBox tone="error" title={t('Неверно')}>{t('Правильно:')}{' '}<b>{item.gap.answer}</b> ({item.word.english})
              </FeedbackBox>
            )}
            <button type="button" className="btn-primary w-full" onClick={next}>{t('Далее')}{' '}<ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      <HotkeyHint
        items={[
          ['1–4', t('выбрать вариант')],
          ['Enter', t('проверить / далее')],
          ['H', t('подсказка')],
          ['T', t('перевод')],
        ]}
      />
    </div>
  );
}
