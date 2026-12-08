# Lead status

## Intake: Devin lane (JE-2), 2026-12-08

Integration head at intake: `f91ba13d`. Merged into `claude/zealous-davinci-vvobk5`.

Rules: held. Five commits, all with `Lane: devin`, all inside the lane. No pull request, no workflow run on the integration branch, no rewritten history. No skip, fixme, retry change, floor change or `toHaveURL` added; tracing stays off; the inventory still lists six collaboration journeys (two renamed, none removed).

Checked by the lead:

- `node --test e2e/utils/*.test.ts`: 122 pass, 0 fail.
- `playwright test --list --project=staging-fixture-chromium`: 20 tests in 4 files, six collaboration journeys.
- e2e typecheck: no errors in `e2e/utils` or `e2e/tests`. The full run reports missing workspace packages in this session, which is an environment limit.
- Read the whole collaboration spec. The request shapes match the product: `/api/auth/clerk/accept-invite` accepts `{ token }` and answers 401 without a Clerk session (`route.ts:31-42`), and a retried acceptance answers 200 `alreadyAccepted` (`services/identity-svc/src/routes/clerk-exchange.ts`, `acceptCollaboration`).

The two web vitest files were run by the lead at the Antigravity intake, once web dependencies were installed, and pass. Nothing ran against staging.

Answers to Devin's requests:

1. Direct accept under v2 (`POST /api/access/invitations/:id/accept`, family-svc): confirmed that family-svc has no account-entry-v2 gate. Decided as D5 below and built as a door-tied refusal.
2. Timeout: accepted. 420 s is a ceiling reached only on the verified-acceptance path, and it is the sum of two existing budgets.
3. Clerk never loading on the invitation card: confirmed product gap, recorded as follow-up L8. Not in this pull request unless the owner asks.
4. Recipient password: confirmed. The L7 seed uses the same value the spec resolves (`E2E_STAGING_COLLAB_PASSWORD`, else the parent-derived password).
5. Stale titles in `handoff-devin.md`: fixed.

Open risks carried to the pull request:

- The recipient is now a CAREGIVER account in the shared fixture district tenant, where it was a PARENT in its own family tenant. The malformed-token journey signs it in through `/signin/legacy`; that works only while the tenant door allows the legacy door (`dual` or `legacy`).
- If the acceptance route itself refuses (tenant gate, second factor, identity review at `acceptCollaboration`), no exchange follows and the helper ends on the exchange timeout, not on a named refusal. The card's error text and D-4's failure snapshot then carry the cause.
- Dead-state equality (D1, limit 2) is asserted per state, not by comparing two dead invitations in one test. The fixture provides one invitation per lease.

## Intake: Antigravity lane (JE-3), 2026-12-08

Integration head at intake: `6a908a71`. Merged into `claude/zealous-davinci-vvobk5` as `7304f416`.

Rules: held. Nine commits, all with `Lane: antigravity`, all inside the lane (`PrivilegedVerification`, `ExchangeRunner`, the ten web message files, `completePrivilegedStepUp` in `e2e/utils/clerk-journey.ts`, the release doc, the report). No pull request, no workflow run on the integration branch, no rewritten history. The J10 locator, 30 s bound and assertion are unchanged.

Checked by the lead:

- `vitest run src/components/auth/clerk`: 15 files, 158 pass, 0 fail.
- `i18n:check --namespaces auth --strict`: 0 issues across 9 locales.
- `node --test e2e/utils/*.test.ts`: 122 pass, 0 fail.
- ESLint on the two components: 0 errors, one warning that exists on the base (`ExchangeRunner.tsx:221`).
- Read the full diff of both components and the helper. The repeated `mfa_required` case always shows the banner, because each exchange run passes through the loading phase and remounts the form with `verificationRejected`. The failure snapshot records form structure and HTTP statuses only; it never reads the setup key, a code, a token or a response body.

Not checked by the lead: web typecheck and the fail-on-base proof (Antigravity reports 16 of the new tests fail on `748307f1`). Nothing ran against staging.

Open risks carried to the pull request:

- J10 passes on staging only after authenticator-app (TOTP) multi-factor is enabled on the staging Clerk instance (D2, owner). Until then it fails within seconds with the "setup isn't available" banner, which names the cause.
- An account with an enrolled authenticator whose session has no second-factor verification is released on a `complete` answer (`user.totpEnabled` branch). If identity-svc then refuses, the form shows the service banner and a retry. It does not loop silently, but the retry cannot succeed without a new sign-in.
- The nine non-English strings for `auth.mfa.enrollmentUnavailable` and `auth.mfa.reverificationRequired` are unreviewed machine translation.

## Intake: branch `ccr-ecadec0d-o88v9d`, 2026-12-08

A separate session worked the same run on its own branch (head `783c4cb0`, three commits, no pull request). The owner asked for it to be pulled in. It is based on `748307f1`, so I cherry-picked with `-x` and did not merge the branch.

