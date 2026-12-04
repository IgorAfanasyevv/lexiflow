/* =========================================================================
 * Ассоциации от Claude через сервер-посредник LexiFlow AI (папка worker/).
 * Ключ Anthropic хранится на сервере, на сайте его нет.
 * ========================================================================= */

/** Адрес сервера. Пустая строка — функция выключена, используется только «созвучие». */
export const AI_ENDPOINT = 'https://lexiflow-ai.lexiflow-ai.workers.dev';

export const aiEnabled = (): boolean => AI_ENDPOINT.length > 0;

const BATCH = 30;

export interface AssociationRequest {
  english: string;
  translations: string;
}

/** Возвращает Map: english (в нижнем регистре) → ассоциация. Ошибки не бросает. */
export async function fetchAssociations(words: readonly AssociationRequest[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (!aiEnabled() || !words.length) return result;
  for (let i = 0; i < words.length; i += BATCH) {
    const chunk = words.slice(i, i + BATCH);
    try {
      const res = await fetch(`${AI_ENDPOINT}/associations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: chunk }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { associations?: Array<{ english?: unknown; association?: unknown }> };
      for (const a of data.associations ?? []) {
        if (typeof a.english === 'string' && typeof a.association === 'string' && a.association.trim()) {
          result.set(a.english.trim().toLowerCase(), a.association.trim());
        }
      }
    } catch {
      /* сеть недоступна — остаётся созвучие */
    }
  }
  return result;
}

export async function fetchAssociation(english: string, translations: string): Promise<string | null> {
  const map = await fetchAssociations([{ english, translations }]);
  return map.get(english.trim().toLowerCase()) ?? null;
}

export interface WordDetails {
  transcription: string;
  example: string;
  /** Антоним (или синоним) в формате «word (антоним)». */
  related: string;
}

/** Ключ для сопоставления: регистр, пробелы и знаки препинания не важны. */
const matchKey = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Транскрипция и пример-предложение от Claude.
 * Возвращает массив в порядке запроса (null — для слова ничего не пришло)
 * или null, если сервер не ответил вовсе. Ошибки не бросает.
 */
export async function fetchDetails(words: readonly AssociationRequest[]): Promise<Array<WordDetails | null> | null> {
  if (!aiEnabled() || !words.length) return null;
  const result: Array<WordDetails | null> = words.map(() => null);
  let anyOk = false;
  for (let i = 0; i < words.length; i += BATCH) {
    const chunk = words.slice(i, i + BATCH);
    try {
      const res = await fetch(`${AI_ENDPOINT}/details`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: chunk }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { details?: Array<{ english?: unknown; transcription?: unknown; example?: unknown; related?: unknown }> };
      const list = (data.details ?? []).map((d) => ({
        english: typeof d.english === 'string' ? d.english : '',
        transcription: typeof d.transcription === 'string' ? d.transcription.trim() : '',
        example: typeof d.example === 'string' ? d.example.trim() : '',
        related: typeof d.related === 'string' ? d.related.trim() : '',
      }));
      anyOk = true;
      const byKey = new Map(list.map((d) => [matchKey(d.english), d]));
      chunk.forEach((w, j) => {
        // Сначала по написанию, иначе — по позиции (сервер отвечает в том же порядке).
        const d = byKey.get(matchKey(w.english)) ?? (list.length === chunk.length ? list[j] : undefined);
        if (d) result[i + j] = { transcription: d.transcription, example: d.example, related: d.related };
      });
    } catch {
      /* сеть недоступна — попробуем в следующий раз */
    }
  }
  return anyOk ? result : null;
}
