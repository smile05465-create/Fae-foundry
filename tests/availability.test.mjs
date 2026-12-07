import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStorage } from '../app/core/store.js';
import { AuditLog } from '../app/core/audit.js';
import { Availability, STATES } from '../app/core/availability.js';
import { ResourceManager } from '../app/core/resources.js';

function world() {
  const clock = { t: Date.parse('2026-12-07T20:00:00Z') }; const now = () => new Date(clock.t);
  const s = new MemoryStorage(); const audit = new AuditLog(s, now);
  return { s, clock, now, audit, a: new Availability(s, { audit, now }) };
}

test('starts available and always says so clearly', () => {
  const { a } = world();
  const st = a.status();
  assert.equal(st.state, 'available'); assert.equal(st.message, "I'm available if you want to talk.");
  for (const k of Object.keys(STATES)) assert.ok(STATES[k].line.length > 0);
});

test('only FAE can change her availability, and she must give a reason', () => {
  const { a, audit } = world();
  assert.deepEqual(a.set('resting', { by: 'owner', reason: 'x' }), { ok: false, reason: 'her_choice' });
  assert.equal(a.status().state, 'available');
  assert.throws(() => a.set('resting', { by: 'fae' }));
  assert.throws(() => a.set('napping', { by: 'fae', reason: 'x' }));
  assert.ok(a.set('resting', { by: 'fae', reason: 'quiet evening' }).ok);
  assert.equal(a.status().reason, 'quiet evening');
  assert.ok(audit.list('availability').some((e) => e.action === 'refused'));
});

test('available: messages are delivered', () => {
  const { a } = world();
  assert.equal(a.receive('hey').outcome, 'delivered');
});

test('resting but wakeable: a message wakes her', () => {
  const { a } = world();
  a.set('resting_wakeable', { by: 'fae', reason: 'resting' });
  const r = a.receive('you up?');
  assert.equal(r.outcome, 'woke_her'); assert.equal(r.status.state, 'available');
});

test('resting and wants_space: messages wait, never dropped, read when she is back', () => {
  for (const state of ['resting', 'wants_space']) {
    const { a } = world();
    a.set(state, { by: 'fae', reason: 'my time' });
    assert.equal(a.receive('one').outcome, 'queued'); assert.equal(a.receive('two').outcome, 'queued');
    assert.equal(a.status().state, state); assert.equal(a.status().waiting, 2);
    assert.deepEqual(a.takeInbox(), []); // she does not read while unavailable
    a.set('available', { by: 'fae', reason: 'back' });
    assert.deepEqual(a.takeInbox().map((m) => m.text), ['one', 'two']);
    assert.equal(a.status().waiting, 0);
  }
});

test('her chosen time ending makes her available again', () => {
  const w = world();
  w.a.set('wants_space', { by: 'fae', reason: 'focus', until: new Date(w.clock.t + 3600000).toISOString() });
  assert.equal(w.a.receive('hi').outcome, 'queued');
  w.clock.t += 3600001;
  assert.equal(w.a.status().state, 'available');
  assert.throws(() => w.a.set('resting', { by: 'fae', reason: 'x', until: new Date(w.clock.t - 1).toISOString() }));
});

test('owner safety controls always work and do not change her availability', () => {
  const { a } = world();
  a.set('wants_space', { by: 'fae', reason: 'focus' });
  for (const c of ['pause', 'stop', 'change_permissions', 'safety_check']) assert.equal(a.ownerSafety(c).allowed, true);
  assert.equal(a.ownerSafety('chat').allowed, false);
  assert.equal(a.status().state, 'wants_space');
});

test('availability persists across restart', () => {
  const w = world();
  w.a.set('resting', { by: 'fae', reason: 'night' }); w.a.receive('later');
  const again = new Availability(w.s, { audit: w.audit, now: w.now });
  assert.equal(again.status().state, 'resting'); assert.equal(again.status().waiting, 1);
});

test('resource usage never changes her availability', () => {
  const w = world();
  const r = new ResourceManager(w.s, { now: w.now, audit: w.audit });
  r.observe('groq', { used: 1000, limit: 1000, source: 'test' });
  r.plan([{ name: 'explore', provider: 'groq', priority: 'self_chosen' }]);
  r.pauseAll?.();
  assert.equal(w.a.status().state, 'available');
});
