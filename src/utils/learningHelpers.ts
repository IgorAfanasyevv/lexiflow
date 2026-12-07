import type {
  Lesson,
  ReviewGrade,
  SRSLevel,
  TrainingMode,
  WordDraft,
  WordFilter,
  WordItem,
  WordStatus,
  WordTag,
} from '../types';
import { t } from '../i18n';

/* =========================================================================
 * 1. Интервальное повторение (SRS)
 * ========================================================================= */

export const DAY_MS = 24 * 60 * 60 * 1000;

/** Интервалы до следующего повторения в днях для каждого уровня. */
export const SRS_INTERVAL_DAYS: Readonly<Record<SRSLevel, number>> = {
  0: 0,
  1: 1,
  2: 3,
  3: 7,
  4: 14,
  5: 30,
};

/** «Не помню» — шаг назад, «Трудно» — +1 шаг, «Легко» — +2 шага. */
const GRADE_STEP: Readonly<Record<ReviewGrade, number>> = {
  again: -1,
  hard: 1,
  easy: 2,
};

export function toSRSLevel(value: number): SRSLevel {
  const n = Math.max(0, Math.min(5, Math.round(Number.isFinite(value) ? value : 0)));
  switch (n) {
    case 1:
      return 1;
    case 2:
      return 2;
    case 3:
      return 3;
    case 4:
      return 4;
    case 5:
      return 5;
    default:
      return 0;
  }
}

export interface SRSUpdate {
  level: SRSLevel;
  nextReview: number;
  lastReviewed: number;
}

/** Рассчитывает новый уровень и дату следующего повторения. */
export function calculateNextReview(
  word: Pick<WordItem, 'level'>,
  grade: ReviewGrade,
  now: number = Date.now(),
): SRSUpdate {
  const level = toSRSLevel(word.level + GRADE_STEP[grade]);
  const nextReview = grade === 'again' ? now : now + SRS_INTERVAL_DAYS[level] * DAY_MS;
  return { level, nextReview, lastReviewed: now };
}

export function isDue(word: Pick<WordItem, 'nextReview'>, now: number = Date.now()): boolean {
  return word.nextReview <= now;
}

export function isHardWord(word: WordItem): boolean {
  return (
    word.tag === 'Трудные' ||
    word.wrongCount >= 3 ||
    (word.wrongCount >= 2 && word.wrongCount > word.correctCount)
  );
}

export function getWordStatus(word: WordItem): WordStatus {
  if (word.level === 5) return 'learned';
  if (isHardWord(word)) return 'hard';
  if (word.level === 0 && word.correctCount + word.wrongCount === 0) return 'new';
  return 'learning';
}

/* =========================================================================
 * 2. Проверка ответов: расстояние Левенштейна
 * ========================================================================= */

/** Классическое расстояние Левенштейна (O(n·m), память O(m)). */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  let prev: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current: number[] = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(prev[j] + 1, current[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = current;
  }
  return prev[b.length];
}

