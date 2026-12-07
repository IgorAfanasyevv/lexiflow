import { createContext, useContext, type ReactNode } from 'react';
import type { VocabularyStore } from '../hooks/useVocabularyStore';

import { t } from '../i18n';
const StoreContext = createContext<VocabularyStore | null>(null);

export function StoreProvider({ store, children }: { store: VocabularyStore; children: ReactNode }) {
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useStore(): VocabularyStore {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error(t('useStore() должен вызываться внутри <StoreProvider>'));
  return ctx;
}
