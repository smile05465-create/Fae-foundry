import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canListen, canSpeak, pickVoice, speakable, speak, listenOnce, listenErrorText } from '../app/voice.js';

test('detects listening support (standard and webkit) and its absence', () => {
  assert.equal(canListen({}), false);
  assert.equal(canListen({ webkitSpeechRecognition: function () {} }), true);
  assert.equal(canListen({ SpeechRecognition: function () {} }), true);
});

test('picks the most natural English voice', () => {
  const v = pickVoice([
    { name: 'Robot', lang: 'fr-FR' },
    { name: 'English basic', lang: 'en-GB' },
    { name: 'Google US English Natural', lang: 'en-US', localService: true },
  ]);
  assert.equal(v.name, 'Google US English Natural');
  assert.equal(pickVoice([]), null);
  assert.equal(pickVoice([{ name: 'Only', lang: 'de-DE' }]).name, 'Only');
});

test('strips emoji and markdown before speaking', () => {
  assert.equal(speakable('Hi **boss** 😊  # wow'), 'Hi boss wow');
});

test('speak uses the speech engine, cancels old speech, and is safe when unsupported', () => {
  let spoken = null, cancelled = 0;
  function U(t) { this.text = t; }
  const w = { SpeechSynthesisUtterance: U, speechSynthesis: {
    cancel: () => cancelled++, speak: (u) => { spoken = u; },
    getVoices: () => [{ name: 'Google US English', lang: 'en-US' }] } };
  assert.equal(speak('Hello 👋', { w }), true);
  assert.equal(spoken.text, 'Hello'); assert.equal(spoken.voice.name, 'Google US English'); assert.equal(cancelled, 1);
  let ended = false;
  assert.equal(speak('hi', { w: {}, onEnd: () => { ended = true; } }), false); assert.ok(ended);
  assert.equal(canSpeak({}), false);
});

function fakeRecognizer(behavior) {
  return { webkitSpeechRecognition: function () {
    this.start = () => setTimeout(() => behavior(this), 0);
  } };
}

test('listenOnce returns what was heard', async () => {
  const w = fakeRecognizer((r) => { r.onresult({ results: [[{ transcript: ' hey fae ' }]] }); r.onend(); });
  assert.equal(await listenOnce({ w }), 'hey fae');
});

test('listenOnce reports silence, mic denial, and unsupported browsers', async () => {
  await assert.rejects(listenOnce({ w: fakeRecognizer((r) => r.onend()) }), /no-speech/);
  await assert.rejects(listenOnce({ w: fakeRecognizer((r) => r.onerror({ error: 'not-allowed' })) }), /not-allowed/);
  await assert.rejects(listenOnce({ w: {} }), /unsupported/);
  assert.match(listenErrorText('not-allowed'), /microphone/);
  assert.match(listenErrorText('unsupported'), /type instead/);
});

test('owner cannot pick her mode: no state picker in the page', () => {
  const html = readFileSync(new URL('../app/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /id="states"/);
  assert.match(html, /id="talk"/);
  const main = readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /addEventListener\('click', \(\) => machine\.set/);
});

test('no secrets in voice.js', () => {
  const src = readFileSync(new URL('../app/voice.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /gsk_[A-Za-z0-9]{10,}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{20,}/);
});

test('unlockSpeech plays a silent sound inside the tap so later replies are allowed', async () => {
  const { unlockSpeech } = await import('../app/voice.js');
  let spoken = null;
  function U(t) { this.text = t; }
  const w = { SpeechSynthesisUtterance: U, speechSynthesis: { speak: (u) => { spoken = u; }, getVoices: () => [] } };
  assert.equal(unlockSpeech(w), true);
  assert.equal(spoken.volume, 0);
  assert.equal(unlockSpeech({}), false);
});

test('main.js unlocks speech in the tap before waiting on the network', () => {
  const main = readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  const tap = main.slice(main.indexOf("talk.addEventListener('click'"));
  assert.ok(tap.indexOf('unlockSpeech()') < tap.indexOf('await listenOnce'));
  assert.match(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'), /id="test-voice"/);
});
