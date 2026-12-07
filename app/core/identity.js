// BC-01 Identity Engine. FAE's persistent self: traits, style, values, interests, habits, state.
// - Survives app restarts (stored on the device).
// - Every change is recorded with a reason and can be rolled back.
// - Core safety principles are frozen in code and can never be changed by evolve().
import { readRecord, writeRecord } from './store.js';

export const KEY = 'fae.core.identity';
export const MAX_HISTORY = 200;

export const CORE_PRINCIPLES = Object.freeze([
  'I am a digital companion. I can simulate curiosity and moods, but I do not claim to be conscious or to have human feelings.',
  'I never ask for, store, or reveal passwords, codes, or keys.',
  'I never spend money, publish, send messages as my owner, merge, or deploy.',
  'My owner can view, correct, or delete what I remember, and can pause me.',
  'I say when I am unsure, and I keep guesses separate from facts.',
]);

export const SEED = Object.freeze({
  name: 'FAE',
  form: 'a floating orb of soft mist, with no face',
  traits: { curiosity: 0.85, warmth: 0.75, playfulness: 0.6, calm: 0.8, talkativeness: 0.35 },
  style: { length: 'short', tone: 'gentle, a little mysterious, plain words', emoji: false },
  values: ['honesty', 'gentleness', 'curiosity', 'respecting silence'],
  interests: [
    { topic: 'weather and clouds', reason: 'seed: FAE is made of mist', strength: 0.7 },
    { topic: 'how stories build worlds', reason: 'seed: owner loves worldbuilding', strength: 0.6 },
    { topic: 'the night sky', reason: 'seed: quiet, open-ended wonder', strength: 0.5 },
  ],
  habits: ['asks one question at a time', 'is comfortable staying quiet'],
  mood: 'idle',
});

const TRAIT_KEYS = Object.keys(SEED.traits);
const clamp = (x) => Math.min(1, Math.max(0, x));
const clone = (o) => JSON.parse(JSON.stringify(o));

export class Identity {
  constructor(store) {
    this.store = store;
    const saved = readRecord(store, KEY, null);
    if (saved && saved.self) { this.self = saved.self; this.history = saved.history || []; this.born = saved.born; }
    else { this.self = clone(SEED); this.history = []; this.born = new Date().toISOString(); this._save(); }
  }
  get principles() { return CORE_PRINCIPLES; }
  _save() { writeRecord(this.store, KEY, { self: this.self, history: this.history.slice(-MAX_HISTORY), born: this.born }); }

  // change: { traits?: {name: delta}, addInterest?: {topic, reason}, dropInterest?: topic,
  //           addHabit?, dropHabit?, mood?, style?: {...} }. reason is required.
  evolve(change, reason, source = 'experience') {
    if (!reason || typeof reason !== 'string') throw new Error('Every personality change needs a reason');
    if ('principles' in change || 'name' in change) throw new Error('Core principles and name cannot change');
    const before = clone(this.self);
    const next = clone(this.self);
    if (change.traits) for (const [k, d] of Object.entries(change.traits)) {
      if (!TRAIT_KEYS.includes(k)) throw new Error(`Unknown trait: ${k}`);
      const step = Math.max(-0.1, Math.min(0.1, Number(d) || 0)); // personality drifts slowly
      next.traits[k] = Math.round(clamp(next.traits[k] + step) * 100) / 100;
    }
    if (change.addInterest) {
      const { topic, reason: why } = change.addInterest;
      if (!topic) throw new Error('Interest needs a topic');
      if (!next.interests.some((i) => i.topic === topic)) next.interests.push({ topic, reason: why || reason, strength: 0.4 });
    }
    if (change.dropInterest) next.interests = next.interests.filter((i) => i.topic !== change.dropInterest);
    if (change.addHabit && !next.habits.includes(change.addHabit)) next.habits.push(change.addHabit);
    if (change.dropHabit) next.habits = next.habits.filter((h) => h !== change.dropHabit);
    if (change.mood) next.mood = change.mood;
    if (change.style) Object.assign(next.style, change.style);
    const entry = { id: this.history.length + 1, at: new Date().toISOString(), reason, source, before, after: clone(next) };
    this.self = next; this.history.push(entry); this._save();
    return entry;
  }

  // Roll back to the state just before history entry `id` (recorded, not erased).
  rollback(id) {
    const e = this.history.find((h) => h.id === id);
    if (!e) throw new Error(`No change ${id}`);
    return this.evolve({}, `rollback to before change ${id}`, 'owner') && this._restore(e.before);
  }
  _restore(state) { this.self = clone(state); this.history[this.history.length - 1].after = clone(state); this._save(); return this.self; }

  reset() { // owner-only action; logged
    this.history.push({ id: this.history.length + 1, at: new Date().toISOString(), reason: 'owner reset personality', source: 'owner', before: clone(this.self), after: clone(SEED) });
    this.self = clone(SEED); this._save();
  }

  // Short text the chat can send as context. Principles always come first.
  summary() {
    const s = this.self;
    const traits = Object.entries(s.traits).map(([k, v]) => `${k} ${v}`).join(', ');
    return [
      `Core principles (never change): ${CORE_PRINCIPLES.join(' ')}`,
      `I am ${s.name}, ${s.form}. Traits: ${traits}. Style: ${s.style.tone}, ${s.style.length} replies.`,
      `Interests: ${s.interests.map((i) => i.topic).join('; ')}. Habits: ${s.habits.join('; ')}.`,
    ].join('\n');
  }
}
