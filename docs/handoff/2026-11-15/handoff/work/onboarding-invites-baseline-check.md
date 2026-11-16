# Parent onboarding, invitations, assessments and the baseline: verification

Written 2026-11-15, about 22:00 UTC. Candidate: main `21dc22a5e` (it differs from `f4b777749` in one staging test only). The owner asked: "check to ensure that parent onboarding-invitations-assessments and baseline assessments have been fixed without any error".

How it was checked: one verifier per area traced every step and ran the tests behind it on this commit; a fourth read the hosted runs; I read the staging deploy's trace, log and database schema, and re-ran the reproductions marked "re-run by the lead". Notes, commands and reproduction scripts are in `../../journey-check/`.

## 1. The answer

| Journey | Works without error on the candidate? | Proof |
|---|---|---|
| Parent onboarding (web) | Yes on the main path. Four defects on error and edge paths | Hosted E2E on `f4b777749`: 5 + 5 + 3 + 6 passed, no retries. Here: 223 identity-svc database tests, 291 web tests, and a live BFF to identity-svc chain |
| Invitations | Sending, accepting, declining and expiry: yes. **Remove and Remind on the parent Team page: no**, four failures plus a race | Hosted E2E and 840 family-svc database tests on `f4b777749`. Here: 810 tests passed, and seven reproductions |
| Assessments after onboarding | Yes | Hosted: baseline-readiness 20 of 20, discovery-ui 12 of 12, quiz 4, no retries |
| Baseline assessment | Yes on any database built by the migrations. **No on staging until migration 0413 is applied**: every finalize failed there | Staging log and schema read; reproduced with the real finalizer; fix written and tested |
| Any of the four on a phone | Not proven | No device run exists for any recent commit |

## 2. The staging baseline failure (found and fixed in this pass)

- **What happened.** Deploy — Staging run 43752834961 (`f4b777749`) failed certification twice (20:32 and 21:20 UTC) on `parent-write-journeys.spec.ts`, "respond writes server-side and a FRESH start resumes the same run".
- **First cause, the test.** The fixture learner's long-lived run took its last answer. Since migration 0394 such a run waits for its finalize and `/start` returns it again with no item. The test expected a new run. The owner's commit `21dc22a5e` fixes the test: it finalizes the run.
- **Second cause, the server.** The trace of the second attempt shows `lastFinalize: { outcome: "failed", attempts: 7 }`. The assessment-svc log (read with the diagnostics workflow from the working branch) shows 10 failures between 20:43 and 21:28 UTC, all `stage=mastery_seed sqlstate=23502`. The finalizer's insert into `learner_skill_mastery` leaves `created_at` to its database default, and staging's column has none.
- **Why.** mastery-svc's startup `create_all` made `learner_skill_mastery` and `mastery_observations` on staging before migration 0123 ran. The ORM keeps its defaults in Python, and 0123's `CREATE TABLE IF NOT EXISTS` then did nothing. Read from staging: four defaults missing (`learner_skill_mastery.created_at`, `.updated_at`; `mastery_observations.created_at`, `.id`) and varchar columns where the migrations say text or uuid.
- **Scope.** Every baseline finalize on staging failed, not only the fixture's. Nothing showed it because the staging journeys never finalized, and the finalizer is the only writer that relies on these defaults.
- **Production.** Read the same way (run 43765766149): `learner_skill_mastery.created_at` and `.updated_at` have their defaults there, so production finalization is not affected by this. Production also has the ORM-made tables; one default is missing (`mastery_observations.id`), which no Node writer relies on. 0413 restores it too.
- **Fix.** Migration `0413_mastery_tables_restore_defaults` states every declared default again on the six tables `create_all` covers (catalog only, no row touched), and the finalizer's failure log now names the table and column. Commits `115379bb7` and `0a21eb13b` on the working branch. Tests: 5 migration cases on real Postgres (3 fail when the migration does nothing), 4 unit cases. The assessment verifier separately reproduced the failure and the repair with the real finalizer and the reconciliation job.
- **Not fixed here.** The column types of the ORM-made tables, and mastery-svc still running `create_all` against the platform database.

## 3. Confirmed defects, most severe first

Each was reproduced with a failing input. "Re-run by the lead" means I ran the reproduction again myself.