| Commit | Decision | Reason |
|---|---|---|
| `783c4cb0` reserve fill keeps going after one gate refusal | Verified, then handed to Codex | Cherry-picked as `6c2f13ca`: `lesson-reserve.integration.test.ts` 28 pass against a local Postgres and learning-svc typechecks. While I was verifying it, Codex pushed four commits that restructure the same function, and the two conflict in `lesson-reserve.ts` and its test. That file is in Codex's lane and under active change, so I reverted my cherry-pick and asked Codex to carry the behaviour in their structure, with `783c4cb0` as the reference. |
| `625c8d82` J10 helper answers Clerk's re-verification dialog | Taken as `7d48a9be`, combined with Antigravity's A-7 diagnostics | It carries the one piece of evidence nobody else had: the J10 trace. Clerk opened its own "Verification required" dialog and asked for an email code before creating the authenticator factor. |
| `01442809` collaboration spec rewrite | Not taken | Superseded by Devin's spec, which already follows the v2 card, records D1 as decided (no masking) and uses the L7 recipient. |

Consequence for Antigravity's A-4. A-4 called `createTOTP` and `verifyTOTP` outside `useReverification`, so Clerk's request became an in-form refusal telling the adult to sign in again. The trace shows Clerk makes that request on a session that has just signed in, so J10 would have failed at that banner and a real staff member would have had no way forward. Commit `61be5014` puts the two calls back under `useReverification`. Each network attempt keeps its 10 s bound; the time spent in Clerk's dialog is unbounded. A cancelled dialog still lands on the in-form banner. A-1, A-2, A-3 for the other calls, A-5, A-6 and A-7 stand. My brief to Antigravity listed the out-of-form prompt as a defect; the trace shows it was the working path and the journey helper was what missed it.

Checked by the lead after these three commits: `vitest run src/components/auth/clerk` 159 pass; `node --test e2e/utils/*.test.ts` 122 pass; `pnpm --dir e2e typecheck` with a 4 GB heap exits 0; ESLint clean on the changed component.

Corrections to earlier lead statements:

