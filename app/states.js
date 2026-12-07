// FAE state model. Pure data + logic so it can be tested without a browser.
export const STATES = {
  idle:     { label: 'Idle',     core: [120, 170, 255], glow: [70, 110, 235], speed: 0.35, pulse: 0.04, spread: 1.0 },
  thinking: { label: 'Thinking', core: [190, 150, 255], glow: [120, 80, 230], speed: 0.9,  pulse: 0.08, spread: 0.85 },
  working:  { label: 'Working',  core: [120, 235, 220], glow: [40, 170, 160], speed: 1.4,  pulse: 0.06, spread: 0.95 },
  happy:    { label: 'Happy',    core: [255, 210, 150], glow: [250, 150, 120], speed: 0.7, pulse: 0.12, spread: 1.15 },
  quiet:    { label: 'Quiet',    core: [140, 150, 175], glow: [60, 65, 90],   speed: 0.15, pulse: 0.02, spread: 0.75 },
  // Companion interface (approved by owner 2026-12-07): one orb, no buttons.
  asleep:    { label: 'Asleep',    core: [70, 90, 170],   glow: [30, 40, 110],  speed: 0.12, pulse: 0.03, spread: 0.7 },
  listening: { label: 'Listening', core: [110, 230, 255], glow: [40, 170, 255], speed: 0.55, pulse: 0.05, spread: 1.1 },
  speaking:  { label: 'Speaking',  core: [170, 140, 255], glow: [120, 90, 255], speed: 0.8,  pulse: 0.1,  spread: 1.05 },
};

export const STATE_NAMES = Object.keys(STATES);

export function isValidState(name) {
  return Object.prototype.hasOwnProperty.call(STATES, name);
}

// Linear blend between two state configs, t in [0,1]. Used for smooth transitions.
export function blendState(a, b, t) {
  const k = Math.min(1, Math.max(0, t));
  const mix = (x, y) => x + (y - x) * k;
  const mixArr = (x, y) => x.map((v, i) => Math.round(mix(v, y[i])));
  return {
    core: mixArr(a.core, b.core),
    glow: mixArr(a.glow, b.glow),
    speed: mix(a.speed, b.speed),
    pulse: mix(a.pulse, b.pulse),
    spread: mix(a.spread, b.spread),
  };
}

export class StateMachine {
  constructor(initial = 'idle') {
    if (!isValidState(initial)) throw new Error(`Unknown state: ${initial}`);
    this.current = initial;
    this.previous = initial;
    this.listeners = [];
  }
  set(name) {
    if (!isValidState(name)) throw new Error(`Unknown state: ${name}`);
    if (name === this.current) return false;
    this.previous = this.current;
    this.current = name;
    this.listeners.forEach((fn) => fn(name, this.previous));
    return true;
  }
  onChange(fn) { this.listeners.push(fn); }
}
