import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ImagePlus, ListPlus, LoaderCircle, RotateCcw } from 'lucide-react';
import type { WordDraft } from '../../types';
import { aiEnabled, fetchAssociations } from '../../utils/ai';
import { estimateLevel } from '../../utils/level';
import { buildDraft, extractCandidates, mapLimit, recognizeImage, type Candidate } from '../../utils/photoImport';
import { Modal, ProgressBar } from '../ui';

import { t } from '../../i18n';
interface PhotoImportModalProps {
  open: boolean;
  existingWords: readonly string[];
  onClose: () => void;
  onImport: (drafts: WordDraft[]) => void;
}

type Step = 'pick' | 'ocr' | 'select' | 'filling';

interface Row extends Candidate {
  id: number;
  checked: boolean;
  /** Пользователь сам ставил/снимал галочку — автоматически не трогаем. */
  touched: boolean;
  level: string | null;
}

export function PhotoImportModal({ open, existingWords, onClose, onImport }: PhotoImportModalProps) {
  const [step, setStep] = useState<Step>('pick');
  const [status, setStatus] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [done, setDone] = useState(0);
  const [aiStage, setAiStage] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const runId = useRef(0);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const reset = (): void => {
    runId.current += 1;
    setStep('pick');
    setError(null);
    setText('');
    setRows([]);
    setPreview(null);
    setProgress(0);
    setDone(0);
    setAiStage(false);
  };

  const close = (): void => {
    reset();
    onClose();
  };

  /** Список кандидатов из текста + фоновое определение уровня (базовые слова снимаем с галочки). */
  const buildRows = (source: string): void => {
    const candidates = extractCandidates(source, existingWords);
    const id = ++runId.current;
    const next: Row[] = candidates.map((c, i) => ({ ...c, id: i, checked: true, touched: false, level: null }));
    setRows(next);
    void mapLimit(next, 6, async (row) => {
      if (row.translation) return;
      const level = await estimateLevel(row.english);
      if (runId.current !== id) return;
      setRows((prev) =>
        prev.map((r) =>
          r.id !== row.id
            ? r
            : {
                ...r,
                level: level?.label ?? null,
                checked: r.touched ? r.checked : !(level?.label.includes('A1') ?? false),
              },
        ),
      );
    });
  };

  const handleFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setError(null);
    setPreview(URL.createObjectURL(file));
    setStep('ocr');
    setStatus(t('Загружаю распознаватель…'));
    setProgress(0);
    try {
      const recognized = await recognizeImage(file, (s, p) => {
        setStatus(s);
        setProgress(p);
      });
      setText(recognized);
      buildRows(recognized);
      setStep('select');
    } catch {
      setError(t('Не удалось распознать фото. Проверьте интернет (в первый раз нужно скачать модели) и попробуйте ещё раз.'));
      setStep('pick');
    }
  };

  const selected = useMemo(() => rows.filter((r) => r.checked && r.english.trim()), [rows]);

  const update = (id: number, patch: Partial<Row>): void =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const setAll = (checked: boolean): void => setRows((prev) => prev.map((r) => ({ ...r, checked, touched: true })));

  const submit = async (): Promise<void> => {
    if (!selected.length) return;
    setStep('filling');
    setDone(0);
    setAiStage(false);
    const id = runId.current;
    const drafts = await mapLimit(selected, 4, async (row) => {
      const draft = await buildDraft(row, 'B1-B2');
      setDone((d) => d + 1);
      return draft;
    });
    if (runId.current !== id) return;
    const ok = drafts.filter((d): d is WordDraft => d !== null);
    if (aiEnabled() && ok.length) {
      setAiStage(true);
      const map = await fetchAssociations(ok.map((d) => ({ english: d.english, translations: d.translations })));
      if (runId.current !== id) return;
      for (const d of ok) {
        const assoc = map.get(d.english.toLowerCase());
        if (assoc) d.association = assoc;
      }
    }
    onImport(ok);
    close();
  };

  const pairsCount = rows.filter((r) => r.translation).length;

  return (
    <Modal
      open={open}
      title={t('Слова с фото')}
      onClose={close}
      footer={
        step === 'select' ? (
          <>
            <button type="button" className="btn-secondary" onClick={reset}>
              <RotateCcw className="h-4 w-4" />{' '}{t('Другое фото')}</button>
            <button type="button" className="btn-primary" onClick={() => void submit()} disabled={!selected.length}>
              <ListPlus className="h-4 w-4" />{' '}{t('Добавить')}{' '}{selected.length || ''}
            </button>
          </>
        ) : undefined
      }
    >
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {step === 'pick' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('Сфотографируйте страницу учебника, список слов или любой английский текст. Сайт распознает текст и предложит слова — вы выберете нужные, а перевод, транскрипция, пример и уровень заполнятся сами.')}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" className="btn-primary py-4" onClick={() => cameraRef.current?.click()}>
              <Camera className="h-5 w-5" />{' '}{t('Сфотографировать')}</button>
            <button type="button" className="btn-secondary py-4" onClick={() => galleryRef.current?.click()}>
              <ImagePlus className="h-5 w-5" />{' '}{t('Выбрать фото')}</button>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-slate-400">
            <li>{t('Снимайте ровно, при хорошем свете, чтобы текст был резким.')}</li>
            <li>{t('Строки вида «word — перевод» распознаются сразу парами.')}</li>
            <li>{t('Фото обрабатывается прямо на устройстве и никуда не отправляется.')}</li>
          </ul>
          {error && <p className="text-sm font-medium text-coral-600 dark:text-coral-400">{error}</p>}
        </div>
      )}

      {step === 'ocr' && (
        <div className="space-y-4 py-2">
          {preview && <img src={preview} alt="" className="mx-auto max-h-48 rounded-xl object-contain opacity-80" />}
          <div className="flex items-center gap-2 text-sm">
            <LoaderCircle className="h-4 w-4 animate-spin text-indigo-500" />
            {status}
          </div>
          <ProgressBar value={Math.round(progress * 100)} max={100} />
        </div>
      )}

      {step === 'select' && (
        <div className="space-y-3">
          {rows.length === 0 ? (
            <p className="text-sm text-slate-500">{t('Не нашёл новых английских слов. Попробуйте сфотографировать крупнее и ровнее — или поправьте текст ниже.')}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-slate-500">{t('Найдено:')}{' '}<b className="text-slate-800 dark:text-slate-200">{rows.length}</b>
                  {pairsCount > 0 && t(' · с переводом: {0}', [pairsCount])}
                </span>
                <span className="flex gap-1">
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setAll(true)}>{t('Выбрать все')}</button>
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => setAll(false)}>{t('Снять все')}</button>
                </span>
              </div>
              <p className="text-xs text-slate-400">{t('Простые слова (уровень A1–A2) не отмечены — отметьте, если нужны.')}</p>
              <ul className="max-h-[45dvh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {rows.map((r) => (
                  <li key={r.id} className={`flex items-center gap-2 px-3 py-1.5 ${r.checked ? '' : 'opacity-50'}`}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 shrink-0 accent-indigo-600"
                      checked={r.checked}
                      onChange={(e) => update(r.id, { checked: e.target.checked, touched: true })}
                      aria-label={t('Добавить {0}', [r.english])}
                    />
                    <input
                      className="min-w-0 flex-1 rounded-md bg-transparent px-1 py-0.5 text-sm font-medium outline-none focus:bg-slate-50 dark:focus:bg-slate-800"
                      value={r.english}
                      onChange={(e) => update(r.id, { english: e.target.value })}
                      spellCheck={false}
                      aria-label={t('Слово')}
                    />
                    <span className="max-w-[45%] truncate text-right text-xs text-slate-500 dark:text-slate-400">
                      {r.translation || r.level || ''}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer text-slate-500">{t('Распознанный текст (можно исправить)')}</summary>
            <textarea
              className="input mt-2 min-h-[140px] font-mono text-xs"
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
            />
            <button type="button" className="btn-secondary mt-2" onClick={() => buildRows(text)}>
              <RotateCcw className="h-4 w-4" />{' '}{t('Обновить список по тексту')}</button>
          </details>
        </div>
      )}

      {step === 'filling' && (
        <div className="space-y-3 py-2">
          <div className="flex items-center gap-2 text-sm">
            <LoaderCircle className="h-4 w-4 animate-spin text-indigo-500" />
            {aiStage
              ? t('Claude придумывает ассоциации для {0} слов…', [selected.length])
              : t('Подбираю перевод, транскрипцию и пример: {0} из {1}', [done, selected.length])}
          </div>
          <ProgressBar value={aiStage ? selected.length : done} max={selected.length} />
        </div>
      )}
    </Modal>
  );
}
