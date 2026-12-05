import { useCallback } from 'react';
import type { ReviewGrade, SRSLevel } from '../types';
import { calculateNextReview, toSRSLevel } from '../utils/learningHelpers';
import { profileKey, type ProfileId } from '../profiles';
import { useLocalStorage } from './useLocalStorage';

/** SRS-прогресс одного грамматического слова. Хранится отдельно от словаря. */
export interface GrammarProgressEntry {
  level: SRSLevel;
  nextReview: number;
  lastReviewed: number | null;
}

export type GrammarProgress = Record<string, GrammarProgressEntry>;

function parseProgress(value: unknown): GrammarProgress | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const out: GrammarProgress = {};
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw !== 'object' || raw === null) continue;
    const e = raw as Record<string, unknown>;
    if (typeof e.nextReview !== 'number') continue;
    out[id] = {
      level: toSRSLevel(typeof e.level === 'number' ? e.level : 0),
      nextReview: e.nextReview,
      lastReviewed: typeof e.lastReviewed === 'number' ? e.lastReviewed : null,
    };
  }
  return out;
}

/** Слово пора повторить: ещё не изучалось или подошёл срок. */
export const isGrammarDue = (progress: GrammarProgress, id: string, now = Date.now()): boolean => {
  const entry = progress[id];
  return !entry || entry.nextReview <= now;
};

export function useGrammarProgress(profile: ProfileId) {
  const [progress, setProgress] = useLocalStorage<GrammarProgress>(
    profileKey(profile, 'grammar.srs.v1'),
    {},
    parseProgress,
  );

  const grade = useCallback(
    (id: string, g: ReviewGrade) => {
      setProgress((prev) => {
        const level = prev[id]?.level ?? 0;
        return { ...prev, [id]: calculateNextReview({ level }, g) };
      });
    },
    [setProgress],
  );

  return { progress, grade };
}
