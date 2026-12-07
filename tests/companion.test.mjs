import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Companion, browserRecognizer, MAX_SILENT_ROUNDS } from '../app/companion.js';

function rig({ reply = { ok: true, reply: 'Hey boss.' }, speakOk = true } = {}) {
  const states = [], spoken = [], starts = [];
  let unlocked = 0, cb = null;
  const recognizer = { start: (c) => { cb = c; starts.push(1); }, abort: () => {} };
  const fae = new Companion({
    setState: (s) => states.push(s),
    recognizer,
    speak: (t, o) => { spoken.push(t); if (speakOk) setTimeout(() => o.onEnd?.(), 0); return speakOk; },
    stopSpeaking: () => {}, unlock: () => { unlocked++; },
    think: async () => reply,
  });
  return { fae, states, spoken, starts, get cb() { return cb; }, get unlocked() { return unlocked; } };
}
const tick = () => new Promise((r) => setTimeout(r, 5));

test('starts asleep; a tap wakes her, unlocks sound, and starts listening', () => {
  const r = rig();
  assert.deepEqual(r.states, ['asleep']);
  r.fae.tap();
  assert.equal(r.unlocked, 1); assert.equal(r.starts.length, 1); assert.equal(r.states.at(-1), 'idle');
});

test('full loop: talk -> listening -> thinking -> speaking -> idle, then listens again', async () => {
  const r = rig();
  r.fae.tap();
  r.cb.onSpeechStart(); r.cb.onSpeechEnd(); r.cb.onResult('hi fae');
  await tick(); await tick();
  assert.deepEqual(r.states.slice(1), ['idle', 'listening', 'thinking', 'thinking', 'speaking', 'idle']);
  assert.deepEqual(r.spoken, ['Hey boss.']);
  assert.equal(r.starts.length, 2);
});

test('she speaks errors instead of showing text', async () => {
  const r = rig({ reply: { ok: false, error: "I can't reach the network right now." } });
  r.fae.tap(); r.cb.onResult('hello'); await tick();
  assert.match(r.spoken[0], /network/);
});

test('falls asleep after silent rounds; tap while awake also sleeps', () => {
  const r = rig();
  r.fae.tap();
  for (let i = 0; i < MAX_SILENT_ROUNDS; i++) r.cb.onSilence();
  assert.equal(r.states.at(-1), 'asleep'); assert.equal(r.fae.awake, false);
  r.fae.tap(); r.fae.tap();
  assert.equal(r.states.at(-1), 'asleep');
});

test('mic denied: she goes quiet and says why', () => {
  const r = rig();
  r.fae.tap(); r.cb.onError('not-allowed');
  assert.equal(r.states.at(-1), 'quiet'); assert.match(r.spoken[0], /microphone/);
});

test('browser recognizer maps speech events and silence', async () => {
  const events = [];
  const cb = { onSpeechStart: () => events.push('start'), onSpeechEnd: () => events.push('end'),
    onResult: (t) => events.push('result:' + t), onSilence: () => events.push('silence'), onError: (e) => events.push('err:' + e) };
  function R() { this.start = () => setTimeout(() => {
    this.onspeechstart(); this.onspeechend(); this.onresult({ results: [[{ transcript: ' yo ' }]] }); this.onend(); }, 0); }
  browserRecognizer(R).start(cb); await tick();
  function S() { this.start = () => setTimeout(() => { this.onerror({ error: 'no-speech' }); this.onend(); }, 0); }
  browserRecognizer(S).start(cb); await tick();
  browserRecognizer(null).start(cb);
  assert.deepEqual(events, ['start', 'end', 'result:yo', 'silence', 'err:unsupported']);
});

test('page is one orb: no chat log, no text box, no state picker; settings only by long press', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  for (const id of ['log', 'msg', 'say', 'states', 'talk']) assert.doesNotMatch(html, new RegExp(`id="${id}"`));
  assert.match(html, /id="orb"/); assert.match(html, /<dialog id="settings"/); assert.match(html, /id="forget"/);
});
