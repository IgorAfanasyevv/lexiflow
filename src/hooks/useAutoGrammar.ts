import { useEffect, useMemo, useRef, useState } from 'react';
import type { WordItem } from '../types';
import { GRAMMAR_CATEGORIES, GRAMMAR_WORDS, type GrammarCategory, type GrammarLevel, type GrammarWord } from '../data/grammarWords';
import { aiEnabled, fetchGrammar, type GrammarClassification } from '../utils/ai';
import { normalizeAnswer } from '../utils/learningHelpers';

/** Общий для обоих профилей кэш разбора: слово → карточка грамматики или 0 («обычная лексика»). */
const CACHE_KEY = 'lexiflow.grammar.auto.v1';
const BATCH = 12;
const PAUSE_MS = 1500;

type Stored = Omit<GrammarWord, 'id' | 'word' | 'fromDictionary'>;
type Cache = Record<string, Stored | 0>;

const CATEGORY_IDS = new Set<string>(GRAMMAR_CATEGORIES.map((c) => c.id));
const LEVELS = new Set<string>(['A2', 'B1', 'B2', 'C1']);
const BASE = new Set(GRAMMAR_WORDS.map((w) => normalizeAnswer(w.word)));

function readCache(): Cache {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Cache) : {};
  } catch {
    return {};
  }
}

function toStored(c: GrammarClassification): Stored | 0 {
  if (!CATEGORY_IDS.has(c.category) || !c.translation || !c.exampleEn) return 0;
  return {
    category: c.category as GrammarCategory,
    subCategory: c.subCategory || 'Служебное слово',
    level: (LEVELS.has(c.level) ? c.level : 'B2') as GrammarLevel,
    transcription: '',
    translation: c.translation,
    grammarNote: c.grammarNote,
    exampleEn: c.exampleEn,
    exampleRu: c.exampleRu,
    distractors: c.distractors,
  };
}

export interface AutoGrammarState {
  /** Служебные слова из словаря, разложенные по категориям. */
  items: GrammarWord[];
  /** Сколько слов словаря ещё не разобрано. */
  pending: number;
  running: boolean;
}

/**
 * Находит в словаре служебные слова (связки, предлоги, вводные…) и раскладывает их по категориям грамматики.
 * Разбор делает Claude через сервер LexiFlow AI; результат запоминается, каждое слово разбирается один раз.
 * Слова, которые уже есть во встроенной базе грамматики, не разбираются.
 */
export function useAutoGrammar(words: readonly WordItem[]): AutoGrammarState {
  const [cache, setCache] = useState<Cache>(readCache);
  const [running, setRunning] = useState(false);
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const busy = useRef(false);
  const asked = useRef(new Set<string>());
  const unmounted = useRef(false);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  const items = useMemo(() => {
    const seen = new Set<string>();
    const out: GrammarWord[] = [];
    for (const w of words) {
      const key = normalizeAnswer(w.english);
      const entry = cache[key];
      if (!entry || BASE.has(key) || seen.has(key)) continue;
      seen.add(key);
      out.push({ ...entry, transcription: w.transcription || entry.transcription, id: `auto-${key}`, word: w.english.trim(), fromDictionary: true });
    }
    return out;
  }, [words, cache]);

  const pending = useMemo(
    () => words.filter((w) => {
      const key = normalizeAnswer(w.english);
      return key && !BASE.has(key) && cache[key] === undefined;
    }).length,
    [words, cache],
  );

  useEffect(() => {
    if (pending === 0 || busy.current || !aiEnabled()) return;
    busy.current = true;
    setRunning(true);

    void (async () => {
      while (!unmounted.current) {
        const seen = new Set<string>();
        const batch = wordsRef.current.filter((w) => {
          const key = normalizeAnswer(w.english);
          if (!key || BASE.has(key) || cacheRef.current[key] !== undefined || asked.current.has(key) || seen.has(key)) return false;
          seen.add(key);
          return true;
        }).slice(0, BATCH);
        if (!batch.length) break;
        for (const w of batch) asked.current.add(normalizeAnswer(w.english));

        const result = await fetchGrammar(batch.map((w) => ({ english: w.english, translations: w.translations.join(', ') })));
        if (unmounted.current) return;
        if (!result) {
          // Сервер недоступен — попробуем при следующем открытии.
          for (const w of batch) asked.current.delete(normalizeAnswer(w.english));
          break;
        }
        const updates: Cache = {};
        batch.forEach((w, i) => {
          const r = result[i];
          if (r) updates[normalizeAnswer(w.english)] = toStored(r);
        });
        const next = { ...readCache(), ...cacheRef.current, ...updates };
        cacheRef.current = next;
        setCache(next);
        try {
          window.localStorage.setItem(CACHE_KEY, JSON.stringify(next));
        } catch {
          /* хранилище недоступно */
        }
        await new Promise((r) => window.setTimeout(r, PAUSE_MS));
      }
      busy.current = false;
      if (!unmounted.current) setRunning(false);
    })();
  }, [pending]);

  return { items, pending, running };
}
