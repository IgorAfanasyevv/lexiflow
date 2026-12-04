import { useEffect, useRef } from 'react';
import type { WordItem } from '../types';
import { profileKey, type ProfileId } from '../profiles';
import { aiEnabled, fetchDetails } from '../utils/ai';
import { normalizeAnswer } from '../utils/learningHelpers';
import { fetchDictionaryInfo } from '../utils/phonetics';

const DICT_DELAY_MS = 350;
const AI_BATCH = 20;
const AI_PAUSE_MS = 1500;

const needsDetails = (w: WordItem): boolean => !w.transcription.trim() || !w.example.trim();
const isSingleWord = (w: WordItem): boolean => !/\s/.test(w.english.trim());
const withSlashes = (ipa: string): string => {
  const t = ipa.trim();
  return !t || t.startsWith('/') || t.startsWith('[') ? t : `/${t}/`;
};

/**
 * В фоне дописывает транскрипцию и пример-предложение ко всем карточкам, где их нет.
 * 1) бесплатный словарь (dictionaryapi.dev) — для отдельных слов;
 * 2) что не нашлось (фразы, редкие слова) — Claude через сервер LexiFlow AI, пачками.
 * Заполняет только пустые поля: написанное вручную не трогает.
 * К Claude по каждому слову обращаемся один раз (запоминаем в localStorage), к словарю — раз за сессию.
 */
export function useAutoDetails(
  profile: ProfileId,
  words: readonly WordItem[],
  updateWord: (id: string, patch: Partial<Omit<WordItem, 'id'>>) => void,
): void {
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const updateRef = useRef(updateWord);
  updateRef.current = updateWord;
  const triedDict = useRef(new Set<string>());
  const running = useRef(false);
  const unmounted = useRef(false);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  useEffect(() => {
    if (running.current) return;
    running.current = true;
    const aiKey = profileKey(profile, 'autodetails.ai-tried');
    const readAiTried = (): Set<string> => {
      try {
        const raw: unknown = JSON.parse(window.localStorage.getItem(aiKey) ?? '[]');
        return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
      } catch {
        return new Set();
      }
    };
    const aiTried = readAiTried();

    /** Дописывает только пустые поля текущей версии карточки. */
    const fill = (id: string, transcription: string | null | undefined, example: string | null | undefined): void => {
      const current = wordsRef.current.find((w) => w.id === id);
      if (!current) return;
      const patch: Partial<WordItem> = {};
      if (!current.transcription.trim() && transcription?.trim()) patch.transcription = withSlashes(transcription);
      if (!current.example.trim() && example?.trim()) patch.example = example.trim();
      if (Object.keys(patch).length) updateRef.current(id, patch);
    };

    void (async () => {
      // ---- 1. Словарь ----
      while (!unmounted.current) {
        const word = wordsRef.current.find((w) => needsDetails(w) && isSingleWord(w) && !triedDict.current.has(w.id));
        if (!word) break;
        triedDict.current.add(word.id);
        const info = await fetchDictionaryInfo(word.english);
        if (unmounted.current) break;
        if (info) fill(word.id, info.transcription, info.example);
        await new Promise((r) => window.setTimeout(r, DICT_DELAY_MS));
      }

      // ---- 2. Claude — для того, что словарь не нашёл ----
      while (!unmounted.current && aiEnabled()) {
        const batch = wordsRef.current
          .filter((w) => needsDetails(w) && (!isSingleWord(w) || triedDict.current.has(w.id)))
          .filter((w) => !aiTried.has(normalizeAnswer(w.english)))
          .slice(0, AI_BATCH);
        if (!batch.length) break;
        for (const w of batch) aiTried.add(normalizeAnswer(w.english));

        const map = await fetchDetails(batch.map((w) => ({ english: w.english, translations: w.translations.join(', ') })));
        if (unmounted.current) break;
        if (map.size === 0) {
          // Сервер не ответил — не отмечаем слова как обработанные, попробуем при следующем запуске.
          for (const w of batch) aiTried.delete(normalizeAnswer(w.english));
          break;
        }
        for (const w of batch) {
          const d = map.get(w.english.trim().toLowerCase());
          if (d) fill(w.id, d.transcription, d.example);
        }
        try {
          window.localStorage.setItem(aiKey, JSON.stringify([...aiTried]));
        } catch {
          /* хранилище недоступно */
        }
        await new Promise((r) => window.setTimeout(r, AI_PAUSE_MS));
      }
      running.current = false;
    })();
    // Перезапуск при добавлении/удалении слов.
  }, [profile, words.length]);
}