- The flag flip. `AIVO_AUTH_ENTRY_V2` was turned on by `e3547fd9` (authored 2026-12-05, titled as the owner's decision), not by `4a1ff0a7`. My clone was shallow and ended at `4a1ff0a7`. README and LEAD-INTEGRATION are corrected.
- D4. The trace has now been read by the other session, so nothing needs sending.
- D2. That session reports the trace reaching the authenticator step, which suggests authenticator-app multi-factor is already enabled on the staging Clerk instance. I have not seen the trace myself. The owner check in the dashboard stays on the list.

Not taken from that session's notes: its D1 view (mask the address) is the option the owner already declined. Its observation that an unknown token still falls through to the legacy review path, and so is distinguishable from the other dead states, is not verified by me and is carried as a risk against D1's second limit.

Revised J10 prediction: sign-in, `mfa_required`, "Confirm it's you", Continue, Clerk's dialog asks for an email code, the helper types the test code, the setup key appears, enrolment, challenge, 200. If the dialog's heading or code field differs from what the helper expects, the helper fails within 10 s naming the re-verification stage.

## Intake: Codex lane (JE-1), 2026-12-08

Integration head at intake: `e0125ee1`. Merged into `claude/zealous-davinci-vvobk5` as `476dede9`.

Rules: held. Six commits, all with `Lane: codex`, all inside the lane (`lesson-shell.ts`, `lesson-reserve.ts`, `metrics.ts`, three learning-svc test files, the report). No pull request, no workflow run on the integration branch, no rewritten history.

Checked by the lead:

- learning-svc typecheck: exit 0.
- The five affected Postgres suites (reserve, studio reserve, prepare recovery, gate fallback, reserve RLS): 63 pass, 0 fail, 0 skipped, against a local PostgreSQL 16. Same count as the report.
- Full learning-svc suite through `tests/run-tests.sh`: 2,283 results, 2,265 pass, 17 skipped, 1 fail. The one failure was `problem-session-ledger-service-auth.test.ts`, which could not load `@aivo/audit-svc` because that service was not built in my session. After building it the file passes 4 of 4. The lane does not touch that file or the code it tests. Codex reports the same cause on the untouched base.
- Read the gate and recovery paths in `lesson-shell.ts`. Every candidate still passes through the served-lesson gate. Recovery after a content rejection is one further candidate (`MAX_GENERATED_GATE_ATTEMPTS = 2`), inside the existing prepare deadline, and the typed 503 still answers when both fail or the deadline ends. Review-only mode is a parameter of an in-process call and cannot be set from a request. The fill request still requires the service relationship and the internal service header.
- Start fresh: the saved session is set to `ABANDONED` inside the transaction that publishes the replacement, guarded on its status, and `lesson_abandoned` is logged after commit.
- Changes to existing tests match the intended behaviour change. `gate-fallback-to-authored` expects two generation calls where it expected one. The old test that an empty reserve refuses at the fresh deadline is replaced by tests that a cold start may run past it and that a stocked fresh-first start is still served at it. No skip, only, retry or timeout was added beyond the suite's existing database gate.
- The reserve refill behaviour from `783c4cb0` is carried in `514000af` with its test ported.

Not checked by the lead: the web and mobile contract runs Codex lists (the lane changes no web or mobile file), and the fail-on-base proofs. Nothing ran against staging.

L1, the fixture alias that waits for a stocked reserve: not built. Codex's C5 answer is that no existing read reports reviewed, claimable depth for a learner's exact plan, so the alias needs a new internal route. With C2 merged, an empty reserve no longer causes a refusal at 8 s: the cold start runs inside the 25 s interactive budget and the 110 s hard deadline and reconciles through `202 preparing`. The alias is therefore hardening, not part of the fix. It is logged as L12 with Codex's proposed route.

Open risks carried to the pull request:

- The stage's generator and reviewer were test doubles locally. Whether the live reviewer accepts a staging lesson within two candidates is only shown by the next staging run. If both are rejected the Focus setup still ends on `lesson_gate_failed`, now after two attempts.
- A cold start can now take longer than 8 s before answering. The clients already opt into `202 preparing`; the Focus spec's own wait budgets were not changed and must cover it.
- Reserve rows stored before this change carry no review receipt. Under enforced gating the claim and fill paths invalidate them, so the first run after deploy starts with an empty reserve for those cells.
- The offline `GET /api/learning/lesson-reserve/envelopes` read does not require a passed review for lesson-shell rows (Codex's request 2). Out of lane and not fixed; logged as L13.

## Lead work after the three intakes, 2026-12-08

- D2 done by the owner. The staging Clerk instance (Development, Aivo Learning) had Authenticator application switched off; the owner's screenshot showed it, and the owner then enabled it. SMS, backup codes and "Require multi-factor authentication" stay off. The other session's inference from the trace that it was already on was wrong.
- Tenant door pin. At converge, when the Clerk test recipient's tenant door reads `legacy`, the fixture controller now opens it to `dual` through identity-svc `clerk-cohort` (`pin_tenant`), reads the door again, and records `recipientTenantDoorOpened` in the manifest. It never narrows a door, never pins on a read-only verb, and still refuses by name (`collab-recipient-tenant-refuses-clerk`, or `collab-recipient-tenant-pin-refused`) when the door does not end on `dual` or `clerk`. Controller suite: 291 pass.
- The tenant is the shared "E2E Fixture District". `dual` keeps the password door open, so fixtures that sign in with a password there are unaffected. The pin is not undone at cleanup.

## Decisions added

| ID | Decision | Status |
|---|---|---|
| D5 | The direct accept (`POST /api/access/invitations/:id/accept`, family-svc) is not refused wholesale under account entry v2, because the web accept screen, the shared API client and the mobile apps still call it with password sessions. It is refused with 403 `verified_invitation_required` only when the invitation's tenant door is `clerk` and the session's `amr` lacks `clerk`. Replays, cancelled and expired invitations answer 409 or 410 first. `legacy` and `dual` tenants are unchanged. Built in `services/family-svc/src/lib/verified-invitation-door.ts` and the accept handler; pinned by `services/family-svc/test/access-invitation-verified-door.test.ts`. Release condition added to `docs/auth/account-entry-v2-release.md`. | Decided 2026-12-08, built |

## Follow-ups

| ID | Item |
|---|---|
| L8 | `AccessInvitation.tsx:198`: when Clerk never finishes loading, the card shows loading text with no control and no timeout. Add a bounded fallback with a retry. |
| L9 | `AccessSecurity.tsx:85-119` wraps `updateContact`, `savePassword` and `endDevice` in `useReverification` with no in-form handling and no timeout, the same pattern removed from the step-up form. Found by Antigravity, out of lane. |
| L10 | Native review of the nine machine-translated step-up strings before general availability. |
| L11 | Full typechecks of `@aivo/web` and `e2e` exhaust the default Node heap; they need `NODE_OPTIONS=--max-old-space-size=6144` and `4096`. `pnpm --filter @aivo/e2e typecheck` matches no project and checks nothing; use `pnpm --dir e2e typecheck`. |
| L12 | Fixture alias for reviewed reserve depth. Needs a new internal read, proposed by Codex as `GET /api/learning/lesson-reserve/internal/ready-depth?learnerId=&tutorSlug=`, service relationship only, returning `{ readyReviewedLessons }` from persisted state. Then a controller alias for `learner.alpha` and `nova` after `session.completed_alpha`. Hardening; not needed for the JE-1 fix. |
| L13 | `services/learning-svc/src/routes/lesson-reserve.ts:65-89,247-262,315-340`: the offline envelopes read includes lesson-shell rows without a current passed review when unified gates apply. Found by Codex, out of lane. |
