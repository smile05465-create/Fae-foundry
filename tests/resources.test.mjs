import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from '../app/core/store.js';
import { AuditLog } from '../app/core/audit.js';
import { ResourceManager, DEFAULT_PROVIDERS } from '../app/core/resources.js';
import { check, FORBIDDEN } from '../app/core/permissions.js';

function rm(start = '2026-12-07T15:00:00Z', providers) {
  const clock = { t: Date.parse(start) }; const now = () => new Date(clock.t);
  const s = new MemoryStorage(); const audit = new AuditLog(s, now);
  return { s, clock, now, audit, r: new ResourceManager(s, { audit, now, providers }) };
}
const H = 3600000;

test('local work is always free and allowed', () => {
  const { r } = rm();
  const f = r.forecast({ name: 'reflect', provider: 'local', priority: 'background' });
  assert.equal(f.affordable, true); assert.equal(f.reason, 'local_free');
});

test('self-chosen Groq work waits when real usage is unknown (never assumes capacity)', () => {
  const { r } = rm();
  const f = r.forecast({ name: 'explore', provider: 'groq', priority: 'self_chosen' });
  assert.equal(f.affordable, false); assert.equal(f.reason, 'usage_unknown');
});

test('with a fresh real reading, self-chosen work fits inside FAE slice', () => {
  const { r } = rm();
  r.observe('groq', { used: 100, limit: 1000, source: 'groq headers' });
  assert.equal(r.forecast({ name: 'explore', provider: 'groq', amount: 5 }).affordable, true);
});

test('stale readings expire after an hour', () => {
  const { r, clock } = rm();
  r.observe('groq', { used: 100, limit: 1000, source: 't' });
  clock.t += 2 * H;
  assert.equal(r.forecast({ name: 'x', provider: 'groq' }).reason, 'usage_unknown');
});

test('Groq is shared: chat usage counts against capacity and chat reserve is protected', () => {
  const { r } = rm();
  r.observe('groq', { used: 480, limit: 1000, source: 't' });
  // 50% reserved for chat => only 20 general left, FAE slice is 250
  assert.equal(r.forecast({ name: 'a', provider: 'groq', amount: 20 }).affordable, true);
  const f = r.forecast({ name: 'b', provider: 'groq', amount: 21 });
  assert.equal(f.affordable, false); assert.equal(f.reason, 'chat_reserve_protected');
  assert.ok(f.resumeAt);
});

test('higher of local count and provider reading is used', () => {
  const { r } = rm();
  for (let i = 0; i < 30; i++) r.record({ provider: 'groq', priority: 'essential', task: 'chat' });
  r.observe('groq', { used: 10, limit: 1000, source: 't' });
  assert.equal(r.usage('groq').usedToday, 30);
});

test('FAE daily slice: self-chosen capped at 25% of Groq daily, background at half of that', () => {
  const { r } = rm();
  r.observe('groq', { used: 0, limit: 1000, source: 't' });
  for (let i = 0; i < 250; i++) r.record({ provider: 'groq', priority: 'self_chosen', task: 'explore' });
  r.observe('groq', { used: 250, limit: 1000, source: 't' });
  assert.equal(r.forecast({ name: 'more', provider: 'groq' }).reason, 'daily_budget_reached');
  const { r: r2 } = rm();
  r2.observe('groq', { used: 0, limit: 1000, source: 't' });
  assert.equal(r2.forecast({ name: 'bg', provider: 'groq', priority: 'background', amount: 126 }).affordable, false);
  assert.equal(r2.forecast({ name: 'bg', provider: 'groq', priority: 'background', amount: 125 }).affordable, true);
});

test('monthly budget is enforced separately', () => {
  const { r } = rm();
  const big = { ...DEFAULT_PROVIDERS.groq, monthly: 40 }; // slice = 10
  const { r: r2 } = rm('2026-12-07T15:00:00Z', { ...DEFAULT_PROVIDERS, groq: big });
  r2.observe('groq', { used: 0, limit: 1000, source: 't' });
  for (let i = 0; i < 10; i++) r2.record({ provider: 'groq', priority: 'self_chosen' });
  assert.equal(r2.forecast({ name: 'x', provider: 'groq' }).reason, 'monthly_budget_reached');
});

test('essential owner chat is never blocked by FAE budgets, only by the provider being empty', () => {
  const { r } = rm();
  r.observe('groq', { used: 990, limit: 1000, source: 't' });
  assert.equal(r.forecast({ name: 'chat', provider: 'groq', priority: 'essential' }).affordable, true);
  r.observe('groq', { used: 1000, limit: 1000, source: 't' });
  assert.equal(r.forecast({ name: 'chat', provider: 'groq', priority: 'essential' }).reason, 'provider_exhausted');
});

