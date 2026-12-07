import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  FileText,
  History,
  Link2,
  LoaderCircle,
  PenLine,
  RotateCcw,
  Sparkles,
  Trash2,
  TriangleAlert,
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

/** Цвет и подпись счётчика слов по нормам экзамена. */
function wordStatus(n: number): { tone: string; note: string } {
  if (n === 0) return { tone: 'text-slate-400', note: t('Норма: 90–120 слов') };
  if (n < 80) return { tone: 'text-coral-600 dark:text-coral-400', note: t('Слишком коротко — нужно 90–120 слов') };
  if (n > 135) return { tone: 'text-coral-600 dark:text-coral-400', note: t('Слишком длинно — нужно 90–120 слов') };
  if (n < 90) return { tone: 'text-amber-600 dark:text-amber-400', note: t('Чуть меньше нормы 90–120') };
  if (n > 120) return { tone: 'text-amber-600 dark:text-amber-400', note: t('Чуть больше нормы 90–120') };
  return { tone: 'text-emerald-600 dark:text-emerald-400', note: t('В норме') };
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="card space-y-3 p-5">
      <h3 className="flex items-center gap-2 font-semibold">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Разбор эссе в четыре блока, как на консультации у репетитора. */
function ReviewView({ entry }: { entry: EssayEntry }) {
  const { review } = entry;
  const [copied, setCopied] = useState(false);
  const status = wordStatus(review.wordCount);
  const modelWords = countWords(review.model);

  const copy = (): void => {
    void navigator.clipboard?.writeText(review.model).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div className="space-y-4">
      <Section n={1} title={t('Общая оценка')}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
            <div className="text-xs text-slate-500">{t('Количество слов')}</div>
            <div className={`text-2xl font-bold tabular-nums ${status.tone}`}>{review.wordCount}</div>
            <div className={`text-xs ${status.tone}`}>{status.note}</div>
          </div>
          <div className="rounded-xl bg-slate-50 px-4 py-3 sm:col-span-2 dark:bg-slate-800/60">
            <div className="text-xs text-slate-500">{t('Ориентировочный уровень AMIRNET')}</div>
            <div className="text-xl font-bold text-indigo-700 dark:text-indigo-300">{review.level || '—'}</div>
            {review.levelNote && <div className="text-sm text-slate-600 dark:text-slate-300">{review.levelNote}</div>}
          </div>
        </div>
        <p className="text-sm leading-relaxed">{review.verdict}</p>
        {review.taskNote && <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{review.taskNote}</p>}
        {entry.seconds !== null && (
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            {t('Время написания: {0}', [mmss(entry.seconds)])}
            {entry.seconds > LIMIT_SEC && <span className="text-coral-600 dark:text-coral-400">{t('(больше 12 минут)')}</span>}
          </p>
        )}
      </Section>

      <Section n={2} title={t('Ошибки: грамматика, орфография, пунктуация')}>
        {review.errors.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
            <Check className="h-4 w-4" /> {t('Ошибок не найдено — отличная работа!')}
          </p>
        ) : (
          <ul className="space-y-3">
            {review.errors.map((e, i) => (
              <li key={i} className="space-y-1 border-l-2 border-coral-300 pl-3 text-sm dark:border-coral-500/50">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-coral-600 line-through decoration-coral-400 dark:text-coral-400">❌ {e.original}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">✅ {e.corrected}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{e.explanation}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section n={3} title={t('Лексика и связность')}>
        {review.vocabulary.length > 0 && (
          <ul className="space-y-2">
            {review.vocabulary.map((v, i) => (
              <li key={i} className="text-sm">
                <span className="text-slate-500">{v.original}</span>
                <ArrowRight className="mx-1.5 inline h-3.5 w-3.5 text-slate-400" />
                <b className="text-indigo-700 dark:text-indigo-300">{v.better}</b>
                {v.note && <span className="text-slate-600 dark:text-slate-300"> — {v.note}</span>}
              </li>
            ))}
          </ul>
        )}
        {review.cohesion && (
          <p className="flex gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-sm leading-relaxed dark:bg-slate-800/60">
            <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
            <span>{review.cohesion}</span>
          </p>
        )}
      </Section>

      <Section n={4} title={t('Эталонный вариант (на высший балл)')}>
        <p className="whitespace-pre-line rounded-xl bg-emerald-50 px-4 py-3 text-[15px] leading-relaxed text-slate-800 dark:bg-emerald-500/10 dark:text-slate-100">
          {review.model}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>{t('Слов: {0}', [modelWords])}</span>
          <span className="ml-auto flex items-center gap-1">
            <SpeakButton text={review.model} size="sm" title={t('Прослушать')} />
            <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={copy}>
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

  const running = draft.startedAt !== null && draft.stoppedAt === null;
  useEffect(() => {
    if (!running) return undefined;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const elapsed = draft.startedAt === null ? 0 : ((draft.stoppedAt ?? now) - draft.startedAt) / 1000;
  const left = LIMIT_SEC - elapsed;
  const words = useMemo(() => countWords(draft.text), [draft.text]);
  const status = wordStatus(words);
  const current = history.find((e) => e.id === draft.reviewId) ?? null;
  const opened = history.find((e) => e.id === openId) ?? null;
  const shown = opened ?? current;

  const newTopic = async (): Promise<void> => {
    setTopicBusy(true);
    setError(null);
    try {
      const recent = [draft.topic, ...history.map((e) => e.topic)].filter(Boolean);
      const { topic } = await fetchWritingTopic(recent);
      setDraft({ ...EMPTY_DRAFT, topic });
      setOpenId(null);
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

  const check = async (): Promise<void> => {
    if (!draft.text.trim() || reviewBusy) return;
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

  const deleteEntry = (id: string): void => {
    setHistory((h) => h.filter((e) => e.id !== id));
    if (openId === id) setOpenId(null);
    setConfirmDelete(null);
  };

  return (
    <div className="grid gap-6 pb-4 lg:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-4">
        {/* ---- Тема ---- */}
        <section className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <FileText className="h-5 w-5 text-indigo-500" /> {t('Тема')}
            </h2>
            <span className="chip bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
              {t('12 минут · 90–120 слов')}
            </span>
          </div>
          <textarea
            className="input min-h-[72px] resize-y text-[15px] leading-relaxed"
            value={draft.topic}
            onChange={(e) => setDraft((d) => ({ ...d, topic: e.target.value }))}
            placeholder={t('Нажмите «Новая тема» или вставьте свою, например от учителя')}
            aria-label={t('Тема')}
          />
          <button type="button" className="btn-secondary" onClick={() => void newTopic()} disabled={topicBusy || reviewBusy}>
            {topicBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {t('Новая тема')}
          </button>
        </section>

        {/* ---- Текст ---- */}
        <section className="card space-y-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold">
              <PenLine className="h-5 w-5 text-indigo-500" /> {t('Ваш текст')}
            </h2>
            <div
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-sm font-semibold tabular-nums ${
                draft.startedAt === null
                  ? 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                  : left < 0
                    ? 'bg-coral-50 text-coral-700 dark:bg-coral-500/10 dark:text-coral-300'
                    : left < 120
                      ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                      : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300'
              }`}
              title={t('Таймер запускается с первой буквы')}
            >
              <Clock className="h-4 w-4" />
              {left < 0 ? t('Время вышло: +{0}', [mmss(left)]) : mmss(left)}
            </div>
          </div>
          <textarea
            className="input min-h-[260px] resize-y font-serif text-[16px] leading-relaxed"
            value={draft.text}
            onChange={(e) => onText(e.target.value)}
            placeholder={t('Пишите по-английски. Таймер на 12 минут запустится с первой буквы.')}
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="sentences"
            aria-label={t('Ваш текст')}
          />
          <div className="flex flex-wrap items-center gap-3">
            <span className={`text-sm font-semibold tabular-nums ${status.tone}`}>
              {t('Слов: {0}', [words])} · <span className="font-normal">{status.note}</span>
            </span>
            <span className="ml-auto flex gap-2">
              {(draft.text || draft.startedAt !== null) && (
                <button type="button" className="btn-ghost" onClick={restart} disabled={reviewBusy}>
                  <RotateCcw className="h-4 w-4" /> {t('Начать заново')}
                </button>
              )}
              <button type="button" className="btn-primary" onClick={() => void check()} disabled={!draft.text.trim() || reviewBusy}>
                {reviewBusy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {reviewBusy ? t('Claude проверяет…') : t('Проверить')}
              </button>
            </span>
          </div>
          {reviewBusy && <p className="text-xs text-slate-500">{t('Разбор занимает до минуты.')}</p>}
          {error && (
            <p className="flex items-center gap-2 text-sm text-coral-600 dark:text-coral-400">
              <TriangleAlert className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
        </section>

        {/* ---- Разбор ---- */}
        {shown && (
          <div className="space-y-3">
            {opened && (
              <div className="flex items-start justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-100">
                <div className="min-w-0 space-y-1">
                  <div className="font-semibold">{t('Из истории · {0}', [new Date(opened.createdAt).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'ru-RU')])}</div>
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

      {/* ---- История ---- */}
      <aside className="space-y-3 lg:sticky lg:top-[13.5rem] lg:self-start">
        <section className="card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <History className="h-5 w-5 text-indigo-500" /> {t('Мои эссе')}
            <span className="text-sm font-normal text-slate-400">{history.length}</span>
          </h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">{t('Здесь появятся проверенные тексты с разбором.')}</p>
          ) : (
            <ul className="max-h-[60vh] space-y-1.5 overflow-y-auto">
              {history.map((e) => {
                const active = shown?.id === e.id;
                return (
                  <li key={e.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setOpenId(e.id === draft.reviewId ? null : e.id)}
                      className={`min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left text-sm transition ${
                        active ? 'bg-indigo-50 dark:bg-indigo-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="truncate font-medium">{e.topic || t('Без темы')}</div>
                      <div className="text-xs text-slate-500">
                        {new Date(e.createdAt).toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'ru-RU')} · {t('Слов: {0}', [e.review.wordCount])}
                        {e.review.level && ` · ${e.review.level}`}
                      </div>
                    </button>
                    {confirmDelete === e.id ? (
                      <button type="button" className="chip bg-coral-500 px-2 py-1 text-white" onClick={() => deleteEntry(e.id)}>
                        {t('Удалить?')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="icon-btn h-8 w-8 shrink-0 hover:!text-coral-600"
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
