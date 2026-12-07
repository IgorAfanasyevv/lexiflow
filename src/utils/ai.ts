/* =========================================================================
 * Ассоциации от Claude через сервер-посредник LexiFlow AI (папка worker/).
 * Ключ Anthropic хранится на сервере, на сайте его нет.
 * ========================================================================= */

/** Адрес сервера. Пустая строка — функция выключена, используется только «созвучие». */
export const AI_ENDPOINT = 'https://lexiflow-ai.lexiflow-ai.workers.dev';

export const aiEnabled = (): boolean => AI_ENDPOINT.length > 0;

const BATCH = 30;

export interface AssociationRequest {
  english: string;
  translations: string;
}

/** Возвращает Map: english (в нижнем регистре) → ассоциация. Ошибки не бросает. */
export async function fetchAssociations(words: readonly AssociationRequest[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!aiEnabled() || !words.length) return result;
  for (let i = 0; i < words.length; i += BATCH) {
    const chunk = words.slice(i, i + BATCH);
    try {
      const res = await fetch(`${AI_ENDPOINT}/associations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: chunk }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { associations?: Array<{ english?: unknown; association?: unknown }> };
      for (const a of data.associations ?? []) {
        if (typeof a.english === 'string' && typeof a.association === 'string' && a.association.trim()) {
          result.set(a.english.trim().toLowerCase(), a.association.trim());
        }
      }
    } catch {
      /* сеть недоступна — остаётся созвучие */
    }
  }
  return result;
}

export async function fetchAssociation(english: string, translations: string): Promise<string | null> {
  const map = await fetchAssociations([{ english, translations }]);
  return map.get(english.trim().toLowerCase()) ?? null;
}

export interface WordDetails {
  transcription: string;
  example: string;
  /** Антоним (или синоним) в формате «word (антоним)». */
  related: string;
}

/** Ключ для сопоставления: регистр, пробелы и знаки препинания не важны. */
const matchKey = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Транскрипция и пример-предложение от Claude.
 * Возвращает массив в порядке запроса (null — для слова ничего не пришло)
 * или null, если сервер не ответил вовсе. Ошибки не бросает.
 */
export async function fetchDetails(words: readonly AssociationRequest[]): Promise<Array<WordDetails | null> | null> {
  if (!aiEnabled() || !words.length) return null;
  const result: Array<WordDetails | null> = words.map(() => null);
  let anyOk = false;
  for (let i = 0; i < words.length; i += BATCH) {
    const chunk = words.slice(i, i + BATCH);
    try {
      const res = await fetch(`${AI_ENDPOINT}/details`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: chunk }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { details?: Array<{ english?: unknown; transcription?: unknown; example?: unknown; related?: unknown }> };
      const list = (data.details ?? []).map((d) => ({
        english: typeof d.english === 'string' ? d.english : '',
        transcription: typeof d.transcription === 'string' ? d.transcription.trim() : '',
        example: typeof d.example === 'string' ? d.example.trim() : '',
        related: typeof d.related === 'string' ? d.related.trim() : '',
      }));
      anyOk = true;
      const byKey = new Map(list.map((d) => [matchKey(d.english), d]));
      chunk.forEach((w, j) => {
        // Сначала по написанию, иначе — по позиции (сервер отвечает в том же порядке).
        const d = byKey.get(matchKey(w.english)) ?? (list.length === chunk.length ? list[j] : undefined);
        if (d) result[i + j] = { transcription: d.transcription, example: d.example, related: d.related };
      });
    } catch {
      /* сеть недоступна — попробуем в следующий раз */
    }
  }
  return anyOk ? result : null;
}

export interface GrammarClassification {
  /** 'none' — обычная лексика, не служебное слово. */
  category: string;
  subCategory: string;
  level: string;
  translation: string;
  grammarNote: string;
  exampleEn: string;
  exampleRu: string;
  distractors: string[];
}

const GRAMMAR_BATCH = 12;

/**
 * Разбор слов: служебное ли слово и к какой категории грамматики относится.
 * Возвращает массив в порядке запроса (null — для слова ничего не пришло)
 * или null, если сервер не ответил вовсе. Ошибки не бросает.
 */
export async function fetchGrammar(words: readonly AssociationRequest[]): Promise<Array<GrammarClassification | null> | null> {
  if (!aiEnabled() || !words.length) return null;
  const result: Array<GrammarClassification | null> = words.map(() => null);
  let anyOk = false;
  const s = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
  for (let i = 0; i < words.length; i += GRAMMAR_BATCH) {
    const chunk = words.slice(i, i + GRAMMAR_BATCH);
    try {
      const res = await fetch(`${AI_ENDPOINT}/grammar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: chunk }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { items?: Array<Record<string, unknown>> };
      const list = (data.items ?? []).map((d) => ({
        english: s(d.english),
        category: s(d.category) || 'none',
        subCategory: s(d.subCategory),
        level: s(d.level),
        translation: s(d.translation),
        grammarNote: s(d.grammarNote),
        exampleEn: s(d.exampleEn),
        exampleRu: s(d.exampleRu),
        distractors: Array.isArray(d.distractors) ? d.distractors.map(s).filter(Boolean).slice(0, 3) : [],
      }));
      anyOk = true;
      const byKey = new Map(list.map((d) => [matchKey(d.english), d]));
      chunk.forEach((w, j) => {
        const d = byKey.get(matchKey(w.english)) ?? (list.length === chunk.length ? list[j] : undefined);
        if (d) {
          result[i + j] = {
            category: d.category,
            subCategory: d.subCategory,
            level: d.level,
            translation: d.translation,
            grammarNote: d.grammarNote,
            exampleEn: d.exampleEn,
            exampleRu: d.exampleRu,
            distractors: d.distractors,
          };
        }
      });
    } catch {
      /* сеть недоступна — попробуем в следующий раз */
    }
  }
  return anyOk ? result : null;
}

