// Behavioral Core storage. Versioned JSON records in any Storage-like object (localStorage in the app,
// an in-memory map in tests). Every record carries a schema version so later phases can migrate safely.
export const SCHEMA = 1;

export class MemoryStorage {
  constructor() { this.m = new Map(); }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}

export function readRecord(store, key, fallback) {
  try {
    const raw = store.getItem(key);
    if (!raw) return fallback;
    const v = JSON.parse(raw);
    if (!v || v.schema !== SCHEMA) return fallback;
    return v.data;
  } catch { return fallback; }
}

export function writeRecord(store, key, data) {
  store.setItem(key, JSON.stringify({ schema: SCHEMA, savedAt: new Date().toISOString(), data }));
}
