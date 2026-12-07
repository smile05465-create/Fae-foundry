import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, { validate, checkRate, parseReply, callGroq, LIMITS, _resetUsage } from '../worker/worker.js';

const ORIGIN = 'https://smile05465-create.github.io';
const req = (body, origin = ORIGIN, method = 'POST') => new Request('https://w.example/chat', {
  method, headers: { 'Content-Type': 'application/json', Origin: origin, 'CF-Connecting-IP': '1.2.3.4' },
  body: method === 'POST' ? JSON.stringify(body) : undefined,
});
beforeEach(() => _resetUsage());

test('validate rejects bad payloads', () => {
  assert.equal(validate({ messages: [{ role: 'user', content: 'hi' }] }), null);
  assert.ok(validate({}));
  assert.ok(validate({ messages: [{ role: 'system', content: 'x' }] }), 'system role blocked');
  assert.ok(validate({ messages: [{ role: 'user', content: 'x'.repeat(LIMITS.maxChars + 1) }] }));
  assert.ok(validate({ messages: Array(LIMITS.maxMessages + 1).fill({ role: 'user', content: 'a' }) }));
});

test('per-minute rate limit kicks in', () => {
  const now = Date.UTC(2026, 11, 7, 12, 0, 0);
  for (let i = 0; i < LIMITS.perMinutePerIp; i++) assert.equal(checkRate('ip', now), null);
  assert.equal(checkRate('ip', now), 'minute');
  assert.equal(checkRate('ip', now + 60000), null);
});

test('daily cap kicks in', () => {
  const now = Date.UTC(2026, 11, 7, 12, 0, 0);
  for (let i = 0; i < LIMITS.perDay; i++) checkRate('ip' + i, now);
  assert.equal(checkRate('new', now), 'daily');
});

test('parseReply strips the mood tag', () => {
  assert.deepEqual(parseReply('Hello there. [state:quiet]'), { reply: 'Hello there.', state: 'quiet' });
  assert.equal(parseReply('No tag').state, 'happy');
});

test('callGroq retries on 429 then gives up', async () => {
  let calls = 0;
  const r = await callGroq([{ role: 'user', content: 'hi' }], 'k', async () => { calls++; return new Response('', { status: 429 }); });
  assert.equal(r.ok, false);
  assert.equal(calls, LIMITS.retries + 1);
});

test('callGroq does not retry on 401', async () => {
  let calls = 0;
  await callGroq([{ role: 'user', content: 'hi' }], 'k', async () => { calls++; return new Response('', { status: 401 }); });
  assert.equal(calls, 1);
});

test('worker blocks unknown origins and missing key', async () => {
  let r = await worker.fetch(req({ messages: [{ role: 'user', content: 'hi' }] }, 'https://evil.example'), { GROQ_API_KEY: 'k' });
  assert.equal(r.status, 403);
  r = await worker.fetch(req({ messages: [{ role: 'user', content: 'hi' }] }), {});
  assert.equal(r.status, 500);
});

test('worker answers CORS preflight', async () => {
  const r = await worker.fetch(req(null, ORIGIN, 'OPTIONS'), {});
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
});

test('worker returns reply and state, never the key', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    assert.match(opts.headers.Authorization, /^Bearer secret-key$/);
    return new Response(JSON.stringify({ choices: [{ message: { content: 'Hi! [state:happy]' } }], usage: { total_tokens: 9 } }), { status: 200 });
  };
  try {
    const r = await worker.fetch(req({ messages: [{ role: 'user', content: 'hi' }] }), { GROQ_API_KEY: 'secret-key' });
    const body = await r.text();
    assert.equal(r.status, 200);
    assert.doesNotMatch(body, /secret-key/);
    assert.equal(JSON.parse(body).reply, 'Hi!');
  } finally { globalThis.fetch = realFetch; }
});