| # | Area | Defect | Severity | Where | Reproduction |
|---|---|---|---|---|---|
| 1 | Baseline | Finalize fails for every learner where mastery-svc created `learner_skill_mastery` (staging). Fixed by 0413 | Blocks the journey | `services/assessment-svc/src/services/baseline-finalizer.ts:964-990`; `packages/db/drizzle/0123_learner_skill_mastery.sql` | Staging log and schema; `assessment/probe-drift-finalize.test.ts`; `packages/db/src/__tests__/mastery-defaults-restore-migration.db.test.ts` |
| 2 | Invitations | Remind and Remove always fail on a co-parent row: both requests answer 400 and the row stays pending | Blocks that action | `services/family-svc/src/routes/collaboration.ts:1194-1214`, `:2530-2640`; web client `apps/web/src/lib/api/index.ts:2015-2019` sends the row's `teamRole` as the kind | `invitations/probes/probe-team-page-routes.test.ts` test A. Re-run by the lead |
| 3 | Invitations | Removing a therapist who has recorded a session answers 500 and the therapist keeps access | Blocks that action | `collaboration.ts:1204-1209` hard-deletes a row other tables reference | Same file, test F. Re-run by the lead |
| 4 | Invitations | An accept overwrites a cancel or removal that committed first: the row ends accepted and the caregiver sees the learner | Wrong result | `collaboration.ts:1639`, `:1697`, `:1755`, `:1852` (update by id with no status check) | `probe-accept-vs-remove-ui-routes.test.ts`. Re-run by the lead. The window is forced with a row lock; how often it happens unforced was not measured |
| 5 | Invitations | Team page removal sends no revoke event to baseline readiness | Wrong result | `collaboration.ts:1194-1225` against `learner-team.ts:1209-1217` | `probe-team-page-routes.test.ts` test C. Re-run by the lead. The effect inside assessment-svc is inferred from its consumer, not run |
| 6 | Baseline | A response time that is not a 32-bit integer is accepted, then the run can never be finalized | Blocks that run; unlikely, the first-party clients send integers | `services/assessment-svc/src/routes/baseline-run.ts:1628`, `:1799-1804`; `baseline-finalizer.ts:735` | `assessment/probe-legacy-finalize.test.ts` cases I1, I2 |
| 7 | Invitations | An invitee with an unverified email is told the invitation is no longer available | Wrong result | `collaboration.ts:1554-1558`; `apps/web/src/lib/invites/reason.ts:49` | `probe-web-unverified-accept.test.tsx` |
| 8 | Invitations | The legacy page `/invite/[token]` shows a revoked invitation as open and reports a false acceptance | Wrong result, narrow reach (no email links there) | `reports-recs.ts:662`, `:668`; `AcceptInviteView.tsx:171-177` | `probe-legacy-invite-page.test.ts` |
| 9 | Onboarding | A lost answer followed by a reload creates the same child twice | Wrong result, rare | The operation key is memory-only: `apps/web/src/app/onboarding/learner/new/page.tsx:57`, `apps/mobile/src/screens/Onboarding.tsx:119` | `onboarding/probes/03-live-chain.probe.test.ts` case D2 (server half run; the reload half is from reading) |
| 10 | Invitations | Remind reports success when the email was not sent | Degraded | `collaboration.ts:2571-2577` | `probe-team-page-routes.test.ts` test D |
| 11 | Onboarding | The web PIN gate says the PIN is wrong when the PIN service is down or the gate is locked | Degraded | `apps/web/src/app/onboarding/pin-gate/page.tsx:86-89`, `:140` | `04-pin-gate-messages.uiprobe.test.ts` |
| 12 | Onboarding | A first name over 255 characters never saves and the client is told to retry | Degraded, edge input | `services/identity-svc/src/routes/users.ts:1013-1016` | `03-live-chain.probe.test.ts` case D1 |
| 13 | Onboarding, invitations | English-only text: "your child" on four onboarding pages, and literals on the accept page | Cosmetic | `create-pin/page.tsx:17`, `pin-gate/page.tsx:50`; `AcceptInviteClient.tsx:482-742` | `05-create-pin-page.uiprobe.test.ts` |

Defects 2 to 5 share one cause: the web and native Team pages still call two older family-svc routes that no repository test covers. The current routes (`learner-team.ts`) handle each case correctly.

The three invitation fixes the brief named hold: `invite-revoke-idempotent.test.ts` passes 12 of 12, and 9 of 12 fail with `b93baedf9` and `32938196f` reversed. They cover identity-svc invitations only.

## 4. Steps and proof

| Area | Steps | Proven | Reading only | Unproven | Failing |
|---|---|---|---|---|---|
| Parent onboarding | 25 | 18 | 2 | 5 (native screens) | 0 |
| Invitations | 62 | 42 | 3 | 8 | 9 |
| Assessments and baseline | 34 | 26 | 1 | 5 (native screens) | 2 |

The step tables are in `../../journey-check/<area>/notes.md`.

## 5. What the hosted runs proved

- E2E run 43747405229 on `f4b777749`: onboarding-dob-grade (API 5, UI 5), parent-pin-handoff 3, golden journey 6, team-seats 3 (2 skipped, no seed), baseline-readiness 20, discovery-ui 12, learning-loop 10, fullstack 19, quiz 4. No failure, no retry.
- CI run 43747405357: the web shards and the database certification ran on the candidate (assessment-svc 414, family-svc 840, learning-svc 618). The family-svc, identity-svc and assessment-svc unit shards were replayed from cache.
- Staging: the invitation acceptance specs (6 + 5) last passed on `4ece0717a`. They have not run on the candidate, because the fixture lane is skipped after a core-lane failure.
- Mobile E2E: no run reached a device on any recent commit. The last device passes of these flows are on `fd5f789f` and `dda9a65b`.

## 6. Not verified

- Anything on a device, and the mobile jest suites on this commit (the last hosted pass is on `91d1e9d7c`, whose mobile code is identical).
- The staging invitation acceptance specs on the candidate. They run once the core lane passes.
- Clerk itself and OTP delivery; real-browser reload and two-tab behaviour.
- Whether other tables that Python services create at startup have drifted (brain-svc also runs `create_all`).
- Suspicions the verifiers did not reproduce are listed at the end of each area's notes.
