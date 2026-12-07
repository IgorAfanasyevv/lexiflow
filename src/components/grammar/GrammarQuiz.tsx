import { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, Trophy } from 'lucide-react';
import type { GrammarWord } from '../../data/grammarWords';
import { GAP, createGap, normalizeAnswer, shuffle } from '../../utils/learningHelpers';
import { FeedbackBox, Modal, OptionGrid, ProgressBar } from '../ui';

import { t } from '../../i18n';
const QUESTIONS = 10;

interface Question {
  item: GrammarWord;
  sentence: string;
  options: string[];
  correctIndex: number;
}

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function buildQuestions(words: readonly GrammarWord[]): Question[] {
  const out: Question[] = [];
  for (const item of shuffle(words)) {
    const gap = createGap(item.exampleEn, item.word);
    if (!gap) continue;
    const atStart = gap.sentence.startsWith(GAP);
    const raw = shuffle([item.word, ...item.distractors.slice(0, 3)]);
    const options = raw.map((o) => (atStart ? capitalize(o) : o));
    out.push({ item, sentence: gap.sentence, options, correctIndex: raw.indexOf(item.word) });
    if (out.length >= QUESTIONS) break;
  }
  return out;
}

const findInfo = (pool: readonly GrammarWord[], word: string): GrammarWord | undefined =>
  pool.find((w) => normalizeAnswer(w.word) === normalizeAnswer(word));

interface GrammarQuizProps {
  title: string;
  words: readonly GrammarWord[];
  /** Все слова грамматики — для объяснения, чем ошибочный вариант отличается. */
  pool: readonly GrammarWord[];
  onClose: () => void;
}

export function GrammarQuiz({ title, words, pool, onClose }: GrammarQuizProps) {
  const [round, setRound] = useState(0);
  const questions = useMemo(() => buildQuestions(words), [words, round]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);

  const done = index >= questions.length;
  const q = questions[index];

  const restart = (): void => {
    setRound((r) => r + 1);
    setIndex(0);
    setPicked(null);
    setScore(0);
  };
  const select = (i: number): void => {
    if (picked !== null || !q) return;
    setPicked(i);
    if (i === q.correctIndex) setScore((s) => s + 1);
  };
  const next = (): void => {
    setPicked(null);
    setIndex((n) => n + 1);
  };

  const pickedInfo = q && picked !== null && picked !== q.correctIndex ? findInfo(pool, q.options[picked]) : undefined;

  const footer = done ? (
    <>
      <button type="button" className="btn-secondary" onClick={onClose}>{t('Закрыть')}</button>
      <button type="button" className="btn-primary" onClick={restart}>
        <RotateCcw className="h-4 w-4" />{' '}{t('Ещё раз')}</button>
    </>
  ) : picked !== null ? (
    <button type="button" className="btn-primary" onClick={next} autoFocus>
      {index + 1 < questions.length ? t('Дальше') : t('Результат')} <ArrowRight className="h-4 w-4" />
    </button>
  ) : null;

  return (
    <Modal open title={t('Тренировка · {0}', [title])} onClose={onClose} footer={footer}>
      {done ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <Trophy className={`h-12 w-12 ${score === questions.length ? 'text-amber-500' : 'text-indigo-500'}`} />
          <div className="text-2xl font-bold">
            {score}{' '}{t('из')}{' '}{questions.length}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {score === questions.length
              ? t('Идеально — все слова на своих местах!')
              : score >= questions.length * 0.7
                ? t('Хороший результат. Ещё раунд — и будет идеально.')
                : t('Перечитайте подсказки на карточках и попробуйте ещё раз.')}
          </p>
        </div>
      ) : (
        q && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
              <span className="tabular-nums">
                {index + 1}/{questions.length}
              </span>
              <ProgressBar value={index} max={questions.length} className="flex-1" />
              <span className="tabular-nums">✓ {score}</span>
            </div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('Вставьте подходящее слово ·')}{' '}{q.item.subCategory}
            </p>
            <p className="text-lg font-medium leading-relaxed">{q.sentence}</p>
            <OptionGrid options={q.options} picked={picked} correctIndex={q.correctIndex} onSelect={select} />
            {picked !== null &&
              (picked === q.correctIndex ? (
                <FeedbackBox tone="success" title={t('Верно: {0} — {1}', [q.item.word, q.item.translation])}>
                  <p>{q.item.grammarNote}</p>
                  <p className="opacity-80">{q.item.exampleRu}</p>
                </FeedbackBox>
              ) : (
                <FeedbackBox tone="error" title={t('«{0}» здесь не подходит', [q.options[picked]])}>
                  {pickedInfo && (
                    <p>
                      <b>{pickedInfo.word}</b> — {pickedInfo.translation}: {pickedInfo.grammarNote}
                    </p>
                  )}
                  <p>{t('Нужно')}{' '}<b>{q.item.word}</b> — {q.item.translation}: {q.item.grammarNote}
                  </p>
                  <p className="opacity-80">{q.item.exampleRu}</p>
                </FeedbackBox>
              ))}
          </div>
        )
      )}
    </Modal>
  );
}
