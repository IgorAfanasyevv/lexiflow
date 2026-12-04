import { useState } from 'react';
import type { SessionConfig, WordFilter } from '../../types';
import { SessionRunner } from './SessionRunner';
import { TrainingSetup } from './TrainingSetup';

interface TrainingTabProps {
  session: SessionConfig | null;
  onSessionChange: (session: SessionConfig | null) => void;
  presetFilter: WordFilter | null;
  onPresetConsumed: () => void;
}

export function TrainingTab({ session, onSessionChange, presetFilter, onPresetConsumed }: TrainingTabProps) {
  const [runKey, setRunKey] = useState(0);

  if (session) {
    return (
      <SessionRunner
        key={`${session.id}-${runKey}`}
        config={session}
        onExit={() => onSessionChange(null)}
        onRestart={() => setRunKey((k) => k + 1)}
      />
    );
  }

  return <TrainingSetup presetFilter={presetFilter} onPresetConsumed={onPresetConsumed} onStart={onSessionChange} />;
}