test('hard spending protection: paid providers and money costs are always refused', () => {
  const paid = { ...DEFAULT_PROVIDERS, openai: { label: 'paid', pool: 'fae', paid: true, unit: 'requests', daily: 1e9, monthly: 1e9, network: true } };
  const { r, audit } = rm(undefined, paid);
  assert.equal(r.forecast({ name: 'x', provider: 'openai', priority: 'essential' }).reason, 'spending_forbidden');
  assert.equal(r.forecast({ name: 'y', provider: 'local', costUSD: 0.01 }).reason, 'spending_forbidden');
  assert.throws(() => r.record({ provider: 'openai' }));
  r.plan([{ name: 'buy credits', provider: 'openai', priority: 'owner_requested' }]);
  assert.ok(audit.list('resources').some((e) => e.action === 'refused_spending'));
  assert.ok(FORBIDDEN.includes('spend_money'));
  assert.equal(check('spend_money', new Set(['spend_money'])).allowed, false);
});

test('plan: priority order, local first, unaffordable work auto-pauses and resumes after reset', () => {
  const { r, clock } = rm('2026-12-07T23:30:00Z');
  r.observe('groq', { used: 495, limit: 1000, source: 't' });
  const { run, paused } = r.plan([
    { name: 'dream', provider: 'groq', priority: 'background', amount: 10 },
    { name: 'answer owner', provider: 'groq', priority: 'owner_requested', amount: 4 },
    { name: 'reflect', provider: 'local', priority: 'self_chosen' },
  ]);
  assert.deepEqual(run.map((t) => t.name), ['answer owner', 'reflect']);
  assert.equal(paused[0].name, 'dream');
  assert.equal(r.snapshot().paused.length, 1);
  clock.t += 1 * H; // past UTC midnight reset
  r.observe('groq', { used: 0, limit: 1000, source: 't' });
  assert.deepEqual(r.resumable().map((t) => t.name), ['dream']);
  assert.equal(r.snapshot().paused.length, 0);
});

test('owner pause-all stops everything except essential chat', () => {
  const { r } = rm();
  r.pauseAll(true);
  assert.equal(r.forecast({ name: 'x', provider: 'local' }).reason, 'paused_by_owner');
  assert.equal(r.forecast({ name: 'chat', provider: 'local', priority: 'essential' }).affordable, true);
});

test('cache saves repeat calls and expires', () => {
  const { r, clock } = rm();
  r.cachePut('q:clouds', 'answer', H);
  assert.equal(r.cacheGet('q:clouds'), 'answer');
  assert.equal(r.snapshot().cacheSaved, 1);
  clock.t += 2 * H;
  assert.equal(r.cacheGet('q:clouds'), undefined);
});

test('dashboard shows per-provider usage, breakdown by task/model/project, reset time, persistence', () => {
  const { r, s, now, audit } = rm();
  r.record({ provider: 'groq', model: 'openai/gpt-oss-120b', task: 'chat', priority: 'essential', tokens: 300 });
  r.record({ provider: 'cloudflare', task: 'chat', priority: 'essential' });
  const again = new ResourceManager(s, { audit, now });
  const snap = again.snapshot();
  const g = snap.providers.find((p) => p.provider === 'groq');
  assert.equal(g.usedToday, 1); assert.equal(g.byModel['openai/gpt-oss-120b'], 1); assert.equal(g.byProject.fae, 1);
  assert.equal(g.tier, 'free'); assert.equal(g.resetAt, '2026-12-08T00:00:00.000Z');
  assert.equal(snap.providers.find((p) => p.provider === 'cloudflare').usedToday, 1);
  assert.match(snap.note, /none of the owner/);
});

test('unknown providers and priorities are rejected', () => {
  const { r } = rm();
  assert.throws(() => r.forecast({ provider: 'mystery' }));
  assert.throws(() => r.forecast({ provider: 'local', priority: 'urgent!!' }));
});

test('resource independence: owner-reserved pools are never used, no fallback, even for essential', () => {
  const providers = { ...DEFAULT_PROVIDERS,
    owner_chatgpt: { label: "Owner's ChatGPT", pool: 'owner_reserved', paid: false, unit: 'requests', daily: 1e6, monthly: 1e6, network: true } };
  const { r } = rm(undefined, providers);
  r.observe('groq', { used: 1000, limit: 1000, source: 't' }); // FAE's Groq exhausted
  for (const priority of ['essential', 'owner_requested', 'self_chosen', 'background'])
    assert.equal(r.forecast({ name: 'x', provider: 'owner_chatgpt', priority }).reason, 'owner_resource_reserved');
  assert.throws(() => r.record({ provider: 'owner_chatgpt' }));
  const { run, paused } = r.plan([{ name: 'explore', provider: 'groq', priority: 'self_chosen' }, { name: 'think locally', provider: 'local' }]);
  assert.deepEqual(run.map((t) => t.name), ['think locally']); // falls back to on-device, never to owner's
  assert.equal(paused[0].reason, 'chat_reserve_protected');
  assert.equal(r.snapshot().providers.find((p) => p.provider === 'owner_chatgpt').pool, 'owner_reserved');
});

test('a provider without a valid pool is rejected', () => {
  const { r } = rm(undefined, { ...DEFAULT_PROVIDERS, odd: { label: 'x', paid: false, daily: 1, monthly: 1, network: true } });
  assert.throws(() => r.forecast({ provider: 'odd' }));
});
