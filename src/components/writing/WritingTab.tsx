import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Copy,
  FileText,
  History,
  Link2,
  LoaderCircle,
  PenLine,
  Pencil,
  RotateCcw,
  Sparkles,
  SpellCheck,
  Trash2,
  TriangleAlert,
  Wand2,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { getLang, t } from '../../i18n';
import { profileKey } from '../../profiles';
import { countWords, fetchWritingTopic, parseEssayReview, reviewEssay, type EssayReview } from '../../utils/ai';
import { generateId } from '../../utils/learningHelpers';
import { SpeakButton } from '../ui';

/* Короткое эссе AMIRNET: тема → 12 минут → 90–120 слов → разбор Claude. */

const LIMIT_SEC = 12 * 60;
const MAX_HISTORY = 30;
const MIN_WORDS = 90;
const MAX_WORDS = 120;

/** Связки, которые можно вставить в текст одним нажатием. */
const LINKERS = [
  'However,',
  'Furthermore,',
  'Moreover,',
  'Consequently,',
  'Therefore,',
  'Although',
  'In contrast,',
  'On the other hand,',
  'For instance,',
  'In conclusion,',
] as const;

interface Draft {
  topic: string;
  text: string;
  /** Когда начали писать (ms); null — таймер ещё не запущен. */
  startedAt: number | null;
  /** Когда отправили на проверку (ms) — таймер останавливается. */
  stoppedAt: number | null;
  /** Разбор текущего текста (id записи в истории). */
  reviewId: string | null;
}

interface EssayEntry {
  id: string;
  topic: string;
  text: string;
  review: EssayReview;
  createdAt: number;
  /** Сколько секунд писали (null — таймер не запускали). */
  seconds: number | null;
}

const EMPTY_DRAFT: Draft = { topic: '', text: '', startedAt: null, stoppedAt: null, reviewId: null };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const parseDraft = (v: unknown): Draft | null =>
  isRecord(v)
    ? {
        topic: typeof v.topic === 'string' ? v.topic : '',
        text: typeof v.text === 'string' ? v.text : '',
        startedAt: num(v.startedAt),
        stoppedAt: num(v.stoppedAt),
        reviewId: typeof v.reviewId === 'string' ? v.reviewId : null,
      }
    : null;

const parseHistory = (v: unknown): EssayEntry[] | null => {
  if (!Array.isArray(v)) return null;
  const out: EssayEntry[] = [];
  for (const e of v) {
    if (!isRecord(e) || typeof e.id !== 'string' || typeof e.text !== 'string') continue;
    const review = parseEssayReview(e.review);
    if (!review) continue;
    out.push({
      id: e.id,
      topic: typeof e.topic === 'string' ? e.topic : '',
      text: e.text,
      review,
      createdAt: num(e.createdAt) ?? Date.now(),
      seconds: num(e.seconds),
    });
  }
  return out;
};

const mmss = (sec: number): string => {
  const s = Math.abs(Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const formatDate = (ms: number): string =>
  new Date(ms).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'short' });

