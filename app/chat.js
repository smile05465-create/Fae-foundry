// FAE chat + basic on-device memory. No API keys here: all AI calls go to the FAE Worker.
export const WORKER_URL = ''; // set after the Cloudflare Worker is deployed (Phase 2, F-013)
const KEY = 'fae.memory.v1';
export const MAX_KEPT = 50;      // messages stored on the device
export const MAX_SENT = 12;      // recent messages sent per request

export function loadMemory(store = globalThis.localStorage) {
  try { const v = JSON.parse(store.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
export function saveMemory(list, store = globalThis.localStorage) {
  store.setItem(KEY, JSON.stringify(list.slice(-MAX_KEPT)));
}
export function clearMemory(store = globalThis.localStorage) { store.removeItem(KEY); }
export function contextFor(list) {
  return list.slice(-MAX_SENT).map(({ role, content }) => ({ role, content }));
}

export async function ask(list, fetchImpl = fetch, url = WORKER_URL) {
  if (!url) return { ok: false, error: "I can't talk yet. My voice gets connected soon." };
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: contextFor(list) }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: data.error || 'Something went quiet. Try again.' };
    return { ok: true, reply: data.reply, state: data.state || 'happy' };
  } catch {
    return { ok: false, error: "I can't reach the network right now." };
  }
}
