import { useState } from 'react';
import { ArrowLeftRight, CalendarCheck, Eye, Lightbulb, RotateCcw, RotateCw, Trophy } from 'lucide-react';
import type { GrammarWord } from '../../data/grammarWords';
import { blurActive, useHotkeys } from '../../hooks/useHotkeys';
import { isGrammarDue, type GrammarProgress } from '../../hooks/useGrammarProgress';
import { useSpeech } from '../../hooks/useSpeech';
import type { ReviewGrade } from '../../types';
import { shuffle } from '../../utils/learningHelpers';
import { HotkeyHint, Modal, ProgressBar, SpeakButton, Stars } from '../ui';
import { highlight } from './GrammarTab';

import { t } from '../../i18n';
type Direction = 'en-ru' | 'ru-en';

const GRADE_BY_KEY: Readonly<Record<string, ReviewGrade>> = { '1': 'again', '2': 'hard', '3': 'easy' };

interface GrammarFlashcardsProps {
  title: string;
  words: readonly GrammarWord[];
  progress: GrammarProgress;
  onGrade: (id: string, grade: ReviewGrade) => void;
  onClose: () => void;
}

/**
 * Умные карточки только для грамматических слов.
 * В сессию попадают новые слова и те, у которых подошёл срок повторения;
 * уровень (0–5) и дата следующего повтора хранятся отдельно от словаря.
 */
