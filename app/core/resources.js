// Resource Manager. FAE's own budgets, usage ledger, priorities, forecasting, pausing, and cache.
// Hard rules (code, not prompt):
//  - Paid resources are never used. A provider marked paid, or a task with any money cost, is refused
//    through the permission guard (spend_money is FORBIDDEN, so no grant can unlock it).
//  - FAE never assumes capacity: network tasks she chooses herself need a recent real usage reading
//    (from the provider) or they wait. Owner chat is never blocked here; the Worker enforces its own caps.
//  - Groq is shared with chat. FAE's self-chosen work gets only her slice, and a reserve is always left for chat.
import { readRecord, writeRecord } from './store.js';
import { check } from './permissions.js';

export const KEY = 'fae.core.resources';

// Limits are the free-plan numbers as documented on 2026-12-07; every one is configurable.
export const DEFAULT_PROVIDERS = Object.freeze({
  local:      { label: 'On-device processing', pool: 'fae', paid: false, unit: 'ops', daily: Infinity, monthly: Infinity, shared: false, network: false },
  groq:       { label: 'Groq (free plan, dedicated FAE key, parent-owned)', pool: 'fae', paid: false, unit: 'requests', daily: 1000, monthly: 30000,
                shared: true, faeShare: 0.25, chatReserve: 0.5, resetUtcHour: 0, network: true },
  cloudflare: { label: 'Cloudflare Workers (free plan, parent-owned)', pool: 'fae', paid: false, unit: 'requests', daily: 100000, monthly: 3000000,
                shared: true, faeShare: 0.1, chatReserve: 0.5, resetUtcHour: 0, network: true },
});

// Resource independence: every provider belongs to a pool. 'fae' = legitimately set up for FAE.
// 'owner_reserved' = the owner's personal accounts/keys/subscriptions: FAE never uses them, with no fallback,
// unless the owner explicitly makes an architecture change (code edit), never at runtime.
export const POOLS = Object.freeze(['fae', 'owner_reserved']);

// Lower number = more important.
export const PRIORITY = Object.freeze({ essential: 0, owner_requested: 1, self_chosen: 2, background: 3 });
export const FRESH_MS = 60 * 60 * 1000; // a real usage reading counts as current for 1 hour

const dayKey = (d) => d.toISOString().slice(0, 10);
const monthKey = (d) => d.toISOString().slice(0, 7);

export class ResourceManager {
  constructor(store, { audit, now = () => new Date(), providers = DEFAULT_PROVIDERS } = {}) {
    this.store = store; this.audit = audit; this.now = now;
    this.providers = JSON.parse(JSON.stringify(providers, (k, v) => (v === Infinity ? 'Infinity' : v)),
      (k, v) => (v === 'Infinity' ? Infinity : v));
    const s = readRecord(store, KEY, null);
    this.state = s || { ledger: [], observed: {}, paused: [], cache: {}, cacheSaved: 0, pausedAll: false };
  }
  _save() {
    if (this.state.ledger.length > 2000) this.state.ledger = this.state.ledger.slice(-2000);
    writeRecord(this.store, KEY, this.state);
  }
  _log(action, d) { this.audit?.add('resources', action, d); }

  // ---------- accounting ----------
  // Record real usage after something ran. by: provider, model, task, project, priority.
  record({ provider, amount = 1, model = null, task = 'unknown', project = 'fae', priority = 'self_chosen', tokens = 0 }) {
    const p = this._provider(provider);
    if (p.paid) throw new Error(`Refusing to record paid usage on ${provider}`);
    if (p.pool !== 'fae') throw new Error(`Refusing to record usage on owner-reserved ${provider}`);
    const at = this.now().toISOString();
    this.state.ledger.push({ at, provider, amount, model, task, project, priority, tokens });
    this._save();
    return this.usage(provider);
  }

  // Real usage reported by the provider itself (for example Groq rate-limit headers).
  observe(provider, { used, limit, resetAt, source }) {
    this._provider(provider);
    if (!Number.isFinite(used) || !Number.isFinite(limit)) throw new Error('observe needs numeric used and limit');
    this.state.observed[provider] = { used, limit, resetAt: resetAt || null, source: source || 'unknown', at: this.now().toISOString() };
    this._log('observed', { provider, used, limit, source });
    this._save();
  }

  _provider(name) {
    const p = this.providers[name];
    if (!p) throw new Error(`Unknown provider: ${name}`);
    if (!POOLS.includes(p.pool)) throw new Error(`Provider ${name} has no valid pool`);
    return p;
  }

