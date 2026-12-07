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

## Planned
- app/core/resources.js: local ledger by provider/model/task/project, daily + monthly budgets, priority tiers (essential chat > owner-requested > self-chosen), pause/resume, response cache.
- Server-side durable counter (KV) when approved.
- Resources panel in the Inner World dashboard.
