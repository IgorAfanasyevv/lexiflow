import type { DailyLog } from '../../types';

import { getLang, t } from '../../i18n';
interface ActivityChartProps {
  days: DailyLog[];
  goal: number;
}

const weekday = (key: string): string => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'ru-RU', { weekday: 'short' });
};

const dayLabel = (key: string): string => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'short' });
};

/** Столбчатая диаграмма активности за 7 дней: верные (изумрудный) + ошибки (коралловый), пунктир — цель. */
export function ActivityChart({ days, goal }: ActivityChartProps) {
  const max = Math.max(goal, ...days.map((d) => d.reviewed), 1);
  const goalPct = (goal / max) * 100;

  return (
    <div>
      <div className="relative flex h-48 items-end gap-2 sm:gap-4">
        <div
          className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-indigo-300 dark:border-indigo-500/50"
          style={{ bottom: `${goalPct}%` }}
        >
          <span className="absolute -top-5 right-0 text-[10px] font-medium text-indigo-500">{t('цель')}{' '}{goal}</span>
        </div>
        {days.map((day, i) => {
          const heightPct = (day.reviewed / max) * 100;
          const isToday = i === days.length - 1;
          return (
            <div
              key={day.date}
              className="group relative flex h-full flex-1 flex-col items-center justify-end"
              title={t('{0}: {1} ответов · верно {2} · ошибок {3}', [dayLabel(day.date), day.reviewed, day.correct, day.wrong])}
            >
              <span className="mb-1 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                {day.reviewed > 0 ? day.reviewed : ''}
              </span>
              <div
                className={`flex w-full max-w-[44px] flex-col-reverse overflow-hidden rounded-t-lg transition-all duration-500 ${
                  day.reviewed === 0 ? 'bg-slate-100 dark:bg-slate-800' : ''
                } ${isToday ? 'ring-2 ring-indigo-400/60 ring-offset-2 ring-offset-white dark:ring-offset-slate-900' : ''}`}
                style={{ height: day.reviewed > 0 ? `${Math.max(heightPct, 3)}%` : '4px' }}
              >
                {day.reviewed > 0 && (
                  <>
                    <div className="bg-emerald-500" style={{ height: `${(day.correct / day.reviewed) * 100}%` }} />
                    <div className="flex-1 bg-coral-400" />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2 sm:gap-4">
        {days.map((day, i) => (
          <div
            key={day.date}
            className={`flex-1 text-center text-xs ${i === days.length - 1 ? 'font-semibold text-indigo-600 dark:text-indigo-400' : 'text-slate-500'}`}
          >
            {i === days.length - 1 ? t('сегодня') : weekday(day.date)}
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-center gap-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />{' '}{t('верно')}</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-coral-400" />{' '}{t('ошибки')}</span>
      </div>
    </div>
  );
}
