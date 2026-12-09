import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle, Plus, Save, Sparkles } from 'lucide-react';
import { WORD_TAGS, type WordDraft, type WordItem } from '../../types';
import { emptyDraft, splitTranslations, wordKey, wordToDraft } from '../../utils/learningHelpers';
import { isWordTag } from '../../utils/validators';
import { fetchDictionaryInfo, hasCyrillic, ipaToRussian, translate } from '../../utils/phonetics';
import { estimateLevel } from '../../utils/level';
import { aiEnabled, fetchAssociation } from '../../utils/ai';
import { SpeakButton } from '../ui';
import { useSpeech } from '../../hooks/useSpeech';

import { t } from '../../i18n';
interface WordFormProps {
  initial?: WordItem;
  /** Слова, с которыми нельзя совпадать: весь словарь или только выбранный урок. */
  existingWords: readonly WordItem[];
  /** Дубли проверяются внутри урока: слово из словаря можно добавить в урок. */
  inLesson?: boolean;
  onSubmit: (draft: WordDraft) => void;
  onCancel?: () => void;
}

type AutoField = 'english' | 'transcription' | 'translations' | 'example' | 'association';
type FillState = 'idle' | 'loading' | 'done' | 'notfound';

const AUTOFILL_DELAY_MS = 900;

