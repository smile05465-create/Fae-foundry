import { STATES, STATE_NAMES, StateMachine } from './states.js';
import { MistOrb } from './orb.js';
import { loadMemory, saveMemory, clearMemory, ask } from './chat.js';

const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
const rmBox = document.getElementById('rm');
const saved = localStorage.getItem('fae.reducedMotion');
const reduced = saved === null ? mq.matches : saved === 'true';
rmBox.checked = reduced;

const orb = new MistOrb(document.getElementById('orb'), { reducedMotion: reduced });
const machine = new StateMachine('idle');
const label = document.getElementById('state-label');
const nav = document.getElementById('states');

for (const name of STATE_NAMES) {
  const b = document.createElement('button');
  b.textContent = STATES[name].label;
  b.dataset.state = name;
  b.setAttribute('aria-pressed', String(name === 'idle'));
  b.addEventListener('click', () => machine.set(name));
  nav.appendChild(b);
}
machine.onChange((name) => {
  orb.setState(name);
  label.textContent = STATES[name].label;
  nav.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.state === name)));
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
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text || busy) return;
  busy = true; input.value = '';
  memory.push({ role: 'user', content: text });
  bubble('user', text);
  machine.set('thinking');
  const r = await ask(memory);
  if (r.ok) {
    memory.push({ role: 'assistant', content: r.reply });
    saveMemory(memory);
    bubble('assistant', r.reply);
    machine.set(STATES[r.state] ? r.state : 'happy');
  } else {
    memory.pop();
    bubble('error', r.error);
    machine.set('quiet');
  }
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => machine.set('idle'), 6000);
  busy = false;
});

document.getElementById('forget').addEventListener('click', () => {
  if (!confirm('Forget every chat with FAE on this device?')) return;
  clearMemory(); memory = []; log.innerHTML = '';
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
