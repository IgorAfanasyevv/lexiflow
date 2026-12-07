import { useState } from 'react';
import { ArrowLeftRight, Eye, Lightbulb, Quote, RotateCw } from 'lucide-react';
import type { ReviewGrade, WordItem } from '../../../types';
import { blurActive, useHotkeys } from '../../../hooks/useHotkeys';
import { useSpeech } from '../../../hooks/useSpeech';
import { HotkeyHint, ProgressBar, SpeakButton, Stars, TagBadge } from '../../ui';
import type { ModeProps } from '../modeTypes';

import { t } from '../../../i18n';
const GRADE_BY_KEY: Readonly<Record<string, ReviewGrade>> = { '1': 'again', '2': 'hard', '3': 'easy' };

/** Режим 1. Умные карточки (SRS). */
export function FlashcardsMode({ words, onAnswer, onFinish }: ModeProps) {
  const [queue, setQueue] = useState<WordItem[]>(words);
  const [flipped, setFlipped] = useState(false);
  const [assocShown, setAssocShown] = useState(false);
  const [done, setDone] = useState(0);
  const { speak } = useSpeech();
  const current = queue[0];

  const grade = (g: ReviewGrade): void => {
    if (!current || !flipped) return;
    blurActive();
    onAnswer({ wordId: current.id, correct: g !== 'again', direction: 'other', grade: g });
    setFlipped(false);
    setAssocShown(false);
    if (g === 'again') {
      // «Не помню» — карточка вернётся в конце этой же сессии
      setQueue((q) => (q.length > 1 ? [...q.slice(1), current] : q));
      return;
    }
    const rest = queue.slice(1);
    setQueue(rest);
    setDone((d) => d + 1);
    if (rest.length === 0) onFinish();
  };

  useHotkeys((e) => {
    if (!current) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      setFlipped((f) => !f);
    } else if (e.key === ' ') {
      e.preventDefault();
      speak(current.english);
    } else if (flipped && GRADE_BY_KEY[e.key]) {
      e.preventDefault();
      grade(GRADE_BY_KEY[e.key]);
    }
  });

  if (!current) return null;

  const face = 'card col-start-1 row-start-1 flex min-h-[300px] flex-col items-center justify-center gap-4 p-6 text-center [backface-visibility:hidden] [-webkit-backface-visibility:hidden] sm:p-10';

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-slate-500">
          <span>{t('Освоено в сессии:')}{' '}{done} / {words.length}
          </span>
          <span>{t('В очереди:')}{' '}{queue.length}</span>
        </div>
        <ProgressBar value={done} max={words.length} tone="emerald" />
      </div>

      <div className="[perspective:1400px]">
        <div
          className={`relative grid transition-transform duration-500 [transform-style:preserve-3d] ${
            flipped ? '[transform:rotateY(180deg)]' : ''
          }`}
        >
          {/* Лицевая сторона */}
          <div className={`${face} cursor-pointer`} onClick={() => setFlipped(true)} aria-hidden={flipped}>
            <div className="flex items-center gap-2">
              <TagBadge tag={current.tag} />
              <Stars level={current.level} />
            </div>
            <div className="flex items-center gap-2">
              <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">{current.english}</h2>
              <SpeakButton text={current.english} size="lg" />
              <SpeakButton text={current.english} size="lg" slow />
            </div>
            {current.transcription && (
              <div className="-mt-2 font-mono text-lg text-slate-500 dark:text-slate-400">{current.transcription}</div>
            )}
            {assocShown ? (
              <p className="flex max-w-md animate-pop gap-2 rounded-xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
                {current.association || t('Ассоциация пока не добавлена — придумайте свою!')}
              </p>
            ) : (
              <button
                type="button"
                className="btn-ghost text-amber-600 dark:text-amber-400"
                onClick={(e) => {
                  e.stopPropagation();
                  blurActive();
                  setAssocShown(true);
                }}
              >
                <Lightbulb className="h-4 w-4" />{' '}{t('Показать ассоциацию')}</button>
            )}
            <p className="text-xs text-slate-400">{t('Вспомните перевод и переверните карточку')}</p>
          </div>

          {/* Оборотная сторона */}
          <div className={`${face} [transform:rotateY(180deg)]`} aria-hidden={!flipped}>
            <div className="flex items-center gap-2 text-slate-500">
              <span className="text-lg font-semibold">{current.english}</span>
              <SpeakButton text={current.english} size="sm" />
            </div>
            <h2 className="text-3xl font-bold text-indigo-700 sm:text-4xl dark:text-indigo-300">
              {current.translations.join(', ')}
            </h2>
            <div className="w-full max-w-lg space-y-2 text-left text-sm">
              {current.association && (
                <p className="flex gap-2 rounded-xl bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" /> {current.association}
                </p>
              )}
              {current.example && (
                <p className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 italic dark:bg-slate-800/60">
                  <Quote className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
                  <span className="flex-1">{current.example}</span>
                  <SpeakButton text={current.example} size="sm" className="-my-1" />
                </p>
              )}
              {current.related && (
                <p className="flex items-center gap-2 px-3 text-xs text-slate-500">
                  <ArrowLeftRight className="h-3.5 w-3.5" /> {current.related}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {flipped ? (
        <div className="grid animate-pop grid-cols-3 gap-2 sm:gap-3">
          <button type="button" className="btn-danger flex-col py-3 sm:flex-row" onClick={() => grade('again')}>
            <span className="kbd hidden border-white/40 bg-white/20 text-white md:inline-flex">1</span>{' '}{t('Не помню')}</button>
          <button type="button" className="btn-warning flex-col py-3 sm:flex-row" onClick={() => grade('hard')}>
            <span className="kbd hidden border-white/40 bg-white/20 text-white md:inline-flex">2</span>{' '}{t('Трудно')}</button>
          <button type="button" className="btn-success flex-col py-3 sm:flex-row" onClick={() => grade('easy')}>
            <span className="kbd hidden border-white/40 bg-white/20 text-white md:inline-flex">3</span>{' '}{t('Легко')}</button>
        </div>
      ) : (
        <button
          type="button"
          className="btn-primary w-full py-3 text-base"
          onClick={() => {
            blurActive();
            setFlipped(true);
          }}
        >
          <Eye className="h-5 w-5" />{' '}{t('Показать перевод')}</button>
      )}

      <div className="flex items-center justify-center gap-4">
        {flipped && (
          <button type="button" className="btn-ghost text-xs" onClick={() => setFlipped(false)}>
            <RotateCw className="h-3.5 w-3.5" />{' '}{t('Перевернуть обратно')}</button>
        )}
      </div>
      <HotkeyHint
        items={[
          ['Enter', t('перевернуть')],
          ['Space', t('озвучить')],
          ['1/2/3', t('оценка')],
        ]}
      />
    </div>
  );
}
