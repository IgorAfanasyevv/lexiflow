import { useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { sessionSlot, useSavedSessions, type SavedSession } from '../../hooks/useSavedSessions';
import type { SessionConfig, WordFilter, WordItem } from '../../types';
import { SessionRunner } from './SessionRunner';
import { TrainingSetup } from './TrainingSetup';

interface TrainingTabProps {
  session: SessionConfig | null;
  onSessionChange: (session: SessionConfig | null) => void;
  presetFilter: WordFilter | null;
  onPresetConsumed: () => void;
}

export function TrainingTab({ session, onSessionChange, presetFilter, onPresetConsumed }: TrainingTabProps) {
  const { profile, words } = useStore();
  const { saved, save } = useSavedSessions(profile);
  const [runKey, setRunKey] = useState(0);

  /** Восстанавливает незавершённую тренировку из сохранения (слова берём актуальные из словаря). */
  const resume = (s: SavedSession): void => {
    const byId = new Map(words.map((w) => [w.id, w]));
    const sessionWords = s.wordIds.map((id) => byId.get(id)).filter((w): w is WordItem => w !== undefined);
    if (!sessionWords.length) {
      save(sessionSlot(s), null);
      return;
    }
    onSessionChange({ id: s.id, mode: s.mode, words: sessionWords, title: s.title, timeLimitSec: s.timeLimitSec });
  };

  if (session) {
    const slot = sessionSlot(session);
    const current = saved[slot];
    return (
      <SessionRunner
        key={`${session.id}-${runKey}`}
        config={session}
        saved={current && current.id === session.id ? current : null}
        onSave={(s) => save(slot, s)}
        onExit={() => onSessionChange(null)}
        onRestart={() => setRunKey((k) => k + 1)}
      />
    );
  }

  return (
    <TrainingSetup
      presetFilter={presetFilter}
      onPresetConsumed={onPresetConsumed}
      onStart={onSessionChange}
      saved={Object.values(saved).sort((a, b) => b.savedAt - a.savedAt)}
      onResume={resume}
      onDiscard={(s) => save(sessionSlot(s), null)}
    />
  );
}
