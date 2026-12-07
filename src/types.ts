/* =========================================================================
 * Доменные типы приложения LexiFlow
 * ========================================================================= */

/** Уровень интервального повторения: 0 — новое слово, 5 — выучено. */
export type SRSLevel = 0 | 1 | 2 | 3 | 4 | 5;

/** Доступные теги / категории слов. */
export const WORD_TAGS = ['B1-B2', 'C1-C2', 'Linking Words', 'Трудные'] as const;
export type WordTag = (typeof WORD_TAGS)[number];

/** Статус слова, вычисляется из прогресса. */
export type WordStatus = 'new' | 'learning' | 'learned' | 'hard';

export interface WordItem {
  id: string;
  /** Английское слово или фраза. */
  english: string;
  /** Транскрипция IPA, например /ˈwɔːtər/ (может быть пустой). */
  transcription: string;
  /** Один или несколько переводов на русский. */
  translations: string[];
  /** Ассоциация-зацепка на русском. */
  association: string;
  /** Пример предложения на английском. */
  example: string;
  /** Антоним или родственное слово (может быть пустым). */
  related: string;
  tag: WordTag;
  level: SRSLevel;
  /** Timestamp (ms), когда слово снова нужно повторить. */
  nextReview: number;
  lastReviewed: number | null;
  correctCount: number;
  wrongCount: number;
  createdAt: number;
  /** Уроки (id из списка уроков), к которым относится слово. */
  lessonIds: string[];
}

/** Урок: группа слов с датой, например «Урок 07.12.26». */
export interface Lesson {
  id: string;
  /** Локальная дата урока YYYY-MM-DD. */
  date: string;
  /** Необязательное название, например «Present Perfect». */
  title: string;
  createdAt: number;
}

/** Черновик слова из формы (переводы — строкой через запятую). */
export interface WordDraft {
  english: string;
  transcription: string;
  translations: string;
  association: string;
  example: string;
  related: string;
  tag: WordTag;
}

/** 7 режимов тренировки. */
export type TrainingMode =
  | 'flashcards'
  | 'writing'
  | 'gapfill'
  | 'anagram'
  | 'blitz'
  | 'survival'
  | 'fog'
  | 'listening'
  | 'pronunciation';

/** Фильтр слов перед стартом тренировки. */
export type WordFilter =
  | { kind: 'all' }
  | { kind: 'srs' }
  | { kind: 'hard' }
  | { kind: 'tag'; tag: WordTag }
  | { kind: 'lesson'; lessonId: string }
  | { kind: 'custom'; ids: string[]; label: string };

/** Оценка в SRS-карточках: «Не помню», «Трудно», «Легко». */
export type ReviewGrade = 'again' | 'hard' | 'easy';

/** Направление ответа — для раздельной статистики точности. */
export type AnswerDirection = 'en-ru' | 'ru-en' | 'other';

/** Событие ответа, которое режимы передают в хранилище. */
export interface AnswerEvent {
  wordId: string;
  correct: boolean;
  direction: AnswerDirection;
  /** Явная SRS-оценка (карточки). Если не задана: верно → +1 шаг, ошибка → −1. */
  grade?: ReviewGrade;
  /** Очки за ответ (для блица, тумана и т.п.). */
  points?: number;
}

export interface DailyLog {
  /** Локальная дата в формате YYYY-MM-DD. */
  date: string;
  reviewed: number;
  correct: number;
  wrong: number;
}

export interface UserStats {
  totalAnswers: number;
  correctAnswers: number;
  enRuTotal: number;
  enRuCorrect: number;
  ruEnTotal: number;
  ruEnCorrect: number;
  survivalRecord: number;
  blitzRecord: number;
  streak: number;
  lastActiveDate: string | null;
  logs: DailyLog[];
}

export type RecordKind = 'blitz' | 'survival';

export type Theme = 'light' | 'dark';

export type TabId = 'dictionary' | 'grammar' | 'training' | 'writing' | 'progress';

/** Конфигурация запущенной сессии тренировки. */
export interface SessionConfig {
  id: number;
  mode: TrainingMode;
  words: WordItem[];
  title: string;
  /** Ограничение по времени для всей сессии (микро-сессия). */
  timeLimitSec?: number;
}

export interface SessionResult {
  correct: number;
  wrong: number;
  score: number;
}

/** Формат файла резервной копии. */
export interface BackupFile {
  app: 'lexiflow';
  version: 1;
  exportedAt: string;
  words: WordItem[];
  stats: UserStats;
  dailyGoal: number;
  lessons?: Lesson[];
}
