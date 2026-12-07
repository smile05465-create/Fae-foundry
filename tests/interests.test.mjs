import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from '../app/core/store.js';
import { Identity, CORE_PRINCIPLES } from '../app/core/identity.js';
import { AuditLog } from '../app/core/audit.js';
import { InterestEngine, extractTopics, MAX_STEP } from '../app/core/interests.js';
import { CuriosityEngine, MAX_OPEN } from '../app/core/curiosity.js';

const DAY = 86400000;
function world(start = Date.parse('2026-12-07T12:00:00Z')) {
  const clock = { t: start }; const now = () => new Date(clock.t);
  const s = new MemoryStorage();
  const identity = new Identity(s); const audit = new AuditLog(s, now);
  const interests = new InterestEngine(s, { identity, audit, now });
  const curiosity = new CuriosityEngine(s, { interests, audit, now });
  return { s, clock, now, identity, audit, interests, curiosity };
}
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };

test('interests seed from identity and persist across restart', () => {
  const w = world();
  assert.equal(w.interests.active().length, 3);
  w.interests.notice('tide pools', { reason: 'test' });
  const again = new InterestEngine(w.s, { identity: w.identity, audit: w.audit, now: w.now });
  assert.ok(again.get('tide pools'));
});

test('notice requires a reason and strength moves at most 0.1 per event', () => {
  const w = world();
  assert.throws(() => w.interests.notice('dragons'));
  const it = w.interests.notice('dragons', { amount: 9, reason: 'owner drew one' });
  assert.equal(it.strength, 0.3); // 0.2 base + capped 0.1
  w.interests.notice('dragons', { amount: 9, reason: 'again' });
  assert.equal(w.interests.get('dragons').strength, 0.4);
  assert.equal(MAX_STEP, 0.1);
});

test('strong interest joins identity through logged evolve, principles untouched', () => {
  const w = world();
  for (let i = 0; i < 4; i++) w.interests.notice('dragons', { amount: 0.1, reason: `chat ${i}` });
  assert.ok(w.identity.self.interests.some((x) => x.topic === 'dragons'));
  assert.equal(w.identity.history.at(-1).source, 'interest_engine');
  assert.ok(w.audit.list('interests').some((e) => e.action === 'became_part_of_identity'));
  assert.ok(Object.isFrozen(CORE_PRINCIPLES));
});

test('unvisited interests fade slowly, go dormant, and can be revived (never deleted)', () => {
  const w = world();
  w.interests.notice('kites', { amount: 0, reason: 'x' }); // 0.2
  w.clock.t += 3 * DAY; w.interests.fade();
  assert.equal(w.interests.get('kites').strength, 0.14);
  assert.equal(w.interests.get('kites').dormant, true);
  w.interests.notice('kites', { amount: 0.05, reason: 'came back up' });
  assert.equal(w.interests.get('kites').dormant, false);
  assert.ok(w.audit.list('interests').some((e) => e.action === 'revived'));
});

test('fade never drops more than 0.1 at once even after a long absence', () => {
  const w = world();
  w.clock.t += 60 * DAY; w.interests.fade();
  assert.equal(w.interests.get('weather and clouds').strength, 0.6);
});

test('extractTopics finds repeated meaningful words, skips filler', () => {
  const t = extractTopics('I really love drawing dragons. Dragons are the best thing to draw, honestly dragons rule.');
  assert.ok(t.includes('dragons'));
  assert.ok(!t.includes('really'));
});

test('curiosity makes questions with reasons, skips duplicates, persists', () => {
  const w = world();
  const q = w.curiosity.wonder(seq(0.1, 0.5, 0.5, 0.0));
  assert.ok(q && q.reason && q.topics.length >= 1);
  const again = new CuriosityEngine(w.s, { interests: w.interests, audit: w.audit, now: w.now });
  assert.equal(again.open().length, 1);
  assert.equal(w.curiosity._add(q.kind, q.topics, q.text, 'dup'), null);
});

test('connect questions link two real interests and resolving relates them', () => {
  const w = world();
  const q = w.curiosity.wonder(seq(0.1, 0.1, 0.5, 0.0)); // roll<0.35 => connect
  assert.equal(q.kind, 'connect');
  w.curiosity.resolve(q.id, 'Both are about patterns in nature.', 'opinion');
  const [a, b] = q.topics;
  assert.ok(w.interests.get(a).related.includes(b));
  assert.equal(w.curiosity.all()[0].answer.confidence, 'opinion');
});

test('answers must be tagged fact, guess, or opinion', () => {
  const w = world();
  const q = w.curiosity.ask('Why is the sky blue?', ['the night sky']);
  assert.throws(() => w.curiosity.resolve(q.id, 'scattering', 'certain'));
  w.curiosity.resolve(q.id, 'Rayleigh scattering', 'fact');
});

test('revisit questions appear for interests untouched for a week', () => {
  const w = world();
  w.clock.t += 8 * DAY;
  const q = w.curiosity.wonder(seq(0.2, 0.9, 0.5, 0.0));
  assert.equal(q.kind, 'revisit');
});

test('open questions are capped and the oldest is set aside, not lost', () => {
  const w = world();
  for (let i = 0; i < MAX_OPEN + 3; i++) w.curiosity.ask(`question ${i}?`, []);
  assert.equal(w.curiosity.open().length, MAX_OPEN);
  assert.equal(w.curiosity.all().length, MAX_OPEN + 3);
});

test('next() prefers questions on stronger interests', () => {
  const w = world();
  w.curiosity.ask('weak?', ['the night sky']);
  w.curiosity.ask('strong?', ['weather and clouds']);
  assert.equal(w.curiosity.next().text, 'strong?');
});

test('owner can remove an interest; audit log records it', () => {
  const w = world();
  w.interests.remove('the night sky');
  assert.equal(w.interests.get('the night sky'), undefined);
  assert.equal(w.audit.list('interests').at(-1).action, 'removed_by_owner');
});
