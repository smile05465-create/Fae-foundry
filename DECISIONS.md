# Decisions Log

Format: date · decision · why · who approved.

- 2026-12-07 · Hark is Chief Orchestrator; Architect/Builder/Tester/Reviewer/Researcher are roles Hark runs, plus outside AIs as independent reviewers. · Three equal AIs argue in circles; one owner of the plan keeps it moving. · Owner (directive).
- 2026-12-07 · GitHub repo is the single source of truth (code, tasks, decisions, history, tests). · Every agent reads the same files; no copy-pasting chats. · Owner (directive).
- 2026-12-07 · FAE v0 is a no-build plain-JS PWA. · Works on Android and iPhone, nothing to install, no build server, easy for any AI to read. · Hark (routine).
- 2026-12-07 · Orb drawn with Canvas 2D radial gradients, not WebGL. · Runs well on a budget Android phone (Galaxy A16), simpler, fewer failure points. Can upgrade later. · Hark (routine).
- 2026-12-07 · Work on branches + pull requests; main only changes through a merged PR. · Never overwrite working code. · Owner (directive).
- 2026-12-07 · Budget $0. Groq for FAE chat, Gemini free tier for reviews, Cloudflare Workers free tier for the key proxy, GitHub Pages for hosting. · Free tiers cover v0. · Owner (directive).
- 2026-12-07 · FAE chat model: Groq `openai/gpt-oss-120b` via the Worker. · Free plan allows 30 req/min and 1,000/day; Worker caps at 10/min per IP and 800/day to stay safe. · Hark (routine).
- 2026-12-07 · Memory v0 lives only on the phone (localStorage, last 50 messages), with a Forget button. · Private by default, no server database to secure, $0. · Hark (routine).
- 2026-12-07 · Service worker switched to network-first. · Cache-first would hide updates from the owner. · Hark (routine).


## 2026-12-07: Independent resource architecture is permanent
Owner made docs/RESOURCES.md a permanent requirement: FAE runs on her own budgeted, free-first resources, tracked by provider/model/task/project, with daily+monthly limits, pause on exhaustion, and no spending without owner authorization.

## 2026-12-07: FAE resource independence
FAE runs only on pools set up for her. The owner's personal resources are reserved with no automatic fallback. No age/identity falsification. Doesn't authorize account creation or spending. See docs/RESOURCES.md.
