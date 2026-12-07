import { useCallback, useEffect, useState } from 'react';
import { Header } from './components/Header';
import { DictionaryTab } from './components/dictionary/DictionaryTab';
import { GrammarTab } from './components/grammar/GrammarTab';
import { ProgressTab } from './components/progress/ProgressTab';
import { TrainingTab } from './components/training/TrainingTab';
import { WritingTab } from './components/writing/WritingTab';
import { StoreProvider } from './context/StoreContext';
import { useAutoAssociations } from './hooks/useAutoAssociations';
import { useAutoDetails } from './hooks/useAutoDetails';
import { useAutoGrammar } from './hooks/useAutoGrammar';
import { useLocalStorage } from './hooks/useLocalStorage';
import { usePublishWords } from './hooks/useSharedWords';
import { useVocabularyStore } from './hooks/useVocabularyStore';
import { DEFAULT_PROFILE, parseProfile, profileFromHash, type ProfileId } from './profiles';
import type { SessionConfig, TabId, Theme, WordFilter } from './types';
import { pickMicroSessionWords } from './utils/learningHelpers';
import { parseLang, setLang, type Lang } from './i18n';

import { t } from './i18n';
const prefersDark = (): Theme =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

const parseTheme = (value: unknown): Theme | null => (value === 'dark' || value === 'light' ? value : null);

export default function App() {
  const [theme, setTheme] = useLocalStorage<Theme>('lexiflow.theme', prefersDark, parseTheme);
  const [lang, setLangState] = useLocalStorage<Lang>('lexiflow.lang', 'ru', parseLang);
  // Язык выставляется до рендера дочерних компонентов: все t() ниже по дереву берут его.
  setLang(lang);
  const [profile, setProfile] = useLocalStorage<ProfileId>(
    'lexiflow.profile',
    () => profileFromHash() ?? DEFAULT_PROFILE,
    parseProfile,
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  // Адрес …/#sonya открывает профиль Сони; переключение профиля обновляет адрес.
  useEffect(() => {
    const fromHash = profileFromHash();
    if (fromHash && fromHash !== profile) setProfile(fromHash);
    const onHash = (): void => {
      const p = profileFromHash();
      if (p) setProfile(p);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (profileFromHash() !== profile) window.history.replaceState(null, '', `#${profile}`);
  }, [profile]);

  return (
    <ProfileWorkspace
      key={profile}
      profile={profile}
      onProfileChange={setProfile}
      theme={theme}
      onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      lang={lang}
      onToggleLang={() => setLangState((l) => (l === 'en' ? 'ru' : 'en'))}
    />
  );
}

interface WorkspaceProps {
  profile: ProfileId;
  onProfileChange: (profile: ProfileId) => void;
  theme: Theme;
  onToggleTheme: () => void;
  lang: Lang;
  onToggleLang: () => void;
}

/** Всё состояние одного человека. Перемонтируется при смене профиля (key={profile}). */
function ProfileWorkspace({ profile, onProfileChange, theme, onToggleTheme, lang, onToggleLang }: WorkspaceProps) {
  const store = useVocabularyStore(profile);
  const grammar = useAutoGrammar(store.words);
  const details = useAutoDetails(profile, store.words, store.updateWord);
  useAutoAssociations(store.words, store.updateWord);
  usePublishWords(profile, store.words);
  const [tab, setTab] = useState<TabId>('dictionary');
  const [session, setSession] = useState<SessionConfig | null>(null);
  const [presetFilter, setPresetFilter] = useState<WordFilter | null>(null);

  const startMicroSession = useCallback(() => {
    const words = pickMicroSessionWords(store.words, 5);
    if (!words.length) return;
    setSession({
      id: Date.now(),
      mode: 'flashcards',
      words,
      title: t('Микро-сессия · 3 минуты'),
      timeLimitSec: 180,
    });
    setTab('training');
  }, [store.words]);

  const drill = useCallback((filter: WordFilter) => {
    setSession(null);
    setPresetFilter(filter);
    setTab('training');
  }, []);

  return (
    <StoreProvider store={store}>
      <Header
        tab={tab}
        onTabChange={setTab}
        theme={theme}
        onToggleTheme={onToggleTheme}
        lang={lang}
        onToggleLang={onToggleLang}
        onStartMicro={startMicroSession}
        sessionActive={session !== null}
        profile={profile}
        onProfileChange={onProfileChange}
      />
      <main className="mx-auto max-w-6xl px-4 py-4 sm:px-6 md:py-6">
        {tab === 'dictionary' && <DictionaryTab details={details} onTrain={drill} />}
        {tab === 'grammar' && <GrammarTab extra={grammar.items} />}
        {tab === 'training' && (
          <TrainingTab
            session={session}
            onSessionChange={setSession}
            presetFilter={presetFilter}
            onPresetConsumed={() => setPresetFilter(null)}
          />
        )}
        {tab === 'writing' && <WritingTab />}
        {tab === 'progress' && <ProgressTab onDrill={drill} />}
      </main>
      {/* На телефоне снизу закреплена панель разделов — оставляем под неё место */}
      <footer className="px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] text-center text-xs text-slate-400 md:pb-8">{t('Данные хранятся локально в этом браузере, отдельно для каждого профиля · сделайте резервную копию в «Моём словаре»')}</footer>
    </StoreProvider>
  );
}
