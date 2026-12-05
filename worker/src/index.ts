import Anthropic from '@anthropic-ai/sdk';

/**
 * LexiFlow AI — маленький сервер-посредник между сайтом и Claude.
 * Хранит ключ Anthropic у себя (секрет Cloudflare), чтобы его не было в коде публичного сайта.
 *
 * POST /associations  { words: [{ english, translations }] }  →  { associations: [{ english, association }] }
 * GET  /shared/:profile  →  { words: SharedWord[], updatedAt }   — слова, которыми делится профиль
 * PUT  /shared/:profile  { words: SharedWord[] }                  — обновить свой список
 * POST /details  { words: [{ english, translations }] }  →  { details: [{ english, transcription, example, related }] }
 * POST /grammar  { words: [{ english, translations }] }  →  { items: [{ english, category, subCategory, level, … }] } — разбор служебных слов
 */

interface Env {
  ANTHROPIC_API_KEY: string;
  ALLOWED_ORIGINS: string;
  SHARED: KVNamespace;
}

const PROFILES = new Set(['igor', 'sonya']);
const TAGS = new Set(['B1-B2', 'C1-C2', 'Linking Words', 'Трудные']);
const MAX_SHARED = 5000;

interface SharedWord {
  english: string;
  transcription: string;
  translations: string[];
  association: string;
  example: string;
  related: string;
  tag: string;
}

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

function parseShared(body: unknown): SharedWord[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const raw = (body as { words?: unknown }).words;
  if (!Array.isArray(raw) || raw.length > MAX_SHARED) return null;
  const out: SharedWord[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue;
    const w = item as Record<string, unknown>;
    const english = str(w.english, 80).trim();
    if (!english) continue;
    const translations = Array.isArray(w.translations)
      ? w.translations.filter((t): t is string => typeof t === 'string').slice(0, 10).map((t) => t.slice(0, 120))
      : [];
    const tag = str(w.tag, 40);
    out.push({
      english,
      transcription: str(w.transcription, 80),
      translations,
      association: str(w.association, 600),
      example: str(w.example, 400),
      related: str(w.related, 200),
      tag: TAGS.has(tag) ? tag : 'B1-B2',
    });
  }
  return out;
}

async function handleShared(request: Request, env: Env, profile: string, cors: Record<string, string>): Promise<Response> {
  if (!PROFILES.has(profile)) return json({ error: 'not_found' }, 404, cors);
  const key = `words:${profile}`;
  if (request.method === 'GET') {
    const stored = await env.SHARED.get(key);
    return new Response(stored ?? JSON.stringify({ words: [], updatedAt: null }), {
      status: 200,
      headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  if (request.method === 'PUT') {
    let words: SharedWord[] | null;
    try {
      words = parseShared(await request.json());
    } catch {
      words = null;
    }
    if (!words) return json({ error: 'bad_request', max_words: MAX_SHARED }, 400, cors);
    const updatedAt = Date.now();
    await env.SHARED.put(key, JSON.stringify({ words, updatedAt }));
    return json({ ok: true, count: words.length, updatedAt }, 200, cors);
  }
  return json({ error: 'method_not_allowed' }, 405, cors);
}

interface WordIn {
  english: string;
  translations: string;
}

const MAX_WORDS = 30;
const MAX_LEN = 80;

const SYSTEM_PROMPT = `Ты помогаешь русскоязычным студентам (уровень B1–C2, экзамен AMIRNET) запоминать английские слова методом ключевых слов.

Для каждого слова придумай короткую яркую ассоциацию на русском (1–2 предложения, до 160 символов):
1. Начни с созвучия заглавными буквами в кавычках-ёлочках — как слово звучит по-русски, с дефисами между слогами.
2. Затем русская фраза или образ, который звучит похоже на это слово.
3. Свяжи образ со значением слова в маленькую запоминающуюся сценку: смешную, абсурдную или визуальную.

Примеры нужного стиля:
- nonetheless (тем не менее): «НАН-ЗЕ-ЛЕС»: «Ну нет, лес!» — а мы тем не менее идём в лес.
- diminish (уменьшаться): «ДЫМ-иниш»: дым рассеивается — постепенно уменьшается.
- reluctant (неохотный): «ри-ЛАК-тант»: красить ногти лаком на танке — дело неохотное.

Пиши только по-русски (кроме самого английского слова, если оно нужно). Без пошлости и грубостей. Верни ассоциацию для каждого слова из списка, в том же порядке, с тем же написанием english.`;

const OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    associations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          english: { type: 'string' },
          association: { type: 'string' },
        },
        required: ['english', 'association'],
        additionalProperties: false,
      },
    },
  },
  required: ['associations'],
  additionalProperties: false,
} as const;

