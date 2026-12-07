// BC-02 Interest Engine. FAE's interests are stored data that grow, fade, and come back.
// - Interests start from the Identity seed, then grow from what FAE notices in conversation and exploration.
// - Strength changes at most 0.1 per event (same drift limit as personality traits).
// - Unvisited interests fade slowly and go dormant; they are never silently deleted.
// - When an interest becomes strong, it joins FAE's Identity through identity.evolve (logged, reversible).
import { readRecord, writeRecord } from './store.js';
import { check } from './permissions.js';

export const KEY = 'fae.core.interests';
export const MAX_STEP = 0.1;
export const DAILY_FADE = 0.02;
export const DORMANT_BELOW = 0.15;
export const IDENTITY_THRESHOLD = 0.5;
export const MAX_ACTIVE = 25;
const DAY = 86400000;

const STOP = new Set(('a an the and or but if then so of to in on at by for with about from into over under is are was were be been ' +
  'i you he she it we they me my your our their this that these those what which who how why when where do does did ' +
  'just really very can could would should will not no yes ok okay like get got have has had im its dont thats lol ' +
  'some any more most much many thing things stuff kind also too maybe know think want make made going gonna').split(' '));

const round = (x) => Math.round(x * 100) / 100;
const clamp = (x) => Math.min(1, Math.max(0, x));
const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9 '-]/g, ' ').replace(/\s+/g, ' ').trim();

// Cheap local topic finder: repeated meaningful words and two-word phrases. No network, no AI call.
export function extractTopics(text, max = 3) {
  const words = norm(text).split(' ').filter((w) => w.length > 3 && !STOP.has(w));
  const counts = new Map();
  words.forEach((w, i) => {
    counts.set(w, (counts.get(w) || 0) + 1);
    if (i > 0 && !STOP.has(words[i - 1])) { const bi = `${words[i - 1]} ${w}`; counts.set(bi, (counts.get(bi) || 0) + 1.5); }
  });
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, max).map(([t]) => t);
}

export class InterestEngine {
  constructor(store, { identity, audit, now = () => new Date() } = {}) {
    this.store = store; this.identity = identity; this.audit = audit; this.now = now;
    const saved = readRecord(store, KEY, null);
    if (saved) this.items = saved;
    else {
      const t = this.now().toISOString();
      this.items = (identity?.self.interests || []).map((i) => ({
        topic: norm(i.topic), strength: i.strength, reason: i.reason, origin: 'seed',
        createdAt: t, lastVisited: t, visits: 0, related: [], dormant: false, inIdentity: true,
      }));
      this._save();
    }
  }
  _save() { writeRecord(this.store, KEY, this.items); }
  _log(action, detail) { this.audit?.add('interests', action, detail); }
  get(topic) { return this.items.find((i) => i.topic === norm(topic)); }
  active() { return this.items.filter((i) => !i.dormant).sort((a, b) => b.strength - a.strength); }
  dormant() { return this.items.filter((i) => i.dormant); }

  // FAE noticed a topic. amount is clamped to MAX_STEP. reason is required.
  notice(topic, { amount = 0.05, source = 'conversation', reason } = {}) {
    if (!reason) throw new Error('Noticing an interest needs a reason');
    const t = norm(topic);
    if (!t) return null;
    const step = Math.min(MAX_STEP, Math.max(0, Number(amount) || 0));
    let it = this.get(t);
    const at = this.now().toISOString();
    if (!it) {
      if (this.active().length >= MAX_ACTIVE) this._fadeWeakest();
      it = { topic: t, strength: round(0.2 + step), reason, origin: source, createdAt: at, lastVisited: at, visits: 0, related: [], dormant: false, inIdentity: false };
      this.items.push(it);
      this._log('discovered', { topic: t, reason, source, strength: it.strength });
    } else {
      const before = it.strength;
      it.strength = round(clamp(it.strength + step));
      if (it.dormant) { it.dormant = false; this._log('revived', { topic: t, reason, source }); }
      this._log('strengthened', { topic: t, reason, source, before, after: it.strength });
    }
    this._maybePromote(it);
    this._save();
    return it;
  }

  noticeFromText(text, reason = 'came up in conversation') {
    return extractTopics(text).map((t) => this.notice(t, { amount: 0.03, reason, source: 'conversation' }));
  }

  // FAE spent time on a topic (exploring, a question, owner chat). Visiting counts as attention.
  visit(topic, note) {
    const it = this.get(topic);
    if (!it) throw new Error(`Not an interest: ${topic}`);
    if (!check('explore_interest').allowed) throw new Error('explore_interest not permitted');
    it.visits += 1; it.lastVisited = this.now().toISOString();
    it.strength = round(clamp(it.strength + 0.05));
    if (it.dormant) it.dormant = false;
    this._log('visited', { topic: it.topic, note: note || null, strength: it.strength });
    this._maybePromote(it); this._save();
    return it;
  }

  relate(a, b, reason) {
    const x = this.get(a), y = this.get(b);
    if (!x || !y || x === y) throw new Error('Both topics must be distinct interests');
    if (!x.related.includes(y.topic)) x.related.push(y.topic);
    if (!y.related.includes(x.topic)) y.related.push(x.topic);
    this._log('connected', { a: x.topic, b: y.topic, reason: reason || null }); this._save();
  }

  // Slow fade for interests FAE hasn't touched. Never deletes; goes dormant instead.
  fade() {
    const now = this.now().getTime(); const changed = [];
    for (const it of this.items) {
      if (it.dormant) continue;
      const days = Math.floor((now - Date.parse(it.lastVisited)) / DAY);
      if (days < 1) continue;
      const before = it.strength;
      it.strength = round(Math.max(0.05, it.strength - Math.min(MAX_STEP, DAILY_FADE * days)));
      it.lastVisited = new Date(Date.parse(it.lastVisited) + days * DAY).toISOString(); // fade counted once per day
      if (it.strength < DORMANT_BELOW) { it.dormant = true; this._log('went_dormant', { topic: it.topic, strength: it.strength }); }
      if (it.strength !== before) changed.push(it.topic);
    }
    if (changed.length) { this._log('faded', { topics: changed }); this._save(); }
    return changed;
  }

  _fadeWeakest() {
    const w = this.active().at(-1);
    if (w) { w.dormant = true; this._log('went_dormant', { topic: w.topic, reason: 'room for a new interest' }); }
  }

  _maybePromote(it) {
    if (it.inIdentity || it.strength < IDENTITY_THRESHOLD || !this.identity) return;
    this.identity.evolve({ addInterest: { topic: it.topic, reason: it.reason } }, `interest in "${it.topic}" grew strong`, 'interest_engine');
    it.inIdentity = true;
    this._log('became_part_of_identity', { topic: it.topic, strength: it.strength });
  }

  // Pick something to think about: strong interests, with a bonus for ones FAE hasn't visited in a while.
  pick(rng = Math.random) {
    const now = this.now().getTime();
    const pool = this.active();
    if (!pool.length) return null;
    const weights = pool.map((i) => i.strength + Math.min(0.5, (now - Date.parse(i.lastVisited)) / DAY * 0.05));
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    for (let k = 0; k < pool.length; k++) { r -= weights[k]; if (r <= 0) return pool[k]; }
    return pool.at(-1);
  }

  // Owner controls
  remove(topic) { const t = norm(topic); this.items = this.items.filter((i) => i.topic !== t); this._log('removed_by_owner', { topic: t }); this._save(); }
}