export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[’`]/g, "'")
    .replace(/[.,!?;:"«»()[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ключ слова для поиска дубликатов: регистр, пунктуация и инфинитивное «to »
 * не важны — «To diminish», «diminish» и «diminish.» считаются одним словом.
 */
export function wordKey(english: string): string {
  const key = normalizeAnswer(english);
  const bare = key.replace(/^to /, '');
  return bare || key;
}

/**
 * Склеивает дубликаты в списке слов: остаётся слово с большим прогрессом,
 * переводы и пустые поля дополняются из его копий. Порядок — по первому вхождению.
 */
export function dedupeWords(words: readonly WordItem[]): WordItem[] {
  const byKey = new Map<string, WordItem>();
  const order: string[] = [];
  for (const w of words) {
    const key = wordKey(w.english) || w.id;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, w);
      order.push(key);
      continue;
    }
    const progress = (x: WordItem) => x.level * 1000 + x.correctCount + x.wrongCount;
    const [main, extra] = progress(w) > progress(prev) ? [w, prev] : [prev, w];
    byKey.set(key, {
      ...main,
      translations: Array.from(new Set([...main.translations, ...extra.translations])),
      transcription: main.transcription || extra.transcription,
      association: main.association || extra.association,
      example: main.example || extra.example,
      related: main.related || extra.related,
      createdAt: Math.min(main.createdAt, extra.createdAt),
      lessonIds: Array.from(new Set([...main.lessonIds, ...extra.lessonIds])),
    });
  }
  return order.map((k) => byKey.get(k)!);
}

/** Уроки: новые сверху (по дате, затем по времени создания). */
export function sortLessons(lessons: readonly Lesson[]): Lesson[] {
  return [...lessons].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

/** «2026-12-07» → «07.12.26». */
export function formatLessonDate(date: string): string {
  const [y, m, d] = date.split('-');
  return y && m && d ? `${d}.${m}.${y.slice(2)}` : date;
}

/** Подпись урока: «Урок 07.12.26» или «07.12.26 · Present Perfect». */
export function lessonLabel(lesson: Lesson): string {
  const date = formatLessonDate(lesson.date);
  return lesson.title ? `${date} · ${lesson.title}` : t('Урок {0}', [date]);
}

/** Варианты написания: «уменьшать(ся)» → «уменьшать», «уменьшаться». */
function expandVariants(value: string): string[] {
  const withoutParens = value.replace(/\(.*?\)/g, '');
  const merged = value.replace(/[()]/g, '');
  return Array.from(new Set([value, withoutParens, merged].map(normalizeAnswer))).filter(Boolean);
}

export type AnswerVerdict = 'exact' | 'typo' | 'wrong';

export interface AnswerCheck {
  verdict: AnswerVerdict;
  /** Наиболее близкий правильный вариант. */
  matched: string;
}

/**
 * Мягкая проверка: точное совпадение → exact,
 * расстояние Левенштейна ≤ maxTypos (для слов длиннее 3 букв) → typo.
 */
export function checkAnswer(input: string, accepted: readonly string[], maxTypos = 1): AnswerCheck {
  const normalizedInput = normalizeAnswer(input);
  const fallback = accepted[0] ?? '';
  if (!normalizedInput) return { verdict: 'wrong', matched: fallback };

  let best: { distance: number; value: string; length: number } | null = null;
  for (const value of accepted) {
    for (const variant of expandVariants(value)) {
      if (variant === normalizedInput) return { verdict: 'exact', matched: value };
      const distance = levenshtein(normalizedInput, variant);
      if (!best || distance < best.distance) best = { distance, value, length: variant.length };
    }
  }
  if (best && best.distance <= maxTypos && best.length > 3) {
    return { verdict: 'typo', matched: best.value };
  }
  return { verdict: 'wrong', matched: best?.value ?? fallback };
}

/* =========================================================================
 * 3. Общие утилиты
 * ========================================================================= */

export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function pickRandom<T>(items: readonly T[]): T | undefined {
  return items.length ? items[Math.floor(Math.random() * items.length)] : undefined;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function splitTranslations(value: string): string[] {
  return value
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/* =========================================================================
 * 4. Слова: создание и редактирование
 * ========================================================================= */

export function emptyDraft(tag: WordTag = 'B1-B2'): WordDraft {
  return { english: '', transcription: '', translations: '', association: '', example: '', related: '', tag };
}

export function wordToDraft(word: WordItem): WordDraft {
  return {
    english: word.english,
    transcription: word.transcription,
    translations: word.translations.join(', '),
    association: word.association,
    example: word.example,
    related: word.related,
    tag: word.tag,
  };
}

export function createWordFromDraft(draft: WordDraft, now: number = Date.now()): WordItem {
  return {
    id: generateId(),
    english: draft.english.trim(),
    transcription: draft.transcription.trim(),
    translations: splitTranslations(draft.translations),
    association: draft.association.trim(),
    example: draft.example.trim(),
    related: draft.related.trim(),
    tag: draft.tag,
    level: 0,
    nextReview: now,
    lastReviewed: null,
    correctCount: 0,
    wrongCount: 0,
    createdAt: now,
    lessonIds: [],
  };
}

export function applyDraft(word: WordItem, draft: WordDraft): WordItem {
  return {
    ...word,
    english: draft.english.trim(),
    transcription: draft.transcription.trim(),
    translations: splitTranslations(draft.translations),
    association: draft.association.trim(),
    example: draft.example.trim(),
    related: draft.related.trim(),
    tag: draft.tag,
  };
}

export interface BulkParseResult {
  drafts: WordDraft[];
  invalidLines: string[];
}

/**
 * Массовый импорт: «слово — перевод» или «слово — перевод — ассоциация [— пример]».
 * Разделители: тире (—, –, - с пробелами), табуляция, «=» или «|».
 */
export function parseBulkImport(text: string, tag: WordTag): BulkParseResult {
  const separator = /\s+[—–-]\s+|\t+|\s*=\s*|\s*\|\s*/;
  const drafts: WordDraft[] = [];
  const invalidLines: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    // Убираем нумерацию и маркеры списка: «1.», «2)», «*», «-», «•», «·», «–», «—».
    const line = rawLine
      .trim()
      .replace(/^(?:\d+[.)]|[*•·▪◦‣–—-])\s*/, '')
      .trim();
    if (!line) continue;
    const parts = line
      .split(separator)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length < 2) {
      // Только английское слово без перевода — перевод подставится автоматически.
      const english = line.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
      if (/^[A-Za-z][A-Za-z' -]*$/.test(english)) {
        drafts.push({ english, transcription: '', translations: '', association: '', example: '', related: '', tag });
      } else {
        invalidLines.push(rawLine.trim());
      }
      continue;
    }
    drafts.push({
      english: parts[0],
      transcription: '',
      translations: parts[1],
      association: parts[2] ?? '',
      example: parts[3] ?? '',
      related: '',
      tag,
    });
  }
  return { drafts, invalidLines };
}

/* =========================================================================
 * 5. Подготовка тренировок
 * ========================================================================= */

export function filterWords(words: readonly WordItem[], filter: WordFilter, now: number = Date.now()): WordItem[] {
  switch (filter.kind) {
    case 'all':
      return [...words];
    case 'srs':
      return words.filter((w) => isDue(w, now)).sort((a, b) => a.nextReview - b.nextReview);
    case 'hard':
      return words.filter(isHardWord);
    case 'tag':
      return words.filter((w) => w.tag === filter.tag);
    case 'lesson':
      return words.filter((w) => w.lessonIds.includes(filter.lessonId));
    case 'custom': {
      const ids = new Set(filter.ids);
      return words.filter((w) => ids.has(w.id));
    }
  }
}

/** Режимы, которым нужны варианты ответа (дистракторы). */
export const OPTION_MODES: ReadonlySet<TrainingMode> = new Set<TrainingMode>(['blitz', 'survival', 'gapfill']);

/** Отсекает слова, с которыми режим не может работать. */
export function eligibleForMode(words: readonly WordItem[], mode: TrainingMode): WordItem[] {
  switch (mode) {
    case 'gapfill':
      return words.filter((w) => w.translations.length > 0 && createGap(w.example, w.english) !== null);
    case 'anagram':
      return words.filter((w) => {
        const len = w.english.replace(/\s+/g, '').length;
        return len >= 2 && len <= 24 && w.translations.length > 0;
      });
    default:
      return words.filter((w) => w.translations.length > 0);
  }
}

export function prepareSessionWords(words: readonly WordItem[], filter: WordFilter, size: number): WordItem[] {
  const ordered = filter.kind === 'srs' ? [...words] : shuffle(words);
  return size > 0 ? ordered.slice(0, size) : ordered;
}

/** 5 слов для микро-сессии: сначала просроченные по SRS, затем невыученные. */
export function pickMicroSessionWords(words: readonly WordItem[], count = 5, now: number = Date.now()): WordItem[] {
  const due = words.filter((w) => isDue(w, now) && w.level < 5).sort((a, b) => a.nextReview - b.nextReview);
  const dueIds = new Set(due.map((w) => w.id));
  const notLearned = shuffle(words.filter((w) => !dueIds.has(w.id) && w.level < 5));
  const rest = shuffle(words.filter((w) => !dueIds.has(w.id) && w.level === 5));
  return shuffle([...due, ...notLearned, ...rest].slice(0, count));
}

export interface ChoiceSet {
  options: string[];
  correctIndex: number;
}

/** Собирает 4 варианта ответа: правильный + 3 дистрактора (предпочтительно того же тега). */
export function buildChoices(
  target: WordItem,
  pool: readonly WordItem[],
  label: (word: WordItem) => string,
  count = 4,
): ChoiceSet {
  const correct = label(target);
  const seen = new Set<string>([normalizeAnswer(correct)]);
  const distractors: string[] = [];
  const candidates = [
    ...shuffle(pool.filter((w) => w.tag === target.tag)),
    ...shuffle(pool.filter((w) => w.tag !== target.tag)),
  ];
  for (const word of candidates) {
    if (distractors.length >= count - 1) break;
    if (word.id === target.id) continue;
    const value = label(word);
    const key = normalizeAnswer(value);
    if (!value || seen.has(key)) continue;
    seen.add(key);
    distractors.push(value);
  }
  const options = shuffle([correct, ...distractors]);
  return { options, correctIndex: options.indexOf(correct) };
}

/* ---------- Gap-fill ---------- */

export const GAP = '_______';

export interface GapResult {
  /** Предложение с пропуском. */
  sentence: string;
  /** Форма слова, как она стоит в предложении (overcame, diminished…). */
  answer: string;
}

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Заменяет изучаемое слово в примере на пропуск. Учитывает простые формы (-ed, -s, -ing). */
export function createGap(sentence: string, word: string): GapResult | null {
  const text = sentence.trim();
  const target = word.trim();
  if (!text || !target) return null;

  const patterns: RegExp[] = [new RegExp(`\\b${escapeRegExp(target)}\\b`, 'i')];
  if (!/\s/.test(target) && target.length > 4) {
    const stem = target.slice(0, Math.max(4, target.length - 2));
    patterns.push(new RegExp(`\\b${escapeRegExp(stem)}[a-z]*\\b`, 'i'));
  }
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match) {
      return {
        sentence: text.slice(0, match.index) + GAP + text.slice(match.index + match[0].length),
        answer: match[0],
      };
    }
  }
  return null;
}

/* ---------- Анаграмма ---------- */

export function scrambleLetters(word: string): string[] {
  const letters = [...word.replace(/\s+/g, '').toLowerCase()];
  if (letters.length < 2) return letters;
  const original = letters.join('');
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const candidate = shuffle(letters);
    if (candidate.join('') !== original) return candidate;
  }
  return shuffle(letters);
}

/* ---------- «Туман войны» ---------- */

const isSeparator = (char: string): boolean => /[\s'-]/.test(char);

export interface MaskCell {
  char: string;
  visible: boolean;
  separator: boolean;
}

/** Случайный порядок открытия букв (индексы без пробелов и дефисов). */
export function getRevealOrder(word: string): number[] {
  const indices = [...word].flatMap((char, i) => (isSeparator(char) ? [] : [i]));
  return shuffle(indices);
}

/** Сколько букв открыто изначально (~40%, но минимум 2 скрыты). */
export function initialRevealCount(word: string): number {
  const letters = [...word].filter((c) => !isSeparator(c)).length;
  return Math.max(0, Math.min(letters - 2, Math.floor(letters * 0.4)));
}

export function buildMask(word: string, revealed: ReadonlySet<number>): MaskCell[] {
  return [...word].map((char, i) => {
    const separator = isSeparator(char);
    return { char, separator, visible: separator || revealed.has(i) };
  });
}

/** Строковое представление маски: «n _ n _ t h _ l _ s s». */
export function maskToString(cells: readonly MaskCell[]): string {
  return cells.map((c) => (c.separator ? (c.char === ' ' ? '/' : c.char) : c.visible ? c.char : '_')).join(' ');
}

/** Максимум 100 баллов, −15 за каждую дополнительную букву, минимум 10. */
export function fogPoints(extraReveals: number): number {
  return Math.max(10, 100 - extraReveals * 15);
}

/** Множитель комбо для блица: 3+ подряд → ×2, 6+ подряд → ×3. */
export function comboMultiplier(combo: number): number {
  if (combo >= 6) return 3;
  if (combo >= 3) return 2;
  return 1;
}
