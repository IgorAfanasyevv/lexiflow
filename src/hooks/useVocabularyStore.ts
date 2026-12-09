import { useCallback, useEffect, useMemo } from 'react';
import { createInitialWords } from '../data/initialWords';
import type { AnswerEvent, Lesson, RecordKind, UserStats, WordDraft, WordItem } from '../types';
import {
  applyDraft,
  calculateNextReview,
  createWordFromDraft,
  dedupeWords,
  generateId,
  sortLessons,
  wordKey,
} from '../utils/learningHelpers';
import {
  applyAnswerToStats,
  createEmptyStats,
  getDisplayStreak,
  getTodayReviewed,
  toDateKey,
} from '../utils/statsHelpers';
import { parseLessonList, parsePositiveInt, parseStats, parseWordList } from '../utils/validators';
import { profileKey, type ProfileId } from '../profiles';
import { useLocalStorage } from './useLocalStorage';

const keysFor = (profile: ProfileId) => ({
  words: profileKey(profile, 'words.v1'),
  stats: profileKey(profile, 'stats.v1'),
  goal: profileKey(profile, 'dailyGoal.v1'),
  lessons: profileKey(profile, 'lessons.v1'),
});

/**
 * Добавляет новые слова в начало списка, повторно сверяясь с актуальным состоянием:
 * так двойной клик или два быстрых импорта подряд не создают дубликатов.
 */
function prependFresh(prev: WordItem[], fresh: WordItem[]): WordItem[] {
  const keys = new Set(prev.map((w) => wordKey(w.english)));
  const add = fresh.filter((w) => !keys.has(wordKey(w.english)));
  return add.length ? [...add, ...prev] : prev;
}

/** Отмечает уже существующие слова (по ключам) как относящиеся к уроку. */
function linkToLesson(prev: WordItem[], keys: ReadonlySet<string>, lessonId: string): WordItem[] {
  if (!keys.size) return prev;
  let changed = false;
  const next = prev.map((w) => {
    if (w.lessonIds.includes(lessonId) || !keys.has(wordKey(w.english))) return w;
    changed = true;
    return { ...w, lessonIds: [...w.lessonIds, lessonId] };
  });
  return changed ? next : prev;
}

/** Результат добавления одного слова. */
export type AddWordResult = 'added' | 'linked' | 'duplicate';

export interface BulkAddResult {
  added: number;
  /** Слова, которые уже были в словаре и теперь отмечены в уроке. */
  linked: number;
  skipped: number;
}

