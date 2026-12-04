import { useEffect, useRef } from 'react';
import type { WordItem } from '../types';
import { aiEnabled, fetchAssociations } from '../utils/ai';

const BATCH = 30;
const PAUSE_MS = 1500;

/** Ассоциации нет или стоит заготовка «Звучит как…» — её можно заменить на придуманную Claude. */
export const needsAssociation = (w: WordItem): boolean => {
  const a = w.association.trim();
  return !a || a.startsWith('Звучит как «');
};

/**
 * В фоне дописывает ассоциации от Claude к карточкам без них (пачками по 30).
 * Ассоциации, написанные вручную, не трогает. Каждое слово пробуем не больше раза за сессию.
 */
export function useAutoAssociations(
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

  useEffect(() => {
    if (!aiEnabled() || running.current) return;
    running.current = true;
    void (async () => {
      while (!unmounted.current) {
        const batch = wordsRef.current
          .filter((w) => needsAssociation(w) && w.translations.length > 0 && !tried.current.has(w.id))
          .slice(0, BATCH);
        if (!batch.length) break;
        for (const w of batch) tried.current.add(w.id);

        const map = await fetchAssociations(batch.map((w) => ({ english: w.english, translations: w.translations.join(', ') })));
        if (unmounted.current) break;
        for (const w of batch) {
          const text = map.get(w.english.trim().toLowerCase());
          const current = wordsRef.current.find((x) => x.id === w.id);
          // Пока ждали ответ, человек мог сам вписать ассоциацию — тогда не перезаписываем.
          if (text && current && needsAssociation(current)) updateRef.current(w.id, { association: text });
        }
        await new Promise((r) => window.setTimeout(r, PAUSE_MS));
      }
      running.current = false;
    })();
  }, [words.length]);
}