export function WordForm({ initial, existingWords, inLesson = false, onSubmit, onCancel }: WordFormProps) {
  const [draft, setDraft] = useState<WordDraft>(() => (initial ? wordToDraft(initial) : emptyDraft()));
  const [error, setError] = useState<string | null>(null);
  const [fillState, setFillState] = useState<FillState>('idle');
  /** Поля, заполненные автоматически: их можно перезаписать при новом поиске (то, что ввёл человек, — нельзя). */
  const autoFields = useRef(new Set<AutoField>());
  const requestId = useRef(0);
  /** Человек сам выбрал тег — автоопределение его больше не меняет. */
  const tagManual = useRef(Boolean(initial));
  const [levelHint, setLevelHint] = useState<string | null>(null);
  const lastQuery = useRef('');
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const { speak } = useSpeech();

  const set = <K extends keyof WordDraft>(key: K, value: WordDraft[K]): void => {
    setDraft((d) => ({ ...d, [key]: value }));
    setError(null);
    autoFields.current.delete(key as AutoField);
    if (key === 'tag') tagManual.current = true;
    if (key === 'english') setFillState('idle');
  };

  /**
   * Автозаполнение: слово на русском или английском → английское слово, перевод,
   * транскрипция, пример и «созвучие» для ассоциации.
   * force=true — перезаписать и то, что было введено вручную.
   */
  const autofill = async (force: boolean): Promise<void> => {
    const query = draftRef.current.english.trim();
    if (!query || (!force && query === lastQuery.current)) return;
    lastQuery.current = query;
    const id = ++requestId.current;
    setFillState('loading');

    const patch: Partial<WordDraft> = {};
    let english = query;

    if (hasCyrillic(query)) {
      const tr = await translate(query, 'ru', 'en');
      if (id !== requestId.current) return;
      if (!tr?.main) {
        setFillState('notfound');
        return;
      }
      english = tr.main.toLowerCase();
      patch.english = english;
      const russian = [query.toLowerCase(), ...tr.reverse.filter((r) => r.toLowerCase() !== query.toLowerCase())];
      patch.translations = russian.slice(0, 3).join(', ');
    } else {
      const tr = await translate(query, 'en', 'ru');
      if (id !== requestId.current) return;
      const variants = tr ? (tr.terms.length ? tr.terms : splitTranslations(tr.main)) : [];
      if (variants.length) patch.translations = variants.slice(0, 3).join(', ');
    }

    const forAi = patch.translations ?? draftRef.current.translations;
    const [info, level, aiAssociation] = await Promise.all([
      fetchDictionaryInfo(english),
      estimateLevel(english),
      aiEnabled() ? fetchAssociation(english, forAi) : Promise.resolve(null),
    ]);
    if (id !== requestId.current) return;
    if (info?.transcription) {
      patch.transcription = info.transcription;
      const sound = ipaToRussian(info.transcription);
      if (sound) patch.association = t('Звучит как «{0}» — придумайте образ с этим созвучием.', [sound]);
    }
    if (aiAssociation) patch.association = aiAssociation;
    if (info?.example) patch.example = info.example;

    const filled = Object.keys(patch) as AutoField[];
    if (!level && (!filled.length || (filled.length === 1 && filled[0] === 'english'))) {
      setFillState('notfound');
      return;
    }

    setDraft((d) => {
      const next = { ...d };
      for (const key of filled) {
        const canWrite = force || !d[key].trim() || autoFields.current.has(key) || (key === 'english' && d.english.trim() === query);
        if (canWrite) {
          next[key] = patch[key] as string;
          if (key !== 'english') autoFields.current.add(key);
        }
      }
      return next;
    });
    if (patch.english) lastQuery.current = patch.english;
    if (level && (force || !tagManual.current)) setDraft((d) => ({ ...d, tag: level.tag }));
    setLevelHint(level?.label ?? null);
    setFillState('done');
  };

  const [assocLoading, setAssocLoading] = useState(false);

  /** Новая ассоциация от Claude по кнопке (перезаписывает поле). */
  const regenerateAssociation = async (): Promise<void> => {
    const { english, translations } = draftRef.current;
    if (!english.trim()) return;
    setAssocLoading(true);
    const text = await fetchAssociation(english, translations);
    setAssocLoading(false);
    if (text && draftRef.current.english === english) {
      setDraft((d) => ({ ...d, association: text }));
      autoFields.current.add('association');
    } else if (!text) {
      setError(t('Не получилось придумать ассоциацию — попробуйте ещё раз чуть позже.'));
    }
  };

  // Автозаполнение через паузу после ввода (только при добавлении нового слова).
  useEffect(() => {
    if (initial) return undefined;
    const query = draft.english.trim();
    if (query.length < 2 || query === lastQuery.current) return undefined;
    const t = window.setTimeout(() => void autofill(false), AUTOFILL_DELAY_MS);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.english, initial]);

  const handleSubmit = (e: FormEvent): void => {
    e.preventDefault();
    if (!draft.english.trim()) {
      setError(t('Введите слово или фразу.'));
      return;
    }
    if (hasCyrillic(draft.english)) {
      setError(t('Подождите секунду — ищу английский перевод. Или впишите английское слово сами.'));
      void autofill(true);
      return;
    }
    if (!draft.translations.trim()) {
      setError(t('Добавьте хотя бы один перевод — он нужен для тренировок.'));
      return;
    }
    const key = wordKey(draft.english);
    const duplicate = existingWords.find((w) => w.id !== initial?.id && wordKey(w.english) === key);
    if (duplicate) {
      setError(
        inLesson
          ? t('Слово «{0}» уже есть {1}', [duplicate.english, t('в этом уроке')])
          : t('Слово «{0}» уже есть в словаре.', [duplicate.english]),
      );
      return;
    }
    onSubmit(draft);
    speak(draft.english);
    requestId.current += 1;
    lastQuery.current = '';
    autoFields.current.clear();
    tagManual.current = false;
    setLevelHint(null);
    setFillState('idle');
    if (!initial) setDraft(emptyDraft(draft.tag));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="label" htmlFor="wf-english">{t('Слово на английском или русском *')}</label>
        <div className="flex items-center gap-1">
          <input
            id="wf-english"
            className="input text-base"
            value={draft.english}
            onChange={(e) => set('english', e.target.value)}
            onBlur={() => {
              if (!initial) void autofill(false);
            }}
            placeholder={t('nevertheless или «тем не менее»')}
            autoComplete="off"
            spellCheck={false}
          />
          <SpeakButton text={hasCyrillic(draft.english) ? '' : draft.english} title={t('Прослушать')} />
          <SpeakButton text={hasCyrillic(draft.english) ? '' : draft.english} slow title={t('Прослушать медленно')} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            className="chip border border-indigo-200 py-1 text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-500/40 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
            onClick={() => void autofill(true)}
            disabled={!draft.english.trim() || fillState === 'loading'}
            title={t('Заполнить перевод, транскрипцию, пример и ассоциацию заново')}
          >
            {fillState === 'loading' ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {initial ? t('Заполнить автоматически') : t('Заполнить заново')}
          </button>
          {fillState === 'loading' && <span className="text-slate-400">{t('Ищу перевод и пример…')}</span>}
          {fillState === 'done' && <span className="text-emerald-600 dark:text-emerald-400">{t('Заполнено автоматически — проверьте и поправьте при желании')}</span>}
          {fillState === 'notfound' && <span className="text-slate-400">{t('Не нашёл — заполните поля вручную')}</span>}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="wf-ipa">{t('Транскрипция')}</label>
        <input
          id="wf-ipa"
          className="input font-mono"
          value={draft.transcription}
          onChange={(e) => set('transcription', e.target.value)}
          placeholder="/ˌnevəðəˈles/"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div>
        <label className="label" htmlFor="wf-tr">{t('Перевод *')}{' '}<span className="normal-case tracking-normal text-slate-400">{t('(через запятую)')}</span>
        </label>
        <input
          id="wf-tr"
          className="input"
          value={draft.translations}
          onChange={(e) => set('translations', e.target.value)}
          placeholder={t('тем не менее, однако')}
          autoComplete="off"
        />
      </div>
      <div>
        <div className="flex items-center justify-between gap-2">
          <label className="label" htmlFor="wf-assoc">{t('Ассоциация для запоминания')}</label>
          {aiEnabled() && (
            <button
              type="button"
              className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline disabled:opacity-50 dark:text-indigo-400"
              onClick={() => void regenerateAssociation()}
              disabled={hasCyrillic(draft.english) || !draft.english.trim() || assocLoading}
              title={t('Попросить Claude придумать новую ассоциацию')}
            >
              {assocLoading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              {draft.association.trim() ? t('Придумать другую') : t('Придумать')}
            </button>
          )}
        </div>
        <textarea
          id="wf-assoc"
          className="input min-h-[60px] resize-y"
          value={draft.association}
          onChange={(e) => set('association', e.target.value)}
          placeholder={t('Своя зацепка на русском: созвучие, образ, история…')}
        />
      </div>
      <div>
        <label className="label" htmlFor="wf-example">{t('Пример предложения (EN)')}{' '}
          <SpeakButton text={draft.example} size="sm" title={t('Прослушать пример')} className="-my-1 align-middle" />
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
          <label className="label" htmlFor="wf-related">{t('Антоним / родственное')}</label>
          <input
            id="wf-related"
            className="input"
            value={draft.related}
            onChange={(e) => set('related', e.target.value)}
            placeholder={t('nonetheless (синоним)')}
            autoComplete="off"
          />
        </div>
        <div>
          <label className="label" htmlFor="wf-tag">{t('Тег / категория')}</label>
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
                {t(tag)}
              </option>
            ))}
          </select>
          {levelHint && (
            <p className="mt-1 text-xs text-slate-400" title={t('Оценка по тому, насколько часто слово встречается в английском')}>{t('Уровень определён автоматически:')}{' '}{levelHint}
            </p>
          )}
        </div>
      </div>

      {error && <p className="text-sm font-medium text-coral-600 dark:text-coral-400">{error}</p>}

      <div className="flex flex-wrap gap-2 pt-1">
        <button type="submit" className="btn-primary flex-1">
          {initial ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {initial ? t('Сохранить') : t('Добавить слово')}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>{t('Отмена')}</button>
        )}
      </div>
    </form>
  );
}
