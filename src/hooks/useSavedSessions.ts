import { useCallback } from 'react';
import type { SessionConfig, SessionResult, TrainingMode } from '../types';
import { profileKey, type ProfileId } from '../profiles';
import { useLocalStorage } from './useLocalStorage';

/** Внутреннее состояние режима, которое нужно восстановить (жизни и таймер блица, серия выживания…). */
export type ModeState = Record<string, number>;

/** Незавершённая тренировка: чтобы при выходе из режима продолжить с того же места. */
export interface SavedSession {
  id: number;
  mode: TrainingMode;
  title: string;
  timeLimitSec?: number;
  /** Все слова сессии в исходном порядке. */
  wordIds: string[];
  /** Слова, на которые уже ответили (в карточках — оценка не «Не помню»). */
  doneIds: string[];
  tally: SessionResult;
  timeLeft: number | null;
  modeState?: ModeState;
  savedAt: number;
}

/** Своя ячейка у каждого режима; микро-сессия хранится отдельно от обычных карточек. */
export const sessionSlot = (config: Pick<SessionConfig, 'mode' | 'timeLimitSec'>): string =>
  config.timeLimitSec ? 'micro' : config.mode;

type SavedMap = Record<string, SavedSession>;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStrArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

function parseSaved(value: unknown): SavedMap | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const out: SavedMap = {};
  for (const [slot, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw !== 'object' || raw === null) continue;
    const s = raw as Record<string, unknown>;
    const t = s.tally as Record<string, unknown> | undefined;
    if (!isNum(s.id) || typeof s.mode !== 'string' || typeof s.title !== 'string') continue;
    if (!isStrArray(s.wordIds) || !isStrArray(s.doneIds) || !t || !isNum(t.correct) || !isNum(t.wrong) || !isNum(t.score)) continue;
    const modeState =
      typeof s.modeState === 'object' && s.modeState !== null
        ? Object.fromEntries(Object.entries(s.modeState as Record<string, unknown>).filter(([, v]) => isNum(v)))
        : undefined;
    out[slot] = {
      id: s.id,
      mode: s.mode as TrainingMode,
      title: s.title,
      timeLimitSec: isNum(s.timeLimitSec) ? s.timeLimitSec : undefined,
      wordIds: s.wordIds,
      doneIds: s.doneIds,
      tally: { correct: t.correct, wrong: t.wrong, score: t.score },
      timeLeft: isNum(s.timeLeft) ? s.timeLeft : null,
      modeState: modeState as ModeState | undefined,
      savedAt: isNum(s.savedAt) ? s.savedAt : Date.now(),
    };
  }
  return out;
}

export function useSavedSessions(profile: ProfileId) {
  const [saved, setSaved] = useLocalStorage<SavedMap>(profileKey(profile, 'sessions.v1'), {}, parseSaved);

  const save = useCallback(
    (slot: string, session: SavedSession | null) => {
      setSaved((prev) => {
        if (session) return { ...prev, [slot]: session };
        if (!(slot in prev)) return prev;
        const next = { ...prev };
        delete next[slot];
        return next;
      });
    },
    [setSaved],
  );

  return { saved, save };
}
