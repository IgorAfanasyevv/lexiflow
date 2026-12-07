import { useMemo, useState } from 'react';
import { ListPlus, LoaderCircle } from 'lucide-react';
import { WORD_TAGS, type WordDraft, type WordTag } from '../../types';
import { parseBulkImport } from '../../utils/learningHelpers';
import { isWordTag } from '../../utils/validators';
import { buildDraft, mapLimit } from '../../utils/photoImport';
import { Modal, ProgressBar } from '../ui';

import { t } from '../../i18n';
interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (drafts: WordDraft[]) => void;
}

const PLACEHOLDER = `nevertheless — тем не менее
thus — таким образом — «ЗАС»: зас-читано, значит, таким образом
scarce — редкий, скудный
undermine — подрывать — UNDER + MINE: заложить мину снизу
barrier
* bizarre`;

export function BulkImportModal({ open, onClose, onImport }: BulkImportModalProps) {
  const [text, setText] = useState('');
  const [tag, setTag] = useState<WordTag>('B1-B2');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const parsed = useMemo(() => parseBulkImport(text, tag), [text, tag]);
  const needTranslation = parsed.drafts.filter((d) => !d.translations.trim()).length;

  const close = (): void => {
    if (busy) return;
    setText('');
    setFailed([]);
    onClose();
  };

  const submit = async (): Promise<void> => {
    if (!parsed.drafts.length || busy) return;
    setFailed([]);
    const missing = parsed.drafts.filter((d) => !d.translations.trim());
    let ready = parsed.drafts.filter((d) => d.translations.trim());
    const notFound: string[] = [];
    if (missing.length) {
      setBusy(true);
      setDone(0);
      const filled = await mapLimit(missing, 4, async (d) => {
        const draft = await buildDraft({ english: d.english, translation: '' }, tag).catch(() => null);
        setDone((n) => n + 1);
        if (!draft) notFound.push(d.english);
        return draft;
      });
      setBusy(false);
      ready = [...ready, ...filled.filter((d): d is WordDraft => d !== null)];
    }
    if (ready.length) onImport(ready);
    if (notFound.length) {
      // Оставляем в поле только слова, для которых не нашёлся перевод.
      setText(notFound.join('\n'));
      setFailed(notFound);
      return;
    }
    setText('');
    onClose();
  };

  return (
    <Modal
      open={open}
      title={t('Массовый импорт списком')}
      onClose={close}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={close} disabled={busy}>{t('Отмена')}</button>
          <button type="button" className="btn-primary" onClick={() => void submit()} disabled={!parsed.drafts.length || busy}>
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ListPlus className="h-4 w-4" />}
            {busy ? t('Перевожу {0}/{1}…', [done, needTranslation]) : t('Добавить {0} {1}', [parsed.drafts.length || '', parsed.drafts.length ? t('слов') : t('слова')])}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">{t('Одна строка — одно слово. Формат:')}{' '}<code className="rounded bg-slate-100 px-1 dark:bg-slate-800">{t('слово — перевод')}</code>{' '}{t('или')}{' '}<code className="rounded bg-slate-100 px-1 dark:bg-slate-800">{t('слово — перевод — ассоциация')}</code>{t('. Можно добавить и 4-ю часть — пример. Разделители: «—», «-» с пробелами, Tab, «=» или «|». Можно вставить и просто список английских слов (в том числе со «*» или нумерацией) — перевод, транскрипция и уровень подставятся автоматически. Дубликаты пропускаются.')}</p>
      {busy && (
        <div className="mb-3">
          <ProgressBar value={done} max={Math.max(needTranslation, 1)} />
        </div>
      )}
      {failed.length > 0 && (
        <p className="mb-3 text-sm text-coral-600 dark:text-coral-400">{t('Остальные слова добавлены. Не удалось найти перевод для:')}{' '}{failed.join(', ')}{t('. Проверьте написание или впишите перевод вручную (слово — перевод).')}</p>
      )}
      <textarea
        className="input min-h-[220px] font-mono text-[13px]"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (failed.length) setFailed([]);
        }}
        disabled={busy}
        placeholder={PLACEHOLDER}
        spellCheck={false}
        autoFocus
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">{t('Тег для всех:')}</span>
          <select
            className="input w-auto py-1.5"
            value={tag}
            onChange={(e) => {
              if (isWordTag(e.target.value)) setTag(e.target.value);
            }}
          >
            {WORD_TAGS.map((tg) => (
              <option key={tg} value={tg}>
                {t(tg)}
              </option>
            ))}
          </select>
        </label>
        <div className="text-sm">
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">{t('Распознано:')}{' '}{parsed.drafts.length}</span>
          {parsed.invalidLines.length > 0 && (
            <span className="ml-3 text-coral-600 dark:text-coral-400">{t('Не распознано:')}{' '}{parsed.invalidLines.length}</span>
          )}
        </div>
      </div>
      {parsed.drafts.length > 0 && (
        <ul className="mt-3 max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
          {parsed.drafts.slice(0, 50).map((d, i) => (
            <li key={`${d.english}-${i}`} className="flex gap-2 px-3 py-1.5">
              <span className="font-medium">{d.english}</span>
              <span className="text-slate-400">—</span>
              <span className="truncate text-slate-600 dark:text-slate-300">
                {d.translations || <span className="italic text-slate-400">{t('перевод подставится автоматически')}</span>}
              </span>
              {d.association && <span className="ml-auto shrink-0 text-xs text-amber-500">{t('+ ассоциация')}</span>}
            </li>
          ))}
        </ul>
      )}
      {parsed.invalidLines.length > 0 && (
        <p className="mt-2 text-xs text-coral-600 dark:text-coral-400">{t('Пропущены строки без перевода:')}{' '}{parsed.invalidLines.slice(0, 3).join(' · ')}
          {parsed.invalidLines.length > 3 ? ' …' : ''}
        </p>
      )}
    </Modal>
  );
}
