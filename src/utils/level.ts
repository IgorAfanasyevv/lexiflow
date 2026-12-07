import type { WordTag } from '../types';

import { t } from '../i18n';
/* =========================================================================
 * Автоопределение уровня слова.
 * Связующие слова — по встроенному списку; остальное — по частотности
 * в английском (Datamuse, вхождений на миллион слов): чем реже слово,
 * тем выше уровень. Это оценка, а не официальная шкала CEFR.
 * ========================================================================= */

export type Cefr = 'A1–A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface LevelEstimate {
  tag: WordTag;
  /** Подпись для пользователя, например «≈ C1 · редкое слово». */
  label: string;
}

/** Связующие слова и фразы (linking words / connectors) для эссе и AMIRNET. */
const LINKING_WORDS = new Set([
  'however', 'nevertheless', 'nonetheless', 'moreover', 'furthermore', 'therefore', 'thus', 'hence', 'consequently',
  'accordingly', 'whereas', 'while', 'whilst', 'although', 'though', 'even though', 'despite', 'in spite of',
  'notwithstanding', 'meanwhile', 'otherwise', 'besides', 'additionally', 'in addition', 'likewise', 'similarly',
  'conversely', 'on the other hand', 'on the contrary', 'in contrast', 'by contrast', 'instead', 'rather',
  'as a result', 'due to', 'owing to', 'because of', 'since', 'so that', 'in order to', 'unless', 'provided that',
  'providing that', 'as long as', 'whereby', 'thereby', 'hereby', 'subsequently', 'eventually', 'ultimately',
  'finally', 'firstly', 'secondly', 'lastly', 'in conclusion', 'to sum up', 'in summary', 'in short', 'overall',
  'for instance', 'for example', 'namely', 'that is', 'in other words', 'indeed', 'in fact', 'actually',
  'admittedly', 'undoubtedly', 'certainly', 'obviously', 'clearly', 'regardless', 'yet', 'still', 'albeit',
  'whereupon', 'henceforth', 'thereafter', 'as well as', 'not only', 'either', 'neither', 'whether',
  'in particular', 'particularly', 'especially', 'specifically', 'notably', 'generally', 'in general',
  'to illustrate', 'as opposed to', 'with regard to', 'regarding', 'concerning', 'in terms of', 'as for',
  'all in all', 'after all', 'above all', 'in the meantime', 'at the same time', 'by the same token',
  'even so', 'even if', 'all the same', 'as such', 'given that', 'seeing that', 'insofar as', 'inasmuch as',
]);

const normalize = (s: string): string => s.trim().toLowerCase().replace(/[.,;:!?]+$/g, '').replace(/\s+/g, ' ');

export const isLinkingWord = (word: string): boolean => LINKING_WORDS.has(normalize(word));

/** Частотность → уровень (пороги подобраны по словам с известным уровнем). */
export function cefrFromFrequency(perMillion: number): Cefr {
  if (perMillion >= 50) return 'A1–A2';
  if (perMillion >= 20) return 'B1';
  if (perMillion >= 7) return 'B2';
  if (perMillion >= 2.5) return 'C1';
  return 'C2';
}

const RARITY: Readonly<Record<Cefr, string>> = {
  'A1–A2': 'базовое слово',
  B1: 'частое слово',
  B2: 'встречается нередко',
  C1: 'редкое слово',
  C2: 'очень редкое слово',
};

async function fetchFrequency(word: string, signal?: AbortSignal): Promise<number | null> {
  try {
    const res = await fetch(`https://api.datamuse.com/words?sp=${encodeURIComponent(word)}&md=f&max=1`, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ word?: string; tags?: string[] }>;
    const hit = data[0];
    if (!hit || normalize(hit.word ?? '') !== word) return null;
    const tag = hit.tags?.find((t) => t.startsWith('f:'));
    const value = tag ? Number(tag.slice(2)) : NaN;
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export async function estimateLevel(english: string, signal?: AbortSignal): Promise<LevelEstimate | null> {
  const word = normalize(english);
  if (!word) return null;
  if (isLinkingWord(word)) return { tag: 'Linking Words', label: t('связующее слово') };

  const freq = await fetchFrequency(word, signal);
  if (freq === null) return null;
  const cefr = cefrFromFrequency(freq);
  const tag: WordTag = cefr === 'C1' || cefr === 'C2' ? 'C1-C2' : 'B1-B2';
  return { tag, label: `≈ ${cefr} · ${t(RARITY[cefr])}` };
}
