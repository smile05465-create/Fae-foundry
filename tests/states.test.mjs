import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATES, STATE_NAMES, isValidState, blendState, StateMachine } from '../app/states.js';

test('has the approved states plus companion states', () => {
  assert.deepEqual(STATE_NAMES.sort(), ['asleep', 'happy', 'idle', 'listening', 'quiet', 'speaking', 'thinking', 'working']);
});

test('every state has valid colors and motion values', () => {
  for (const [name, s] of Object.entries(STATES)) {
    for (const c of [...s.core, ...s.glow]) assert.ok(c >= 0 && c <= 255, `${name} color out of range`);
    assert.ok(s.speed > 0 && s.pulse >= 0 && s.spread > 0, `${name} motion values invalid`);
  }
});

test('states have distinct colors', () => {
  const cores = STATE_NAMES.map((n) => STATES[n].core.join(','));
  assert.equal(new Set(cores).size, cores.length);
});

test('isValidState rejects unknown names', () => {
  assert.equal(isValidState('idle'), true);
  assert.equal(isValidState('angry'), false);
  assert.equal(isValidState('toString'), false);
});

test('blendState hits endpoints and clamps', () => {
  const a = STATES.idle, b = STATES.happy;
  assert.deepEqual(blendState(a, b, 0).core, a.core);
  assert.deepEqual(blendState(a, b, 1).core, b.core);
  assert.deepEqual(blendState(a, b, 5).core, b.core);
  assert.deepEqual(blendState(a, b, -2).core, a.core);
});

test('StateMachine transitions and notifies', () => {
  const m = new StateMachine();
  const seen = [];
  m.onChange((to, from) => seen.push(`${from}->${to}`));
  assert.equal(m.set('thinking'), true);
  assert.equal(m.set('thinking'), false);
  m.set('happy');
  assert.deepEqual(seen, ['idle->thinking', 'thinking->happy']);
  assert.throws(() => m.set('nope'));
});
