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
 * POST /writing/topic   { avoid?: string[] }                    →  { topic, theme }            — тема для эссе AMIRNET
 * POST /writing/review  { topic, text, lang?: 'ru' | 'en' }     →  { wordCount, level, … }      — проверка эссе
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

/* ---------- Письмо: короткое эссе AMIRNET (12 минут, 90–120 слов) ---------- */

const MAX_ESSAY = 4000;
const MAX_TOPIC = 600;

/** Слова считаются как в экзамене: всё, что разделено пробелами и содержит букву или цифру. */
const countWords = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const TOPIC_PROMPT = `You are an expert English examiner for the Israeli AMIRNET exam (NITE). You write prompts for the experimental 12-minute short writing task (90–120 words).

Generate ONE realistic, academic-style opinion or situational writing prompt typical of AMIRNET.
- Use general, non-specialized themes: education, technology, society, environment, work-life balance, health or modern habits.
- Phrase it clearly in 1–2 sentences that ask the student to state an opinion, explain a preference, or discuss a cause or effect.
- Do not include a sample answer, word limits or time limits in the prompt itself.
- "theme" is a one- or two-word English label for the theme, e.g. "Technology".
If the user lists topics to avoid, write something clearly different from them.`;

const TOPIC_SCHEMA = {
  type: 'object',
  properties: { topic: { type: 'string' }, theme: { type: 'string' } },
  required: ['topic', 'theme'],
  additionalProperties: false,
} as const;

const reviewPrompt = (lang: 'ru' | 'en'): string => {
  const language = lang === 'en' ? 'English' : 'Russian';
  return `You are an expert English examiner and tutor for the Israeli AMIRNET exam (NITE). You evaluate the experimental 12-minute short writing task (target: 90–120 words).

Analyze the student's text strictly by AMIRNET criteria: Task Achievement, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy.

Write all explanations, verdicts and notes in ${language}. Keep every English example, quoted phrase, correction and the rewritten model text in English.

Fill in the fields:
- level: the estimated AMIRNET level, one of: ${lang === 'en' ? '"Advanced", "Upper-intermediate", "Intermediate", "Basic"' : '"Продвинутый", "Выше среднего", "Средний", "Начальный"'}.
- levelNote: one sentence on the chances of getting the maximum writing bonus.
- verdict: 1–2 sentences: the main strength and the main area for growth.
- taskNote: one sentence on whether the text answers the prompt fully (if a prompt was given).
- errors: every grammar, spelling and punctuation error. "original" is the exact phrase from the student's text, "corrected" is the fixed phrase, "explanation" briefly names the rule (articles, tenses, agreement, prepositions, punctuation, capitalization, word choice). Empty array if there are no errors.
- vocabulary: 2–4 places where simple or repeated words can be replaced with more academic B2–C1 synonyms typical of AMIRNET: "original" (from the text), "better" (the improved phrase), "note" (why it is better).
- cohesion: 2–4 sentences evaluating the linking words (however, furthermore, consequently, although…) and where the logic could flow more smoothly.
- model: the student's text rewritten to a top-score academic level in 95–115 words. Keep the student's own ideas and arguments; do not invent new ones.

The exact word count is given in the message; do not recount it. If the text is not an attempt at an English essay, say so in verdict and leave errors and vocabulary empty.`;
};

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    level: { type: 'string' },
    levelNote: { type: 'string' },
    verdict: { type: 'string' },
    taskNote: { type: 'string' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: { original: { type: 'string' }, corrected: { type: 'string' }, explanation: { type: 'string' } },
        required: ['original', 'corrected', 'explanation'],
        additionalProperties: false,
      },
    },
    vocabulary: {
      type: 'array',
      items: {
        type: 'object',
        properties: { original: { type: 'string' }, better: { type: 'string' }, note: { type: 'string' } },
        required: ['original', 'better', 'note'],
        additionalProperties: false,
      },
    },
    cohesion: { type: 'string' },
    model: { type: 'string' },
  },
  required: ['level', 'levelNote', 'verdict', 'taskNote', 'errors', 'vocabulary', 'cohesion', 'model'],
  additionalProperties: false,
} as const;

