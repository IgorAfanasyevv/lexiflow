import { useMemo, useState } from 'react';
import { ListPlus } from 'lucide-react';
import { WORD_TAGS, type WordDraft, type WordTag } from '../../types';
import { parseBulkImport } from '../../utils/learningHelpers';
import { isWordTag } from '../../utils/validators';
import { Modal } from '../ui';

interface BulkImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (drafts: WordDraft[]) => void;
}

const PLACEHOLDER = `nevertheless — тем не менее
thus — таким образом — «ЗАС»: зас-читано, значит, таким образом
scarce — редкий, скудный
undermine — подрывать — UNDER + MINE: заложить мину снизу`;

export function BulkImportModal({ open, onClose, onImport }: BulkImportModalProps) {
  const [text, setText] = useState('');
  const [tag, setTag] = useState<WordTag>('B1-B2');
  const parsed = useMemo(() => parseBulkImport(text, tag), [text, tag]);

  const close = (): void => {
    setText('');
    onClose();
  };

  const submit = (): void => {
    if (!parsed.drafts.length) return;
    onImport(parsed.drafts);
    setText('');
    onClose();
  };

  return (
    <Modal
      open={open}
      title="Массовый импорт списком"
      onClose={close}
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={close}>
            Отмена
          </button>
          <button type="button" className="btn-primary" onClick={submit} disabled={!parsed.drafts.length}>
            <ListPlus className="h-4 w-4" />
            Добавить {parsed.drafts.length || ''} {parsed.drafts.length ? 'слов' : 'слова'}
          </button>
        </>
      }
    >
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
        Одна строка — одно слово. Формат: <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">слово — перевод</code>{' '}
        или <code className="rounded bg-slate-100 px-1 dark:bg-slate-800">слово — перевод — ассоциация</code>. Можно
        добавить и 4-ю часть — пример. Разделители: «—», «-» с пробелами, Tab, «=» или «|». Дубликаты пропускаются.
      </p>
      <textarea
        className="input min-h-[220px] font-mono text-[13px]"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={PLACEHOLDER}
        spellCheck={false}
        autoFocus
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-slate-500">Тег для всех:</span>
          <select
            className="input w-auto py-1.5"
            value={tag}
            onChange={(e) => {
              if (isWordTag(e.target.value)) setTag(e.target.value);
            }}
          >
            {WORD_TAGS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div className="text-sm">
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">Распознано: {parsed.drafts.length}</span>
          {parsed.invalidLines.length > 0 && (
            <span className="ml-3 text-coral-600 dark:text-coral-400">Не распознано: {parsed.invalidLines.length}</span>
          )}
        </div>
      </div>
      {parsed.drafts.length > 0 && (
        <ul className="mt-3 max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
          {parsed.drafts.slice(0, 50).map((d, i) => (
            <li key={`${d.english}-${i}`} className="flex gap-2 px-3 py-1.5">
              <span className="font-medium">{d.english}</span>
              <span className="text-slate-400">—</span>
              <span className="truncate text-slate-600 dark:text-slate-300">{d.translations}</span>
              {d.association && <span className="ml-auto shrink-0 text-xs text-amber-500">+ ассоциация</span>}
            </li>
          ))}
        </ul>
      )}
      {parsed.invalidLines.length > 0 && (
        <p className="mt-2 text-xs text-coral-600 dark:text-coral-400">
          Пропущены строки без перевода: {parsed.invalidLines.slice(0, 3).join(' · ')}
          {parsed.invalidLines.length > 3 ? ' …' : ''}
        </p>
      )}
    </Modal>
  );
}
