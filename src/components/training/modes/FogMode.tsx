import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, CloudFog, Eye, Lightbulb } from 'lucide-react';
import { useHotkeys } from '../../../hooks/useHotkeys';
import { useSpeech } from '../../../hooks/useSpeech';
import {
  buildMask,
  checkAnswer,
  fogPoints,
  getRevealOrder,
  initialRevealCount,
  maskToString,
} from '../../../utils/learningHelpers';
import { FeedbackBox, HotkeyHint, ProgressBar, SpeakButton } from '../../ui';
import type { ModeProps } from '../modeTypes';

import { t } from '../../../i18n';
interface FogResult {
  correct: boolean;
  typo: boolean;
  points: number;
}

/** Режим 7. «Туман войны»: постепенное проявление слова. */
export function FogMode({ words, onAnswer, onFinish }: ModeProps) {
  const [index, setIndex] = useState(0);
  const [extra, setExtra] = useState(0);
  const [input, setInput] = useState('');
  const [result, setResult] = useState<FogResult | null>(null);
  const [total, setTotal] = useState(0);
  const [assocShown, setAssocShown] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { speak } = useSpeech();

  const word = words[index];
  const english = word?.english ?? '';
  const order = useMemo(() => getRevealOrder(english), [english]);
  const base = useMemo(() => initialRevealCount(english), [english]);
  const revealed = useMemo(
    () => new Set(result ? order : order.slice(0, base + extra)),
    [order, base, extra, result],
  );
  const cells = useMemo(() => buildMask(english, revealed), [english, revealed]);
  const maxExtra = Math.max(0, order.length - base - 1);
  const potential = fogPoints(extra) - (assocShown ? 10 : 0);

  useEffect(() => {
    inputRef.current?.focus();
  }, [index, result]);

  const next = (): void => {
    if (index + 1 >= words.length) {
      onFinish();
      return;
    }
    setIndex((i) => i + 1);
    setExtra(0);
    setInput('');
    setResult(null);
    setAssocShown(false);
  };

  useHotkeys((e) => {
    if (e.key === 'Enter' && result) {
      e.preventDefault();
      next();
    }
  });

  if (!word) return null;

  const finishWord = (correct: boolean, typo: boolean): void => {
    const points = correct ? Math.max(5, potential - (typo ? 5 : 0)) : 0;
    setResult({ correct, typo, points });
    setTotal((t) => t + points);
    onAnswer({ wordId: word.id, correct, direction: 'ru-en', points });
    speak(word.english);
  };

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (result) {
      next();
      return;
    }
    if (!input.trim()) return;
    const check = checkAnswer(input, [word.english]);
    finishWord(check.verdict !== 'wrong', check.verdict === 'typo');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>{t('Набрано очков:')}{' '}<b className="text-slate-900 dark:text-slate-100">{total}</b>
        </span>
        <span>
          {index + 1} / {words.length}
        </span>
      </div>
      <ProgressBar value={index} max={words.length} />

      <div className="card space-y-7 p-6 sm:p-10">
        <div className="space-y-2 text-center">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('Угадайте слово')}</div>
          <h2 className="text-2xl font-bold text-indigo-700 sm:text-3xl dark:text-indigo-300">{word.translations.join(', ')}</h2>
        </div>

        <div
          className="flex flex-wrap justify-center gap-1.5 font-mono"
          aria-label={maskToString(cells)}
          title={maskToString(cells)}
        >
          {cells.map((cell, i) =>
            cell.separator ? (
              <span key={i} className="w-4" />
            ) : (
              <span
                key={i}
                className={`flex h-12 w-9 items-end justify-center border-b-4 pb-1 text-2xl font-bold transition-all duration-300 sm:w-10 ${
                  cell.visible
                    ? result
                      ? result.correct
                        ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                        : 'border-coral-500 text-coral-600 dark:text-coral-400'
                      : 'border-indigo-500 text-slate-900 dark:text-slate-100'
                    : 'border-slate-300 text-transparent blur-[1px] dark:border-slate-600'
                }`}
              >
                {cell.visible ? cell.char : '•'}
              </span>
            ),
          )}
        </div>

        {!result && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="chip bg-indigo-50 py-1 text-sm text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">{t('Можно получить:')}{' '}{potential}{' '}{t('баллов')}</span>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setExtra((x) => Math.min(maxExtra, x + 1))}
              disabled={extra >= maxExtra}
            >
              <CloudFog className="h-4 w-4" />{' '}{t('Ещё буква (−15)')}</button>
            {word.association && !assocShown && (
              <button type="button" className="btn-ghost text-amber-600" onClick={() => setAssocShown(true)}>
                <Lightbulb className="h-4 w-4" />{' '}{t('Ассоциация (−10)')}</button>
            )}
          </div>
        )}
        {assocShown && !result && (
          <p className="mx-auto flex max-w-md animate-pop gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" /> {word.association}
          </p>
        )}

        <form onSubmit={submit} className="space-y-3">
          {!result ? (
            <div className="flex gap-2">
              <input
                ref={inputRef}
                className="input py-3 text-center text-lg"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('Введите слово целиком')}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                lang="en"
              />
              <button type="submit" className="btn-primary" disabled={!input.trim()} aria-label={t('Проверить')}>
                <Check className="h-5 w-5" />
              </button>
              <button type="button" className="btn-ghost text-coral-600" onClick={() => finishWord(false, false)} title={t('Сдаться')}>
                <Eye className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <>
              <FeedbackBox
                tone={result.correct ? (result.typo ? 'warning' : 'success') : 'error'}
                title={result.correct ? t('+{0} баллов{1}', [result.points, result.typo ? t(' (с опечаткой)') : '']) : t('Туман не рассеялся')}
              >
                <span className="inline-flex items-center gap-1">
                  <b>{word.english}</b> <SpeakButton text={word.english} size="sm" />
                </span>
                {word.example && <div className="italic opacity-80">{word.example}</div>}
              </FeedbackBox>
              <button type="submit" className="btn-primary w-full">{t('Далее')}{' '}<ArrowRight className="h-4 w-4" />
              </button>
            </>
          )}
        </form>
      </div>
      <HotkeyHint items={[['Enter', t('проверить / далее')]]} />
    </div>
  );
}
