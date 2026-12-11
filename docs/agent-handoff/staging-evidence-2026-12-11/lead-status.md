# Lead status

The lead updates this file after every integration. Newest entry first.

## Base for the lanes

The tip of `integration/staging-evidence-2026-12-11` when it was created: the commit that added this folder, on top of `claude/busy-goldberg-upcblj` at `4e5ac5c7` (red-team review), which is `main` at `89efd6fb` plus that one documentation commit.

## Item status

| Item | Owner | Status | Last SHA | Notes |
|---|---|---|---|---|
| L-1 | Lead | done on the lead branch | 661f6d19 | Drift: contract families from the skill's own texts, two statements to count; sweep widens 6 skills, pinned. Generation runs the same check. `schema_invalid` 503 names stage and path. |
| L-2 | Lead | done on the lead branch | 7abc4a14 | `--waiver operator\|policy\|none`; deferred rows labelled apart. |
| L-3 | Lead | verified locally; waiting for the staging run (O-4) | d6887db4 | Merge f83ba371, L-DV1 5fdcdce2, review fixes 4a8ab909, zh wording d6887db4. |
| L-4 | Lead | done on the lead branch | f2af1fc6 | Invitation honours one importer-completed ledger row for an active verified account with the invited email and family role; everything else stays `identity_review`. |
| AG-1 | Antigravity | integrated | 41f589ae | Review fix AG1-1 (bounded wait on the step-up submit) in 4a8ab909. |
| AG-2 | Antigravity | integrated | 0c754dd9 | Review fix AG2-2 (assert one active caregiver before seeding) in 4a8ab909. |
| AG-3 | Antigravity | closed (input to O-1) | f198298d | |
| DV-1 | Devin | integrated | 98a5be59 | Depth answer landed as L-DV1 (5fdcdce2), with expired items excluded (DV1-2). Refusals keep the requestId (DV1-1, 4a8ab909). |
| DV-2 | Devin | integrated | fd565e18 | Paused page has its own empty state in all ten locales (DV2-3, 4a8ab909). DV2-4: `app/parent/layout.tsx` changed outside the lane and is not listed in report-devin; reviewed and kept. |
| DV-3 | Devin | integrated | 73bf12e4 | Read-back prints tenant types, never names (4a8ab909). Production read-back needs an operator. |
| DV-4 | Devin | integrated | 6de7e6ff | Decision record needs product, legal and accessibility (O-3). |

## Owner decisions

| Id | Answer | Date |
|---|---|---|
| O-1 | Yes, ledger-only pre-link (L-4) | 2026-12-11 |
| O-2 | pending (only if L-1 needs it) | |
| O-3 | pending | |
| O-4 | pending (asked when verification is green) | |
| O-5 | TOTP is enabled on the Clerk development instance staging uses. `STAGING_CLERK_MATRIX_WAIVER` is unset at repository and environment level. `FIXTURE_AUTH_TOKEN` and `STAGING_FIXTURE_AUTH_TOKEN` both exist and act on the same value (run 48708540036: fixture leases and Clerk J1-J9, J11-J21 passed); no workflow change needed. | 2026-12-11 |

## Requests for the lanes

- Devin: resolved. `report-devin.md` (23e57130) carries the depth patch; the lead applies it as L-DV1.

## Log

- 2026-12-11: L-3 verification green. learning-svc 2389/2389 and identity-svc 1135/1135 against Postgres 16, web 13703 pass (48 skipped by design), turbo typecheck and lint, e2e typecheck and utils 156/156, script tests 333/333, release certificate 443/443, focus-truth, release-scope, flag parity, web flags, journey manifest, every i18n gate, actionlint 1.7.12. A second review of the L-3 commits found one zh wording nit, fixed. Next: owner dispatches Build & Publish Artifacts and Deploy - Staging on the branch tip.
- 2026-12-11: L-3 merge, L-DV1 and the seven confirmed review findings committed and pushed. Owner confirmed the remaining O-5 items. J10 in run 48708540036 failed on a step-up start timeout, which AG-1 addresses.
- 2026-12-11: owner answered O-1 (yes, ledger-only) and O-5 (TOTP on). L-4 written with tests that fail on the base. Both collaborator lanes reported done (integration tip 23e57130); an independent review of every collaborator commit and the L-DV1 patch is running before the merge.
- 2026-12-11: L-1 and L-2 done on the lead branch. learning-svc typecheck clean; new tests fail on the base and pass on the change; `lesson-source-provenance` route tests pass against a local Postgres 16 (21 pass, 0 skipped). DV-1 (98a5be59) fetched and read; held until the depth patch arrives.
- 2026-12-11: folder created, integration branch created, handoffs ready to send.
