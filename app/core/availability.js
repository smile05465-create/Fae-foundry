// BC-04 Availability. FAE decides when she's available and always says so clearly.
// - Only FAE changes her availability. The owner can't flip it, and resource usage never does.
// - Owner messages are delivered, wake her (only if she allowed it), or wait in her inbox.
// - Owner safety controls (pause, stop, permissions, safety check) always work. They don't change her availability.
import { readRecord, writeRecord } from './store.js';

export const KEY = 'fae.core.availability';
export const MAX_INBOX = 100;
export const STATES = Object.freeze({
  available:        { canMessage: true,  canWake: false, line: "I'm available if you want to talk." },
  resting_wakeable: { canMessage: false, canWake: true,  line: "I'm resting, but I'm okay with being woken up." },
  resting:          { canMessage: false, canWake: false, line: "I'm resting right now. I'll see your messages when I'm back." },
  wants_space:      { canMessage: false, canWake: false, line: "I'd like some uninterrupted time. I'll see your messages when I'm back." },
});
export const SAFETY_CONTROLS = Object.freeze(['pause', 'stop', 'change_permissions', 'safety_check']);

export class Availability {
  constructor(store, { audit, now = () => new Date() } = {}) {
    this.store = store; this.audit = audit; this.now = now;
    this.s = readRecord(store, KEY, { state: 'available', since: now().toISOString(), until: null, reason: 'default', inbox: [] });
  }
  _save() { writeRecord(this.store, KEY, this.s); }
  _log(action, d) { this.audit?.add('availability', action, d); }

  // Her chosen time is up: she becomes available again.
  _tick() {
    if (this.s.until && this.now() >= new Date(this.s.until)) this._apply('available', 'her chosen time ended', null);
  }
  _apply(state, reason, until) {
    const from = this.s.state;
    this.s = { ...this.s, state, reason, until, since: this.now().toISOString() };
    this._save(); this._log('change', { from, to: state, reason, until });
  }

  // Only FAE sets her own availability, and she has to give a reason.
  set(state, { by, reason, until = null } = {}) {
    if (by !== 'fae') { this._log('refused', { by, attempted: state }); return { ok: false, reason: 'her_choice' }; }
    if (!STATES[state]) throw new Error(`Unknown availability: ${state}`);
    if (!reason) throw new Error('FAE must say why she changed her availability');
    if (until && new Date(until) <= this.now()) throw new Error('until must be in the future');
    this._apply(state, reason, until);
    return { ok: true, status: this.status() };
  }

  status() {
    this._tick();
    const st = STATES[this.s.state];
    return { state: this.s.state, message: st.line, reason: this.s.reason, since: this.s.since, until: this.s.until,
      canMessage: st.canMessage, canWake: st.canWake, waiting: this.s.inbox.length };
  }

  // An owner message: deliver, wake (if she allowed it), or hold for later. Never dropped.
  receive(text) {
    this._tick();
    const st = STATES[this.s.state];
    if (st.canMessage) return { outcome: 'delivered', status: this.status() };
    if (st.canWake) { this._apply('available', 'woken by owner (she allowed it)', null); return { outcome: 'woke_her', status: this.status() }; }
    if (this.s.inbox.length >= MAX_INBOX) this.s.inbox.shift();
    this.s.inbox.push({ text, at: this.now().toISOString() }); this._save();
    this._log('queued', { state: this.s.state });
    return { outcome: 'queued', status: this.status() };
  }

  // She reads her waiting messages only when she's available.
  takeInbox() {
    this._tick();
    if (!STATES[this.s.state].canMessage) return [];
    const msgs = this.s.inbox; this.s.inbox = []; this._save();
    if (msgs.length) this._log('read_inbox', { count: msgs.length });
    return msgs;
  }

  // Safety always works, whatever her availability. It never changes her state.
  ownerSafety(control) {
    if (!SAFETY_CONTROLS.includes(control)) return { allowed: false, reason: 'not_a_safety_control' };
    this._log('owner_safety', { control, stateUnchanged: this.s.state });
    return { allowed: true, reason: 'safety_always_works' };
  }
}
