import { useEffect, useState } from 'react';
import { ArrowLeftRight, CalendarDays, Lightbulb, Pencil, Quote, Trash2 } from 'lucide-react';
import type { WordItem } from '../../types';
import { getWordStatus } from '../../utils/learningHelpers';
import { SpeakButton, Stars, StatusBadge, TagBadge } from '../ui';

import { t } from '../../i18n';
interface WordCardProps {
  word: WordItem;
  /** Подписи уроков, к которым относится слово. */
  lessonNames?: string[];
  onEdit: (word: WordItem) => void;
  onDelete: (word: WordItem) => void;
}

export function WordCard({ word, lessonNames = [], onEdit, onDelete }: WordCardProps) {
  const status = getWordStatus(word);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!confirmDelete) return undefined;
    const id = window.setTimeout(() => setConfirmDelete(false), 3000);
    return () => window.clearTimeout(id);
  }, [confirmDelete]);
  return (
    <article className="card group flex flex-col gap-3 p-4 transition hover:border-indigo-200 dark:hover:border-indigo-500/40">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1">
            <h3 className="truncate text-lg font-semibold tracking-tight">{word.english}</h3>
            <SpeakButton text={word.english} size="sm" title={t('Озвучить слово')} />
            <SpeakButton text={word.english} size="sm" slow title={t('Медленно')} />
          </div>
          {word.transcription && (
            <p className="font-mono text-xs text-slate-400 dark:text-slate-500">{word.transcription}</p>
          )}
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {word.translations.length ? word.translations.join(', ') : <em className="text-coral-500">{t('нет перевода')}</em>}
          </p>
        </div>
        <div className="flex shrink-0 gap-0.5 opacity-100 transition sm:opacity-60 sm:group-hover:opacity-100">
          <button type="button" className="icon-btn" onClick={() => onEdit(word)} aria-label={t('Редактировать')} title={t('Редактировать')}>
            <Pencil className="h-4 w-4" />
          </button>
          {confirmDelete ? (
            <button
              type="button"
              className="chip animate-pop bg-coral-500 px-2.5 py-1 text-white hover:bg-coral-600"
              onClick={() => onDelete(word)}
            >
              <Trash2 className="h-3.5 w-3.5" />{' '}{t('Удалить?')}</button>
          ) : (
            <button
              type="button"
              className="icon-btn hover:!text-coral-600"
              onClick={() => setConfirmDelete(true)}
              aria-label={t('Удалить')}
              title={t('Удалить')}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {word.association && (
        <p className="flex gap-2 text-sm text-slate-600 dark:text-slate-300">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span>{word.association}</span>
        </p>
      )}
      {word.example && (
        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm italic text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
          <Quote className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" />
          <span className="flex-1">{word.example}</span>
          <SpeakButton text={word.example} size="sm" title={t('Озвучить пример')} className="-my-1" />
        </div>
      )}
      {word.related && (
        <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
          {word.related}
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <TagBadge tag={word.tag} />
        <StatusBadge status={status} />
        {lessonNames.map((name) => (
          <span key={name} className="chip bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
            <CalendarDays className="h-3 w-3" /> {name}
          </span>
        ))}
        <span className="ml-auto flex items-center gap-2">
          {word.wrongCount > 0 && (
            <span className="text-xs text-coral-500" title={t('Ошибок')}>
              ✗ {word.wrongCount}
            </span>
          )}
          <Stars level={word.level} />
        </span>
      </div>
    </article>
  );
}
