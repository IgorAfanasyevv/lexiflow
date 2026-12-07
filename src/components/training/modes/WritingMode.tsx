import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Check, CheckCheck, HelpCircle } from 'lucide-react';
import { useHotkeys } from '../../../hooks/useHotkeys';
import { useSpeech } from '../../../hooks/useSpeech';
import { checkAnswer, type AnswerVerdict } from '../../../utils/learningHelpers';
import { FeedbackBox, HotkeyHint, ProgressBar, SpeakButton } from '../../ui';
import type { ModeProps } from '../modeTypes';

import { t } from '../../../i18n';
type Direction = 'en-ru' | 'ru-en';
type DirectionSetting = Direction | 'mixed';

interface Feedback {
  verdict: AnswerVerdict | 'accepted';
  expected: string;
}

const pickDirection = (setting: DirectionSetting): Direction =>
  setting === 'mixed' ? (Math.random() < 0.5 ? 'en-ru' : 'ru-en') : setting;

const SETTINGS: ReadonlyArray<{ id: DirectionSetting; label: string }> = [
  { id: 'en-ru', label: 'EN → RU' },
  { id: 'ru-en', label: 'RU → EN' },
  { id: 'mixed', get label() { return t('Вперемешку'); } },
];

/** Режим 2. Письменный перевод с мягкой проверкой опечаток. */
export function WritingMode({ words, onAnswer, onFinish }: ModeProps) {
  const [setting, setSetting] = useState<DirectionSetting>('en-ru');
  const [direction, setDirection] = useState<Direction>('en-ru');
  const [index, setIndex] = useState(0);
  const [input, setInput] = useState('');
  const [hintUsed, setHintUsed] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { speak } = useSpeech();

  const word = words[index];
  const accepted = word ? (direction === 'en-ru' ? word.translations : [word.english]) : [];

  useEffect(() => {
    inputRef.current?.focus();
  }, [index, feedback]);

  useHotkeys((e) => {
    if (!word) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (feedback) next();
      else check();
    } else if (e.key === ' ' && (direction === 'en-ru' || feedback)) {
      e.preventDefault();
      speak(word.english);
    }
  });

  if (!word) return null;

  const changeSetting = (next: DirectionSetting): void => {
    setSetting(next);
    if (!feedback) {
      setDirection(pickDirection(next));
      setInput('');
      setHintUsed(false);
    }
  };

  const check = (): void => {
    if (!input.trim()) return;
    const result = checkAnswer(input, accepted);
    setFeedback({ verdict: result.verdict, expected: result.matched });
    // верные ответы фиксируем сразу, ошибку — при переходе дальше (её можно «засчитать как синоним»)
    if (result.verdict !== 'wrong') {
      onAnswer({ wordId: word.id, correct: true, direction, points: hintUsed ? 5 : 10 });
    }
    speak(word.english);
  };

  const next = (): void => {
    if (!feedback) return;
    if (feedback.verdict === 'wrong' || feedback.verdict === 'accepted') {
      const correct = feedback.verdict === 'accepted';
      onAnswer({ wordId: word.id, correct, direction, points: correct ? 10 : 0 });
    }
    if (index + 1 >= words.length) {
      onFinish();
      return;
    }
    setIndex((i) => i + 1);
    setDirection(pickDirection(setting));
    setInput('');
    setHintUsed(false);
    setFeedback(null);
  };

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (feedback) next();
    else check();
  };

  const showHint = (): void => {
    const first = accepted[0]?.trim().charAt(0);
    if (!first) return;
    setHintUsed(true);
    setInput(first);
    inputRef.current?.focus();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="seg">
          {SETTINGS.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`seg-item ${setting === s.id ? 'seg-item-active' : ''}`}
              onClick={() => changeSetting(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        <span className="text-sm text-slate-500">
          {index + 1} / {words.length}
        </span>
      </div>
      <ProgressBar value={index} max={words.length} />

      <div className="card space-y-6 p-6 sm:p-10">
        <div className="text-center">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {direction === 'en-ru' ? t('Переведите на русский') : t('Переведите на английский')}
          </div>
          {direction === 'en-ru' ? (
            <div className="flex items-center justify-center gap-2">
              <h2 className="text-4xl font-bold tracking-tight">{word.english}</h2>
              <SpeakButton text={word.english} size="lg" />
            </div>
          ) : (
            <h2 className="text-3xl font-bold tracking-tight text-indigo-700 dark:text-indigo-300">
              {word.translations.join(', ')}
            </h2>
          )}
        </div>

        <form onSubmit={submit} className="space-y-3">
          <input
            ref={inputRef}
            className={`input py-3 text-center text-lg ${
              feedback
                ? feedback.verdict === 'wrong'
                  ? '!border-coral-500 animate-shake'
                  : '!border-emerald-500'
                : ''
            }`}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            readOnly={feedback !== null}
            placeholder={direction === 'en-ru' ? t('Перевод…') : 'English word…'}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            lang={direction === 'en-ru' ? 'ru' : 'en'}
          />
          {!feedback ? (
            <div className="flex gap-2">
              <button type="button" className="btn-secondary" onClick={showHint} disabled={hintUsed}>
                <HelpCircle className="h-4 w-4" />{' '}{t('Подсказка (первая буква)')}</button>
              <button type="submit" className="btn-primary flex-1" disabled={!input.trim()}>
                <Check className="h-4 w-4" />{' '}{t('Проверить')}</button>
            </div>
          ) : (
            <div className="space-y-3">
              {feedback.verdict === 'exact' && <FeedbackBox tone="success" title={t('Верно! 🎉')} />}
              {feedback.verdict === 'typo' && (
                <FeedbackBox tone="warning" title={t('Засчитано, но с опечаткой')}>{t('Правильное написание:')}{' '}<b>{feedback.expected}</b>
                </FeedbackBox>
              )}
              {feedback.verdict === 'accepted' && <FeedbackBox tone="success" title={t('Засчитано как синоним')} />}
              {feedback.verdict === 'wrong' && (
                <FeedbackBox tone="error" title={t('Неверно')}>{t('Правильный ответ:')}{' '}<b>{accepted.join(', ')}</b>
                </FeedbackBox>
              )}
              {word.example && (
                <p className="text-center text-sm italic text-slate-500 dark:text-slate-400">«{word.example}»</p>
              )}
              <div className="flex gap-2">
                {feedback.verdict === 'wrong' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setFeedback({ ...feedback, verdict: 'accepted' })}
                    title={t('Ваш ответ — верный синоним, которого нет в словаре')}
                  >
                    <CheckCheck className="h-4 w-4" />{' '}{t('Засчитать (синоним)')}</button>
                )}
                <button type="submit" className="btn-primary flex-1">{t('Далее')}{' '}<ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
      <HotkeyHint
        items={[
          ['Enter', t('проверить / далее')],
          ['Space', t('озвучить (вне поля)')],
        ]}
      />
    </div>
  );
}
