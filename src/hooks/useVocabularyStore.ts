import { useCallback, useMemo } from 'react';
import { createInitialWords } from '../data/initialWords';
import type { AnswerEvent, RecordKind, UserStats, WordDraft, WordItem } from '../types';
import { applyDraft, calculateNextReview, createWordFromDraft, normalizeAnswer } from '../utils/learningHelpers';
import {
  applyAnswerToStats,
  createEmptyStats,
  getDisplayStreak,
  getTodayReviewed,
  toDateKey,
} from '../utils/statsHelpers';
import { parsePositiveInt, parseStats, parseWordList } from '../utils/validators';
import { profileKey, type ProfileId } from '../profiles';
import { useLocalStorage } from './useLocalStorage';

const keysFor = (profile: ProfileId) => ({
  words: profileKey(profile, 'words.v1'),
  stats: profileKey(profile, 'stats.v1'),
  goal: profileKey(profile, 'dailyGoal.v1'),
});

export interface BulkAddResult {
  added: number;
  skipped: number;
}

/** Единое хранилище приложения: словарь, статистика, дневная цель (всё в localStorage). */
export function useVocabularyStore(profile: ProfileId) {
  const KEYS = keysFor(profile);
  const [words, setWords] = useLocalStorage<WordItem[]>(KEYS.words, () => createInitialWords(), parseWordList);
  const [stats, setStats] = useLocalStorage<UserStats>(KEYS.stats, createEmptyStats, parseStats);
  const [dailyGoal, setDailyGoal] = useLocalStorage<number>(KEYS.goal, 20, parsePositiveInt);

  const addWord = useCallback(
    (draft: WordDraft): WordItem => {
      const word = createWordFromDraft(draft);
      setWords((prev) => [word, ...prev]);
      return word;
    },
    [setWords],
  );

  const addWords = useCallback(
    (drafts: WordDraft[]): BulkAddResult => {
      const existing = new Set(words.map((w) => normalizeAnswer(w.english)));
      const now = Date.now();
      const fresh: WordItem[] = [];
      for (const draft of drafts) {
        const key = normalizeAnswer(draft.english);
        if (!key || existing.has(key)) continue;
        existing.add(key);
        fresh.push(createWordFromDraft(draft, now + fresh.length));
      }
      if (fresh.length) setWords((prev) => [...fresh.reverse(), ...prev]);
      return { added: fresh.length, skipped: drafts.length - fresh.length };
    },
    [words, setWords],
  );

  const updateWord = useCallback(
    (id: string, patch: Partial<Omit<WordItem, 'id'>>) => {
      setWords((prev) => prev.map((w) => (w.id === id ? { ...w, ...patch } : w)));
    },
    [setWords],
  );

  const editWord = useCallback(
    (id: string, draft: WordDraft) => {
      setWords((prev) => prev.map((w) => (w.id === id ? applyDraft(w, draft) : w)));
    },
    [setWords],
  );

  const deleteWord = useCallback(
    (id: string) => setWords((prev) => prev.filter((w) => w.id !== id)),
    [setWords],
  );

  const replaceWords = useCallback((next: WordItem[]) => setWords(next), [setWords]);

  const mergeWords = useCallback(
    (incoming: WordItem[]): number => {
      const byId = new Set(words.map((w) => w.id));
      const byEnglish = new Set(words.map((w) => normalizeAnswer(w.english)));
      const fresh = incoming.filter((w) => !byId.has(w.id) && !byEnglish.has(normalizeAnswer(w.english)));
      if (fresh.length) setWords((prev) => [...fresh, ...prev]);
      return fresh.length;
    },
    [words, setWords],
  );

  /** Главная точка записи прогресса: SRS-уровень слова + статистика + дневной лог. */
  const recordAnswer = useCallback(
    (event: AnswerEvent) => {
      const now = Date.now();
      const grade = event.grade ?? (event.correct ? 'hard' : 'again');
      const todayKey = toDateKey(new Date(now));
      setWords((prev) =>
        prev.map((w) => {
          if (w.id !== event.wordId) return w;
          // Повышать уровень можно не чаще раза в день: иначе в блице/выживании,
          // где слова повторяются, слово «выучивается» за минуту. Ошибка понижает всегда.
          const promotedToday =
            w.lastReviewed !== null && toDateKey(new Date(w.lastReviewed)) === todayKey && w.nextReview > now;
          const srs = grade !== 'again' && promotedToday ? {} : calculateNextReview(w, grade, now);
          return {
            ...w,
            ...srs,
            correctCount: w.correctCount + (event.correct ? 1 : 0),
            wrongCount: w.wrongCount + (event.correct ? 0 : 1),
          };
        }),
      );
      setStats((prev) => applyAnswerToStats(prev, event, new Date(now)));
    },
    [setWords, setStats],
  );

  const updateRecord = useCallback(
    (kind: RecordKind, value: number) => {
      setStats((prev) => {
        const key = kind === 'blitz' ? 'blitzRecord' : 'survivalRecord';
        return value > prev[key] ? { ...prev, [key]: value } : prev;
      });
    },
    [setStats],
  );

  const replaceStats = useCallback((next: UserStats) => setStats(next), [setStats]);
  const resetStats = useCallback(() => setStats(createEmptyStats()), [setStats]);

  const learnedCount = useMemo(() => words.filter((w) => w.level === 5).length, [words]);
  const streak = getDisplayStreak(stats);
  const todayReviewed = getTodayReviewed(stats);

  return {
    profile,
    words,
    stats,
    dailyGoal,
    setDailyGoal,
    learnedCount,
    streak,
    todayReviewed,
    addWord,
    addWords,
    updateWord,
    editWord,
    deleteWord,
    replaceWords,
    mergeWords,
    recordAnswer,
    updateRecord,
    replaceStats,
    resetStats,
  };
}

export type VocabularyStore = ReturnType<typeof useVocabularyStore>;
