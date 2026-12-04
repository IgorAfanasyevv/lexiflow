import { useState, type FormEvent } from 'react';
import { Plus, Save } from 'lucide-react';
import { WORD_TAGS, type WordDraft, type WordItem } from '../../types';
import { emptyDraft, normalizeAnswer, wordToDraft } from '../../utils/learningHelpers';
import { isWordTag } from '../../utils/validators';

interface WordFormProps {
  initial?: WordItem;
  existingWords: readonly WordItem[];
  onSubmit: (draft: WordDraft) => void;
  onCancel?: () => void;
}

export function WordForm({ initial, existingWords, onSubmit, onCancel }: WordFormProps) {
  const [draft, setDraft] = useState<WordDraft>(() => (initial ? wordToDraft(initial) : emptyDraft()));
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof WordDraft>(key: K, value: WordDraft[K]): void => {
    setDraft((d) => ({ ...d, [key]: value }));
    setError(null);
  };

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    if (!draft.english.trim()) {
      setError('Введите английское слово или фразу.');
      return;
    }
    if (!draft.translations.trim()) {
      setError('Добавьте хотя бы один перевод — он нужен для тренировок.');
      return;
    }
    const key = normalizeAnswer(draft.english);
    const duplicate = existingWords.find((w) => w.id !== initial?.id && normalizeAnswer(w.english) === key);
    if (duplicate) {
      setError(`Слово «${duplicate.english}» уже есть в словаре.`);
      return;
    }
    onSubmit(draft);
    if (!initial) setDraft(emptyDraft(draft.tag));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="label" htmlFor="wf-english">
          Английское слово или фраза *
        </label>
        <input
          id="wf-english"
          className="input text-base"
          value={draft.english}
          onChange={(e) => set('english', e.target.value)}
          placeholder="e.g. nevertheless"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div>
        <label className="label" htmlFor="wf-tr">
          Перевод * <span className="normal-case tracking-normal text-slate-400">(через запятую)</span>
        </label>
        <input
          id="wf-tr"
          className="input"
          value={draft.translations}
          onChange={(e) => set('translations', e.target.value)}
          placeholder="тем не менее, однако"
          autoComplete="off"
        />
      </div>
      <div>
        <label className="label" htmlFor="wf-assoc">
          Ассоциация для запоминания
        </label>
        <textarea
          id="wf-assoc"
          className="input min-h-[60px] resize-y"
          value={draft.association}
          onChange={(e) => set('association', e.target.value)}
          placeholder="Своя зацепка на русском: созвучие, образ, история…"
        />
      </div>
      <div>
        <label className="label" htmlFor="wf-example">
          Пример предложения (EN)
        </label>
        <textarea
          id="wf-example"
          className="input min-h-[60px] resize-y"
          value={draft.example}
          onChange={(e) => set('example', e.target.value)}
          placeholder="It was raining; nevertheless, we went out."
          spellCheck={false}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="wf-related">
            Антоним / родственное
          </label>
          <input
            id="wf-related"
            className="input"
            value={draft.related}
            onChange={(e) => set('related', e.target.value)}
            placeholder="nonetheless (синоним)"
            autoComplete="off"
          />
        </div>
        <div>
          <label className="label" htmlFor="wf-tag">
            Тег / категория
          </label>
          <select
            id="wf-tag"
            className="input"
            value={draft.tag}
            onChange={(e) => {
              if (isWordTag(e.target.value)) set('tag', e.target.value);
            }}
          >
            {WORD_TAGS.map((tag) => (
              <option key={tag} value={tag}>
                {tag}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="text-sm font-medium text-coral-600 dark:text-coral-400">{error}</p>}

      <div className="flex flex-wrap gap-2 pt-1">
        <button type="submit" className="btn-primary flex-1">
          {initial ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {initial ? 'Сохранить' : 'Добавить слово'}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Отмена
          </button>
        )}
      </div>
    </form>
  );
}
