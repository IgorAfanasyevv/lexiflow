import { useEffect, useRef } from 'react';
import type { WordItem } from '../types';
import { fetchTranscription } from '../utils/phonetics';

const MAX_PER_SESSION = 40;
const DELAY_MS = 400;

/**
 * В фоне дополняет транскрипцией слова, у которых её нет (только отдельные слова).
 * Каждое слово пробуем не больше одного раза за сессию; одновременно работает одна очередь.
 */
export function useAutoTranscriptions(
  words: readonly WordItem[],
  updateWord: (id: string, patch: Partial<Omit<WordItem, 'id'>>) => void,
): void {
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const updateRef = useRef(updateWord);
  updateRef.current = updateWord;
  const tried = useRef(new Set<string>());
  const running = useRef(false);
  const unmounted = useRef(false);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  // Перезапускаем, когда меняется количество слов (например, добавили новые).
  useEffect(() => {
    if (running.current) return;
    running.current = true;
    void (async () => {
      while (!unmounted.current && tried.current.size < MAX_PER_SESSION) {
        const word = wordsRef.current.find(
          (w) => !w.transcription && !/\s/.test(w.english.trim()) && !tried.current.has(w.id),
        );
        if (!word) break;
        tried.current.add(word.id);
        const ipa = await fetchTranscription(word.english);
        if (unmounted.current) break;
        const current = wordsRef.current.find((w) => w.id === word.id);
        if (ipa && current && !current.transcription) updateRef.current(word.id, { transcription: ipa });
        await new Promise((r) => window.setTimeout(r, DELAY_MS));
      }
      running.current = false;
    })();
  }, [words.length]);
}
