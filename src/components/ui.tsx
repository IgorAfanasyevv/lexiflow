import { useEffect, type ReactNode } from 'react';
import { Snail, Star, Volume2, X, type LucideIcon } from 'lucide-react';
import type { SRSLevel, WordStatus, WordTag } from '../types';
import { blurActive, useHotkeys } from '../hooks/useHotkeys';
import { SPEECH_RATE, useSpeech } from '../hooks/useSpeech';

import { t } from '../i18n';
/* ---------- Звёзды прогресса 0–5 ---------- */

export function Stars({ level, className = '' }: { level: SRSLevel; className?: string }) {
  return (
    <div className={`flex items-center gap-0.5 ${className}`} title={t('Уровень {0} из 5', [level])} aria-label={t('Уровень {0} из 5', [level])}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={`h-3.5 w-3.5 ${i <= level ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-600'}`}
        />
      ))}
    </div>
  );
}

/* ---------- Кнопка озвучки ---------- */

interface SpeakButtonProps {
  text: string;
  title?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  /** Замедленная озвучка (иконка улитки). */
  slow?: boolean;
}

export function SpeakButton({ text, title, size = 'md', className = '', slow = false }: SpeakButtonProps) {
  const { speak, supported } = useSpeech();
  const box = size === 'sm' ? 'h-9 w-9 md:h-7 md:w-7' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const icon = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';
  const label = title ?? (slow ? t('Медленно') : t('Озвучить'));
  const Icon = slow ? Snail : Volume2;
  return (
    <button
      type="button"
      title={supported ? label : t('Озвучка не поддерживается браузером')}
      aria-label={label}
      disabled={!supported || !text.trim()}
      onClick={(e) => {
        e.stopPropagation();
        blurActive();
        speak(text, 'en-US', slow ? SPEECH_RATE.slow : SPEECH_RATE.normal);
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-indigo-600 transition hover:bg-indigo-50 disabled:opacity-40 dark:text-indigo-400 dark:hover:bg-indigo-500/10 ${box} ${className}`}
    >
      <Icon className={icon} />
    </button>
  );
}

/* ---------- Модальное окно ---------- */

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function Modal({ open, title, onClose, children, footer }: ModalProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="card flex max-h-[92vh] max-h-[92dvh] w-full max-w-2xl animate-pop flex-col rounded-b-none sm:rounded-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t('Закрыть')}>
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-4 dark:border-slate-800">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Прогресс-бар ---------- */

type Tone = 'indigo' | 'emerald' | 'coral' | 'amber';
const TONE_BG: Readonly<Record<Tone, string>> = {
  indigo: 'bg-indigo-500',
  emerald: 'bg-emerald-500',
  coral: 'bg-coral-500',
  amber: 'bg-amber-500',
};

export function ProgressBar({
  value,
  max,
  tone = 'indigo',
  className = '',
}: {
  value: number;
  max: number;
  tone?: Tone;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={`h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 ${className}`}>
      <div className={`h-full rounded-full transition-all duration-500 ${TONE_BG[tone]}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ---------- Варианты ответа (горячие клавиши 1–4) ---------- */

interface OptionGridProps {
  options: string[];
  picked: number | null;
  correctIndex: number;
  onSelect: (index: number) => void;
  disabled?: boolean;
}

export function OptionGrid({ options, picked, correctIndex, onSelect, disabled = false }: OptionGridProps) {
  const locked = disabled || picked !== null;

  useHotkeys((e) => {
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= options.length) {
      e.preventDefault();
      onSelect(n - 1);
    }
  }, !locked);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map((option, i) => {
        let tone =
          'border-slate-200 bg-white hover:border-indigo-400 hover:bg-indigo-50/60 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-indigo-500/10';
        if (picked !== null) {
          if (i === correctIndex) {
            tone = 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300';
          } else if (i === picked) {
            tone = 'border-coral-500 bg-coral-50 text-coral-700 animate-shake dark:bg-coral-500/10 dark:text-coral-300';
          } else {
            tone = 'border-slate-200 bg-white opacity-50 dark:border-slate-700 dark:bg-slate-900';
          }
        }
        return (
          <button
            key={`${i}-${option}`}
            type="button"
            disabled={locked}
            onClick={() => {
              blurActive();
              onSelect(i);
            }}
            className={`flex min-h-[3.25rem] items-center gap-3 rounded-xl border-2 px-4 py-3 text-left text-sm font-medium transition disabled:cursor-default sm:text-base ${tone}`}
          >
            <span className="kbd shrink-0">{i + 1}</span>
            <span>{option}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Плитка статистики ---------- */

export function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  accent = 'text-indigo-600 bg-indigo-50 dark:bg-indigo-500/10 dark:text-indigo-300',
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: string;
}) {
  return (
    <div className="card flex flex-col items-start gap-2 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4">
      <div className={`flex h-9 w-9 shrink-0 sm:h-10 sm:w-10 items-center justify-center rounded-xl ${accent}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium leading-snug text-slate-500 sm:truncate dark:text-slate-400">{label}</div>
        <div className="text-xl font-bold leading-tight">{value}</div>
        {hint && <div className="text-xs leading-snug text-slate-400 sm:truncate">{hint}</div>}
      </div>
    </div>
  );
}

/* ---------- Пустое состояние ---------- */

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="font-semibold">{title}</h3>
      {text && <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">{text}</p>}
      {action}
    </div>
  );
}

/* ---------- Метки тегов и статусов ---------- */

const TAG_STYLE: Readonly<Record<WordTag, string>> = {
  'B1-B2': 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  'C1-C2': 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300',
  'Linking Words': 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300',
  'Трудные': 'bg-coral-50 text-coral-700 dark:bg-coral-500/10 dark:text-coral-300',
};

export function TagBadge({ tag }: { tag: WordTag }) {
  return <span className={`chip ${TAG_STYLE[tag]}`}>{t(tag)}</span>;
}

export const STATUS_META: Readonly<Record<WordStatus, { label: string; className: string }>> = {
  new: { get label() { return t('Новое'); }, className: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  learning: { get label() { return t('В процессе'); }, className: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300' },
  learned: { get label() { return t('Выучено'); }, className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' },
  hard: { get label() { return t('Трудное'); }, className: 'bg-coral-50 text-coral-700 dark:bg-coral-500/10 dark:text-coral-300' },
};

export function StatusBadge({ status }: { status: WordStatus }) {
  const meta = STATUS_META[status];
  return <span className={`chip ${meta.className}`}>{meta.label}</span>;
}

/* ---------- Плашка обратной связи ---------- */

export function FeedbackBox({
  tone,
  title,
  children,
}: {
  tone: 'success' | 'warning' | 'error';
  title: string;
  children?: ReactNode;
}) {
  const style =
    tone === 'success'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
      : tone === 'warning'
        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200'
        : 'border-coral-200 bg-coral-50 text-coral-900 dark:border-coral-500/30 dark:bg-coral-500/10 dark:text-coral-200';
  return (
    <div className={`animate-pop rounded-xl border px-4 py-3 text-sm ${style}`}>
      <div className="font-semibold">{title}</div>
      {children && <div className="mt-1 space-y-1">{children}</div>}
    </div>
  );
}

export function HotkeyHint({ items }: { items: Array<[string, string]> }) {
  return (
    <div className="hidden flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-400 md:flex">
      {items.map(([key, label]) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <span className="kbd">{key}</span>
          {label}
        </span>
      ))}
    </div>
  );
}
