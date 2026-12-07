import { STATES, STATE_NAMES, StateMachine } from './states.js';
import { MistOrb } from './orb.js';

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

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
