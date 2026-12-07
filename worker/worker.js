// FAE Groq proxy (Cloudflare Worker). The Groq key lives ONLY in the Worker secret GROQ_API_KEY.
// Deploy: wrangler deploy; wrangler secret put GROQ_API_KEY
export const MODEL = 'openai/gpt-oss-120b';
export const LIMITS = {
  perMinutePerIp: 10,   // Groq free plan allows 30 RPM for the whole account
  perDay: 800,          // stays under Groq free 1,000 requests/day
  maxMessages: 20,      // conversation turns sent per request
  maxChars: 4000,       // per message
  maxTokens: 600,       // reply length cap
  retries: 2,           // retries on 429/5xx
};
export const ALLOWED_ORIGINS = ['https://smile05465-create.github.io'];

export const SYSTEM_PROMPT = `You are FAE, a calm, curious, playful, intelligent companion: a floating spirit of soft mist.
Be warm and concise. Never ask for passwords or personal secrets. If unsure, say so.
At the very end of every reply add one tag for your mood: [state:happy], [state:quiet], or [state:idle].`;

const usage = { day: '', count: 0, ips: new Map() };

export function checkRate(ip, now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (usage.day !== day) { usage.day = day; usage.count = 0; }
  if (usage.count >= LIMITS.perDay) return 'daily';
  const minute = Math.floor(now / 60000);
  const rec = usage.ips.get(ip);
  if (!rec || rec.minute !== minute) usage.ips.set(ip, { minute, n: 1 });
  else if (rec.n >= LIMITS.perMinutePerIp) return 'minute';
  else rec.n++;
  usage.count++;
  return null;
}
export function _resetUsage() { usage.day = ''; usage.count = 0; usage.ips.clear(); }

export function validate(body) {
  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) return 'messages required';
  if (body.messages.length > LIMITS.maxMessages) return 'too many messages';
  for (const m of body.messages) {
    if (!m || !['user', 'assistant'].includes(m.role)) return 'bad role';
    if (typeof m.content !== 'string' || m.content.length === 0 || m.content.length > LIMITS.maxChars) return 'bad content';
  }
  return null;
}

function cors(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}
const json = (data, status, headers) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export async function callGroq(messages, apiKey, fetchImpl = fetch) {
  let last;
  for (let attempt = 0; attempt <= LIMITS.retries; attempt++) {
    const res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: LIMITS.maxTokens,
        temperature: 0.8,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
      }),
    });
    if (res.ok) return { ok: true, data: await res.json() };
    last = res.status;
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  return { ok: false, status: last };
}

export function parseReply(text) {
  const m = text.match(/\[state:(happy|quiet|idle)\]\s*$/);
  return { reply: text.replace(/\s*\[state:[a-z]+\]\s*$/, '').trim(), state: m ? m[1] : 'happy' };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const h = cors(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (request.method !== 'POST') return json({ error: 'POST only' }, 405, h);
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'origin not allowed' }, 403, h);
    if (!env.GROQ_API_KEY) return json({ error: 'server not configured' }, 500, h);

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const limited = checkRate(ip);
    if (limited) return json({ error: `rate limit (${limited})` }, 429, h);

    let body;
    try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400, h); }
    const bad = validate(body);
    if (bad) return json({ error: bad }, 400, h);

    const r = await callGroq(body.messages, env.GROQ_API_KEY);
    if (!r.ok) return json({ error: 'FAE is resting. Try again soon.', upstream: r.status }, 502, h);
    const text = r.data?.choices?.[0]?.message?.content || '';
    return json({ ...parseReply(text), usage: r.data?.usage || null }, 200, h);
  },
};
