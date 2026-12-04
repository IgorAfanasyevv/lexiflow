/* =========================================================================
 * Автозаполнение слова: перевод (Google Translate), транскрипция и пример
 * (dictionaryapi.dev), «созвучие» русскими буквами для ассоциации.
 * ========================================================================= */

export const hasCyrillic = (text: string): boolean => /[а-яё]/i.test(text);

/* ---------- Перевод ---------- */

export interface TranslationResult {
  /** Основной перевод. */
  main: string;
  /** Варианты из словаря Google (самые частые первыми). */
  terms: string[];
  /** Для перевода RU→EN: русские значения выбранного английского слова. */
  reverse: string[];
}

export async function translate(text: string, from: 'en' | 'ru', to: 'en' | 'ru', signal?: AbortSignal): Promise<TranslationResult | null> {
  const q = text.trim();
  if (!q) return null;
  try {
    const url =
      `https://translate.googleapis.com/translate_a/single?client=gtx&dj=1&dt=t&dt=bd` +
      `&sl=${from}&tl=${to}&hl=ru&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      sentences?: Array<{ trans?: string }>;
      dict?: Array<{ terms?: string[]; entry?: Array<{ word?: string; reverse_translation?: string[] }> }>;
    };
    const main = (data.sentences ?? []).map((s) => s.trans ?? '').join('').trim();
    const firstDict = data.dict?.[0];
    const terms: string[] = [];
    for (const d of data.dict ?? []) for (const t of d.terms ?? []) if (!terms.includes(t)) terms.push(t);
    const topWord = firstDict?.entry?.[0]?.word ?? terms[0] ?? main;
    const reverse = firstDict?.entry?.find((e) => e.word === topWord)?.reverse_translation ?? [];
    if (!main && !terms.length) return null;
    return { main: terms.length && from === 'ru' ? topWord : main, terms, reverse };
  } catch {
    return null;
  }
}

/* ---------- Транскрипция и пример ---------- */

export interface DictionaryInfo {
  transcription: string | null;
  example: string | null;
}

export async function fetchDictionaryInfo(word: string, signal?: AbortSignal): Promise<DictionaryInfo | null> {
  const query = word.trim().toLowerCase();
  if (!query || query.length > 40) return null;
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(query)}`, { signal });
    if (!res.ok) return null;
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return null;

    const ipas: string[] = [];
    const examples: string[] = [];
    for (const entry of data as Array<Record<string, unknown>>) {
      if (Array.isArray(entry.phonetics)) {
        for (const p of entry.phonetics as Array<{ text?: unknown }>) {
          if (typeof p?.text === 'string' && p.text.trim()) ipas.push(p.text.trim());
        }
      }
      if (typeof entry.phonetic === 'string' && entry.phonetic.trim()) ipas.push(entry.phonetic.trim());
      if (Array.isArray(entry.meanings)) {
        for (const m of entry.meanings as Array<{ definitions?: Array<{ example?: unknown }> }>) {
          for (const d of m.definitions ?? []) {
            if (typeof d.example === 'string' && d.example.trim()) examples.push(d.example.trim());
          }
        }
      }
    }

    const ipa = ipas[0] ?? null;
    // Предпочитаем пример, где встречается само слово (нужно для режима «Контекст с пропуском»).
    const stem = query.slice(0, Math.max(3, query.length - 2));
    const example =
      examples.find((e) => e.toLowerCase().includes(query) && e.split(' ').length >= 5) ??
      examples.find((e) => e.toLowerCase().includes(stem)) ??
      examples[0] ??
      null;
    const finish = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);
    return {
      transcription: ipa ? (ipa.startsWith('/') || ipa.startsWith('[') ? ipa : `/${ipa}/`) : null,
      example: example ? finish(example.charAt(0).toUpperCase() + example.slice(1)) : null,
    };
  } catch {
    return null;
  }
}

/** Совместимость: только транскрипция. */
export async function fetchTranscription(word: string, signal?: AbortSignal): Promise<string | null> {
  if (/\s/.test(word.trim())) return null;
  return (await fetchDictionaryInfo(word, signal))?.transcription ?? null;
}

/* ---------- Созвучие: транскрипция → русские буквы ---------- */

const MULTI: ReadonlyArray<[string, string]> = [
  ['tʃ', 'ч'], ['dʒ', 'дж'], ['aɪ', 'ай'], ['eɪ', 'эй'], ['ɔɪ', 'ой'], ['aʊ', 'ау'], ['oʊ', 'оу'], ['əʊ', 'оу'],
  ['ɪə', 'иэ'], ['eə', 'эа'], ['ɛə', 'эа'], ['ʊə', 'уэ'], ['ju', 'ю'], ['jʊ', 'ю'], ['jə', 'йе'], ['jɛ', 'е'], ['je', 'е'],
  ['jæ', 'я'], ['jɑ', 'я'], ['jɒ', 'ё'], ['jɔ', 'ё'], ['ɜːr', 'ёр'], ['ɜr', 'ёр'], ['ər', 'эр'],
];
const SINGLE: Readonly<Record<string, string>> = {
  p: 'п', b: 'б', t: 'т', d: 'д', k: 'к', ɡ: 'г', g: 'г', f: 'ф', v: 'в', θ: 'с', ð: 'з', s: 'с', z: 'з',
  ʃ: 'ш', ʒ: 'ж', h: 'х', m: 'м', n: 'н', ŋ: 'нг', l: 'л', ɫ: 'л', r: 'р', ɹ: 'р', ɾ: 'т', j: 'й', w: 'у',
  ɪ: 'и', i: 'и', e: 'э', ɛ: 'э', æ: 'э', ʌ: 'а', ɒ: 'о', ɑ: 'а', a: 'а', ɔ: 'о', o: 'о', ʊ: 'у', u: 'у',
  ə: 'э', ɜ: 'ё', ɚ: 'эр', ɝ: 'ёр', ɐ: 'а', ᵻ: 'и', x: 'х',
};
const VOWELS = /[аэиоуыёюяе]/;

/** «/rɪˈlʌktənt/» → «риЛАктэнт» (ударный слог — заглавными). */
export function ipaToRussian(ipa: string): string {
  const src = ipa.replace(/[/[\]()ː'’.,]/g, (c) => (c === 'ː' ? '' : '')).trim();
  let out = '';
  let stressPending = false;
  let inStress = false;
  let stressEnd = -1;
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === 'ˈ') {
      stressPending = true;
      i += 1;
      continue;
    }
    if (ch === 'ˌ' || ch === ' ') {
      if (ch === ' ') out += ' ';
      inStress = false;
      i += 1;
      continue;
    }
    let piece = '';
    const multi = MULTI.find(([k]) => src.startsWith(k, i));
    if (multi) {
      piece = multi[1];
      i += multi[0].length;
    } else {
      piece = SINGLE[ch] ?? '';
      i += 1;
    }
    if (!piece) continue;
    if (stressPending) {
      inStress = true;
      stressPending = false;
    }
    if (inStress) {
      out += piece.toUpperCase();
      if (VOWELS.test(piece)) {
        inStress = false; // ударный слог заканчивается на гласной…
        stressEnd = out.length;
      }
    } else {
      out += piece;
    }
  }
  // …но если после неё до конца слова одни согласные — они тоже из ударного слога.
  if (stressEnd >= 0) {
    const rest = out.slice(stressEnd);
    const tail = rest.match(/^\S*/)?.[0] ?? '';
    if (!VOWELS.test(tail)) out = out.slice(0, stressEnd) + tail.toUpperCase() + rest.slice(tail.length);
  }
  return out.replace(/\s+/g, ' ').trim();
}
