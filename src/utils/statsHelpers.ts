import type { AnswerEvent, DailyLog, UserStats } from '../types';

const pad = (n: number): string => String(n).padStart(2, '0');

/** Локальная дата в формате YYYY-MM-DD. */
export function toDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function createEmptyStats(): UserStats {
  return {
    totalAnswers: 0,
    correctAnswers: 0,
    enRuTotal: 0,
    enRuCorrect: 0,
    ruEnTotal: 0,
    ruEnCorrect: 0,
    survivalRecord: 0,
    blitzRecord: 0,
    streak: 0,
    lastActiveDate: null,
    logs: [],
  };
}

const MAX_LOG_DAYS = 120;

/** Применяет ответ к статистике: итоги, направления, дневной лог, ударный режим. */
export function applyAnswerToStats(stats: UserStats, event: AnswerEvent, date: Date = new Date()): UserStats {
  const today = toDateKey(date);
  const yesterday = toDateKey(addDays(date, -1));
  const ok = event.correct ? 1 : 0;
  const bad = event.correct ? 0 : 1;

  let streak = stats.streak;
  if (stats.lastActiveDate !== today) {
    streak = stats.lastActiveDate === yesterday ? stats.streak + 1 : 1;
  }

  const existing = stats.logs.find((log) => log.date === today);
  const todayLog: DailyLog = existing
    ? { ...existing, reviewed: existing.reviewed + 1, correct: existing.correct + ok, wrong: existing.wrong + bad }
    : { date: today, reviewed: 1, correct: ok, wrong: bad };
  const logs = [...stats.logs.filter((log) => log.date !== today), todayLog]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_LOG_DAYS);

  return {
    ...stats,
    totalAnswers: stats.totalAnswers + 1,
    correctAnswers: stats.correctAnswers + ok,
    enRuTotal: stats.enRuTotal + (event.direction === 'en-ru' ? 1 : 0),
    enRuCorrect: stats.enRuCorrect + (event.direction === 'en-ru' ? ok : 0),
    ruEnTotal: stats.ruEnTotal + (event.direction === 'ru-en' ? 1 : 0),
    ruEnCorrect: stats.ruEnCorrect + (event.direction === 'ru-en' ? ok : 0),
    streak,
    lastActiveDate: today,
    logs,
  };
}

/** Серия актуальна, если последняя активность была сегодня или вчера. */
export function getDisplayStreak(stats: UserStats, date: Date = new Date()): number {
  const today = toDateKey(date);
  const yesterday = toDateKey(addDays(date, -1));
  return stats.lastActiveDate === today || stats.lastActiveDate === yesterday ? stats.streak : 0;
}

export function getTodayReviewed(stats: UserStats, date: Date = new Date()): number {
  const today = toDateKey(date);
  return stats.logs.find((log) => log.date === today)?.reviewed ?? 0;
}

/** Последние N дней (включая сегодня), пустые дни заполняются нулями. */
export function getLastNDays(stats: UserStats, days: number, date: Date = new Date()): DailyLog[] {
  const byDate = new Map(stats.logs.map((log) => [log.date, log]));
  return Array.from({ length: days }, (_, i) => {
    const key = toDateKey(addDays(date, i - (days - 1)));
    return byDate.get(key) ?? { date: key, reviewed: 0, correct: 0, wrong: 0 };
  });
}

export function percent(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}
