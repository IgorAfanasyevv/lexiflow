import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WordItem } from '../types';
import { profileKey, type ProfileId } from '../profiles';
import {
  fingerprint,
  isSeedOnly,
  loadOtherWords,
  publishSharedWords,
  sharingEnabled,
  toSharedWord,
  type SharedWord,
} from '../utils/sharing';

const PUBLISH_DELAY_MS = 4000;

/**
 * Автоматически отправляет список слов профиля на сервер, чтобы другой профиль
 * мог взять их на своём устройстве. Отправляет только когда изменились сами карточки
 * (тренировки и прогресс не в счёт), и не отправляет нетронутый стартовый словарь.
 */
export function usePublishWords(profile: ProfileId, words: readonly WordItem[]): void {
  const shared = useMemo(() => words.map(toSharedWord), [words]);
  const print = useMemo(() => fingerprint(shared), [shared]);

  useEffect(() => {
    if (!sharingEnabled() || isSeedOnly(words)) return undefined;
    const key = profileKey(profile, 'shared.published');
    if (window.localStorage.getItem(key) === print) return undefined;
    const id = window.setTimeout(() => {
      void publishSharedWords(profile, shared).then((ok) => {
        if (ok) window.localStorage.setItem(key, print);
      });
    }, PUBLISH_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [profile, print]);
}

export interface OtherWordsState {
  words: SharedWord[];
  loading: boolean;
  /** false — сервер недоступен, показаны только слова из этого браузера. */
  serverOk: boolean;
  reload: () => void;
}

/** Слова другого профиля (этот браузер + сервер). */
export function useOtherWords(other: ProfileId): OtherWordsState {
  const [words, setWords] = useState<SharedWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [serverOk, setServerOk] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    void loadOtherWords(other).then((res) => {
      if (!alive) return;
      setWords(res.words);
      setServerOk(res.serverOk);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [other, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { words, loading, serverOk, reload };
}
