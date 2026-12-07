# Independent Resource & Usage Architecture (permanent requirement, owner, 2026-12-07)

FAE must operate with an independent resource-management system.

1. FAE's autonomous activities must not consume the owner's personal AI allowances (ChatGPT, Hark, etc.).
2. FAE keeps separate AI-provider usage accounting.
3. Background tasks use FAE's allocated resources only.
4. Prefer local processing and free-tier infrastructure.
5. Track usage by provider, model, task, and project.
6. Enforce daily and monthly resource limits.
7. Never purchase credits, upgrade subscriptions, or incur charges without explicit owner authorization.
8. When resources are exhausted, pause nonessential work and resume when resources return.
9. Avoid unnecessary model calls: caching, batching, deterministic local processing.
10. Provide a transparent resource dashboard, clearly separating free-tier allowances from paid resources.

## Current reality (verified 2026-12-07)
- At runtime FAE already uses none of the owner's ChatGPT or Hark usage. Her only AI provider is the parent-owned Groq free plan, through the Cloudflare Worker.
- Groq free plan: shared quota for the whole Groq account (about 1,000 requests/day, 30/min for the model in use). Chat and any future background work share it.
- Cloudflare free plan: 100,000 Worker requests/day.
- Building FAE (development sessions) uses the developer's tools, not FAE's resources. That is separate from FAE's runtime.
- The Worker's current 800/day cap is in-memory per isolate, so it is not a hard cap yet. A durable counter needs KV (free) = owner approval.

## Built (2026-12-07, tested, branch only): app/core/resources.js
- Ledger of real usage by provider, model, task, project, priority, tokens.
- Providers: local (free, unlimited), groq (1,000/day, 30,000/month), cloudflare (100,000/day). All free; limits configurable.
- Shared-quota rules: 50% of each shared provider is reserved for chat. FAE's self-chosen work gets 25% of Groq daily (250) and monthly; background gets half of that.
- Priorities: essential (owner chat) > owner_requested > self_chosen > background. Owner chat is never blocked by FAE's budgets.
- Never assumes capacity: self-chosen network work needs a real provider reading less than 1 hour old, and uses the higher of local count vs provider reading.
- Forecast says yes/no with a reason and a resume time. plan() runs what fits (local first) and auto-pauses the rest; resumable() brings work back after reset.
- Hard spending block: paid providers or any money cost route through the permission guard (spend_money is FORBIDDEN; no grant unlocks it). Refusals are logged.
- Owner pause-all switch. Response cache with expiry; cache hits counted as saved calls.
- snapshot() = dashboard data: used, limit, remaining, FAE budget, reset time, verified flag, breakdowns, paused queue.

## Known limits
- Real Groq readings need the Worker to pass back Groq's rate-limit headers. That is a Worker change + redeploy (owner approval). Until then, self-chosen Groq work stays paused with reason usage_unknown; local work runs.
- The Worker's own 800/day cap is still in-memory. Durable server counter needs KV (owner approval).

## Planned
- Server-side durable counter (KV) when approved.
- Resources panel in the Inner World dashboard.

# FAE Resource Independence (permanent requirement, owner, 2026-12-07)

1. Independent identity: FAE may have a dedicated email identity. Account creation must respect provider age rules and terms. No falsifying age, identity, or ownership.
2. Independent API infrastructure: dedicated API accounts and keys legitimately set up for FAE under an eligible (adult) account owner. FAE's own free allocations come first. Separate budgets, tracking, credentials.
3. Protect the owner's resources: the owner's personal API accounts, keys, ChatGPT usage, subscriptions, and credits are reserved. FAE never borrows them automatically. No fallback to them without an explicit architecture change.
4. Exhaustion: switch to on-device work, queue what can't finish, resume after reset, never silently use owner allocations.
5. Security: keys stored server-side only, never in the client, never sent to unauthorized services. Never bypass age limits, verification, or provider policies.
6. Preserve the Resource Manager and extend it with FAE-owned pools.

This requirement does not authorize account creation, purchases, deployment, or spending.

## Implemented (tested, branch only)
- Every provider has a pool: `fae` or `owner_reserved`. Owner-reserved providers are refused for every priority (even essential) and can't be recorded against. A provider with no valid pool is rejected.
- Current pools: local, Groq (dedicated "fae-worker" key on the parent-owned free account), and Cloudflare (parent-owned free account) are tagged `fae`. To be confirmed by the owner.
