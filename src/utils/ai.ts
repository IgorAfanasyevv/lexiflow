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
}

/** Транскрипция и пример-предложение от Claude. Map: english (в нижнем регистре) → детали. Ошибки не бросает. */
export async function fetchDetails(words: readonly AssociationRequest[]): Promise<Map<string, WordDetails>> {
  const result = new Map<string, WordDetails>();
  if (!aiEnabled() || !words.length) return result;
  for (let i = 0; i < words.length; i += BATCH) {
    const chunk = words.slice(i, i + BATCH);
    try {
      const res = await fetch(`${AI_ENDPOINT}/details`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ words: chunk }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as { details?: Array<{ english?: unknown; transcription?: unknown; example?: unknown }> };
      for (const d of data.details ?? []) {
        if (typeof d.english !== 'string') continue;
        result.set(d.english.trim().toLowerCase(), {
          transcription: typeof d.transcription === 'string' ? d.transcription.trim() : '',
          example: typeof d.example === 'string' ? d.example.trim() : '',
        });
      }
    } catch {
      /* сеть недоступна — попробуем в следующий раз */
    }
  }
  return result;
}
