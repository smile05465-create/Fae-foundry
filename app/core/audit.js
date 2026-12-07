// Append-only audit log for the Behavioral Core. Every engine writes what it did and why,
// so the Inner World dashboard only ever shows things that really happened.
import { readRecord, writeRecord } from './store.js';

export const KEY = 'fae.core.audit';
export const MAX_ENTRIES = 500;

export class AuditLog {
  constructor(store, now = () => new Date()) {
    this.store = store; this.now = now;
    this.entries = readRecord(store, KEY, []);
    this.seq = this.entries.length ? this.entries.at(-1).seq : 0;
  }
  add(engine, action, detail = {}) {
    const e = { seq: ++this.seq, at: this.now().toISOString(), engine, action, ...detail };
    this.entries.push(e);
    if (this.entries.length > MAX_ENTRIES) this.entries = this.entries.slice(-MAX_ENTRIES);
    writeRecord(this.store, KEY, this.entries);
    return e;
  }
  list(engine) { return engine ? this.entries.filter((e) => e.engine === engine) : [...this.entries]; }
}
