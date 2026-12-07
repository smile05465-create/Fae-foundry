# Foundry Operating Loop

1. Inspect the repo and TASKS.md.
2. Pick the highest-priority unblocked task.
3. Write requirements + plan in the task / PR description.
4. Build on a branch (`foundry/<task>`).
5. Run tests locally, then CI on push.
6. Independent review (Reviewer role; outside AI from Phase 3).
7. Fix, re-test. Retry limit: 3 attempts per task, then mark Blocked and report.
8. Open a draft PR. Merge only after CI passes and review is clean.
9. Update TASKS.md with status + evidence, DECISIONS.md if a decision was made.
10. Next task.

## Roles (run by Hark until outside agents are wired in)
- **Architect:** keeps it simple, signs off on structure.
- **Builder:** writes code, preserves what works.
- **Tester:** writes and runs tests, hunts regressions.
- **Reviewer:** reads every diff for bugs and security; can reject.
- **Researcher:** looks things up when blocked.

## Stop and ask the owner when
Money · publishing/deploying · deleting/irreversible · security boundaries · FAE identity changes · truly blocked.

## Honesty
Done = evidence (tests, review, owner's eyes). An agent saying "done" is not evidence.
