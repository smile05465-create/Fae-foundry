// FAE Companion interface: one orb. Tap to wake, then just talk.
import { STATES, StateMachine } from './states.js';
import { MistOrb } from './orb.js';
import { loadMemory, saveMemory, clearMemory, ask } from './chat.js';
import { recognitionClass, canSpeak, speak, stopSpeaking, unlockSpeech, warmVoices } from './voice.js';
import { Companion, browserRecognizer } from './companion.js';

const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const rmBox = document.getElementById('rm');
const saved = localStorage.getItem('fae.reducedMotion');
rmBox.checked = saved === null ? mq.matches : saved === 'true';

const canvas = document.getElementById('orb');
const hint = document.getElementById('hint');
const orb = new MistOrb(canvas, { reducedMotion: rmBox.checked });
const machine = new StateMachine('asleep');
machine.onChange((name) => {
  orb.setState(name);
  hint.textContent = name === 'asleep' ? 'tap to wake' : '';
  canvas.setAttribute('aria-label', `FAE, ${STATES[name].label}. Tap to wake her or let her sleep. Hold for settings.`);
});
rmBox.addEventListener('change', () => {
  orb.setReducedMotion(rmBox.checked);
  localStorage.setItem('fae.reducedMotion', String(rmBox.checked));
});

let memory = loadMemory();
async function think(text) {
  memory.push({ role: 'user', content: text });
  const r = await ask(memory);
  if (r.ok) { memory.push({ role: 'assistant', content: r.reply }); saveMemory(memory); }
  else memory.pop();
  return r;
}

warmVoices();
const fae = new Companion({
  setState: (s) => machine.set(s),
  recognizer: browserRecognizer(recognitionClass()),
  speak: (text, opts) => speak(text, opts),
  stopSpeaking: () => stopSpeaking(),
  unlock: () => unlockSpeech(),
  think,
  onKick: () => orb.kick(1),
});

// Tap = wake/sleep. Long press (0.6 s) = settings, so safety controls are always reachable.
const settings = document.getElementById('settings');
let pressTimer = null, longPressed = false;
canvas.addEventListener('pointerdown', () => {
  longPressed = false;
  pressTimer = setTimeout(() => { longPressed = true; fae.sleep(); settings.showModal(); }, 600);
});
const cancelPress = () => clearTimeout(pressTimer);
canvas.addEventListener('pointerup', () => { cancelPress(); if (!longPressed) fae.tap(); });
canvas.addEventListener('pointerleave', cancelPress);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fae.tap(); } });

document.getElementById('close-settings').addEventListener('click', () => settings.close());
document.getElementById('test-voice').addEventListener('click', () => {
  if (!canSpeak()) { alert("This browser can't speak out loud."); return; }
  speak("Hi boss, it's me. Can you hear me?", { onWord: () => orb.kick(1) });
});
document.getElementById('forget').addEventListener('click', () => {
  if (!confirm('Forget every talk with FAE on this device?')) return;
  clearMemory(); memory = [];
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
