# FAE Foundry

Home of **FAE Companion** (a floating mist-spirit AI companion) and **FAE Foundry** (the AI development operation that builds it).

- Owner: Nate (project owner, final say on every important decision)
- Chief Orchestrator: Hark

## Status (honest)
See `TASKS.md` for the live board. Status words used everywhere: **Planned, In progress, Implemented, Tested, Verified, Deployed**. Only evidence moves a task forward.

## Layout
```
app/        FAE Companion PWA (no build step, plain JS)
tests/      Automated tests (node --test)
docs/       Agent workflow and notes
.github/    CI: runs tests on every push and PR
```

## Run the tests
`npm test` (Node 22+). CI runs them on every push.

## Docs
ROADMAP.md · TASKS.md · DECISIONS.md · ARCHITECTURE.md · SECURITY.md · docs/WORKFLOW.md
