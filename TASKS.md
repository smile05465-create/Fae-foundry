# Task Board

Statuses: Planned · In progress · Implemented · Tested · Verified · Deployed

| ID | Task | Phase | Status | Evidence |
|----|------|-------|--------|----------|
| F-001 | Inspect repo state | 0 | Verified | 2026-12-07: 1 commit, README title only. Nothing to preserve. |
| F-002 | Foundry docs (README, ROADMAP, TASKS, DECISIONS, ARCHITECTURE, SECURITY, WORKFLOW) | 0 | Implemented | This branch |
| F-003 | CI: run tests on every push/PR | 0 | Verified | 2026-12-07: GitHub Actions runs 47886476453 (push) and 47886499149 (PR) passed. |
| F-004 | FAE state model (5 states, colors, blending, state machine) | 1 | Tested | tests/states.test.mjs, 6 tests pass locally |
| F-005 | Mist orb renderer (Canvas 2D, layered mist, breathing, drift) | 1 | Verified | 2026-12-07: Hark browser check on live Pages: orb renders, no face, colors change per state, label updates, no errors. |
| F-006 | Reduced motion (system setting + manual toggle, saved) | 1 | Verified | 2026-12-07: toggle works on live Pages (browser check). |
| F-007 | Installable PWA (manifest, icons, offline service worker) | 1 | Tested | tests/pwa.test.mjs, 4 tests pass locally |
| F-008 | Host on GitHub Pages (free) | 1 | Deployed | 2026-12-07: https://smile05465-create.github.io/Fae-foundry/ (gh-pages branch). Owner said go. |
| F-009 | Owner checks orb on his Android phone | 1 | Planned | Owner's eyes = Verified |
| F-010 | Groq account owned by a parent (18+ rule) | 2 | Verified | 2026-12-07: Free plan, $0, no card; owner's dad's account. Key 'fae-worker' kept in Hark's vault only. |
| F-011 | Cloudflare Worker proxy for Groq with rate + retry limits | 2 | Deployed | worker/worker.js; tests/worker.test.mjs (9 tests): origin lock, key never returned, 10/min per IP, 800/day cap, 2 retries. Not deployed. |
| F-012 | Chat UI + on-device memory | 2 | Tested | app/chat.js + main.js; tests/chat.test.mjs (6 tests). Keeps last 50 msgs on device, sends last 12, Forget button. Orb: thinking while waiting, mood after reply. |
| F-013 | Cloudflare account (parent-owned) + deploy Worker + set GROQ_API_KEY secret | 2 | Deployed | 2026-12-07: parent-owned free Cloudflare account, fae-worker live, GROQ_API_KEY encrypted secret. Live test: Pages origin 200 w/ Groq reply, other origin 403. |
| F-014 | Set WORKER_URL, redeploy Pages, live chat test | 2 | Implemented | WORKER_URL set (dcecada). Pages redeploy waits on owner approval. |
| F-015 | Phase 3 audit + gap analysis | 3 | Implemented | docs/BEHAVIORAL_CORE.md |
| F-016 | Core store + permission guard (default deny, frozen forbidden list) | 3 | Tested | app/core/store.js, permissions.js; tests/core.test.mjs |
| F-017 | BC-01 Identity Engine (persistent, logged, reversible, frozen principles) | 3 | Tested | app/core/identity.js; 7 tests. Not wired into UI or Worker yet. |
| F-018 | BC-02/03 Interest + Curiosity engines + audit log | 3 | Tested | app/core/interests.js, curiosity.js, audit.js; tests/interests.test.mjs (13 tests). Local only, no AI calls. Not wired into UI yet. |
| F-025 | Resource Manager (budgets, shared-quota rules, forecasting, auto-pause, spending block, cache, dashboard data) | 3 | Tested | app/core/resources.js; tests/resources.test.mjs (15 tests). Real Groq readings need Worker change (F-024). |
| F-019 | BC-04 Goals + decisions | 3 | Planned | Next |
| F-020 | BC-05 Categorized memory + reflection | 3 | Planned | |
| F-021 | BC-06 Scheduler (foreground) | 3 | Planned | |
| F-022 | BC-07 Initiative + limits + pause | 3 | Planned | |
| F-023 | Inner World dashboard + new orb states | 3 | Planned | |
| F-024 | Worker accepts identity context; KV + Cron background; Web Push | 3 | Needs owner approval | Security boundary + redeploy |

## Blockers
- F-013: needs a parent-owned Cloudflare account (free).
| F-026 | BC-04 Availability (FAE-chosen states, inbox, safety override) | Tested | 9 tests |
