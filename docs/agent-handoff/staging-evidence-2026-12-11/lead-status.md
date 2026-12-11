# Lead status

The lead updates this file after every integration. Newest entry first.

## Base for the lanes

The tip of `integration/staging-evidence-2026-12-11` when it was created: the commit that added this folder, on top of `claude/busy-goldberg-upcblj` at `4e5ac5c7` (red-team review), which is `main` at `89efd6fb` plus that one documentation commit.

## Item status

| Item | Owner | Status | Last SHA | Notes |
|---|---|---|---|---|
| L-1 | Lead | done on the lead branch | 661f6d19 | Drift: contract families from the skill's own texts, two statements to count; sweep widens 6 skills, pinned. Generation runs the same check. `schema_invalid` 503 names stage and path. |
| L-2 | Lead | done on the lead branch | 7abc4a14 | `--waiver operator\|policy\|none`; deferred rows labelled apart. |
| L-3 | Lead | waiting for lanes | | |
| L-4 | Lead | done locally, suite running | | Invitation honours one importer-completed ledger row for an active verified account with the invited email and family role; everything else stays `identity_review`. |
| AG-1 | Antigravity | received, under review | 41f589ae | |
| AG-2 | Antigravity | received, under review | 0c754dd9 | |
| AG-3 | Antigravity | closed (input to O-1) | f198298d | |
| DV-1 | Devin | received, not yet integrated | 98a5be59 | Needs the prepare-side `reserveShare: "depth"` answer in `lesson-shell.ts` (lead lane). Until it lands the probe reads 0 claimable and `lesson.servable` fails closed. |
| DV-2 | Devin | received, under review | fd565e18 | |
| DV-3 | Devin | received, under review | 73bf12e4 | Production read-back needs an operator. |
| DV-4 | Devin | received, under review | 6de7e6ff | Decision record needs product, legal and accessibility (O-3). |

## Owner decisions

| Id | Answer | Date |
|---|---|---|
| O-1 | Yes, ledger-only pre-link (L-4) | 2026-12-11 |
| O-2 | pending (only if L-1 needs it) | |
| O-3 | pending | |
| O-4 | pending (asked when verification is green) | |
| O-5 | TOTP (authenticator application) is enabled on the Clerk development instance staging uses; seen in a dashboard screenshot. The other O-5 items (`STAGING_CLERK_MATRIX_WAIVER` unset, secrets present) are not yet confirmed. | 2026-12-11 |

## Requests for the lanes

- Devin: resolved. `report-devin.md` (23e57130) carries the depth patch; the lead applies it as L-DV1.

## Log

- 2026-12-11: owner answered O-1 (yes, ledger-only) and O-5 (TOTP on). L-4 written with tests that fail on the base. Both collaborator lanes reported done (integration tip 23e57130); an independent review of every collaborator commit and the L-DV1 patch is running before the merge.
- 2026-12-11: L-1 and L-2 done on the lead branch. learning-svc typecheck clean; new tests fail on the base and pass on the change; `lesson-source-provenance` route tests pass against a local Postgres 16 (21 pass, 0 skipped). DV-1 (98a5be59) fetched and read; held until the depth patch arrives.
- 2026-12-11: folder created, integration branch created, handoffs ready to send.
