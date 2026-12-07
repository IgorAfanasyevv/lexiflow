import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Headphones, HelpCircle } from 'lucide-react';
import { useHotkeys } from '../../../hooks/useHotkeys';
import { SPEECH_RATE, useSpeech } from '../../../hooks/useSpeech';
import { checkAnswer, type AnswerVerdict } from '../../../utils/learningHelpers';
import { FeedbackBox, HotkeyHint, ProgressBar, SpeakButton } from '../../ui';
import type { ModeProps } from '../modeTypes';

import { t } from '../../../i18n';
/** Режим «Диктант на слух»: слово звучит — нужно написать его по-английски. */
export function ListeningMode({ words, onAnswer, onFinish }: ModeProps) {
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [hintUsed, setHintUsed] = useState(false);
  const [verdict, setVerdict] = useState<AnswerVerdict | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { speak, supported } = useSpeech();

  const word = words[index];

  // Первое слово озвучиваем при старте; следующие — прямо в обработчике «Далее»
  // (Safari на iPhone разрешает звук только сразу после нажатия).
  useEffect(() => {
    const first = words[0];
    if (!first) return undefined;
    const id = window.setTimeout(() => speak(first.english), 250);
    return () => window.clearTimeout(id);
  }, [words, speak]);

  useEffect(() => {
    inputRef.current?.focus();
  }, [index]);

  useHotkeys((e) => {
    if (!word) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (verdict) next();
      else check();
    } else if (e.key === ' ') {
      e.preventDefault();
      speak(word.english);
    }
  });

  if (!word) return null;

  const check = (): void => {
    if (!input.trim()) return;
    const result = checkAnswer(input, [word.english]);
    setVerdict(result.verdict);
    const correct = result.verdict !== 'wrong';
    onAnswer({ wordId: word.id, correct, direction: 'other', points: correct ? (hintUsed ? 5 : 10) : 0 });
    speak(word.english);
  };

  const next = (): void => {
    if (index + 1 >= words.length) {
      onFinish();
      return;
    }
    speak(words[index + 1].english);
    setIndex((i) => i + 1);
    setInput('');
    setHintUsed(false);
    setVerdict(null);
  };

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (verdict) next();
    else check();
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-slate-500">{t('Напишите слово, которое слышите')}</span>
        <span className="text-sm text-slate-500">
          {index + 1} / {words.length}
        </span>
      </div>
      <ProgressBar value={index} max={words.length} />

      <div className="card space-y-6 p-6 sm:p-10">
        {!supported && (
          <FeedbackBox tone="warning" title={t('Браузер не умеет озвучивать текст')}>{t('Попробуйте Chrome, Safari или Edge.')}</FeedbackBox>
        )}
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => speak(word.english)}
            className="flex h-20 w-20 items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg transition hover:scale-105 hover:bg-indigo-700"
            aria-label={t('Прослушать ещё раз')}
            title={t('Прослушать ещё раз')}
          >
            <Headphones className="h-9 w-9" />
          </button>
          <button
            type="button"
            className="btn-ghost text-sm"
            onClick={() => speak(word.english, 'en-US', SPEECH_RATE.slow)}
          >{t('🐌 Медленнее')}</button>
          {hintUsed && !verdict && (
            <p className="animate-pop text-lg font-semibold text-indigo-700 dark:text-indigo-300">
              {word.translations.join(', ')}
            </p>
          )}
        </div>

        <form onSubmit={submit} className="space-y-3">
          <input
            ref={inputRef}
            className={`input py-3 text-center text-lg ${
              verdict ? (verdict === 'wrong' ? '!border-coral-500 animate-shake' : '!border-emerald-500') : ''
            }`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            readOnly={verdict !== null}
            placeholder="English word…"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            lang="en"
          />
          {!verdict ? (
            <div className="flex gap-2">
              <button type="button" className="btn-secondary" onClick={() => setHintUsed(true)} disabled={hintUsed}>
                <HelpCircle className="h-4 w-4" />{' '}{t('Подсказка (перевод)')}</button>
              <button type="submit" className="btn-primary flex-1" disabled={!input.trim()}>
                <Check className="h-4 w-4" />{' '}{t('Проверить')}</button>
            </div>
          ) : (
            <div className="space-y-3">
              {verdict === 'exact' && <FeedbackBox tone="success" title={t('Верно! 🎉')} />}
              {verdict === 'typo' && <FeedbackBox tone="warning" title={t('Засчитано, но с опечаткой')} />}
              {verdict === 'wrong' && <FeedbackBox tone="error" title={t('Неверно')} />}
              <div className="rounded-xl bg-slate-50 p-4 text-center dark:bg-slate-800/60">
                <div className="flex items-center justify-center gap-1">
                  <span className="text-2xl font-bold">{word.english}</span>
                  <SpeakButton text={word.english} />
                  <SpeakButton text={word.english} slow />
                </div>
                {word.transcription && (
                  <div className="font-mono text-slate-500 dark:text-slate-400">{word.transcription}</div>
                )}
                <div className="mt-1 text-sm text-slate-600 dark:text-slate-300">{word.translations.join(', ')}</div>
              </div>
              <button type="submit" className="btn-primary w-full">{t('Далее')}{' '}<ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </form>
      </div>
      <HotkeyHint
        items={[
          ['Enter', t('проверить / далее')],
          ['Space', t('прослушать (вне поля)')],
        ]}
      />
    </div>
  );
}