function apiError(err: unknown, where: string, cors: Record<string, string>): Response {
  console.error(`${where} failed:`, err instanceof Error ? `${err.name}: ${err.message}` : String(err));
  if (err instanceof Anthropic.RateLimitError) return json({ error: 'rate_limited' }, 429, cors);
  if (err instanceof Anthropic.APIError) return json({ error: 'api_error', status: err.status }, 502, cors);
  return json({ error: 'internal' }, 500, cors);
}

/** POST /writing/topic { avoid?: string[] } → { topic, theme } */
async function handleWritingTopic(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  let avoid: string[] = [];
  try {
    const body = (await request.json()) as { avoid?: unknown };
    if (Array.isArray(body.avoid)) {
      avoid = body.avoid.filter((x): x is string => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, MAX_TOPIC));
    }
  } catch {
    /* пустое тело — просто новая тема */
  }
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const user = avoid.length
    ? `Give me a new topic. Avoid these recent topics:\n${avoid.map((x) => `- ${x}`).join('\n')}`
    : 'Give me a new topic.';
  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: TOPIC_PROMPT,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: TOPIC_SCHEMA } },
      messages: [{ role: 'user', content: user }],
    });
    const text = response.content.find((b) => b.type === 'text');
    if (response.stop_reason === 'refusal' || !text || text.type !== 'text') return json({ error: 'empty_response' }, 502, cors);
    const parsed = JSON.parse(text.text) as { topic: string; theme: string };
    return json({ topic: parsed.topic, theme: parsed.theme }, 200, cors);
  } catch (err) {
    return apiError(err, 'writing topic', cors);
  }
}

/** POST /writing/review { topic, text, lang } → разбор эссе */
async function handleWritingReview(request: Request, env: Env, cors: Record<string, string>): Promise<Response> {
  let topic = '';
  let essay = '';
  let lang: 'ru' | 'en' = 'ru';
  try {
    const body = (await request.json()) as { topic?: unknown; text?: unknown; lang?: unknown };
    topic = str(body.topic, MAX_TOPIC).trim();
    essay = typeof body.text === 'string' ? body.text.trim() : '';
    if (body.lang === 'en') lang = 'en';
  } catch {
    essay = '';
  }
  if (!essay || essay.length > MAX_ESSAY) return json({ error: 'bad_request', max_chars: MAX_ESSAY }, 400, cors);

  const wordCount = countWords(essay);
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const user = `${topic ? `Prompt: ${topic}\n\n` : 'Prompt: (not given)\n\n'}Exact word count: ${wordCount}\n\nStudent's text:\n<essay>\n${essay}\n</essay>`;
  try {
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: reviewPrompt(lang),
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: REVIEW_SCHEMA } },
      messages: [{ role: 'user', content: user }],
    });
    const text = response.content.find((b) => b.type === 'text');
    if (response.stop_reason === 'refusal' || !text || text.type !== 'text') return json({ error: 'empty_response' }, 502, cors);
    return json({ wordCount, ...(JSON.parse(text.text) as Record<string, unknown>) }, 200, cors);
  } catch (err) {
    return apiError(err, 'writing review', cors);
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
    if (url.pathname === '/writing/topic' && request.method === 'POST') {
      if (!cors['Access-Control-Allow-Origin']) return json({ error: 'forbidden_origin' }, 403, cors);
      return handleWritingTopic(request, env, cors);
    }
    if (url.pathname === '/writing/review' && request.method === 'POST') {
      if (!cors['Access-Control-Allow-Origin']) return json({ error: 'forbidden_origin' }, 403, cors);
      return handleWritingReview(request, env, cors);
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
