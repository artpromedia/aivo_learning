# Staging journey-evidence failures, run 1282 (2026-12-08)

Scope: the `journey-evidence` job of `Deploy — Staging` run 1282 (run id 48121475955, candidate `748307f162f68069353a4a5943b84b329292953b`). Claude Code led the investigation and wrote this report. Three implementation agents get the fixes: Codex (`handoff-codex.md`), Devin (`handoff-devin.md`) and Antigravity (`handoff-antigravity.md`). All three follow `SHARED-BRIEF.md`. The lead's plan is `LEAD-INTEGRATION.md`.

## Verdict

Run 1282 failed on 11 required journeys in two lanes. They reduce to three independent causes, and none of them is a flaky test.

| ID | Lane | Journeys lost | Cause | Class | Owner |
|---|---|---:|---|---|---|
| JE-1 | fixture | 5 (1 failed, 4 skipped by the serial block) | A fresh lesson start on staging needs a live model generation inside 8 seconds and then a live red-team verdict. Stored reserve lessons are not reviewed before they are stored. | Product defect, plus a fixture gap | Codex, then lead |
| JE-2 | fixture | 5 | Account entry v2 replaced the `/signin?returnTo=` redirect with the `/invite/<token>` card. The collaboration spec still asserts the old contract. | Stale spec, plus one open product decision | Devin |
| JE-3 | clerk | 1 (J10) | Account entry v2 makes identity-svc require a second factor from district staff. The step-up screen stays on its first step after Continue, with no code field and no error. | Product defect (silent state) | Antigravity |

JE-2 and JE-3 share one trigger: `AIVO_AUTH_ENTRY_V2` went from `"false"` (at `5d671eff`, the last run with a green Clerk lane) to `"true"` (from `5a6e60bb`). The change is commit `e3547fd9` (authored 2026-12-05, "ship account entry v2 and activation v2 (d1)"), which reached main between those two runs. An earlier version of this report blamed `4a1ff0a7`; that was wrong. `4a1ff0a7` is where this session's shallow clone ended, so its diff showed the whole tree as added. JE-1 predates it and has failed on runs 1275, 1281 and 1282.

## Why this keeps recurring

28 of the last 30 runs of this workflow did not certify. Three structural reasons:

1. The staging specs run only after a merge to `main` has been built and deployed. A fix for a staging journey is first tested by the next full deploy, so each merge exposes the next layer. The collaboration spec failed in the fixture controller on run 1281 (`register failed: HTTP 410 use_family_signup`) and at the redirect on run 1282. J10 failed on `mfa_required` on 1281 and on the step-up form on 1282.
2. A release-level flag flip reached staging without the specs that depend on it being updated in the same change.
3. The Focus journeys depend on a nondeterministic model call that nothing converges beforehand.

`LEAD-INTEGRATION.md` section 5 covers the process fixes.

## JE-1: lesson-shell prepare answers 503 for the Focus lock spec

**Observed.** `e2e/tests/staging/focus-browser-strict-lock.spec.ts` `beforeAll` calls `openFreshLesson` (line 375) for `learner.alpha` and tutor `nova` (lines 22-23). Attempt 1: `503 lesson_generation_unavailable reason=fresh_deadline_exceeded` (correlation `0ad8fc1bd334e3e056ad996cc0b3ea27`). Retry: `503 lesson_gate_failed failedGates=redteam-review verdict=rejected(fresh_review) reasons=objective_teaching_quality` (correlation `69b010f881effdd8e14ff9788212d5d8`). The describe is serial, so the other four journeys were skipped.

**Evidence in code** (`LS` = `services/learning-svc/src/routes/lesson-shell.ts`, `LR` = `services/learning-svc/src/services/lesson-reserve.ts`).

