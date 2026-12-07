import { BookMarked, BookOpen, ChartColumn, Dumbbell, Flame, GraduationCap, Languages, Moon, PenLine, Puzzle, Sun, Target, Zap, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useStore } from '../context/StoreContext';
import { PROFILES, type ProfileId } from '../profiles';
import type { TabId, Theme } from '../types';
import { ProgressBar } from './ui';

import { t, type Lang } from '../i18n';
interface HeaderProps {
  tab: TabId;
  onTabChange: (tab: TabId) => void;
  theme: Theme;
  onToggleTheme: () => void;
  lang: Lang;
  onToggleLang: () => void;
  onStartMicro: () => void;
  sessionActive: boolean;
  profile: ProfileId;
  onProfileChange: (profile: ProfileId) => void;
}

const TABS: ReadonlyArray<{ id: TabId; label: string; short: string; icon: LucideIcon }> = [
  { id: 'dictionary', get label() { return t('Мой словарь'); }, get short() { return t('Словарь'); }, icon: BookMarked },
  { id: 'grammar', get label() { return t('Грамматические слова'); }, get short() { return t('Грамматика'); }, icon: Puzzle },
  { id: 'training', get label() { return t('Тренировка'); }, get short() { return t('Тренировка'); }, icon: Dumbbell },
  { id: 'writing', get label() { return t('Письмо AMIRNET'); }, get short() { return t('Письмо'); }, icon: PenLine },
  { id: 'progress', get label() { return t('Прогресс и аналитика'); }, get short() { return t('Прогресс'); }, icon: ChartColumn },
];

