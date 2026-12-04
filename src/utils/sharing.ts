/* =========================================================================
 * Обмен словами между профилями (Игорь ↔ Соня).
 * Два источника: этот же браузер (localStorage другого профиля) и сервер
 * LexiFlow AI (папка worker/), куда каждый профиль автоматически отправляет свой список.
 * Делимся только содержимым карточек — прогресс (уровни, ответы) остаётся у владельца.
 * ========================================================================= */

import type { WordDraft, WordItem, WordTag } from '../types';
import { profileKey, type ProfileId } from '../profiles';
import { AI_ENDPOINT } from './ai';
import { normalizeAnswer } from './learningHelpers';
import { isWordTag, parseWordList } from './validators';

export interface SharedWord {
  english: string;
  transcription: string;
  translations: string[];
  association: string;
  example: string;
  related: string;
  tag: WordTag;
}

export const sharingEnabled = (): boolean => AI_ENDPOINT.length > 0;

export const toSharedWord = (w: WordItem): SharedWord => ({
  english: w.english,
  transcription: w.transcription,
  translations: w.translations,
  association: w.association,
  example: w.example,
  related: w.related,
  tag: w.tag,
});

export const sharedToDraft = (w: SharedWord): WordDraft => ({
  english: w.english,
  transcription: w.transcription,
  translations: w.translations.join(', '),
  association: w.association,
  example: w.example,
  related: w.related,
  tag: w.tag,
});

/** Только стартовые слова, которые приложение кладёт само, — делиться нечем. */
export const isSeedOnly = (words: readonly WordItem[]): boolean => words.every((w) => w.id.startsWith('seed-'));

/** Короткий отпечаток содержимого: чтобы не отправлять на сервер одно и то же. */
export function fingerprint(words: readonly SharedWord[]): string {
  const text = JSON.stringify(words);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${words.length}:${(h >>> 0).toString(36)}`;
}

function parseSharedList(value: unknown): SharedWord[] {
  if (!Array.isArray(value)) return [];
  const out: SharedWord[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue;
    const w = item as Record<string, unknown>;
    const s = (v: unknown): string => (typeof v === 'string' ? v : '');
    const english = s(w.english).trim();
    if (!english) continue;
    out.push({
      english,
      transcription: s(w.transcription),
      translations: Array.isArray(w.translations) ? w.translations.filter((t): t is string => typeof t === 'string') : [],
      association: s(w.association),
      example: s(w.example),
      related: s(w.related),
      tag: isWordTag(w.tag) ? w.tag : 'B1-B2',
    });
  }
  return out;
}

/** Слова другого профиля, если он открывался в этом же браузере. */
export function readLocalWords(profile: ProfileId): SharedWord[] {
  try {
    const raw = window.localStorage.getItem(profileKey(profile, 'words.v1'));
    if (!raw) return [];
    const words = parseWordList(JSON.parse(raw));
    return words && !isSeedOnly(words) ? words.map(toSharedWord) : [];
  } catch {
    return [];
  }
}

export async function fetchSharedWords(profile: ProfileId): Promise<SharedWord[] | null> {
  if (!sharingEnabled()) return null;
  try {
    const res = await fetch(`${AI_ENDPOINT}/shared/${profile}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { words?: unknown };
    return parseSharedList(data.words);
  } catch {
    return null;
  }
}

export async function publishSharedWords(profile: ProfileId, words: readonly SharedWord[]): Promise<boolean> {
  if (!sharingEnabled()) return false;
  try {
    const res = await fetch(`${AI_ENDPOINT}/shared/${profile}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const filled = (w: SharedWord): number =>
  [w.transcription, w.association, w.example, w.related].filter(Boolean).length + w.translations.length;

/** Объединяет списки без повторов; из двух версий слова берёт более полную. */
export function mergeShared(...lists: ReadonlyArray<readonly SharedWord[]>): SharedWord[] {
  const map = new Map<string, SharedWord>();
  for (const list of lists) {
    for (const w of list) {
      const key = normalizeAnswer(w.english);
      const prev = map.get(key);
      if (!prev || filled(w) > filled(prev)) map.set(key, w);
    }
  }
  return [...map.values()];
}

/** Слова другого профиля: из этого браузера и с сервера. */
export async function loadOtherWords(profile: ProfileId): Promise<{ words: SharedWord[]; serverOk: boolean }> {
  const local = readLocalWords(profile);
  const remote = await fetchSharedWords(profile);
  return { words: mergeShared(local, remote ?? []), serverOk: remote !== null };
}
