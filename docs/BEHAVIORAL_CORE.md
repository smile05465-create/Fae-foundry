# FAE Behavioral Core (Phase 3)

## Verified audit (2026-12-07)

| Item | Status | Evidence |
|---|---|---|
| Orb PWA, 5 states, reduced motion | Deployed | Live on GitHub Pages; browser check passed |
| Chat + on-device memory | Tested, on branch only | foundry/phase-2-chat, PR #2; not on live Pages |
| Worker proxy to Groq | Deployed + live-tested | fae-worker.fae-foundry.workers.dev: allowed origin 200, other origin 403 (2026-12-07 1:36 PM ET) |
| Groq key | Encrypted Worker secret | Never in GitHub or frontend |
| Tests | 25 passing before Phase 3, 33 after | `node --test tests/*.test.mjs` |
| PRs #1, #2 | Draft, not merged | |

## Gap analysis

| Need | Today | Gap |
|---|---|---|
| Persistent identity | Personality is one sentence in the Worker's system prompt | No stored identity, no evolution, no history |
| Interests / curiosity | None | Need stored interests + question generator |
| Goals / decisions | None | Need goal records + decide loop |
| Memory categories | One flat list of last 50 chat messages | Need 7 categories, fact vs guess, view/correct/delete |
| Scheduler | None | Need OBSERVE > THINK > CHOOSE > ACT > REFLECT tick, bounded |
| Initiative | None | Need share-worthiness scoring + rate limits + pause |
| Inner World dashboard | None | New view built only from recorded activity |
| Orb states | idle, thinking, working, happy, quiet | Add exploring, curious, reflecting; drive from real activity |
| Worker rate limit | In-memory per isolate, resets when Cloudflare recycles it | Not a hard cap. Durable counter needs KV (free tier) = infra change, owner approval |
| Worker accepts identity context | Rejects anything but user/assistant roles | Needs a Worker change + redeploy = owner approval |

## Honest limits on "background" life

- A closed PWA cannot run code. Browsers do not allow it, and Periodic Background Sync is unreliable on Android Chrome and requires an installed app with high engagement.
- Real background activity needs the server: a Cloudflare Cron Trigger (free plan allows a few) that runs a small, bounded tick and stores results in Workers KV (free: 100k reads, 1k writes/day). This is $0 but it is a new security boundary (FAE's state would live on Cloudflare), so it needs owner approval.
- Groq free plan: about 1,000 requests/day for the whole account. Background ticks must share that with chat. Plan: at most ~48 background ticks/day, each one model call max.
- Notifications when the app is closed need Web Push. Possible for free, but it's another approval item.

## Architecture

```
app/core/
  store.js        versioned records (localStorage now; KV later)
  permissions.js  code-level guard: ALLOWED / NEEDS_OWNER / FORBIDDEN, default deny
  identity.js     BC-01: traits, style, values, interests, habits, mood; logged + reversible
  (next) interests.js, curiosity.js, goals.js, memory.js, scheduler.js, initiative.js
```

Rules baked into code, not prompts: core principles are frozen; every personality change needs a reason and is logged with before/after; traits move at most 0.1 per change; unknown actions are denied.

## Milestones

1. DONE (tested, branch only): store, permission guard, Identity Engine, 8 tests.
2. Interest + Curiosity engines (local, no new network).
3. Goals + decision engine.
4. Categorized memory + reflection, with view/correct/delete.
5. Scheduler (foreground tick while app open).
6. Initiative engine with limits + pause.
7. Inner World dashboard + new orb states.
8. Owner approval needed: Worker change to accept identity context, KV + Cron for background life, Web Push.
