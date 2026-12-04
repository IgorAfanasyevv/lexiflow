import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Mic, RotateCcw, SkipForward, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useSpeech } from '../../../hooks/useSpeech';
import { useSpeechRecognition } from '../../../hooks/useSpeechRecognition';
import { levenshtein, normalizeAnswer } from '../../../utils/learningHelpers';
import { FeedbackBox, ProgressBar, SpeakButton } from '../../ui';
import type { ModeProps } from '../modeTypes';

const MAX_ATTEMPTS = 3;

/** Совпадает ли то, что услышал браузер, с нужным словом. */
function matchesWord(heard: readonly string[], target: string): boolean {
  const t = normalizeAnswer(target);
  const allowed = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0;
  return heard.some((raw) => {
    const h = normalizeAnswer(raw);
    if (!h) return false;
    if (h === t || ` ${h} `.includes(` ${t} `)) return true;
    return levenshtein(h, t) <= allowed;
  });
}

type Result = 'success' | 'fail' | 'skipped' | null;

/** Режим «Произношение»: послушайте слово и произнесите его в микрофон. */
export function PronunciationMode({ words, onAnswer, onFinish }: ModeProps) {
  const [index, setIndex] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [heard, setHeard] = useState<string | null>(null);
  const [result, setResult] = useState<Result>(null);
  const { speak } = useSpeech();
  const recognition = useSpeechRecognition('en-US');
  /** Ответ по текущему слову уже записан в статистику (повторная тренировка не засчитывается). */
  const recorded = useRef(false);

  const word = words[index];

  // Первое слово озвучиваем при старте; следующие — прямо в обработчике «Далее»
  // (Safari на iPhone разрешает звук только сразу после нажатия).
  useEffect(() => {
    const first = words[0];
    if (!first) return undefined;
    const id = window.setTimeout(() => speak(first.english), 250);
    return () => window.clearTimeout(id);
  }, [words, speak]);

  if (!word) return null;

  const finishWord = (r: Exclude<Result, null>, points: number): void => {
    setResult(r);
    if (recorded.current) return;
    recorded.current = true;
    onAnswer({ wordId: word.id, correct: r === 'success', direction: 'other', points });
  };

  const record = (): void => {
    recognition.listen((alternatives) => {
      setHeard(alternatives[0] ?? '');
      const attempt = attempts + 1;
      setAttempts(attempt);
      if (matchesWord(alternatives, word.english)) {
        finishWord('success', attempt === 1 ? 10 : 5);
      } else if (attempt >= MAX_ATTEMPTS) {
        finishWord('fail', 0);
        speak(word.english);
      }
    });
  };

  const next = (): void => {
    recognition.stop();
    if (index + 1 >= words.length) {
      onFinish();
      return;
    }
    speak(words[index + 1].english);
    recorded.current = false;
    setIndex((i) => i + 1);
    setAttempts(0);
    setHeard(null);
    setResult(null);
  };

  const listening = recognition.status === 'listening';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-slate-500">Послушайте и повторите вслух</span>
        <span className="text-sm text-slate-500">
          {index + 1} / {words.length}
        </span>
      </div>
      <ProgressBar value={index} max={words.length} />

      <div className="card space-y-6 p-6 sm:p-10">
        <div className="text-center">
          <div className="flex items-center justify-center gap-1">
            <h2 className="text-4xl font-bold tracking-tight">{word.english}</h2>
            <SpeakButton text={word.english} size="lg" />
            <SpeakButton text={word.english} size="lg" slow />
          </div>
          {word.transcription && (
            <div className="mt-1 font-mono text-lg text-slate-500 dark:text-slate-400">{word.transcription}</div>
          )}
          <div className="mt-2 text-slate-600 dark:text-slate-300">{word.translations.join(', ')}</div>
        </div>

        {result === null &&
          (recognition.supported ? (
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={listening ? recognition.stop : record}
                className={`flex h-20 w-20 items-center justify-center rounded-full text-white shadow-lg transition hover:scale-105 ${
                  listening ? 'animate-pulse bg-coral-500' : 'bg-indigo-600 hover:bg-indigo-700'
                }`}
                aria-label={listening ? 'Остановить' : 'Сказать в микрофон'}
              >
                <Mic className="h-9 w-9" />
              </button>
              <p className="text-sm text-slate-500">
                {listening ? 'Слушаю… произнесите слово' : 'Нажмите на микрофон и скажите слово'}
                {attempts > 0 && !listening && ` · попытка ${attempts + 1} из ${MAX_ATTEMPTS}`}
              </p>
              {heard !== null && !listening && (
                <FeedbackBox tone="warning" title="Пока не совсем">
                  Я услышал: <b>«{heard || '…'}»</b>. Послушайте ещё раз и повторите.
                </FeedbackBox>
              )}
              {recognition.error && !listening && heard === null && (
                <p className="text-sm text-coral-600 dark:text-coral-400">{recognition.error}</p>
              )}
              <div className="flex flex-wrap justify-center gap-2">
                {attempts > 0 && (
                  <button type="button" className="btn-ghost text-sm" onClick={() => finishWord('success', 5)}>
                    <ThumbsUp className="h-4 w-4" /> Я сказал верно
                  </button>
                )}
                <button type="button" className="btn-ghost text-sm" onClick={() => finishWord('skipped', 0)}>
                  <SkipForward className="h-4 w-4" /> Пропустить
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <FeedbackBox tone="warning" title="Этот браузер не умеет распознавать речь">
                Послушайте слово, повторите его вслух и оцените себя сами. Проверка микрофоном работает в Chrome и Safari.
              </FeedbackBox>
              <div className="flex gap-2">
                <button type="button" className="btn-secondary flex-1" onClick={() => finishWord('fail', 0)}>
                  <ThumbsDown className="h-4 w-4" /> Ещё учу
                </button>
                <button type="button" className="btn-primary flex-1" onClick={() => finishWord('success', 10)}>
                  <ThumbsUp className="h-4 w-4" /> Получилось
                </button>
              </div>
            </div>
          ))}

        {result !== null && (
          <div className="space-y-3">
            {result === 'success' && (
              <FeedbackBox tone="success" title="Отличное произношение! 🎉">
                {heard ? <>Я услышал: «{heard}»</> : null}
              </FeedbackBox>
            )}
            {result === 'fail' && (
              <FeedbackBox tone="error" title="Не получилось с трёх попыток">
                Послушайте медленную версию 🐌 и обратите внимание на ударение в транскрипции.
              </FeedbackBox>
            )}
            {result === 'skipped' && <FeedbackBox tone="warning" title="Слово пропущено — вернётся при повторении" />}
            <div className="flex gap-2">
              {result !== 'success' && recognition.supported && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setResult(null);
                    setAttempts(0);
                    setHeard(null);
                  }}
                >
                  <RotateCcw className="h-4 w-4" /> Потренироваться ещё
                </button>
              )}
              <button type="button" className="btn-primary flex-1" onClick={next}>
                Далее <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
