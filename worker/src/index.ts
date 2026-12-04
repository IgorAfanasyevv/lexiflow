import Anthropic from '@anthropic-ai/sdk';

/**
 * LexiFlow AI — маленький сервер-посредник между сайтом и Claude.
 * Хранит ключ Anthropic у себя (секрет Cloudflare), чтобы его не было в коде публичного сайта.
 *
 * POST /associations  { words: [{ english, translations }] }  →  { associations: [{ english, association }] }
 */

interface Env {
  ANTHROPIC_API_KEY: string;
  ALLOWED_ORIGINS: string;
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

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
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