- Staging serves generated lessons only, with no authored fallback and the envelope gates on: `infra/helm/aivo-service/values-staging-learning-svc.yaml:31-42`.
- Prepare order: claim a stored reserve row (LS:5205-5210); if none matches, race a live generation against the fresh deadline (LS:5217-5233); on failure try the claim again (LS:5238-5244); otherwise answer 503.
- The deadline is `LESSON_FRESH_DEADLINE_MS`, default 8000 (LR:141-158). Nothing in `infra/` or `.github/` sets it. The deadline applies even when no reserve row exists to fall back on.
- `lesson-reserve.ts` contains no red-team call. Reserve rows pass only the deterministic gates. The red-team review runs at serve time, so a stored lesson can still be rejected when a learner opens it, and a rejection answers 503 with no regenerate inside the prepare.
- "Start fresh" marks the saved session `ABANDONED` before the new prepare runs (LS:3458-3466). A 503 then leaves the learner with neither lesson.
- The fixture controller's `session.completed_alpha` prepares and completes a lesson for the same learner and tutor with `startFresh: true` (`scripts/ops/staging-fixture-controller-core.mts:4288-4293`) before the Focus spec runs. No alias converges "alpha/nova has a servable lesson". The controller's own waits after a 503 (20 s, then 40 s) are not available to the spec, whose only retry is immediate.

**Classification.** Mostly a product defect: a real learner on a generated-only tenant gets the same two 503s. Secondarily a fixture gap. The spec is right to refuse rather than retry.

**Not verified.** Why no reserve row matched on run 1282 (objective advanced, mastery band changed, refill not committed, or refill refused), and what content the retry reviewed. That needs the staging logs for `lesson_reserve.filled`, `lesson_reserve.fill_refused`, `lesson_reserve_empty` and `lesson_shell.prepare_trace` around 18:47-18:49 UTC.

## JE-2: collaboration invitation spec asserts the pre-v2 contract

**Observed.** Five of six tests in `e2e/tests/staging/invitation-collaboration-acceptance.spec.ts` fail. Network: `307 /accept-invite` → Clerk handshake → `307 /accept-invite` → `200 /invite/[REDACTED]` → `POST /api/auth/invitations/context` (200, or 410 for the revoked invite).

**Evidence in code.**

- `apps/web/src/app/accept-invite/page.tsx:70-73`: with a token and `accessEntryEnabled()`, every visitor is redirected to `/invite/<token>` unless `review=recipient`. The `/signin?returnTo=` branch is no longer reached for these links.
- `apps/web/src/lib/auth/access-entry.ts:4-6` reads `AIVO_AUTH_ENTRY_V2`, set to `"true"` in `infra/k8s/web/base/feature-flags-configmap.yaml:198`.
- `apps/web/src/components/auth/clerk/AccessInvitation.tsx:198-199` renders "Signing you in…" as a loading placeholder. `e2e/utils/invitation-fixtures.ts:90-99` captures the page text immediately after `goto`, so the diagnostic is a load-time snapshot and does not show a stuck page.
- `invite-wrong-account` and `invite-accept-cta` exist only in the v1 components under `apps/web/src/components/invite/`. The v2 card enforces a recipient mismatch at accept time on the server (`apps/web/src/app/api/auth/clerk/accept-invite/route.ts:31-43`).
- The spec has two commits. The sibling identity spec was made posture-aware in `37b7f597` and `855789da` (`openIdentityInvite`, line 65) and passes.
- Only the malformed-token test passes, because an unknown token is handed to `/accept-invite?review=recipient`, which still redirects to `/signin`.

**Product decision (D1, now decided; see Decisions).** The spec's revoked-invitation comment (lines 242-247) requires that a signed-out visitor learn nothing about invitation state. Under v2 a signed-out token holder sees the invited address, role and inviter for a live invite, and an "expired" screen for a revoked one. `docs/auth/account-entry-v2-release.md:3` suggests this is intended.

**Not verified.** What the card showed at the 15-second mark, and whether the collaboration fixture address can complete a verified Clerk sign-in.

