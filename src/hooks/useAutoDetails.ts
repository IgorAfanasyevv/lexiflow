import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WordItem } from '../types';
import { profileKey, type ProfileId } from '../profiles';
import { aiEnabled, fetchDetails } from '../utils/ai';
import { normalizeAnswer } from '../utils/learningHelpers';
import { fetchDictionaryInfo } from '../utils/phonetics';

const DICT_DELAY_MS = 350;
const AI_BATCH = 20;
const AI_PAUSE_MS = 1500;
/** Сколько раз (в разных сессиях) просить Claude дописать одно слово, прежде чем оставить его до ручного «Заполнить». */
const MAX_AI_ATTEMPTS = 3;

export const needsDetails = (w: WordItem): boolean => !w.transcription.trim() || !w.example.trim() || !w.related.trim();
const isSingleWord = (w: WordItem): boolean => !/\s/.test(w.english.trim());
const withSlashes = (ipa: string): string => {
  const t = ipa.trim();
  return !t || t.startsWith('/') || t.startsWith('[') ? t : `/${t}/`;
};

export interface AutoDetailsState {
  /** Сколько карточек без примера, транскрипции или антонима. */
  missing: number;
  /** Сколько из них без примера-предложения. */
  missingExamples: number;
  /** Сколько из них без антонима (синонима). */
  missingRelated: number;
  /** Идёт заполнение. */
  running: boolean;
  /** Сбросить счётчики попыток и заново заполнить все пустые карточки. */
  fillNow: () => void;
}

/**
 * Проверяет карточки и в фоне дописывает транскрипцию, пример-предложение и антоним там, где их нет.
 * 1) бесплатный словарь (dictionaryapi.dev) — транскрипция и пример для отдельных слов;
 * 2) что осталось пустым (фразы, редкие слова) — Claude через сервер LexiFlow AI, пачками.
 * Заполняет только пустые поля: написанное вручную не трогает.
 * Проверка запускается при открытии и всякий раз, когда меняется число пустых карточек.
 */
export function useAutoDetails(
  profile: ProfileId,
  words: readonly WordItem[],
  updateWord: (id: string, patch: Partial<Omit<WordItem, 'id'>>) => void,
): AutoDetailsState {
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const updateRef = useRef(updateWord);
  updateRef.current = updateWord;
  /** Карточки, которые уже искали в словаре в этой сессии. */
  const triedDict = useRef(new Set<string>());
  /** Слова, о которых уже спрашивали Claude в этой сессии. */
  const askedAi = useRef(new Set<string>());
  const running = useRef(false);
  const rerun = useRef(false);
  const unmounted = useRef(false);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  const missing = useMemo(() => words.filter(needsDetails).length, [words]);
  const missingExamples = useMemo(() => words.filter((w) => !w.example.trim()).length, [words]);
  const missingRelated = useMemo(() => words.filter((w) => !w.related.trim()).length, [words]);
  const attemptsKey = profileKey(profile, 'autodetails.ai-attempts');

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  const fillNow = useCallback(() => {
    try {
      window.localStorage.removeItem(attemptsKey);
    } catch {
      /* хранилище недоступно */
    }
    triedDict.current.clear();
    askedAi.current.clear();
    setTick((t) => t + 1);
  }, [attemptsKey]);

  useEffect(() => {
    if (missing === 0) return;
    if (running.current) {
      // Проход уже идёт — после него запустим ещё один, чтобы подхватить новое.
      rerun.current = true;
      return;
    }
    running.current = true;
    setBusy(true);

    const readAttempts = (): Record<string, number> => {
      try {
        const raw: unknown = JSON.parse(window.localStorage.getItem(attemptsKey) ?? '{}');
        return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, number>) : {};
      } catch {
        return {};
      }
    };
    const saveAttempts = (a: Record<string, number>): void => {
      try {
        window.localStorage.setItem(attemptsKey, JSON.stringify(a));
      } catch {
        /* хранилище недоступно */
      }
    };

    /** Дописывает только пустые поля текущей версии карточки. Возвращает true, если карточка теперь полная. */
    const fill = (
      id: string,
      found: { transcription?: string | null; example?: string | null; related?: string | null },
    ): boolean => {
      const current = wordsRef.current.find((w) => w.id === id);
      if (!current) return true;
      const patch: Partial<WordItem> = {};
      if (!current.transcription.trim() && found.transcription?.trim()) patch.transcription = withSlashes(found.transcription);
      if (!current.example.trim() && found.example?.trim()) patch.example = found.example.trim();
      if (!current.related.trim() && found.related?.trim()) patch.related = found.related.trim();
      if (Object.keys(patch).length) updateRef.current(id, patch);
      return Boolean(
        (current.transcription.trim() || patch.transcription) &&
          (current.example.trim() || patch.example) &&
          (current.related.trim() || patch.related),
      );
    };

    const pass = async (): Promise<void> => {
      // ---- 1. Словарь ----
      while (!unmounted.current) {
        const word = wordsRef.current.find((w) => needsDetails(w) && isSingleWord(w) && !triedDict.current.has(w.id));
        if (!word) break;
        triedDict.current.add(word.id);
        const info = await fetchDictionaryInfo(word.english);
        if (unmounted.current) return;
        if (info) fill(word.id, info);
        await new Promise((r) => window.setTimeout(r, DICT_DELAY_MS));
      }

      // ---- 2. Claude — для всего, что осталось пустым ----
      const attempts = readAttempts();
      const asked = askedAi.current;
      while (!unmounted.current && aiEnabled()) {
        const batch = wordsRef.current
          .filter((w) => needsDetails(w) && (!isSingleWord(w) || triedDict.current.has(w.id)))
          .filter((w) => {
            const key = normalizeAnswer(w.english);
            return !asked.has(key) && (attempts[key] ?? 0) < MAX_AI_ATTEMPTS;
          })
          .slice(0, AI_BATCH);
        if (!batch.length) break;
        for (const w of batch) asked.add(normalizeAnswer(w.english));

        const details = await fetchDetails(batch.map((w) => ({ english: w.english, translations: w.translations.join(', ') })));
        if (unmounted.current) return;
        if (!details) {
          // Сервер не ответил — попытку не засчитываем, попробуем при следующей проверке.
          for (const w of batch) asked.delete(normalizeAnswer(w.english));
          break;
        }
        // Попытку засчитываем только словам, которые так и остались пустыми.
        batch.forEach((w, i) => {
          const d = details[i];
          const key = normalizeAnswer(w.english);
          if (d && fill(w.id, d)) delete attempts[key];
          else attempts[key] = (attempts[key] ?? 0) + 1;
        });
        saveAttempts(attempts);
        await new Promise((r) => window.setTimeout(r, AI_PAUSE_MS));
      }
    };

    void (async () => {
      do {
        rerun.current = false;
        await pass();
      } while (rerun.current && !unmounted.current);
      running.current = false;
      if (!unmounted.current) setBusy(false);
    })();
  }, [profile, missing, tick, attemptsKey]);

  return { missing, missingExamples, missingRelated, running: busy, fillNow };
}