/* ---------- Письмо: короткое эссе AMIRNET ---------- */

/** Число слов, как его считают на экзамене: всё, что разделено пробелами и содержит букву или цифру. */
export const countWords = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

export interface WritingTopic {
  topic: string;
  theme: string;
}

export interface EssayReview {
  wordCount: number;
  level: string;
  levelNote: string;
  verdict: string;
  taskNote: string;
  errors: Array<{ original: string; corrected: string; explanation: string }>;
  vocabulary: Array<{ original: string; better: string; note: string }>;
  cohesion: string;
  model: string;
}

const asStr = (v: unknown): string => (typeof v === 'string' ? v : '');
const asList = <T>(v: unknown, map: (x: Record<string, unknown>) => T): T[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null).map(map) : [];

/** Разбор ответа сервера (и сохранённых разборов из localStorage). */
export function parseEssayReview(v: unknown): EssayReview | null {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as Record<string, unknown>;
  if (typeof r.verdict !== 'string' || typeof r.model !== 'string') return null;
  return {
    wordCount: typeof r.wordCount === 'number' ? r.wordCount : 0,
    level: asStr(r.level),
    levelNote: asStr(r.levelNote),
    verdict: r.verdict,
    taskNote: asStr(r.taskNote),
    errors: asList(r.errors, (e) => ({ original: asStr(e.original), corrected: asStr(e.corrected), explanation: asStr(e.explanation) })),
    vocabulary: asList(r.vocabulary, (e) => ({ original: asStr(e.original), better: asStr(e.better), note: asStr(e.note) })),
    cohesion: asStr(r.cohesion),
    model: r.model,
  };
}

/** Новая тема от Claude. Бросает ошибку, если сервер недоступен. */
export async function fetchWritingTopic(avoid: readonly string[]): Promise<WritingTopic> {
  const res = await fetch(`${AI_ENDPOINT}/writing/topic`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ avoid: avoid.slice(0, 20) }),
  });
  if (!res.ok) throw new Error(`topic ${res.status}`);
  const data = (await res.json()) as { topic?: unknown; theme?: unknown };
  if (typeof data.topic !== 'string' || !data.topic.trim()) throw new Error('topic empty');
  return { topic: data.topic.trim(), theme: asStr(data.theme) };
}

/** Проверка эссе Claude. Пояснения — на языке интерфейса. Бросает ошибку, если сервер недоступен. */
export async function reviewEssay(topic: string, text: string, lang: 'ru' | 'en'): Promise<EssayReview> {
  const res = await fetch(`${AI_ENDPOINT}/writing/review`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic, text, lang }),
  });
  if (!res.ok) throw new Error(`review ${res.status}`);
  const review = parseEssayReview(await res.json());
  if (!review) throw new Error('review malformed');
  return review;
}