/** Компактный показатель для телефона: четыре в один ряд. */
function MiniStat({ icon: Icon, label, value, accent }: { icon: LucideIcon; label: string; value: ReactNode; accent: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center justify-center rounded-xl bg-slate-50 px-1 py-1.5 text-center dark:bg-slate-800/60">
      <div className="flex items-center gap-1 text-base font-bold tabular-nums leading-tight">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${accent}`} />
        {value}
      </div>
      <div className="w-full truncate text-[10px] leading-tight text-slate-500 dark:text-slate-400">{label}</div>
    </div>
  );
}

function Counter({ icon: Icon, label, value, accent }: { icon: LucideIcon; label: string; value: number; accent: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
      <Icon className={`h-5 w-5 shrink-0 ${accent}`} />
      <div className="leading-tight">
        <div className="text-lg font-bold tabular-nums">{value}</div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
      </div>
    </div>
  );
}

export function Header({ tab, onTabChange, theme, onToggleTheme, lang, onToggleLang, onStartMicro, sessionActive, profile, onProfileChange }: HeaderProps) {
  const { words, learnedCount, streak, todayReviewed, dailyGoal } = useStore();
  const goalReached = todayReviewed >= dailyGoal;
  const goTo = (id: TabId): void => {
    onTabChange(id);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
    <header className="z-30 border-b md:sticky md:top-0 border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
      <div className="mx-auto max-w-6xl px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-6 md:pb-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="font-bold tracking-tight">LexiFlow</div>
              <div className="whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">B1–C2 · AMIRNET</div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800" role="group" aria-label={t('Чей словарь')}>
              {PROFILES.map((p) => {
                const active = p.id === profile;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onProfileChange(p.id)}
                    disabled={active}
                    aria-pressed={active}
                    title={sessionActive && !active ? t('Текущая тренировка будет прервана') : t('Профиль: {0}', [t(p.name)])}
                    className={`min-h-[36px] rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-700 dark:text-indigo-300'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <span aria-hidden="true">{p.emoji}</span>
                    <span className="ml-1 hidden sm:inline">{t(p.name)}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn-primary min-h-[40px] whitespace-nowrap px-3 sm:px-4"
              onClick={onStartMicro}
              disabled={words.length === 0 || sessionActive}
              title={t('5 слов, 3 минуты — сначала те, что пора повторить')}
            >
              <Zap className="h-4 w-4" />
              <span className="hidden sm:inline">{t('Микро-сессия на 3 минуты (5 слов)')}</span>
              <span className="sm:hidden">{t('3 мин')}</span>
            </button>
            <button
              type="button"
              className="icon-btn h-10 w-auto gap-1 px-2 text-xs font-semibold sm:h-9"
              onClick={onToggleLang}
              aria-label={lang === 'en' ? 'Переключить на русский' : 'Switch to English'}
              title={lang === 'en' ? 'Переключить на русский' : 'Switch to English'}
            >
              <Languages className="h-4 w-4" />
              {lang === 'en' ? 'RU' : 'EN'}
            </button>
            <button
              type="button"
              className="icon-btn h-10 w-10 sm:h-9 sm:w-9"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? t('Светлая тема') : t('Тёмная тема')}
              title={theme === 'dark' ? t('Светлая тема') : t('Тёмная тема')}
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Телефон: четыре показателя в один ряд */}
        <div className="mt-3 grid grid-cols-4 gap-1.5 md:hidden">
          <MiniStat icon={BookOpen} label={t('Всего слов')} value={words.length} accent="text-indigo-500" />
          <MiniStat icon={GraduationCap} label={t('Выучено')} value={learnedCount} accent="text-emerald-500" />
          <MiniStat icon={Flame} label={t('Дней подряд')} value={streak} accent={streak > 0 ? 'text-orange-500' : 'text-slate-400'} />
          <div className="flex min-w-0 flex-col justify-center gap-1 rounded-xl bg-slate-50 px-1.5 py-1.5 text-center dark:bg-slate-800/60">
            <div className="flex items-center justify-center gap-1 text-base font-bold tabular-nums leading-tight">
              <Target className={`h-3.5 w-3.5 shrink-0 ${goalReached ? 'text-emerald-500' : 'text-indigo-500'}`} />
              {todayReviewed}/{dailyGoal}
            </div>
            <ProgressBar value={todayReviewed} max={dailyGoal} tone={goalReached ? 'emerald' : 'indigo'} />
          </div>
        </div>

        <div className="mt-3 hidden grid-cols-4 gap-2 md:grid">
          <Counter icon={BookOpen} label={t('Всего слов')} value={words.length} accent="text-indigo-500" />
          <Counter icon={GraduationCap} label={t('Выучено (5/5)')} value={learnedCount} accent="text-emerald-500" />
          <Counter icon={Flame} label={t('Дней подряд')} value={streak} accent={streak > 0 ? 'text-orange-500' : 'text-slate-400'} />
          <div className="col-span-2 flex flex-col justify-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 md:col-span-1 dark:bg-slate-800/60">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Target className={`h-3.5 w-3.5 ${goalReached ? 'text-emerald-500' : 'text-indigo-500'}`} />{t('Дневная цель')}</span>
              <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {todayReviewed}/{dailyGoal}
              </span>
            </div>
            <ProgressBar value={todayReviewed} max={dailyGoal} tone={goalReached ? 'emerald' : 'indigo'} />
          </div>
        </div>

        <nav className="mt-3 hidden gap-1 md:flex" aria-label={t('Разделы')}>
          {TABS.map(({ id, label, short, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex flex-none items-center justify-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition sm:flex-none sm:px-4 ${
                  active
                    ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{label}</span>
                <span className="sm:hidden">{short}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>

      {/* Телефон: разделы — в закреплённой нижней панели, под большой палец */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-slate-900/95"
        aria-label={t('Разделы')}
      >
        <div className="grid grid-cols-5">
          {TABS.map(({ id, short, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => goTo(id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition ${
                  active ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full transition ${active ? 'bg-indigo-100 dark:bg-indigo-500/20' : ''}`}>
                  <Icon className="h-5 w-5" />
                </span>
                {short}
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
