# Roadmap

Rule: no phase starts until the previous one is **Verified**. A working foundation beats speed.

## Phase 0: Foundry Initialization
Inspect repo, docs, workflow, CI, safety rules.

## Phase 1: FAE Spirit
Mist orb, 5 states (idle, thinking, working, happy, quiet), smooth transitions, reduced motion, mobile-first, installable PWA, hosted free (GitHub Pages).

## Phase 2: FAE Intelligence
Groq via a Cloudflare Worker proxy (key never in the app). Chat UI. Basic memory stored on the device. Request + retry limits. Orb reacts to chat (thinking while waiting, happy on reply).
Blocker: provider age rules. Owner is 15; a parent or guardian must own the Groq and Cloudflare accounts if their terms require 18+.

## Phase 3: Autonomous Development
Independent AI review of every PR (Gemini free tier, nothing private sent). Hark scheduled work sessions that pick the next task, build on a branch, run CI, request review, report.

## Phase 4: Foundry Dashboard
One mobile view: tasks, agent activity, failed tests, blockers, API usage, pending approvals, history. Built from TASKS.md + GitHub data.

## Phase 5: Expansion
More specialists, better memory, more providers, native Android where practical (the over-other-apps orb needs native Android; iPhone does not allow it).
