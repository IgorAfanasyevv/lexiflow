import { WORD_TAGS, type BackupFile, type DailyLog, type Lesson, type UserStats, type WordItem, type WordTag } from '../types';
import { dedupeWords, generateId, splitTranslations, toSRSLevel } from './learningHelpers';
import { createEmptyStats } from './statsHelpers';

/* Безопасный разбор данных из localStorage и JSON-бэкапов (unknown → строгие типы). */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asString = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);

const asNumber = (value: unknown, fallback = 0): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

export function isWordTag(value: unknown): value is WordTag {
  return typeof value === 'string' && (WORD_TAGS as readonly string[]).includes(value);
}

export function normalizeWord(value: unknown): WordItem | null {
  if (!isRecord(value)) return null;
  const english = asString(value.english).trim();
  if (!english) return null;

  const rawTranslations = value.translations;
  const translations = Array.isArray(rawTranslations)
    ? rawTranslations.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : splitTranslations(asString(rawTranslations));

  const now = Date.now();
  const lastReviewed = value.lastReviewed;
  return {
    id: asString(value.id) || generateId(),
    english,
    transcription: asString(value.transcription),
    translations,
    association: asString(value.association),
    example: asString(value.example),
    related: asString(value.related),
    tag: isWordTag(value.tag) ? value.tag : 'B1-B2',
    level: toSRSLevel(asNumber(value.level)),
    nextReview: asNumber(value.nextReview, now),
    lastReviewed: typeof lastReviewed === 'number' ? lastReviewed : null,
    correctCount: Math.max(0, asNumber(value.correctCount)),
    wrongCount: Math.max(0, asNumber(value.wrongCount)),
    createdAt: asNumber(value.createdAt, now),
    lessonIds: Array.isArray(value.lessonIds)
      ? value.lessonIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [],
  };
}

function parseLesson(value: unknown): Lesson | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id);
  const date = asString(value.date);
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return { id, date, title: asString(value.title).trim(), createdAt: asNumber(value.createdAt, Date.now()) };
}

export function parseLessonList(value: unknown): Lesson[] | null {
  if (!Array.isArray(value)) return null;
  return value.map(parseLesson).filter((l): l is Lesson => l !== null);
}

export function parseWordList(value: unknown): WordItem[] | null {
  if (!Array.isArray(value)) return null;
  // Дубликаты, попавшие в словарь раньше, склеиваются при загрузке.
  return dedupeWords(value.map(normalizeWord).filter((w): w is WordItem => w !== null));
}

function parseLog(value: unknown): DailyLog | null {
  if (!isRecord(value)) return null;
  const date = asString(value.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return {
    date,
    reviewed: asNumber(value.reviewed),
    correct: asNumber(value.correct),
    wrong: asNumber(value.wrong),
  };
}

export function parseStats(value: unknown): UserStats | null {
  if (!isRecord(value)) return null;
  const base = createEmptyStats();
  const logs = Array.isArray(value.logs)
    ? value.logs.map(parseLog).filter((l): l is DailyLog => l !== null)
    : [];
  const lastActive = value.lastActiveDate;
  return {
    totalAnswers: asNumber(value.totalAnswers, base.totalAnswers),
    correctAnswers: asNumber(value.correctAnswers, base.correctAnswers),
    enRuTotal: asNumber(value.enRuTotal),
    enRuCorrect: asNumber(value.enRuCorrect),
    ruEnTotal: asNumber(value.ruEnTotal),
    ruEnCorrect: asNumber(value.ruEnCorrect),
    survivalRecord: asNumber(value.survivalRecord),
    blitzRecord: asNumber(value.blitzRecord),
    streak: asNumber(value.streak),
    lastActiveDate: typeof lastActive === 'string' ? lastActive : null,
    logs,
  };
}

export function parsePositiveInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

export interface ParsedBackup {
  words: WordItem[];
  stats: UserStats | null;
  dailyGoal: number | null;
  lessons: Lesson[];
}

/** Принимает как полный бэкап LexiFlow, так и просто массив слов. */
export function parseBackup(value: unknown): ParsedBackup | null {
  if (Array.isArray(value)) {
    const words = parseWordList(value);
    return words ? { words, stats: null, dailyGoal: null, lessons: [] } : null;
  }
  if (!isRecord(value)) return null;
  const words = parseWordList(value.words);
  if (!words) return null;
  return {
    words,
    stats: parseStats(value.stats),
    dailyGoal: parsePositiveInt(value.dailyGoal),
    lessons: parseLessonList(value.lessons) ?? [],
  };
}

export function createBackup(words: WordItem[], stats: UserStats, dailyGoal: number, lessons: Lesson[] = []): BackupFile {
  return {
    app: 'lexiflow',
    version: 1,
    exportedAt: new Date().toISOString(),
    words,
    stats,
    dailyGoal,
    lessons,
  };
}
