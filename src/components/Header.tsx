import { BookMarked, BookOpen, ChartColumn, Dumbbell, Flame, GraduationCap, Moon, Puzzle, Sun, Target, Zap, type LucideIcon } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PROFILES, type ProfileId } from '../profiles';
import type { TabId, Theme } from '../types';
import { ProgressBar } from './ui';

interface HeaderProps {
  tab: TabId;
  onTabChange: (tab: TabId) => void;
  theme: Theme;
  onToggleTheme: () => void;
  onStartMicro: () => void;
  sessionActive: boolean;
  profile: ProfileId;
  onProfileChange: (profile: ProfileId) => void;
}

const TABS: ReadonlyArray<{ id: TabId; label: string; short: string; icon: LucideIcon }> = [
  { id: 'dictionary', label: 'Мой словарь', short: 'Словарь', icon: BookMarked },
  { id: 'grammar', label: 'Грамматические слова', short: 'Грамматика', icon: Puzzle },
  { id: 'training', label: 'Тренировка', short: 'Тренировка', icon: Dumbbell },
  { id: 'progress', label: 'Прогресс и аналитика', short: 'Прогресс', icon: ChartColumn },
];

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

export function Header({ tab, onTabChange, theme, onToggleTheme, onStartMicro, sessionActive, profile, onProfileChange }: HeaderProps) {
  const { words, learnedCount, streak, todayReviewed, dailyGoal } = useStore();
  const goalReached = todayReviewed >= dailyGoal;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
      <div className="mx-auto max-w-6xl px-4 pt-3 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="font-bold tracking-tight">LexiFlow</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">B1–C2 · AMIRNET</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800" role="group" aria-label="Чей словарь">
              {PROFILES.map((p) => {
                const active = p.id === profile;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onProfileChange(p.id)}
                    disabled={active}
                    aria-pressed={active}
                    title={sessionActive && !active ? 'Текущая тренировка будет прервана' : `Профиль: ${p.name}`}
                    className={`rounded-lg px-2.5 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-700 dark:text-indigo-300'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    <span aria-hidden="true">{p.emoji}</span>
                    <span className="ml-1 hidden sm:inline">{p.name}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn-primary px-3 sm:px-4"
              onClick={onStartMicro}
              disabled={words.length === 0 || sessionActive}
              title="5 слов, 3 минуты — сначала те, что пора повторить"
            >
              <Zap className="h-4 w-4" />
              <span className="hidden sm:inline">Микро-сессия на 3 минуты (5 слов)</span>
              <span className="sm:hidden">3 мин</span>
            </button>
            <button
              type="button"
              className="icon-btn h-9 w-9"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
              title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
          <Counter icon={BookOpen} label="Всего слов" value={words.length} accent="text-indigo-500" />
          <Counter icon={GraduationCap} label="Выучено (5/5)" value={learnedCount} accent="text-emerald-500" />
          <Counter icon={Flame} label="Дней подряд" value={streak} accent={streak > 0 ? 'text-orange-500' : 'text-slate-400'} />
          <div className="col-span-2 flex flex-col justify-center gap-1.5 rounded-xl bg-slate-50 px-3 py-2 md:col-span-1 dark:bg-slate-800/60">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Target className={`h-3.5 w-3.5 ${goalReached ? 'text-emerald-500' : 'text-indigo-500'}`} />
                Дневная цель
              </span>
              <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {todayReviewed}/{dailyGoal}
              </span>
            </div>
            <ProgressBar value={todayReviewed} max={dailyGoal} tone={goalReached ? 'emerald' : 'indigo'} />
          </div>
        </div>

        <nav className="mt-3 flex gap-1 overflow-x-auto" aria-label="Разделы">
          {TABS.map(({ id, label, short, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTabChange(id)}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition sm:flex-none sm:px-4 ${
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
  );
}
