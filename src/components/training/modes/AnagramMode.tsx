import { useMemo, useState } from 'react';
import { ArrowRight, Delete, Eye, Lightbulb, RotateCcw, Shuffle } from 'lucide-react';
import { blurActive, useHotkeys } from '../../../hooks/useHotkeys';
import { useSpeech } from '../../../hooks/useSpeech';
import { scrambleLetters, shuffle } from '../../../utils/learningHelpers';
import { FeedbackBox, HotkeyHint, ProgressBar, SpeakButton } from '../../ui';
import type { ModeProps } from '../modeTypes';

import { t } from '../../../i18n';
interface Tile {
  id: number;
  char: string;
}

type Outcome = 'correct' | 'wrong' | null;

const makeTiles = (word: string): Tile[] => scrambleLetters(word).map((char, id) => ({ id, char }));

/** Режим 4. Сборщик из букв (анаграмма). */
export function AnagramMode({ words, onAnswer, onFinish }: ModeProps) {
  const [index, setIndex] = useState(0);
  const [tiles, setTiles] = useState<Tile[]>(() => (words[0] ? makeTiles(words[0].english) : []));
  const [picked, setPicked] = useState<number[]>([]);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [assocShown, setAssocShown] = useState(false);
  const { speak } = useSpeech();

  const word = words[index];
  const target = useMemo(() => (word ? word.english.replace(/\s+/g, '').toLowerCase() : ''), [word]);
  const built = picked.map((id) => tiles.find((t) => t.id === id)?.char ?? '').join('');
  const wordCount = word ? word.english.trim().split(/\s+/).length : 0;

  const evaluate = (value: string): void => {
    if (!word || outcome) return;
    const correct = value === target;
    setOutcome(correct ? 'correct' : 'wrong');
    onAnswer({ wordId: word.id, correct, direction: 'other', points: correct ? 10 : 0 });
    speak(word.english);
  };

  const pick = (id: number): void => {
    if (outcome || picked.includes(id)) return;
    const next = [...picked, id];
    setPicked(next);
    if (next.length === target.length) {
      evaluate(next.map((pid) => tiles.find((t) => t.id === pid)?.char ?? '').join(''));
    }
  };

  const undo = (): void => {
    if (!outcome) setPicked((p) => p.slice(0, -1));
  };

  const giveUp = (): void => {
    if (!word || outcome) return;
    // при outcome = 'wrong' слоты сами показывают правильное слово
    setOutcome('wrong');
    onAnswer({ wordId: word.id, correct: false, direction: 'other', points: 0 });
    speak(word.english);
  };

  const next = (): void => {
    if (index + 1 >= words.length) {
      onFinish();
      return;
    }
    const nextWord = words[index + 1];
    setIndex((i) => i + 1);
    setTiles(makeTiles(nextWord.english));
    setPicked([]);
    setOutcome(null);
    setAssocShown(false);
  };

  useHotkeys((e) => {
    if (!word) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (outcome) next();
      else if (picked.length === target.length) evaluate(built);
      return;
    }
    if (outcome) {
      if (e.key === ' ') {
        e.preventDefault();
        speak(word.english);
      }
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.key === 'Escape') {
      setPicked([]);
      return;
    }
    if (e.key.length === 1) {
      const key = e.key.toLowerCase();
      const tile = tiles.find((t) => t.char === key && !picked.includes(t.id));
      if (tile) {
        e.preventDefault();
        pick(tile.id);
      }
    }
  });

  if (!word) return null;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-sm text-slate-500">
        <span>{t('Соберите английское слово')}</span>
        <span>
          {index + 1} / {words.length}
        </span>
      </div>
      <ProgressBar value={index} max={words.length} />

      <div className="card space-y-7 p-6 sm:p-10">
        <div className="space-y-2 text-center">
          <h2 className="text-3xl font-bold text-indigo-700 dark:text-indigo-300">{word.translations.join(', ')}</h2>
          <p className="text-xs text-slate-400">
            {target.length}{' '}{t('букв')}{wordCount > 1 ? t(' · {0} слова (без пробелов)', [wordCount]) : ''}
          </p>
          {assocShown ? (
            <p className="mx-auto flex max-w-md animate-pop gap-2 rounded-xl bg-amber-50 px-3 py-2 text-left text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" /> {word.association || t('Нет ассоциации')}
            </p>
          ) : (
            !outcome && (
              <button type="button" className="btn-ghost text-xs text-amber-600" onClick={() => setAssocShown(true)}>
                <Lightbulb className="h-3.5 w-3.5" />{' '}{t('Ассоциация')}</button>
            )
          )}
        </div>

        {/* Слоты ответа */}
        <div className="flex flex-wrap justify-center gap-1.5">
          {[...target].map((char, i) => {
            const pickedId = picked[i];
            const pickedChar = pickedId !== undefined ? (tiles.find((t) => t.id === pickedId)?.char ?? '') : '';
            const shown = outcome === 'wrong' ? char : pickedChar;
            const tone =
              outcome === 'correct'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                : outcome === 'wrong'
                  ? pickedChar === char
                    ? 'border-slate-300 dark:border-slate-600'
                    : 'border-coral-500 bg-coral-50 text-coral-700 dark:bg-coral-500/10 dark:text-coral-300'
                  : shown
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200'
                    : 'border-dashed border-slate-300 dark:border-slate-600';
            return (
              <button
                key={i}
                type="button"
                disabled={outcome !== null || !pickedChar}
                onClick={() => {
                  blurActive();
                  setPicked((p) => p.filter((_, idx) => idx !== i));
                }}
                className={`flex h-11 w-9 items-center justify-center rounded-lg border-2 text-xl font-bold uppercase transition sm:h-12 sm:w-10 ${tone}`}
              >
                {shown}
              </button>
            );
          })}
        </div>

        {/* Буквы */}
        {!outcome && (
          <div className="flex flex-wrap justify-center gap-2">
            {tiles.map((tile) => {
              const used = picked.includes(tile.id);
              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={used}
                  onClick={() => {
                    blurActive();
                    pick(tile.id);
                  }}
                  className={`flex h-12 w-12 items-center justify-center rounded-xl text-xl font-bold uppercase shadow-sm transition ${
                    used
                      ? 'scale-90 bg-slate-100 text-slate-300 dark:bg-slate-800 dark:text-slate-600'
                      : 'bg-white ring-1 ring-slate-200 hover:-translate-y-0.5 hover:ring-indigo-400 dark:bg-slate-800 dark:ring-slate-700'
                  }`}
                >
                  {tile.char}
                </button>
              );
            })}
          </div>
        )}

        {!outcome ? (
          <div className="flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-secondary" onClick={undo} disabled={!picked.length}>
              <Delete className="h-4 w-4" />{' '}{t('Стереть')}</button>
            <button type="button" className="btn-secondary" onClick={() => setPicked([])} disabled={!picked.length}>
              <RotateCcw className="h-4 w-4" />{' '}{t('Сброс')}</button>
            <button type="button" className="btn-secondary" onClick={() => setTiles((t) => shuffle(t))}>
              <Shuffle className="h-4 w-4" />{' '}{t('Перемешать')}</button>
            <button type="button" className="btn-ghost text-coral-600" onClick={giveUp}>
              <Eye className="h-4 w-4" />{' '}{t('Сдаюсь')}</button>
          </div>
        ) : (
          <div className="space-y-3">
            <FeedbackBox tone={outcome === 'correct' ? 'success' : 'error'} title={outcome === 'correct' ? t('Отлично, собрано верно!') : t('Не совсем')}>
              <span className="inline-flex items-center gap-1">{t('Ответ:')}{' '}<b>{word.english}</b>
                <SpeakButton text={word.english} size="sm" />
              </span>
            </FeedbackBox>
            <button type="button" className="btn-primary w-full" onClick={next}>{t('Далее')}{' '}<ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      <HotkeyHint
        items={[
          ['A–Z', t('выбрать букву')],
          ['Backspace', t('стереть')],
          ['Enter', t('проверить / далее')],
        ]}
      />
    </div>
  );
}
