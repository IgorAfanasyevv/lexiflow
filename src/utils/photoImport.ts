import type { WordDraft, WordTag } from '../types';
import { estimateLevel } from './level';
import { normalizeAnswer, wordKey } from './learningHelpers';
import { fetchDictionaryInfo, ipaToRussian, translate } from './phonetics';

import { t } from '../i18n';
/* =========================================================================
 * Импорт слов с фото: распознавание текста (Tesseract.js, прямо в браузере),
 * выделение слов-кандидатов и автозаполнение карточек.
 * ========================================================================= */

export type OcrProgress = (status: string, progress: number) => void;

const STATUS_RU: Readonly<Record<string, string>> = {
  'loading tesseract core': 'Загружаю распознаватель…',
  'initializing tesseract': 'Запускаю распознаватель…',
  'loading language traineddata': 'Загружаю английский и русский (только в первый раз)…',
  'initializing api': 'Подготовка…',
  'recognizing text': 'Распознаю текст…',
};

/** Уменьшает большое фото с телефона — так распознавание быстрее и не хуже. */
async function downscale(file: File, maxSide = 2200): Promise<Blob | File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | File>((resolve) => canvas.toBlob((b) => resolve(b ?? file), 'image/jpeg', 0.92));
  } catch {
    return file;
  }
}

export async function recognizeImage(file: File, onProgress: OcrProgress): Promise<string> {
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker(['eng', 'rus'], 1, {
    logger: (m: { status: string; progress: number }) => onProgress(t(STATUS_RU[m.status] ?? 'Обработка…'), m.progress),
  });
  try {
    const image = await downscale(file);
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    void worker.terminate();
  }
}

/* ---------- Кандидаты ---------- */

export interface Candidate {
  english: string;
  /** Перевод, если на фото была пара «слово — перевод». */
  translation: string;
}

/** Самые частые служебные слова — их не предлагаем. */
const STOPWORDS = new Set(
  `the a an and or but if then than so to of in on at by for with from up down out over under into onto about
  as is are was were be been being am do does did done have has had having can could will would shall should may
  might must not no nor yes it its it's this that these those there here where when what which who whom whose why
  how i me my mine you your yours he him his she her hers we us our ours they them their theirs one two three
  all any some each every both few more most other such only own same too very just also again once now off
  let get got go goes went make made say said see saw take took come came know knew think give gave use used
  find want tell ask work seem feel try leave call good new first last long great little old big high small
  page unit lesson exercise ex example answer question read write listen speak look match complete choose word
  words text sentence sentences fill gap gaps correct form following below above use using`.split(/\s+/),
);

const LATIN = /[A-Za-z]/;
const CYRILLIC = /[А-Яа-яЁё]/;

const cleanEnglish = (s: string): string =>
  s
    .replace(/[|_*•·©®°“”"«»()[\]{}<>]/g, ' ')
    .replace(/^[\s\d.,;:)-]+/, '')
    .replace(/[\s.,;:!?=—–-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const cleanRussian = (s: string): string =>
  s
    .replace(/[|_*•·©®°“”"«»[\]{}<>]/g, ' ')
    .replace(/^[\s.,;:=—–-]+/, '')
    .replace(/[\s.,;:=—–-]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * Пары «english — русский» из строк вида словаря, затем отдельные английские слова из обычного текста.
 * Слова, которые уже есть в словаре, отбрасываются.
 */
export function extractCandidates(text: string, existing: readonly string[], limit = 150): Candidate[] {
  const seen = new Set(existing.map(wordKey));
  const pairs: Candidate[] = [];
  const singles: Candidate[] = [];

  /** Простые словоформы: drawbacks → drawback, changed → change, diminished → diminish. */
  const forms = (w: string): string[] => {
    const f = [w];
    if (w.endsWith('ies')) f.push(`${w.slice(0, -3)}y`);
    if (w.endsWith('es')) f.push(w.slice(0, -2));
    if (w.endsWith('s') && !w.endsWith('ss')) f.push(w.slice(0, -1));
    if (w.endsWith('ed')) f.push(w.slice(0, -2), w.slice(0, -1));
    if (w.endsWith('ing')) f.push(w.slice(0, -3), `${w.slice(0, -3)}e`);
    return f;
  };

  const push = (list: Candidate[], english: string, translation: string): void => {
    const key = wordKey(english);
    if (!key || forms(key).some((f) => seen.has(f))) return;
    seen.add(key);
    list.push({ english, translation });
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    // 1) «word — перевод»: латиница в начале, кириллица после.
    if (LATIN.test(line) && CYRILLIC.test(line)) {
      const firstCyr = line.search(CYRILLIC);
      const left = cleanEnglish(line.slice(0, firstCyr).replace(/\[[^\]]*\]|\/[^/]*\//g, ' '));
      const right = cleanRussian(line.slice(firstCyr));
      const leftWords = left.split(' ').filter(Boolean);
      if (left && LATIN.test(left) && !CYRILLIC.test(left) && leftWords.length <= 4 && right.length >= 2) {
        push(pairs, left, right);
        continue;
      }
    }

    // 2) Обычный текст: отдельные английские слова.
    for (const match of line.matchAll(/[A-Za-z][A-Za-z'’-]*[A-Za-z]/g)) {
      const word = match[0].toLowerCase().replace(/’/g, "'").replace(/'s$/, '');
      if (word.length < 3 || STOPWORDS.has(word) || /(.)\1\1/.test(word)) continue;
      push(singles, word, '');
    }
  }
  return [...pairs, ...singles].slice(0, limit);
}

/* ---------- Автозаполнение ---------- */

/** Параллельная обработка с ограничением числа одновременных запросов. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const run = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return out;
}

/** Собирает полную карточку слова: перевод, транскрипция, пример, ассоциация-созвучие, уровень. */
export async function buildDraft(candidate: Candidate, fallbackTag: WordTag): Promise<WordDraft | null> {
  const english = candidate.english.trim();
  const [tr, info, level] = await Promise.all([
    candidate.translation ? Promise.resolve(null) : translate(english, 'en', 'ru'),
    fetchDictionaryInfo(english),
    estimateLevel(english),
  ]);
  const translations =
    candidate.translation || (tr ? (tr.terms.length ? tr.terms.slice(0, 3).join(', ') : tr.main) : '');
  if (!translations || normalizeAnswer(translations) === normalizeAnswer(english)) return null;
  const sound = info?.transcription ? ipaToRussian(info.transcription) : '';
  return {
    english,
    transcription: info?.transcription ?? '',
    translations,
    association: sound ? `Звучит как «${sound}» — придумайте образ с этим созвучием.` : '',
    example: info?.example ?? '',
    related: '',
    tag: level?.tag ?? fallbackTag,
  };
}