/** Единое хранилище приложения: словарь, уроки, статистика, дневная цель (всё в localStorage). */
export function useVocabularyStore(profile: ProfileId) {
  const KEYS = keysFor(profile);
  const [words, setWords] = useLocalStorage<WordItem[]>(KEYS.words, () => createInitialWords(), parseWordList);
  const [stats, setStats] = useLocalStorage<UserStats>(KEYS.stats, createEmptyStats, parseStats);
  const [dailyGoal, setDailyGoal] = useLocalStorage<number>(KEYS.goal, 20, parsePositiveInt);
  const [lessonList, setLessons] = useLocalStorage<Lesson[]>(KEYS.lessons, [], parseLessonList);
  const lessons = useMemo(() => sortLessons(lessonList), [lessonList]);

  // Восстановление уроков, на которые ссылаются слова, но которых нет в списке
  // (их стирала ошибка в проверке даты): дата — день, когда в урок добавили первое слово.
  useEffect(() => {
    const known = new Set(lessonList.map((l) => l.id));
    const firstAdded = new Map<string, number>();
    for (const w of words) {
      for (const id of w.lessonIds) {
        if (!known.has(id)) firstAdded.set(id, Math.min(firstAdded.get(id) ?? Infinity, w.createdAt));
      }
    }
    if (!firstAdded.size) return;
    setLessons((prev) => {
      const ids = new Set(prev.map((l) => l.id));
      const restored = [...firstAdded]
        .filter(([id]) => !ids.has(id))
        .map(([id, createdAt]): Lesson => ({ id, date: toDateKey(new Date(createdAt)), title: '', createdAt }));
      return restored.length ? [...prev, ...restored] : prev;
    });
  }, [words, lessonList, setLessons]);

  /**
   * Добавляет слова. Если указан урок, новые слова попадают в него, а те, что уже есть
   * в словаре, не дублируются, а просто отмечаются в этом уроке.
   */
  const addWords = useCallback(
    (drafts: WordDraft[], lessonId?: string): BulkAddResult => {
      const known = new Map(words.map((w) => [wordKey(w.english), w]));
      const seen = new Set<string>();
      const now = Date.now();
      const fresh: WordItem[] = [];
      const toLink = new Set<string>();
      for (const draft of drafts) {
        const key = wordKey(draft.english);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const existing = known.get(key);
        if (existing) {
          if (lessonId && !existing.lessonIds.includes(lessonId)) toLink.add(key);
          continue;
        }
        const word = createWordFromDraft(draft, now + fresh.length);
        fresh.push(lessonId ? { ...word, lessonIds: [lessonId] } : word);
      }
      if (fresh.length || toLink.size) {
        setWords((prev) => {
          const linked = lessonId ? linkToLesson(prev, toLink, lessonId) : prev;
          return fresh.length ? prependFresh(linked, [...fresh].reverse()) : linked;
        });
      }
      return { added: fresh.length, linked: toLink.size, skipped: drafts.length - fresh.length - toLink.size };
    },
    [words, setWords],
  );

  const addWord = useCallback(
    (draft: WordDraft, lessonId?: string): AddWordResult => {
      const { added, linked } = addWords([draft], lessonId);
      return added ? 'added' : linked ? 'linked' : 'duplicate';
    },
    [addWords],
  );

  // ---- Уроки ----
  const createLesson = useCallback(
    (date: string, title = ''): Lesson => {
      const lesson: Lesson = { id: generateId(), date, title: title.trim(), createdAt: Date.now() };
      setLessons((prev) => [...prev, lesson]);
      return lesson;
    },
    [setLessons],
  );

  const updateLesson = useCallback(
    (id: string, patch: Partial<Pick<Lesson, 'date' | 'title'>>) => {
      setLessons((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch, title: (patch.title ?? l.title).trim() } : l)));
    },
    [setLessons],
  );

  /** Удаляет урок; сами слова остаются в словаре. */
  const deleteLesson = useCallback(
    (id: string) => {
      setLessons((prev) => prev.filter((l) => l.id !== id));
      setWords((prev) =>
        prev.map((w) => (w.lessonIds.includes(id) ? { ...w, lessonIds: w.lessonIds.filter((x) => x !== id) } : w)),
      );
    },
    [setLessons, setWords],
  );

  /** Включает или убирает слово из урока. */
  const toggleWordLesson = useCallback(
    (wordId: string, lessonId: string) => {
      setWords((prev) =>
        prev.map((w) => {
          if (w.id !== wordId) return w;
          const has = w.lessonIds.includes(lessonId);
          return { ...w, lessonIds: has ? w.lessonIds.filter((x) => x !== lessonId) : [...w.lessonIds, lessonId] };
        }),
      );
    },
    [setWords],
  );

  /** Объединяет уроки из бэкапа с текущими (по id). */
  const mergeLessons = useCallback(
    (incoming: Lesson[]) => {
      if (!incoming.length) return;
      setLessons((prev) => {
        const ids = new Set(prev.map((l) => l.id));
        const fresh = incoming.filter((l) => !ids.has(l.id));
        return fresh.length ? [...prev, ...fresh] : prev;
      });
    },
    [setLessons],
  );

  const replaceLessons = useCallback((next: Lesson[]) => setLessons(next), [setLessons]);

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

  const replaceWords = useCallback((next: WordItem[]) => setWords(dedupeWords(next)), [setWords]);

  const mergeWords = useCallback(
    (incoming: WordItem[]): number => {
      const byId = new Set(words.map((w) => w.id));
      const byEnglish = new Set(words.map((w) => wordKey(w.english)));
      const fresh = dedupeWords(incoming.filter((w) => !byId.has(w.id) && !byEnglish.has(wordKey(w.english))));
      if (fresh.length) setWords((prev) => prependFresh(prev, fresh));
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
    lessons,
    createLesson,
    updateLesson,
    deleteLesson,
    toggleWordLesson,
    mergeLessons,
    replaceLessons,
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
