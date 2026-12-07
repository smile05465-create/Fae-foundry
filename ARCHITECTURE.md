# Architecture

## FAE Companion (v0)
```
Phone (PWA)                         Cloudflare Worker (Phase 2)        Groq API
 ├─ app/states.js  state model       ├─ holds GROQ key as a secret  ──▶ chat completions
 ├─ app/orb.js     mist renderer     ├─ rate limit + retry limit
 ├─ app/main.js    UI + wiring       └─ usage counter
 ├─ memory (Phase 2): on-device storage (IndexedDB), user can wipe it
 └─ sw.js          offline shell
```
- The app never holds an API key. All AI calls go through the Worker.
- Orb states: idle, thinking, working, happy, quiet. Each has core color, glow color, speed, pulse, spread. Transitions blend over 0.9 s (instant with reduced motion).

## FAE Foundry
```
Owner (Nate) ──objectives / approvals──▶ Hark (Chief Orchestrator)
                                          ├─ Architect / Builder / Tester / Reviewer / Researcher roles
                                          ├─ GitHub: branches, PRs, Issues, CI
                                          └─ Outside reviewers (Phase 3): Gemini free tier
```
See docs/WORKFLOW.md for the loop.