const DETAILS_PROMPT = `Ты помогаешь русскоязычным студентам (уровень B1–C2) учить английские слова.

Для каждого слова или фразы из списка верни:
- transcription — британская транскрипция IPA в слешах, например /rɪˈlʌktənt/ (для фразы — всей фразы целиком);
- example — одно естественное английское предложение (8–16 слов), которое ясно показывает значение, указанное в переводе.
  Слово или фразу нужно использовать ровно в том написании, как в поле english (без изменения формы), чтобы его можно было вырезать из предложения для упражнения с пропуском.
- related — английский антоним к этому значению в формате «word (антоним)», например «give up (антоним)».
  Если естественного антонима нет (связки, частицы и т.п.), дай близкий синоним в формате «word (синоним)», например «nevertheless (синоним)».
  Только одно слово или короткая фраза, на английском, со словом «антоним» или «синоним» в скобках.

Верни результат для каждого слова, в том же порядке и с тем же написанием english.`;

const DETAILS_SCHEMA = {
  type: 'object',
  properties: {
    details: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          english: { type: 'string' },
          transcription: { type: 'string' },
          example: { type: 'string' },
          related: { type: 'string' },
        },
        required: ['english', 'transcription', 'example', 'related'],
        additionalProperties: false,
      },
    },
  },
  required: ['details'],
  additionalProperties: false,
} as const;

/** POST /details { words: [{ english, translations }] } → { details: [{ english, transcription, example, related }] } */
async function handleDetails(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  let words: WordIn[] | null;
  try {
    words = parseWords(await request.json());
  } catch {
    words = null;
  }
  if (!words) return json({ error: 'bad_request', max_words: MAX_WORDS }, 400, cors);

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const list = words.map((w, i) => `${i + 1}. ${w.english}${w.translations ? ` — ${w.translations}` : ''}`).join('\n');
  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: DETAILS_PROMPT,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: DETAILS_SCHEMA } },
      messages: [{ role: 'user', content: `Слова:\n${list}` }],
    });
    if (response.stop_reason === 'refusal') return json({ details: [] }, 200, cors);
    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') return json({ error: 'empty_response' }, 502, cors);
    const parsed = JSON.parse(text.text) as { details: Array<{ english: string; transcription: string; example: string; related: string }> };
    return json({ details: parsed.details }, 200, cors);
  } catch (err) {
    console.error('details failed:', err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'rate_limited' }, 429, cors);
    return json({ error: 'internal' }, 500, cors);
  }
}

const GRAMMAR_PROMPT = `Ты помогаешь русскоязычным студентам (уровень B1–C2) учить английские служебные слова.

Для каждого слова или фразы из списка реши, грамматическое (служебное) ли оно, и если да — к какой категории относится:
- linking — слова-связки и союзы (however, although, therefore, unless, whereas, so that…);
- degree — наречия степени и усилители (slightly, fairly, utterly, hardly, too, enough…);
- stance — вводные слова и оценка говорящего (apparently, frankly, obviously, in fact…);
- time — маркеры времени и порядка (meanwhile, eventually, until, since, yet, as soon as…);
- prepositions — предлоги и предложные обороты (according to, due to, instead of, in terms of…);
- quantifiers — слова количества (neither, several, a few, plenty of, most of…);
- focus — слова фокуса и ограничения (merely, solely, even, especially, only, at least…).
Обычная лексика (существительные, глаголы, фразовые глаголы, прилагательные и наречия образа действия с предметным значением) — НЕ грамматическая: category = "none", остальные поля — пустые строки и пустой массив.

Для грамматических заполни (всё, кроме english, exampleEn и distractors, — по-русски):
- subCategory — смысловая функция в 1–3 словах («Уступка», «Причина», «Небольшая степень»);
- level — A2, B1, B2 или C1;
- translation — краткий перевод;
- grammarNote — одно короткое правило употребления: где стоит, что идёт после, стиль, типичная ошибка;
- exampleEn — естественное предложение на 7–14 слов, где слово стоит ровно в том написании, как в english, и только один раз;
- exampleRu — перевод примера;
- distractors — 3 английских слова или фразы, которые ученики путают с этим словом, но которые в exampleEn НЕ подходят ни по грамматике, ни по смыслу.

Верни результат для каждого слова, в том же порядке и с тем же написанием english.`;

const GRAMMAR_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          english: { type: 'string' },
          category: { type: 'string', enum: ['none', 'linking', 'degree', 'stance', 'time', 'prepositions', 'quantifiers', 'focus'] },
          subCategory: { type: 'string' },
          level: { type: 'string', enum: ['', 'A2', 'B1', 'B2', 'C1'] },
          translation: { type: 'string' },
          grammarNote: { type: 'string' },
          exampleEn: { type: 'string' },
          exampleRu: { type: 'string' },
          distractors: { type: 'array', items: { type: 'string' } },
        },
        required: ['english', 'category', 'subCategory', 'level', 'translation', 'grammarNote', 'exampleEn', 'exampleRu', 'distractors'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
} as const;