## JE-3: J10 staff step-up stays on its first step

**Observed.** `e2e/utils/clerk-journey.ts:1171`: after Continue on "Confirm it's you", neither `#otp-input` nor `auth-error-banner` appears within 30 seconds, on both attempts.

**Evidence in code** (`apps/web/src/components/auth/clerk/PrivilegedVerification.tsx`).

- The heading is static across steps (line 84), the code field uses the default id `otp-input`, and the error banner renders inside the same form (line 96). The helper's locator is correct.
- Every throw inside `submit` sets the banner (lines 76-77). The banner did not show, so no Clerk call rejected.
- Three paths leave the form on `start` with nothing visible:
  - (a) `session.startVerification` answers `complete` (lines 35-38). `complete()` calls `onVerified`, the exchange runs, identity-svc answers `mfa_required` again, and the step remounts at `start`.
  - (b) `createTotp` is wrapped in Clerk's `useReverification` (line 21), which may open Clerk's own prompt outside the form and leave the promise pending.
  - (c) A Clerk call hangs. No call has a timeout.
- `PrivilegedVerification.test.tsx` mocks `useReverification` as identity and covers none of the three.
- The requirement itself is correct: `services/identity-svc/src/routes/clerk-exchange.ts:275-284, 504-505` behind `authEntryV2()`.

**Not verified.** Which of (a), (b), (c) occurred. The Playwright trace in artifact 16202191815 settles it (Clerk responses for `/v1/client/sessions/*/verify` and `/v1/me/totp`, and whether a second `/api/auth/clerk/session` 403 followed the click). The lead could not download the artifact from its session. Whether authenticator-app MFA is enabled on the staging Clerk development instance is also unconfirmed (D2, see Decisions).

## Decisions (recorded 2026-12-08, approved by the owner)

| ID | Decision | Consequence |
|---|---|---|
| D1 | A signed-out holder of a collaboration link may see the v2 card as designed, including the role, the inviter and the invited address. Two limits hold. (1) Nothing about the learner is shown before a verified sign-in as the invited address. (2) Every dead invitation (revoked, expired, used) gets the same "no longer available" screen. Masking the address was considered and dropped on 2026-12-08: the sign-in step shows the full address in a locked field one click later, and the passing identity spec asserts the card names it. | The spec's "reveals nothing" comment is replaced by assertions for the two limits (Devin, D-3). No product change. The context route already withholds learner fields and answers one `invite_unavailable` for dead states (`services/identity-svc/src/lib/invitation-context.ts:44-55`). |
| D2 | Authenticator-app (TOTP) MFA is to be enabled on the staging Clerk development instance and matched on the production instance before v2 ships there. The owner does this in the Clerk dashboard. The pipeline should check it. | The lead adds a preflight check if Clerk's API exposes the setting (L6). Antigravity documents the prerequisite (A-8) and gives "enrolment unavailable" its own error (A-5). |
| D3 | The collaboration fixture recipient becomes a dedicated Clerk test address, so the fixture lane proves acceptance by an existing account end to end. J8 stays. | The lead changes the fixture controller (L7). Devin writes the accept step for a verified sign-in as that address (D-2). |
| D4 | Nobody is blocked on the J10 trace, and the artifact host is not opened to the lead session. The owner may upload the J10 `trace.zip` if convenient. | Antigravity fixes all three silent paths. The lead relays the trace only if it arrives. |

Follow-up for the owner to schedule, outside this work: if a forwarded link should not expose the invited address, the recipient must type their address and the server must compare it. That changes the card, the invitation sign-in step, the context route, the identity spec and journeys J7 to J9.

## Method and limits

Read the job logs for runs 1275, 1278, 1281 and 1282; traced each failure through the code at `748307f1`; re-read every file and line cited above. Nothing was run against staging. The run's traces, screenshots and staging service logs were not available.
