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
| F-011 | Cloudflare Worker proxy for Groq with rate + retry limits | 2 | Tested | worker/worker.js; tests/worker.test.mjs (9 tests): origin lock, key never returned, 10/min per IP, 800/day cap, 2 retries. Not deployed. |
| F-012 | Chat UI + on-device memory | 2 | Tested | app/chat.js + main.js; tests/chat.test.mjs (6 tests). Keeps last 50 msgs on device, sends last 12, Forget button. Orb: thinking while waiting, mood after reply. |
| F-013 | Cloudflare account (parent-owned) + deploy Worker + set GROQ_API_KEY secret | 2 | Planned | Blocked on owner: Cloudflare account. |
| F-014 | Set WORKER_URL, redeploy Pages, live chat test | 2 | Planned | After F-013 |

## Blockers
- F-013: needs a parent-owned Cloudflare account (free).
