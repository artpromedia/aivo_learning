# Lead status

The lead updates this file after every integration. Newest entry first.

## Base for the lanes

The tip of `integration/staging-evidence-2026-12-11` when it was created: the commit that added this folder, on top of `claude/busy-goldberg-upcblj` at `4e5ac5c7` (red-team review), which is `main` at `89efd6fb` plus that one documentation commit.

## Item status

| Item | Owner | Status | Last SHA | Notes |
|---|---|---|---|---|
| L-1 | Lead | done on the lead branch | (this commit) | Drift: contract families from the skill's own texts, two statements to count; sweep widens 6 skills, pinned. Generation runs the same check. `schema_invalid` 503 names stage and path. |
| L-2 | Lead | done on the lead branch | 7abc4a14 | `--waiver operator\|policy\|none`; deferred rows labelled apart. |
| L-3 | Lead | waiting for lanes | | |
| L-4 | Lead | waiting for O-1 | | |
| AG-1 | Antigravity | not started | | |
| AG-2 | Antigravity | not started | | |
| AG-3 | Antigravity | not started | | |
| DV-1 | Devin | received, not yet integrated | 98a5be59 | Needs the prepare-side `reserveShare: "depth"` answer in `lesson-shell.ts` (lead lane). Until it lands the probe reads 0 claimable and `lesson.servable` fails closed. |
| DV-2 | Devin | not started | | |
| DV-3 | Devin | not started | | |
| DV-4 | Devin | not started | | |

## Owner decisions

| Id | Answer | Date |
|---|---|---|
| O-1 | pending | |
| O-2 | pending (only if L-1 needs it) | |
| O-3 | pending | |
| O-4 | pending (asked when verification is green) | |
| O-5 | pending | |

## Requests for the lanes

- Devin: DV-1's commit message says the exact `lesson-shell.ts` patch for the depth probe is in `report-devin.md`, which is not on the integration branch yet. Push it with your next commit (or as its own commit) so I can apply it in the lead lane. I will not implement the probe from the commit message alone.

## Log

- 2026-12-11: L-1 and L-2 done on the lead branch. learning-svc typecheck clean; new tests fail on the base and pass on the change; `lesson-source-provenance` route tests pass against a local Postgres 16 (21 pass, 0 skipped). DV-1 (98a5be59) fetched and read; held until the depth patch arrives.
- 2026-12-11: folder created, integration branch created, handoffs ready to send.
