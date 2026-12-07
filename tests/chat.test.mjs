import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMemory, saveMemory, clearMemory, contextFor, ask, MAX_KEPT, MAX_SENT } from '../app/chat.js';

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('memory round-trips and is capped', () => {
  const s = store();
  const list = Array.from({ length: MAX_KEPT + 10 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: String(i) }));
  saveMemory(list, s);
  const back = loadMemory(s);
  assert.equal(back.length, MAX_KEPT);
  assert.equal(back.at(-1).content, String(MAX_KEPT + 9));
  clearMemory(s);
  assert.deepEqual(loadMemory(s), []);
});

test('corrupt memory loads as empty', () => {
  const s = store(); s.setItem('fae.memory.v1', '{nope');
  assert.deepEqual(loadMemory(s), []);
});

test('only recent messages are sent', () => {
  const list = Array.from({ length: 30 }, (_, i) => ({ role: 'user', content: String(i), extra: 1 }));
  const ctx = contextFor(list);
  assert.equal(ctx.length, MAX_SENT);
  assert.deepEqual(Object.keys(ctx[0]), ['role', 'content']);
});

test('ask without a worker URL fails gracefully', async () => {
  const r = await ask([{ role: 'user', content: 'hi' }], fetch, '');
  assert.equal(r.ok, false);
});

test('ask returns reply from worker', async () => {
  const f = async () => new Response(JSON.stringify({ reply: 'hey', state: 'quiet' }), { status: 200 });
  assert.deepEqual(await ask([{ role: 'user', content: 'hi' }], f, 'https://w'), { ok: true, reply: 'hey', state: 'quiet' });
});

test('ask surfaces worker errors and network failures', async () => {
  let r = await ask([{ role: 'user', content: 'hi' }], async () => new Response(JSON.stringify({ error: 'rate limit (minute)' }), { status: 429 }), 'https://w');
  assert.equal(r.error, 'rate limit (minute)');
  r = await ask([{ role: 'user', content: 'hi' }], async () => { throw new Error('x'); }, 'https://w');
  assert.equal(r.ok, false);
});
