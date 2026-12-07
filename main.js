import { STATES, StateMachine } from './states.js';
import { MistOrb } from './orb.js';
import { loadMemory, saveMemory, clearMemory, ask } from './chat.js';
import { canListen, canSpeak, speak, stopSpeaking, unlockSpeech, warmVoices, listenOnce, listenErrorText } from './voice.js';

const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const rmBox = document.getElementById('rm');
const saved = localStorage.getItem('fae.reducedMotion');
const reduced = saved === null ? mq.matches : saved === 'true';
rmBox.checked = reduced;

const orb = new MistOrb(document.getElementById('orb'), { reducedMotion: reduced });
const machine = new StateMachine('idle');
const label = document.getElementById('state-label');
// FAE chooses her own state. The owner never picks it.
machine.onChange((name) => {
  orb.setState(name);
  label.textContent = STATES[name].label;
});
rmBox.addEventListener('change', () => {
  orb.setReducedMotion(rmBox.checked);
  localStorage.setItem('fae.reducedMotion', String(rmBox.checked));
});

// Chat
const log = document.getElementById('log');
const form = document.getElementById('say');
const input = document.getElementById('msg');
let memory = loadMemory();

function bubble(role, text) {
  const li = document.createElement('li');
  li.className = role;
  li.textContent = text; // textContent: never render AI output as HTML
  log.appendChild(li);
  log.scrollTop = log.scrollHeight;
}
memory.forEach((m) => bubble(m.role, m.content));

let busy = false;
let idleTimer;
const muteBox = document.getElementById('mute');
muteBox.checked = localStorage.getItem('fae.mute') === 'true';
muteBox.addEventListener('change', () => { localStorage.setItem('fae.mute', String(muteBox.checked)); if (muteBox.checked) stopSpeaking(); });

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || busy) return;
  input.value = '';
  if (!muteBox.checked) unlockSpeech();
  send(text);
});

async function send(text) {
  busy = true;
  memory.push({ role: 'user', content: text });
  bubble('user', text);
  machine.set('thinking');
  const r = await ask(memory);
  if (r.ok) {
    memory.push({ role: 'assistant', content: r.reply });
    saveMemory(memory);
    bubble('assistant', r.reply);
    machine.set(STATES[r.state] ? r.state : 'happy');
    if (!muteBox.checked) {
      const ok = speak(r.reply);
      if (!ok) document.getElementById('voice-note').textContent = "This browser won't let me speak. Try Settings, then Test her voice.";
    }
  } else {
    memory.pop();
    bubble('error', r.error);
    machine.set('quiet');
  }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => machine.set('idle'), 6000);
  busy = false;
}

// Voice: tap, talk, she answers out loud.
const talk = document.getElementById('talk');
const note = document.getElementById('voice-note');
const typeBox = document.getElementById('type-box');
warmVoices();
document.getElementById('test-voice').addEventListener('click', () => {
  if (!canSpeak()) { note.textContent = "This browser can't speak out loud. Chrome can, if you have it."; return; }
  note.textContent = 'Playing a test. Check your volume if you hear nothing.';
  speak("Hi boss, it's me. Can you hear me?", { onEnd: () => { note.textContent = ''; } });
});
if (!canListen()) { note.textContent = listenErrorText('unsupported'); typeBox.open = true; }
talk.addEventListener('click', async () => {
  if (busy) return;
  stopSpeaking();
  if (!muteBox.checked) unlockSpeech();
  note.textContent = '';
  talk.textContent = 'Listening…'; talk.disabled = true;
  machine.set('thinking');
  try {
    const heard = await listenOnce();
    talk.textContent = 'Tap to talk'; talk.disabled = false;
    await send(heard);
  } catch (err) {
    talk.textContent = 'Tap to talk'; talk.disabled = false;
    note.textContent = listenErrorText(err.message);
    if (err.message === 'unsupported') typeBox.open = true;
    machine.set('idle');
  }
});

document.getElementById('forget').addEventListener('click', () => {
  if (!confirm('Forget every chat with FAE on this device?')) return;
  clearMemory(); memory = []; log.innerHTML = '';
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
