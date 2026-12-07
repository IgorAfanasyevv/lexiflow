import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, Check, Pencil, Play, Plus, Trash2, X } from 'lucide-react';
import type { Lesson } from '../../types';
import { lessonLabel } from '../../utils/learningHelpers';
import { toDateKey } from '../../utils/statsHelpers';

import { t } from '../../i18n';
interface LessonBarProps {
  lessons: Lesson[];
  /** Сколько слов в каждом уроке (по id). */
  counts: ReadonlyMap<string, number>;
  total: number;
  active: string | null;
  onSelect: (id: string | null) => void;
  onCreate: (date: string, title: string) => void;
  onUpdate: (id: string, date: string, title: string) => void;
  onDelete: (id: string) => void;
  onTrain: (lesson: Lesson) => void;
}

const chipClass = (on: boolean): string =>
  `chip min-h-[34px] shrink-0 border py-1 transition sm:min-h-0 ${
    on
      ? 'border-indigo-500 bg-indigo-600 text-white'
      : 'border-slate-200 text-slate-600 hover:border-indigo-300 dark:border-slate-700 dark:text-slate-300'
  }`;

/** Форма урока: дата + необязательное название. */
function LessonForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: { date: string; title: string };
  submitLabel: string;
  onSubmit: (date: string, title: string) => void;
  onCancel: () => void;
}) {
  const [date, setDate] = useState(initial.date);
  const [title, setTitle] = useState(initial.title);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (date) onSubmit(date, title);
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2 dark:bg-slate-800/60">
      <input
        type="date"
        className="input w-auto py-1.5 text-sm"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        aria-label={t('Дата урока')}
        required
      />
      <input
        className="input min-w-[10rem] flex-1 py-1.5 text-sm"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={t('Тема (необязательно)')}
        aria-label={t('Тема урока')}
      />
      <button type="submit" className="btn-primary px-3 py-1.5">
        <Check className="h-4 w-4" /> {submitLabel}
      </button>
      <button type="button" className="icon-btn h-8 w-8" onClick={onCancel} aria-label={t('Отмена')}>
        <X className="h-4 w-4" />
      </button>
    </form>
  );
}

/** Вкладки уроков над списком слов: фильтр, создание, переименование, тренировка. */
export function LessonBar({ lessons, counts, total, active, onSelect, onCreate, onUpdate, onDelete, onTrain }: LessonBarProps) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const current = lessons.find((l) => l.id === active) ?? null;

  useEffect(() => {
    setEditing(false);
    setConfirmDelete(false);
  }, [active]);

  useEffect(() => {
    if (!confirmDelete) return undefined;
    const id = window.setTimeout(() => setConfirmDelete(false), 3000);
    return () => window.clearTimeout(id);
  }, [confirmDelete]);

  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <CalendarDays className="h-4 w-4 text-indigo-500" />{' '}{t('Уроки')}</div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
        <button type="button" className={chipClass(active === null)} onClick={() => onSelect(null)}>{t('Все слова')}{' '}<span className="opacity-70">{total}</span>
        </button>
        {lessons.map((l) => (
          <button key={l.id} type="button" className={chipClass(active === l.id)} onClick={() => onSelect(l.id)}>
            {lessonLabel(l)} <span className="opacity-70">{counts.get(l.id) ?? 0}</span>
          </button>
        ))}
        {!creating && (
          <button
            type="button"
            className="chip min-h-[34px] shrink-0 border border-dashed border-indigo-300 py-1 text-indigo-600 hover:bg-indigo-50 sm:min-h-0 dark:border-indigo-500/50 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
            onClick={() => setCreating(true)}
          >
            <Plus className="h-3.5 w-3.5" />{' '}{t('Новый урок')}</button>
        )}
      </div>

      {creating && (
        <LessonForm
          initial={{ date: toDateKey(), title: '' }}
          submitLabel={t('Создать')}
          onSubmit={(date, title) => {
            onCreate(date, title);
            setCreating(false);
          }}
          onCancel={() => setCreating(false)}
        />
      )}

      {current &&
        (editing ? (
          <LessonForm
            key={current.id}
            initial={{ date: current.date, title: current.title }}
            submitLabel={t('Сохранить')}
            onSubmit={(date, title) => {
              onUpdate(current.id, date, title);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <div className="flex flex-col gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-sm text-indigo-900 sm:flex-row sm:items-center dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-100">
            <p className="flex-1">{t('Новые слова попадут в')}{' '}<b>{lessonLabel(current)}</b>{t('. Если слово уже есть в словаре, оно не продублируется, а просто отметится в уроке.')}</p>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                className="btn-primary px-3 py-1.5"
                onClick={() => onTrain(current)}
                disabled={!counts.get(current.id)}
              >
                <Play className="h-4 w-4" />{' '}{t('Тренировать')}</button>
              <button type="button" className="icon-btn" onClick={() => setEditing(true)} aria-label={t('Изменить урок')} title={t('Изменить дату или тему')}>
                <Pencil className="h-4 w-4" />
              </button>
              {confirmDelete ? (
                <button
                  type="button"
                  className="chip animate-pop bg-coral-500 px-2.5 py-1 text-white hover:bg-coral-600"
                  onClick={() => onDelete(current.id)}
                  title={t('Слова останутся в словаре')}
                >
                  <Trash2 className="h-3.5 w-3.5" />{' '}{t('Удалить урок?')}</button>
              ) : (
                <button
                  type="button"
                  className="icon-btn hover:!text-coral-600"
                  onClick={() => setConfirmDelete(true)}
                  aria-label={t('Удалить урок')}
                  title={t('Удалить урок (слова останутся в словаре)')}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
    </div>
  );
}

/** Переключатели уроков для одного слова (в окне редактирования). */
export function WordLessonPicker({
  lessons,
  selected,
  onToggle,
}: {
  lessons: Lesson[];
  selected: readonly string[];
  onToggle: (lessonId: string) => void;
}) {
  if (!lessons.length) return null;
  return (
    <div className="mb-4 space-y-1.5">
      <div className="text-sm font-medium text-slate-600 dark:text-slate-300">{t('Уроки')}</div>
      <div className="flex flex-wrap gap-1.5">
        {lessons.map((l) => {
          const on = selected.includes(l.id);
          return (
            <button key={l.id} type="button" className={chipClass(on)} onClick={() => onToggle(l.id)} aria-pressed={on}>
              {on && <Check className="h-3.5 w-3.5" />} {lessonLabel(l)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