export function GrammarFlashcards({ title, words, progress, onGrade, onClose }: GrammarFlashcardsProps) {
  const { speak } = useSpeech();
  const [direction, setDirection] = useState<Direction>('en-ru');
  const [deck, setDeck] = useState<readonly GrammarWord[]>(() => words.filter((w) => isGrammarDue(progress, w.id)));
  const [queue, setQueue] = useState<GrammarWord[]>(() => shuffle(deck));
  const [flipped, setFlipped] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  /** Слова, на которых хоть раз нажали «Не помню». */
  const [missed, setMissed] = useState<GrammarWord[]>([]);

  const current = queue[0];
  const nothingDue = deck.length === 0;

  const start = (items: readonly GrammarWord[]): void => {
    setDeck(items);
    setQueue(shuffle(items));
    setDoneCount(0);
    setMissed([]);
    setFlipped(false);
    setHintShown(false);
  };

  const grade = (g: ReviewGrade): void => {
    if (!current || !flipped) return;
    blurActive();
    onGrade(current.id, g);
    setFlipped(false);
    setHintShown(false);
    if (g === 'again') {
      // «Не помню» — карточка вернётся в конце этой же сессии
      setMissed((m) => (m.some((w) => w.id === current.id) ? m : [...m, current]));
      setQueue((q) => (q.length > 1 ? [...q.slice(1), current] : q));
      return;
    }
    setQueue((q) => q.slice(1));
    setDoneCount((d) => d + 1);
  };

  useHotkeys((e) => {
    if (!current) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      setFlipped((f) => !f);
    } else if (e.key === ' ') {
      e.preventDefault();
      speak(current.word);
    } else if (flipped && GRADE_BY_KEY[e.key]) {
      e.preventDefault();
      grade(GRADE_BY_KEY[e.key]);
    }
  });

  const footer = !current ? (
    <>
      <button type="button" className="btn-secondary" onClick={onClose}>{t('Закрыть')}</button>
      {missed.length > 0 && (
        <button type="button" className="btn-secondary" onClick={() => start(missed)}>
          <RotateCcw className="h-4 w-4" />{' '}{t('Повторить трудные (')}{missed.length})
        </button>
      )}
      <button type="button" className="btn-primary" onClick={() => start(words)}>
        <RotateCcw className="h-4 w-4" />{' '}{t('Повторить все (')}{words.length})
      </button>
    </>
  ) : null;

  const face =
    'card col-start-1 row-start-1 flex min-h-[280px] flex-col items-center justify-center gap-3 p-5 text-center [backface-visibility:hidden] [-webkit-backface-visibility:hidden] sm:p-8';

  return (
    <Modal open title={t('Умные карточки · {0}', [title])} onClose={onClose} footer={footer}>
      {!current ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          {nothingDue ? (
            <>
              <CalendarCheck className="h-12 w-12 text-emerald-500" />
              <div className="text-xl font-bold">{t('На сегодня всё повторено')}</div>
              <p className="text-sm text-slate-600 dark:text-slate-400">{t('Новых слов и слов к повторению здесь нет. Можно пройти все карточки ещё раз — прогресс тоже учтётся.')}</p>
            </>
          ) : (
            <>
              <Trophy className={`h-12 w-12 ${missed.length === 0 ? 'text-amber-500' : 'text-indigo-500'}`} />
              <div className="text-2xl font-bold">{t('Пройдено карточек:')}{' '}{deck.length}</div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {missed.length === 0
                  ? t('Все слова вспомнили с первого раза!')
                  : t('С первого раза вспомнили {0} из {1}.', [deck.length - missed.length, deck.length])}
              </p>
              {missed.length > 0 && (
                <ul className="w-full max-w-md divide-y divide-slate-200 rounded-xl border border-slate-200 text-left text-sm dark:divide-slate-800 dark:border-slate-800">
                  {missed.map((w) => (
                    <li key={w.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="font-semibold">{w.word}</span>
                      <span className="text-right text-slate-600 dark:text-slate-400">{w.translation}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <span className="tabular-nums">{t('Освоено:')}{' '}{doneCount}/{deck.length}
            </span>
            <ProgressBar value={doneCount} max={deck.length} tone="emerald" className="min-w-[120px] flex-1" />
            <span className="tabular-nums">{t('В очереди:')}{' '}{queue.length}</span>
            <button
              type="button"
              className="btn-ghost px-2 py-1 text-xs"
              onClick={() => {
                blurActive();
                setDirection((d) => (d === 'en-ru' ? 'ru-en' : 'en-ru'));
                setFlipped(false);
                setHintShown(false);
              }}
              title={t('Сменить направление')}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" /> {direction === 'en-ru' ? 'EN → RU' : 'RU → EN'}
            </button>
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
                  <span className="chip bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {t(current.subCategory)} · {current.level}
                  </span>
                  <Stars level={progress[current.id]?.level ?? 0} />
                </div>
                {direction === 'en-ru' ? (
                  <>
                    <div className="flex items-center gap-2">
                      <h2 className="text-4xl font-bold tracking-tight">{current.word}</h2>
                      <SpeakButton text={current.word} size="lg" />
                      <SpeakButton text={current.word} size="lg" slow />
                    </div>
                    <div className="-mt-1 font-mono text-slate-500 dark:text-slate-400">{current.transcription}</div>
                  </>
                ) : (
                  <h2 className="text-3xl font-bold tracking-tight text-indigo-700 dark:text-indigo-300">{current.translation}</h2>
                )}
                {hintShown ? (
                  <p className="flex max-w-md animate-pop gap-2 rounded-xl bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
                    {direction === 'en-ru' ? current.exampleEn : current.exampleRu}
                  </p>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost text-amber-600 dark:text-amber-400"
                    onClick={(e) => {
                      e.stopPropagation();
                      blurActive();
                      setHintShown(true);
                    }}
                  >
                    <Lightbulb className="h-4 w-4" />{' '}{t('Подсказка: пример')}</button>
                )}
                <p className="text-xs text-slate-400">
                  {direction === 'en-ru' ? t('Вспомните перевод') : t('Вспомните английское слово')}{' '}{t('и переверните карточку')}</p>
              </div>

              {/* Оборотная сторона */}
              <div className={`${face} [transform:rotateY(180deg)]`} aria-hidden={!flipped}>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold">{current.word}</span>
                  <SpeakButton text={current.word} size="sm" />
                  <span className="font-mono text-sm text-slate-500 dark:text-slate-400">{current.transcription}</span>
                </div>
                <h2 className="text-2xl font-bold text-indigo-700 dark:text-indigo-300">{current.translation}</h2>
                <div className="w-full max-w-lg space-y-2 text-left text-sm">
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
                    {current.grammarNote}
                  </p>
                  <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                    <div className="flex items-start gap-2">
                      <p className="flex-1">{highlight(current.exampleEn, current.word)}</p>
                      <SpeakButton text={current.exampleEn} size="sm" className="-my-1" />
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-400">{current.exampleRu}</p>
                  </div>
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
              <Eye className="h-5 w-5" />{' '}{t('Перевернуть')}</button>
          )}

          {flipped && (
            <div className="flex justify-center">
              <button type="button" className="btn-ghost text-xs" onClick={() => setFlipped(false)}>
                <RotateCw className="h-3.5 w-3.5" />{' '}{t('Перевернуть обратно')}</button>
            </div>
          )}
          <HotkeyHint
            items={[
              ['Enter', t('перевернуть')],
              ['Space', t('озвучить')],
              ['1/2/3', t('оценка')],
            ]}
          />
        </div>
      )}
    </Modal>
  );
}
