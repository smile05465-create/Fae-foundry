import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from '../app/core/store.js';
import { Identity, SEED, CORE_PRINCIPLES, KEY } from '../app/core/identity.js';
import { check, FORBIDDEN } from '../app/core/permissions.js';

test('identity seeds once and persists across restarts', () => {
  const s = new MemoryStorage();
  const a = new Identity(s);
  a.evolve({ traits: { playfulness: 0.05 } }, 'owner laughed at a joke');
  const b = new Identity(s); // simulated app restart
  assert.equal(b.self.traits.playfulness, 0.65);
  assert.equal(b.born, a.born);
  assert.equal(b.history.length, 1);
});

test('every change needs a reason and is recorded with before/after', () => {
  const id = new Identity(new MemoryStorage());
  assert.throws(() => id.evolve({ mood: 'happy' }));
  const e = id.evolve({ addInterest: { topic: 'tide pools', reason: 'came up in chat' } }, 'new topic');
  assert.ok(e.before.interests.every((i) => i.topic !== 'tide pools'));
  assert.ok(e.after.interests.some((i) => i.topic === 'tide pools'));
});

test('traits drift slowly and stay in 0..1', () => {
  const id = new Identity(new MemoryStorage());
  id.evolve({ traits: { curiosity: 5 } }, 'big push');
  assert.equal(id.self.traits.curiosity, 0.95); // capped at +0.1 per change
  id.evolve({ traits: { curiosity: 0.1 } }, 'again');
  assert.equal(id.self.traits.curiosity, 1);
  assert.throws(() => id.evolve({ traits: { evil: 1 } }, 'x'));
});

test('core principles and name cannot be changed', () => {
  const id = new Identity(new MemoryStorage());
  assert.throws(() => id.evolve({ principles: [] }, 'try'));
  assert.throws(() => id.evolve({ name: 'Bob' }, 'try'));
  assert.ok(Object.isFrozen(CORE_PRINCIPLES));
  assert.ok(id.summary().startsWith('Core principles'));
});

test('rollback restores an earlier personality and is itself logged', () => {
  const id = new Identity(new MemoryStorage());
  const e = id.evolve({ dropHabit: 'is comfortable staying quiet' }, 'test');
  id.rollback(e.id);
  assert.ok(id.self.habits.includes('is comfortable staying quiet'));
  assert.equal(id.history.length, 2);
});

test('reset returns to seed and is logged', () => {
  const id = new Identity(new MemoryStorage());
  id.evolve({ mood: 'happy' }, 'x');
  id.reset();
  assert.deepEqual(id.self, JSON.parse(JSON.stringify(SEED)));
  assert.equal(id.history.at(-1).source, 'owner');
});

test('corrupt storage falls back to seed instead of crashing', () => {
  const s = new MemoryStorage(); s.setItem(KEY, '{not json');
  const id = new Identity(s);
  assert.equal(id.self.name, 'FAE');
});

test('permission guard: forbidden always blocked, unknown denied, owner grants work', () => {
  for (const a of FORBIDDEN) assert.equal(check(a, new Set(FORBIDDEN)).allowed, false);
  assert.equal(check('reflect').allowed, true);
  assert.equal(check('fly_to_moon').reason, 'unknown_action');
  assert.equal(check('web_research').reason, 'needs_owner');
  assert.equal(check('web_research', new Set(['web_research'])).allowed, true);
});