/** POST /grammar { words: [{ english, translations }] } → { items: [{ english, category, …, distractors }] } */
async function handleGrammar(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  let words: WordIn[] | null;
  try {
    words = parseWords(await request.json());
  } catch {
    words = null;
  }
  if (!words) return json({ error: 'bad_request', max_words: MAX_WORDS }, 400, cors);

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const list = words.map((w, i) => `${i + 1}. ${w.english}${w.translations ? ` — ${w.translations}` : ''}`).join('\n');
  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: GRAMMAR_PROMPT,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: GRAMMAR_SCHEMA } },
      messages: [{ role: 'user', content: `Слова:\n${list}` }],
    });
    if (response.stop_reason === 'refusal') return json({ items: [] }, 200, cors);
    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') return json({ error: 'empty_response' }, 502, cors);
    const parsed = JSON.parse(text.text) as { items: unknown[] };
    return json({ items: parsed.items }, 200, cors);
  } catch (err) {
    console.error('grammar failed:', err instanceof Error ? `${err.name}: ${err.message}` : String(err));
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'rate_limited' }, 429, cors);
    return json({ error: 'internal' }, 500, cors);
  }
}

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

function parseWords(body: unknown): WordIn[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const raw = (body as { words?: unknown }).words;
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_WORDS) return null;
  const words: WordIn[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) return null;
    const { english, translations } = item as { english?: unknown; translations?: unknown };
    if (typeof english !== 'string' || !english.trim() || english.length > MAX_LEN) return null;
    words.push({
      english: english.trim(),
      translations: typeof translations === 'string' ? translations.slice(0, 200) : '',
    });
  }
  return words;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const cors = corsHeaders(origin, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const sharedMatch = /^\/shared\/([a-z]+)$/.exec(url.pathname);
    if (sharedMatch) {
      if (!cors['Access-Control-Allow-Origin']) return json({ error: 'forbidden_origin' }, 403, cors);
      return handleShared(request, env, sharedMatch[1], cors);
    }
    if (url.pathname === '/grammar' && request.method === 'POST') {
      if (!cors['Access-Control-Allow-Origin']) return json({ error: 'forbidden_origin' }, 403, cors);
      return handleGrammar(request, env, cors);
    }
    if (url.pathname === '/details' && request.method === 'POST') {
      if (!cors['Access-Control-Allow-Origin']) return json({ error: 'forbidden_origin' }, 403, cors);
      return handleDetails(request, env, cors);
    }
    if (url.pathname !== '/associations' || request.method !== 'POST') {
      return json({ error: 'not_found' }, 404, cors);
    }
    // Простая защита от чужих сайтов: принимаем запросы только с разрешённых адресов.
    if (!cors['Access-Control-Allow-Origin']) return json({ error: 'forbidden_origin' }, 403, cors);

    let words: WordIn[] | null;
    try {
      words = parseWords(await request.json());
    } catch {
      words = null;
    }
    if (!words) return json({ error: 'bad_request', max_words: MAX_WORDS }, 400, cors);

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    const list = words
      .map((w, i) => `${i + 1}. ${w.english}${w.translations ? ` — ${w.translations}` : ''}`)
      .join('\n');

    try {
      const response = await client.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM_PROMPT,
        output_config: {
          effort: 'low',
          format: { type: 'json_schema', schema: OUTPUT_SCHEMA },
        },
        messages: [{ role: 'user', content: `Слова:\n${list}` }],
      });

      if (response.stop_reason === 'refusal') return json({ associations: [] }, 200, cors);
      const text = response.content.find((b) => b.type === 'text');
      if (!text || text.type !== 'text') return json({ error: 'empty_response' }, 502, cors);
      const parsed = JSON.parse(text.text) as { associations: Array<{ english: string; association: string }> };
      return json({ associations: parsed.associations }, 200, cors);
    } catch (err) {
      console.error('associations failed:', err instanceof Error ? `${err.name}: ${err.message}` : String(err));
      if (err instanceof Anthropic.AuthenticationError) return json({ error: 'bad_api_key' }, 500, cors);
      if (err instanceof Anthropic.RateLimitError) return json({ error: 'rate_limited' }, 429, cors);
      if (err instanceof Anthropic.APIError) return json({ error: 'api_error', status: err.status }, 502, cors);
      return json({ error: 'internal' }, 500, cors);
    }
  },
};
