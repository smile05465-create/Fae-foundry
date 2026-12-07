// BC-03 Curiosity Engine. FAE makes her own questions from her interests, keeps them, and works through them.
// - Questions come from local templates over real interests (no AI call needed to wonder).
// - Every question records why it exists. Duplicates are skipped. Open questions are capped.
// - Answers are tagged fact / guess / opinion so guesses never become facts.
import { readRecord, writeRecord } from './store.js';
import { check } from './permissions.js';

export const KEY = 'fae.core.curiosity';
export const MAX_OPEN = 20;
export const CONFIDENCE = Object.freeze(['fact', 'guess', 'opinion']);

const TEMPLATES = {
  explore: [
    (a) => `What is the strangest true thing about ${a}?`,
    (a) => `How did ${a} start in the first place?`,
    (a) => `What would ${a} look like from far away?`,
    (a) => `What do people usually get wrong about ${a}?`,
  ],
  connect: [
    (a, b) => `What do ${a} and ${b} have in common?`,
    (a, b) => `Could ${a} help me understand ${b}?`,
    (a, b) => `If ${a} and ${b} were in the same story, what would happen?`,
  ],
  revisit: [
    (a) => `I haven't thought about ${a} in a while. What changed in how I see it?`,
  ],
  idea: [
    (a) => `What small thing could I make about ${a}?`,
  ],
};

export class CuriosityEngine {
  constructor(store, { interests, audit, now = () => new Date() } = {}) {
    this.store = store; this.interests = interests; this.audit = audit; this.now = now;
    this.qs = readRecord(store, KEY, []);
    this.seq = this.qs.reduce((m, q) => Math.max(m, q.id), 0);
  }
  _save() { writeRecord(this.store, KEY, this.qs); }
  _log(action, d) { this.audit?.add('curiosity', action, d); }
  open() { return this.qs.filter((q) => q.status === 'open'); }
  all() { return [...this.qs]; }

  _add(kind, topics, text, reason) {
    const key = text.toLowerCase();
    if (this.qs.some((q) => q.text.toLowerCase() === key)) return null;
    if (this.open().length >= MAX_OPEN) {
      const oldest = this.open()[0]; oldest.status = 'set_aside';
      this._log('set_aside', { id: oldest.id, reason: 'too many open questions' });
    }
    const q = { id: ++this.seq, kind, topics, text, reason, status: 'open', createdAt: this.now().toISOString(), answer: null };
    this.qs.push(q); this._log('wondered', { id: q.id, kind, topics, text, reason }); this._save();
    return q;
  }

  // FAE wonders about something by herself. Returns the new question, or null if she had nothing new.
  wonder(rng = Math.random) {
    if (!check('think').allowed) return null;
    const act = this.interests.active();
    if (!act.length) return null;
    const a = this.interests.pick(rng);
    const roll = rng();
    const pickT = (list) => list[Math.floor(rng() * list.length) % list.length];
    if (roll < 0.35 && act.length > 1) {
      const others = act.filter((i) => i.topic !== a.topic);
      const b = others[Math.floor(rng() * others.length) % others.length];
      return this._add('connect', [a.topic, b.topic], pickT(TEMPLATES.connect)(a.topic, b.topic), `connecting two interests: ${a.topic} + ${b.topic}`);
    }
    const daysAway = (this.now() - Date.parse(a.lastVisited)) / 86400000;
    if (daysAway >= 7) return this._add('revisit', [a.topic], TEMPLATES.revisit[0](a.topic), `${a.topic} hasn't come up in ${Math.floor(daysAway)} days`);
    if (roll > 0.85) return this._add('idea', [a.topic], TEMPLATES.idea[0](a.topic), `creative idea from ${a.topic}`);
    return this._add('explore', [a.topic], pickT(TEMPLATES.explore)(a.topic), `curious about ${a.topic} (strength ${a.strength})`);
  }

  // A question that came from the owner or a chat moment.
  ask(text, topics = [], reason = 'came up in conversation') { return this._add('owner', topics, text, reason); }

  // Pick the next question to work on: oldest open one on her strongest topic.
  next() {
    if (!check('investigate_question').allowed) return null;
    const open = this.open(); if (!open.length) return null;
    const score = (q) => Math.max(0, ...q.topics.map((t) => this.interests.get(t)?.strength || 0));
    return open.sort((x, y) => score(y) - score(x) || x.id - y.id)[0];
  }

  resolve(id, summary, confidence) {
    if (!CONFIDENCE.includes(confidence)) throw new Error('confidence must be fact, guess, or opinion');
    const q = this.qs.find((x) => x.id === id);
    if (!q || q.status !== 'open') throw new Error(`No open question ${id}`);
    q.status = 'explored'; q.answer = { summary, confidence, at: this.now().toISOString() };
    for (const t of q.topics) if (this.interests.get(t)) this.interests.visit(t, `explored question ${id}`);
    if (q.kind === 'connect' && q.topics.length === 2) this.interests.relate(q.topics[0], q.topics[1], `question ${id}`);
    this._log('explored', { id, confidence }); this._save();
    return q;
  }

  drop(id, reason) {
    const q = this.qs.find((x) => x.id === id); if (!q) throw new Error(`No question ${id}`);
    q.status = 'dropped'; this._log('dropped', { id, reason: reason || null }); this._save(); return q;
  }
}