/** Состояние длины текста: цвет полосы, текста и подсказка. */
function lengthState(n: number): { bar: string; text: string; note: string } {
  if (n === 0) return { bar: 'bg-slate-300 dark:bg-slate-700', text: 'text-slate-500 dark:text-slate-400', note: t('Цель: 90–120 слов') };
  if (n < MIN_WORDS) {
    return {
      bar: 'bg-indigo-500',
      text: 'text-slate-500 dark:text-slate-400',
      note: t('До минимума: {0}', [MIN_WORDS - n]),
    };
  }
  if (n <= MAX_WORDS) return { bar: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400', note: t('Оптимальная длина ✓') };
  if (n <= 135) return { bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400', note: t('Чуть больше нормы') };
  return { bar: 'bg-coral-500', text: 'text-coral-600 dark:text-coral-400', note: t('Слишком длинно — сократите до 120') };
}

/** Цвет бейджа уровня по словам из разбора (ru/en). */
function levelTone(level: string): string {
  const l = level.toLowerCase();
  if (/продвин|advanced/.test(l)) return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (/выше|upper/.test(l)) return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300';
  if (/средн|intermediate/.test(l)) return 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}

function Section({ icon: Icon, title, tone, children }: { icon: typeof Check; title: string; tone: string; children: ReactNode }) {
  return (
    <section className="card space-y-3 p-5">
      <h3 className="flex items-center gap-2.5 font-semibold">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
          <Icon className="h-4 w-4" />
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Разбор эссе: итог, ошибки, лексика и связность, эталонный вариант. */
function ReviewView({ entry }: { entry: EssayEntry }) {
  const { review } = entry;
  const [copied, setCopied] = useState(false);
  const len = lengthState(review.wordCount);
  const inRange = review.wordCount >= MIN_WORDS && review.wordCount <= MAX_WORDS;
  const modelWords = countWords(review.model);

  const copy = (): void => {
    void navigator.clipboard?.writeText(review.model).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="animate-pop space-y-4">
      {/* 1. Итог */}
      <section className="card space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-[auto_1fr]">
          <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-950/50">
            <div className="text-xs text-slate-500 dark:text-slate-400">{t('Количество слов')}</div>
            <div className={`flex items-center gap-1.5 text-2xl font-bold tabular-nums ${len.text}`}>
              {review.wordCount}
              {inRange ? <Check className="h-5 w-5" /> : <TriangleAlert className="h-5 w-5" />}
            </div>
            <div className={`text-xs ${len.text}`}>{inRange ? t('В норме 90–120') : t('Норма: 90–120')}</div>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-950/50">
            <div className="text-xs text-slate-500 dark:text-slate-400">{t('Ориентировочный уровень AMIRNET')}</div>
            <div className="mt-1">
              <span className={`chip px-3 py-1 text-sm font-semibold ${levelTone(review.level)}`}>{review.level || '—'}</span>
            </div>
            {review.levelNote && <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{review.levelNote}</p>}
          </div>
        </div>
        <p className="text-[15px] leading-relaxed">{review.verdict}</p>
        {review.taskNote && <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{review.taskNote}</p>}
        {entry.seconds !== null && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            {t('Время написания: {0}', [mmss(entry.seconds)])}
            {entry.seconds > LIMIT_SEC && <span className="text-coral-600 dark:text-coral-400">{t('(больше 12 минут)')}</span>}
          </p>
        )}
      </section>

      {/* 2. Ошибки */}
      <Section
        icon={SpellCheck}
        title={t('Грамматика и орфография')}
        tone="bg-coral-50 text-coral-600 dark:bg-coral-500/10 dark:text-coral-300"
      >
        {review.errors.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
            <Check className="h-4 w-4" /> {t('Ошибок не найдено — отличная работа!')}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {review.errors.map((e, i) => (
              <li key={i} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2 text-[15px]">
                  <span className="rounded-md bg-coral-50 px-2 py-0.5 text-coral-700 line-through decoration-coral-400/70 dark:bg-coral-500/10 dark:text-coral-300">
                    {e.original}
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
                    {e.corrected}
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400">{e.explanation}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {/* 3. Лексика и связность */}
      <Section
        icon={Wand2}
        title={t('Лексика и связность')}
        tone="bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-300"
      >
        {review.vocabulary.length > 0 && (
          <ul className="space-y-2.5">
            {review.vocabulary.map((v, i) => (
              <li key={i} className="text-sm">
                <div className="flex flex-wrap items-center gap-2 text-[15px]">
                  <span className="text-slate-500 dark:text-slate-400">{v.original}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                  <b className="text-indigo-700 dark:text-indigo-300">{v.better}</b>
                </div>
                {v.note && <p className="mt-0.5 text-slate-600 dark:text-slate-400">{v.note}</p>}
              </li>
            ))}
          </ul>
        )}
        {review.cohesion && (
          <p className="flex gap-2.5 rounded-xl bg-slate-50 px-3.5 py-3 text-sm leading-relaxed dark:bg-slate-950/50">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <span>{review.cohesion}</span>
          </p>
        )}
      </Section>

      {/* 4. Эталонный вариант */}
      <Section
        icon={Sparkles}
        title={t('Эталонный вариант (на высший балл)')}
        tone="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300"
      >
        <blockquote className="whitespace-pre-line rounded-r-xl border-l-[3px] border-emerald-500 bg-emerald-50/60 px-4 py-3 text-[16px] leading-[1.65] text-slate-800 dark:bg-emerald-500/5 dark:text-slate-100">
          {review.model}
        </blockquote>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('Слов: {0}', [modelWords])}</span>
          <span className="ml-auto flex items-center gap-1">
            <SpeakButton text={review.model} size="sm" title={t('Прослушать')} />
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" onClick={copy}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? t('Скопировано') : t('Копировать')}
            </button>
          </span>
        </div>
      </Section>
    </div>
  );
}

export function WritingTab() {
  const { profile } = useStore();
  const [draft, setDraft] = useLocalStorage<Draft>(profileKey(profile, 'writing.draft.v1'), EMPTY_DRAFT, parseDraft);
  const [history, setHistory] = useLocalStorage<EssayEntry[]>(profileKey(profile, 'writing.history.v1'), [], parseHistory);
  const [now, setNow] = useState(() => Date.now());
  const [topicBusy, setTopicBusy] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [editingTopic, setEditingTopic] = useState(false);
  const [linkersOpen, setLinkersOpen] = useState(true);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const running = draft.startedAt !== null && draft.stoppedAt === null;
  useEffect(() => {
    if (!running) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!confirmDelete) return undefined;
    const id = window.setTimeout(() => setConfirmDelete(null), 3000);
    return () => window.clearTimeout(id);
  }, [confirmDelete]);

  const elapsed = draft.startedAt === null ? 0 : ((draft.stoppedAt ?? now) - draft.startedAt) / 1000;
  const left = LIMIT_SEC - elapsed;
  const words = useMemo(() => countWords(draft.text), [draft.text]);
  const len = lengthState(words);
  const current = history.find((e) => e.id === draft.reviewId) ?? null;
  const opened = history.find((e) => e.id === openId) ?? null;
  const shown = opened ?? current;
  const canCheck = words > 0 && !reviewBusy;

  const timerTone =
    draft.startedAt === null
      ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
      : left < 30
        ? 'bg-coral-50 text-coral-700 ring-1 ring-coral-300 dark:bg-coral-500/10 dark:text-coral-300 dark:ring-coral-500/40'
        : left < 120
          ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-300 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/40'
          : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300';

  const newTopic = async (): Promise<void> => {
    setTopicBusy(true);
    setError(null);
    try {
      const recent = [draft.topic, ...history.map((e) => e.topic)].filter(Boolean);
      const { topic } = await fetchWritingTopic(recent);
      setDraft({ ...EMPTY_DRAFT, topic });
      setOpenId(null);
      setEditingTopic(false);
    } catch {
      setError(t('Не удалось получить тему — проверьте интернет и попробуйте ещё раз.'));
    } finally {
      setTopicBusy(false);
    }
  };

  const onText = (text: string): void => {
    setDraft((d) => ({
      ...d,
      text,
      // Таймер стартует с первой буквы, как на экзамене после прочтения задания.
      startedAt: d.startedAt ?? (text.trim() ? Date.now() : null),
    }));
    setNow(Date.now());
  };

  /** Вставляет связку в место курсора, с пробелом перед ней при необходимости. */
  const insertLinker = (word: string): void => {
    const el = textRef.current;
    const text = draft.text;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const before = text.slice(0, start);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    const insert = `${pad}${word} `;
    onText(before + insert + text.slice(end));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = start + insert.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const check = async (): Promise<void> => {
    if (!canCheck) return;
    setReviewBusy(true);
    setError(null);
    const stoppedAt = draft.stoppedAt ?? Date.now();
    setDraft((d) => ({ ...d, stoppedAt: d.stoppedAt ?? stoppedAt }));
    try {
      const review = await reviewEssay(draft.topic.trim(), draft.text.trim(), getLang());
      const entry: EssayEntry = {
        id: generateId(),
        topic: draft.topic.trim(),
        text: draft.text.trim(),
        review,
        createdAt: Date.now(),
        seconds: draft.startedAt === null ? null : Math.round((stoppedAt - draft.startedAt) / 1000),
      };
      setHistory((h) => [entry, ...h].slice(0, MAX_HISTORY));
      setDraft((d) => ({ ...d, reviewId: entry.id }));
      setOpenId(null);
      requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch {
      setDraft((d) => ({ ...d, stoppedAt: null }));
      setError(t('Не удалось проверить текст — проверьте интернет и попробуйте ещё раз. Текст сохранён.'));
    } finally {
      setReviewBusy(false);
    }
  };

  const restart = (): void => {
    setDraft((d) => ({ ...EMPTY_DRAFT, topic: d.topic }));
    setOpenId(null);
    setError(null);
  };

  const openEntry = (id: string): void => {
    setOpenId(id === draft.reviewId ? null : id);
    requestAnimationFrame(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const deleteEntry = (id: string): void => {
    setHistory((h) => h.filter((e) => e.id !== id));
    if (openId === id) setOpenId(null);
    setConfirmDelete(null);
  };

  return (
    <div className="grid items-start gap-6 pb-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        {/* ---- Тема: карточка-задание ---- */}
        <section className="card space-y-4 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto flex items-center gap-2 font-semibold">
              <FileText className="h-5 w-5 text-indigo-500" /> {t('Тема')}
            </h2>
            <span className="chip bg-indigo-50 py-1 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
              <Clock className="h-3.5 w-3.5" /> {t('12 минут · 90–120 слов')}
            </span>
            <button type="button" className="btn-secondary px-3 py-1.5" onClick={() => void newTopic()} disabled={topicBusy || reviewBusy}>
              {topicBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {t('Новая тема')}
            </button>
          </div>

          {editingTopic ? (
            <div className="space-y-2">
              <textarea
                className="input min-h-[96px] resize-y text-[16px] leading-relaxed"
                value={draft.topic}
                onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))}
                placeholder={t('Вставьте тему, например от учителя')}
                aria-label={t('Тема')}
                autoFocus
              />
              <button type="button" className="btn-primary px-3 py-1.5" onClick={() => setEditingTopic(false)}>
                <Check className="h-4 w-4" /> {t('Готово')}
              </button>
            </div>
          ) : draft.topic.trim() ? (
            <div className="group relative">
              <blockquote className="whitespace-pre-line rounded-r-xl border-l-[3px] border-indigo-500 bg-slate-50 px-5 py-4 pr-12 text-[16.5px] leading-[1.6] text-slate-800 dark:bg-slate-950/50 dark:text-slate-100">
                {draft.topic}
              </blockquote>
              <button
                type="button"
                className="icon-btn absolute right-1.5 top-1.5 h-8 w-8 opacity-70 group-hover:opacity-100"
                onClick={() => setEditingTopic(true)}
                aria-label={t('Изменить тему')}
                title={t('Изменить тему')}
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 px-5 py-6 text-center dark:border-slate-700">
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('Получите тему в стиле AMIRNET или вставьте свою — например, от учителя.')}</p>
              <button type="button" className="btn-ghost mt-2 px-3 py-1.5 text-indigo-600 dark:text-indigo-300" onClick={() => setEditingTopic(true)}>
                <Pencil className="h-4 w-4" /> {t('Вставить свою тему')}
              </button>
            </div>
          )}
        </section>

        {/* ---- Текст ---- */}
        <section className="card space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <PenLine className="h-5 w-5 text-indigo-500" /> {t('Ваш текст')}
            </h2>
            <div
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold tabular-nums transition-colors ${timerTone}`}
              title={t('Таймер запускается с первой буквы')}
              role="timer"
            >
              <Clock className="h-4 w-4" />
              {left < 0 ? `+${mmss(left)}` : mmss(left)}
            </div>
          </div>

          {/* Связки */}
          <div>
            <button
              type="button"
              className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              onClick={() => setLinkersOpen((o) => !o)}
              aria-expanded={linkersOpen}
            >
              <Link2 className="h-3.5 w-3.5" /> {t('Слова-связки')}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${linkersOpen ? 'rotate-180' : ''}`} />
            </button>
            {linkersOpen && (
              <div className="scroll-strip -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
                {LINKERS.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => insertLinker(w)}
                    className="chip shrink-0 border border-slate-200 bg-white py-1 text-slate-600 transition hover:border-indigo-400 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:text-indigo-300"
                    title={t('Вставить в текст')}
                  >
                    {w.replace(/,$/, '')}
                  </button>
                ))}
              </div>
            )}
          </div>

          <textarea
            ref={textRef}
            className="block min-h-[240px] w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 font-serif text-[16px] leading-[1.7] text-slate-900 outline-none transition placeholder:font-sans placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:shadow-[0_0_0_3px_rgba(99,102,241,0.15)] dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-indigo-500 dark:focus:bg-slate-950/60"
            value={draft.text}
            onChange={(e) => onText(e.target.value)}
            placeholder={t('Пишите по-английски. Таймер на 12 минут запустится с первой буквы.')}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="sentences"
            aria-label={t('Ваш текст')}
          />

          {/* Длина текста */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="font-semibold tabular-nums">
                {t('Слов: {0}', [words])}
                <span className="font-normal text-slate-400"> / 90–120</span>
              </span>
              <span className={`text-xs font-medium ${len.text}`}>{len.note}</span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" aria-hidden="true">
              <div
                className={`h-full rounded-full transition-all duration-300 ${len.bar}`}
                style={{ width: `${Math.min(100, (words / MAX_WORDS) * 100)}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {(draft.text || draft.startedAt !== null) && (
              <button type="button" className="btn-ghost mr-auto" onClick={restart} disabled={reviewBusy}>
                <RotateCcw className="h-4 w-4" /> {t('Начать заново')}
              </button>
            )}
            <button
              type="button"
              onClick={() => void check()}
              disabled={!canCheck}
              className={`btn px-6 font-semibold transition-all duration-300 ${
                canCheck
                  ? 'bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-[0_6px_20px_-6px_rgba(99,102,241,0.65)] hover:brightness-110'
                  : reviewBusy
                    ? 'bg-indigo-600 text-white'
                    : 'cursor-not-allowed bg-slate-200 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
              }`}
            >
              {reviewBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {reviewBusy ? t('Claude проверяет…') : t('Проверить')}
            </button>
          </div>
          {reviewBusy && <p className="text-right text-xs text-slate-500 dark:text-slate-400">{t('Разбор занимает до минуты.')}</p>}
          {error && (
            <p className="flex items-center gap-2 text-sm text-coral-600 dark:text-coral-400">
              <TriangleAlert className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
        </section>

        {/* ---- Разбор ---- */}
        <div ref={resultRef} className="scroll-mt-4 lg:scroll-mt-56">
          {shown && (
            <div className="space-y-4">
              {opened && (
                <div className="flex items-start justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-100">
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold">{t('Из истории · {0}', [formatDate(opened.createdAt)])}</div>
                    {opened.topic && <div className="italic">{opened.topic}</div>}
                    <details>
                      <summary className="cursor-pointer text-xs text-indigo-700 dark:text-indigo-300">{t('Показать мой текст')}</summary>
                      <p className="mt-1 whitespace-pre-line font-serif">{opened.text}</p>
                    </details>
                  </div>
                  <button type="button" className="icon-btn h-7 w-7 shrink-0" onClick={() => setOpenId(null)} aria-label={t('Закрыть')}>
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              <ReviewView key={shown.id} entry={shown} />
            </div>
          )}
        </div>
      </div>

      {/* ---- Мои эссе ---- */}
      <aside className="lg:sticky lg:top-[13.5rem]">
        <section className="card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <History className="h-5 w-5 text-indigo-500" /> {t('Мои эссе')}
            {history.length > 0 && (
              <span className="chip ml-auto bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{history.length}</span>
            )}
          </h2>
          {history.length === 0 ? (
            <div className="flex flex-col items-center px-2 py-8 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-indigo-50 text-indigo-500 dark:bg-indigo-500/10 dark:text-indigo-300">
                <PenLine className="h-6 w-6" />
              </div>
              <div className="font-semibold">{t('Пока нет проверенных эссе')}</div>
              <p className="mt-1 max-w-[16rem] text-sm text-slate-500 dark:text-slate-400">
                {t('Напишите ответ на 90–120 слов и нажмите «Проверить» — Claude подробно разберёт текст.')}
              </p>
            </div>
          ) : (
            <ul className="max-h-[60vh] space-y-2 overflow-y-auto pr-0.5">
              {history.map((e) => {
                const active = shown?.id === e.id;
                const inRange = e.review.wordCount >= MIN_WORDS && e.review.wordCount <= MAX_WORDS;
                return (
                  <li key={e.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => openEntry(e.id)}
                      className={`w-full rounded-xl border px-3 py-2.5 pr-10 text-left transition ${
                        active
                          ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500/60 dark:bg-indigo-500/10'
                          : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:border-indigo-500/40 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="text-xs text-slate-500 dark:text-slate-400">{formatDate(e.createdAt)}</div>
                      <div className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug">{e.topic || t('Без темы')}</div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span
                          className={`chip ${
                            inRange
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                          }`}
                        >
                          {t('Слов: {0}', [e.review.wordCount])}
                        </span>
                        {e.review.level && <span className={`chip ${levelTone(e.review.level)}`}>{e.review.level}</span>}
                      </div>
                    </button>
                    {confirmDelete === e.id ? (
                      <button
                        type="button"
                        className="chip animate-pop absolute right-2 top-2 bg-coral-500 px-2 py-1 text-white"
                        onClick={() => deleteEntry(e.id)}
                      >
                        {t('Удалить?')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="icon-btn absolute right-1.5 top-1.5 h-8 w-8 opacity-100 hover:!text-coral-600 sm:opacity-0 sm:focus:opacity-100 sm:group-hover:opacity-100"
                        onClick={() => setConfirmDelete(e.id)}
                        aria-label={t('Удалить')}
                        title={t('Удалить')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
