import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Crown,
  Flame,
  Languages,
  Lightbulb,
  Play,
  RefreshCw,
  Save,
  Target,
  TrendingUp,
  TriangleAlert,
  Trophy,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { SRSLevel, WordFilter, WordItem } from '../../types';
import { getLastNDays, percent } from '../../utils/statsHelpers';
import { EmptyState, SpeakButton, Stars, StatTile } from '../ui';
import { ActivityChart } from './ActivityChart';

interface ProgressTabProps {
  onDrill: (filter: WordFilter) => void;
}

const GOAL_PRESETS: readonly number[] = [10, 20, 30, 50];
const LEVELS: readonly SRSLevel[] = [0, 1, 2, 3, 4, 5];

export function ProgressTab({ onDrill }: ProgressTabProps) {
  const { stats, words, updateWord, dailyGoal, setDailyGoal, streak, todayReviewed, resetStats } = useStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [assocDraft, setAssocDraft] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const days = useMemo(() => getLastNDays(stats, 7), [stats]);
  const weekTotal = days.reduce((sum, d) => sum + d.reviewed, 0);

  const hardWords = useMemo(
    () =>
      words
        .filter((w) => w.wrongCount > 0)
        .sort((a, b) => b.wrongCount - a.wrongCount || a.correctCount - b.correctCount)
        .slice(0, 12),
    [words],
  );

  const levelCounts = useMemo(() => LEVELS.map((level) => words.filter((w) => w.level === level).length), [words]);

  const startEdit = (word: WordItem): void => {
    setEditingId(word.id);
    setAssocDraft(word.association);
  };

  const saveAssociation = (id: string): void => {
    updateWord(id, { association: assocDraft.trim() });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* ---- Ключевые показатели ---- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <StatTile
          icon={Target}
          label="Точность ответов"
          value={`${percent(stats.correctAnswers, stats.totalAnswers)}%`}
          hint={`${stats.correctAnswers} из ${stats.totalAnswers}`}
        />
        <StatTile
          icon={Languages}
          label="Точность EN → RU"
          value={`${percent(stats.enRuCorrect, stats.enRuTotal)}%`}
          hint={`${stats.enRuCorrect} из ${stats.enRuTotal}`}
          accent="bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300"
        />
        <StatTile
          icon={ArrowLeftRight}
          label="Точность RU → EN"
          value={`${percent(stats.ruEnCorrect, stats.ruEnTotal)}%`}
          hint={`${stats.ruEnCorrect} из ${stats.ruEnTotal}`}
          accent="bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300"
        />
        <StatTile
          icon={Crown}
          label="Рекорд «Выживания»"
          value={stats.survivalRecord}
          hint="серия без ошибок"
          accent="bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300"
        />
        <StatTile
          icon={Trophy}
          label="Рекорд «Блица»"
          value={stats.blitzRecord}
          hint="очков за 60 секунд"
          accent="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"
        />
        <StatTile
          icon={Flame}
          label="Ударный режим"
          value={`${streak} дн.`}
          hint={`сегодня: ${todayReviewed}/${dailyGoal}`}
          accent="bg-orange-50 text-orange-600 dark:bg-orange-500/10 dark:text-orange-300"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* ---- График активности ---- */}
        <section className="card p-5">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <TrendingUp className="h-4 w-4 text-indigo-500" /> Активность за 7 дней
            </h2>
            <span className="text-sm text-slate-500">всего: {weekTotal}</span>
          </div>
          <ActivityChart days={days} goal={dailyGoal} />
        </section>

        <div className="space-y-6">
          {/* ---- Дневная цель ---- */}
          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 font-semibold">
              <Target className="h-4 w-4 text-indigo-500" /> Дневная цель
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {GOAL_PRESETS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setDailyGoal(g)}
                  className={`chip border px-3 py-1.5 text-sm ${
                    dailyGoal === g
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-200 text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {g}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={500}
                className="input w-24 py-1.5"
                value={dailyGoal}
                onChange={(e) => {
                  const v = Math.round(Number(e.target.value));
                  if (Number.isFinite(v) && v > 0 && v <= 500) setDailyGoal(v);
                }}
                aria-label="Своя дневная цель"
              />
              <span className="text-sm text-slate-500">повторений в день</span>
            </div>
          </section>

          {/* ---- Распределение по уровням ---- */}
          <section className="card p-5">
            <h2 className="mb-3 font-semibold">Слова по уровням SRS</h2>
            <div className="space-y-2">
              {LEVELS.map((level, i) => (
                <div key={level} className="flex items-center gap-3 text-sm">
                  <Stars level={level} className="w-24 shrink-0" />
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className={`h-full rounded-full ${level === 5 ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                      style={{ width: `${percent(levelCounts[i], words.length)}%` }}
                    />
                  </div>
                  <span className="w-8 text-right tabular-nums text-slate-500">{levelCounts[i]}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* ---- Трудные слова + эволюция ассоциации ---- */}
      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              <TriangleAlert className="h-4 w-4 text-coral-500" /> Трудные слова
            </h2>
            <p className="text-sm text-slate-500">Слова с наибольшим числом ошибок. При 3+ ошибках стоит обновить ассоциацию.</p>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={hardWords.length === 0}
            onClick={() => onDrill({ kind: 'custom', ids: hardWords.map((w) => w.id), label: 'Трудные слова из аналитики' })}
          >
            <Play className="h-4 w-4" /> Прогнать только эти слова
          </button>
        </div>

        {hardWords.length === 0 ? (
          <EmptyState icon={Trophy} title="Ошибок пока нет" text="Как только в тренировках появятся ошибки, слова соберутся здесь." />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {hardWords.map((w) => {
              const editing = editingId === w.id;
              const needsRefresh = w.wrongCount >= 3;
              return (
                <li key={w.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="flex min-w-[10rem] flex-1 items-center gap-1">
                      <span className="font-semibold">{w.english}</span>
                      <SpeakButton text={w.english} size="sm" />
                      <span className="truncate text-sm text-slate-500">— {w.translations.join(', ')}</span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="font-semibold text-coral-600 dark:text-coral-400" title="Ошибок">
                        ✗ {w.wrongCount}
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400" title="Верных">
                        ✓ {w.correctCount}
                      </span>
                      <Stars level={w.level} />
                    </div>
                    {needsRefresh && !editing && (
                      <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={() => startEdit(w)}>
                        <RefreshCw className="h-3.5 w-3.5" /> Обновить ассоциацию
                      </button>
                    )}
                  </div>
                  {!editing && w.association && (
                    <p className="mt-1 flex gap-1.5 text-xs text-slate-500">
                      <Lightbulb className="h-3.5 w-3.5 shrink-0 text-amber-500" /> {w.association}
                    </p>
                  )}
                  {editing && (
                    <div className="mt-3 animate-pop space-y-2 rounded-xl bg-amber-50/60 p-3 dark:bg-amber-500/5">
                      <p className="text-xs text-amber-800 dark:text-amber-200">
                        Старая зацепка не сработала {w.wrongCount} раз. Попробуйте ярче: созвучие + абсурдный образ + эмоция.
                      </p>
                      <textarea
                        className="input min-h-[70px]"
                        value={assocDraft}
                        onChange={(e) => setAssocDraft(e.target.value)}
                        autoFocus
                        placeholder="Новая ассоциация…"
                      />
                      <div className="flex justify-end gap-2">
                        <button type="button" className="btn-ghost" onClick={() => setEditingId(null)}>
                          Отмена
                        </button>
                        <button type="button" className="btn-primary" onClick={() => saveAssociation(w.id)}>
                          <Save className="h-4 w-4" /> Сохранить
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="text-center">
        {confirmReset ? (
          <span className="inline-flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
            Сбросить точность, рекорды и историю? Словарь и уровни слов останутся.
            <button
              type="button"
              className="btn-danger px-3 py-1 text-xs"
              onClick={() => {
                resetStats();
                setConfirmReset(false);
              }}
            >
              Да, сбросить
            </button>
            <button type="button" className="btn-ghost px-3 py-1 text-xs" onClick={() => setConfirmReset(false)}>
              Отмена
            </button>
          </span>
        ) : (
          <button type="button" className="btn-ghost text-xs text-slate-400" onClick={() => setConfirmReset(true)}>
            Сбросить статистику
          </button>
        )}
      </div>
    </div>
  );
}