  usage(provider) {
    const p = this._provider(provider);
    const n = this.now(); const d = dayKey(n); const m = monthKey(n);
    let today = 0, month = 0, faeToday = 0, faeMonth = 0, tokensToday = 0;
    for (const e of this.state.ledger) {
      if (e.provider !== provider) continue;
      const self = PRIORITY[e.priority] >= PRIORITY.self_chosen;
      if (e.at.slice(0, 10) === d) { today += e.amount; tokensToday += e.tokens || 0; if (self) faeToday += e.amount; }
      if (e.at.slice(0, 7) === m) { month += e.amount; if (self) faeMonth += e.amount; }
    }
    const obs = this.state.observed[provider];
    const fresh = !!obs && (n - Date.parse(obs.at)) <= FRESH_MS && obs.at.slice(0, 10) === d;
    // Never trust the lower number: use whichever says more has been used.
    const usedToday = fresh ? Math.max(today, obs.used) : today;
    const limit = fresh ? Math.min(p.daily, obs.limit) : p.daily;
    return { provider, usedToday, limit, month, faeToday, faeMonth, tokensToday, verified: fresh || !p.network,
      observedAt: obs?.at || null, resetAt: this.resetAt(provider) };
  }

  resetAt(provider) {
    const p = this._provider(provider);
    if (!Number.isFinite(p.daily)) return null;
    const n = this.now();
    const r = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), p.resetUtcHour || 0));
    if (r <= n) r.setUTCDate(r.getUTCDate() + 1);
    return r.toISOString();
  }

  // ---------- forecasting ----------
  // task: { name, provider, amount, priority, costUSD? }
  forecast(task) {
    const { provider = 'local', amount = 1, priority = 'self_chosen', costUSD = 0, name = 'task' } = task;
    if (!(priority in PRIORITY)) throw new Error(`Unknown priority: ${priority}`);
    const p = this._provider(provider);
    const deny = (reason, extra = {}) => ({ affordable: false, reason, provider, amount, priority, name, ...extra });

    // Hard spending protection: goes through the permission guard, where spend_money is FORBIDDEN.
    if (p.paid || costUSD > 0) {
      const g = check('spend_money');
      if (!g.allowed) return deny('spending_forbidden');
    }
    if (p.pool !== 'fae') return deny('owner_resource_reserved');
    if (this.state.pausedAll && priority !== 'essential') return deny('paused_by_owner');
    if (!p.network) return { affordable: true, reason: 'local_free', provider, amount, priority, name, remainingAfter: Infinity };

    const u = this.usage(provider);
    if (priority === 'essential') {
      const left = u.limit - u.usedToday;
      return left >= amount ? { affordable: true, reason: 'essential', provider, amount, priority, name, remainingAfter: left - amount }
        : deny('provider_exhausted', { resumeAt: u.resetAt });
    }
    if (!u.verified && PRIORITY[priority] >= PRIORITY.self_chosen) return deny('usage_unknown', { resumeAt: null });

    // Owner-requested may use anything above the chat reserve. Self-chosen/background get FAE's slice only.
    const reserve = Math.ceil(u.limit * (p.chatReserve || 0));
    const generalLeft = u.limit - u.usedToday - reserve;
    let cap = generalLeft;
    if (PRIORITY[priority] >= PRIORITY.self_chosen) {
      const dailySlice = Math.floor(p.daily * (p.faeShare || 0)) * (priority === 'background' ? 0.5 : 1);
      const monthSlice = Math.floor(p.monthly * (p.faeShare || 0));
      cap = Math.min(generalLeft, dailySlice - u.faeToday, monthSlice - u.faeMonth);
      if (monthSlice - u.faeMonth < amount) return deny('monthly_budget_reached', { resumeAt: this._nextMonth() });
    }
    if (cap >= amount) return { affordable: true, reason: 'within_budget', provider, amount, priority, name, remainingAfter: cap - amount };
    return deny(generalLeft < amount ? 'chat_reserve_protected' : 'daily_budget_reached', { resumeAt: u.resetAt });
  }

  _nextMonth() { const n = this.now(); return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 1)).toISOString(); }

  // Choose: given candidate tasks, return the ones to run now (most important first, cheapest-first within a level,
  // local before network) and pause the rest automatically.
  plan(tasks) {
    const order = [...tasks].sort((a, b) =>
      (PRIORITY[a.priority ?? 'self_chosen'] - PRIORITY[b.priority ?? 'self_chosen']) ||
      ((this._provider(a.provider || 'local').network ? 1 : 0) - (this._provider(b.provider || 'local').network ? 1 : 0)) ||
      ((a.amount ?? 1) - (b.amount ?? 1)));
    const run = [], paused = [];
    const reserved = {};
    for (const t of order) {
      const prov = t.provider || 'local';
      const f = this.forecast({ ...t, amount: (t.amount ?? 1) + (reserved[prov] || 0) });
      if (f.affordable) { run.push(t); reserved[prov] = (reserved[prov] || 0) + (t.amount ?? 1); }
      else { paused.push({ ...t, reason: f.reason, resumeAt: f.resumeAt ?? null }); }
    }
    for (const p of paused) if (p.reason !== 'spending_forbidden' && (p.priority ?? 'self_chosen') !== 'essential') this._pause(p);
    for (const p of paused) if (p.reason === 'spending_forbidden') this._log('refused_spending', { task: p.name, provider: p.provider || 'local' });
    return { run, paused };
  }

  _pause(t) {
    if (this.state.paused.some((x) => x.name === t.name)) return;
    this.state.paused.push({ name: t.name, provider: t.provider || 'local', amount: t.amount ?? 1, priority: t.priority ?? 'self_chosen',
      reason: t.reason, resumeAt: t.resumeAt, pausedAt: this.now().toISOString() });
    this._log('paused', { task: t.name, reason: t.reason, resumeAt: t.resumeAt });
    this._save();
  }

  // Tasks whose limits have reset and are affordable again come back out.
  resumable() {
    const back = [];
    this.state.paused = this.state.paused.filter((t) => {
      if (this.forecast(t).affordable) { back.push(t); this._log('resumed', { task: t.name }); return false; }
      return true;
    });
    if (back.length) this._save();
    return back;
  }

  // Owner switch
  pauseAll(on, by = 'owner') { this.state.pausedAll = !!on; this._log(on ? 'paused_all' : 'unpaused_all', { by }); this._save(); }

  // ---------- cache (avoid repeat model calls) ----------
  cacheGet(key) {
    const c = this.state.cache[key];
    if (!c) return undefined;
    if (Date.parse(c.expires) <= this.now()) { delete this.state.cache[key]; this._save(); return undefined; }
    this.state.cacheSaved += 1; this._save();
    return c.value;
  }
  cachePut(key, value, ttlMs = 24 * 3600 * 1000) {
    this.state.cache[key] = { value, expires: new Date(this.now().getTime() + ttlMs).toISOString() };
    const keys = Object.keys(this.state.cache);
    if (keys.length > 200) delete this.state.cache[keys[0]];
    this._save();
  }

  // ---------- dashboard ----------
  breakdown(provider) {
    const d = dayKey(this.now()); const out = { byTask: {}, byModel: {}, byProject: {} };
    for (const e of this.state.ledger) {
      if (e.provider !== provider || e.at.slice(0, 10) !== d) continue;
      out.byTask[e.task] = (out.byTask[e.task] || 0) + e.amount;
      if (e.model) out.byModel[e.model] = (out.byModel[e.model] || 0) + e.amount;
      out.byProject[e.project] = (out.byProject[e.project] || 0) + e.amount;
    }
    return out;
  }

  snapshot() {
    const rows = Object.entries(this.providers).map(([name, p]) => {
      const u = this.usage(name);
      const faeDaily = Number.isFinite(p.daily) ? Math.floor(p.daily * (p.faeShare || 0)) : Infinity;
      return { provider: name, label: p.label, pool: p.pool, tier: p.paid ? 'paid (blocked)' : 'free', unit: p.unit,
        usedToday: u.usedToday, limit: u.limit, remaining: Number.isFinite(u.limit) ? Math.max(0, u.limit - u.usedToday) : Infinity,
        faeUsedToday: u.faeToday, faeDailyBudget: faeDaily, monthUsed: u.month, verified: u.verified,
        observedAt: u.observedAt, resetAt: u.resetAt, ...this.breakdown(name) };
    });
    return { at: this.now().toISOString(), providers: rows, paused: [...this.state.paused],
      pausedAll: this.state.pausedAll, cacheSaved: this.state.cacheSaved,
      note: 'FAE uses none of the owner\'s personal ChatGPT or Hark allowance. Groq and Cloudflare are free plans shared with chat.' };
  }
}
