# Handoff: Antigravity (J10 step-up, collaboration invitation acceptance)

You are a collaborator. Claude Code is the lead. Read `SHARED-BRIEF.md` first; its rules override anything here. Evidence: `docs/redteam-staging-journey-evidence-2026-12-11.md`, prompts P3 and P4.

- **Branch:** `integration/staging-evidence-2026-12-11` (see `SHARED-BRIEF.md` for the only git commands you may run).
- **Commit trailer:** `Lane: antigravity`
- **Order:** AG-1, then AG-2, then AG-3. Push after each.

## Your file lane

- `e2e/utils/clerk-journey.ts`
- `e2e/utils/collab-recipient.ts`, `e2e/utils/collab-recipient-exchange.ts`, `e2e/utils/clerk-fixture-users.ts`
- new pure helpers under `e2e/utils/` with their unit tests, if you extract any
- `e2e/tests/staging/clerk-adult-journeys.spec.ts` (J10 only)
- `e2e/tests/staging/invitation-collaboration-acceptance.spec.ts`
- `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx`, `AccessInvitation.tsx`, and their tests; `IdentityReview.tsx` only if it needs a new prop
- `apps/web/messages/access/*.json` (new keys only)
- `docs/agent-handoff/staging-evidence-2026-12-11/report-antigravity.md`, `proposal-collab-prelink.md`

Out of lane: `services/**` (identity-svc is O-1 and the lead), `scripts/**`, `.github/**`, `e2e/playwright*.config.ts`, `e2e/fixtures/**`, `apps/web/src/components/parent/**`, `apps/web/src/app/parent/**` (Devin).

## AG-1 · J10: find the step-up form by a stable hook (prompt P4)

**Evidence.** `clerk-adult-journeys.spec.ts:564` (J10) timed out at 390 s on both attempts: "step-up: nothing happened at start within 30 s", with `formVisible:false`, no Continue button, no Clerk dialog, 0 exchange responses.

**Diagnosis to confirm.**

- Commit `612c68d3` (2026-12-09) made `PrivilegedVerification.tsx` render `t("access.setupAuthenticator")` ("Set up your authenticator", `apps/web/messages/access/en.json:55`) as the heading on the enroll step (around line 269), instead of "Confirm it's you".
- `completePrivilegedStepUp` (`e2e/utils/clerk-journey.ts:1148`) finds everything through `page.locator("form").filter({ has: heading STEP_UP_TITLE })` (`STEP_UP_TITLE` at 1122). Once the form moves to enrolment, every locator is empty.
- The diagnostics snapshot then calls `proceed.isDisabled()` and `getAttribute("aria-busy")` on an empty locator (around 1257-1258). The `staging-clerk-chromium` project sets no `actionTimeout`, so each call waits until the 390 s test timeout.

**Change.**

1. Add `data-testid="auth-step-up"` and `data-step={step}` to the `<form>` in `PrivilegedVerification.tsx` (around line 265). Pin both headings (challenge and enroll) and the two attributes in its component test.
2. In `completePrivilegedStepUp`: keep the assertion that the refused staff session first opens "Confirm it's you". Scope every later locator to `getByTestId("auth-step-up")`. On the enrolment outcome assert `data-step="enroll"` and the heading "Set up your authenticator". At the enrolment-to-challenge transition (around 1294-1296) require the challenge `data-step`, the "Confirm it's you" heading, the code field, and no setup key.
3. Give every diagnostic read a short bound (`{ timeout: 1_000 }` on `isDisabled`, `getAttribute`, and the `innerText` inside `refused()` around 1159). Add the visible `h1` text and `data-step` to the diagnostics snapshot.
4. Check the landing assertion `landing: /\/(admin|context)/` (spec around 631) against commit `c81a0b1b`, which turned the district and school workspace on by default. If a successful staff exchange now lands elsewhere, change the regex to the real route and say why in the commit body.

**Must still hold.** J10 requires 403 `mfa_required`, a real TOTP enrolment read from the page, a fresh challenge, and a 200 exchange linked to `DISTRICT_ADMIN`. No added retries, no longer budgets.

**Proof.** Component test pins headings and attributes (fails on base for the attributes). E2E typecheck passes. In the report, show that with the form missing the helper now throws within about 30 s (reason it from the bounded calls, or demonstrate with a local page).

**Staging prerequisite (owner, O-5).** TOTP MFA must be enabled on the staging Clerk instance, otherwise the form shows "enrollment unavailable" and J10 fails as refused. Name this in your predicted staging behaviour.

## AG-2 · Collaboration invitation acceptance (prompt P3, Tasks A and B)

**Evidence.** `invitation-collaboration-acceptance.spec.ts` tests around 266 and 323 fail with "no terminal POST /api/auth/clerk/session response within 200000ms" (`clerk-journey.ts:327`). At failure the page reads "We couldn't reach the invitation service. Try again in a moment." The console shows a 409. Clerk sign-in succeeded.

**Diagnosis to confirm.**

- `acceptInvitationWithClerkEmailCode` (`clerk-journey.ts:940-971`) clicks Accept inside `captureExchange`, which only ends on POST `/api/auth/clerk/session`.
- An invitation sign-in only refreshes the card (`AccessEntry.tsx` around 70-74). The exchange starts only after `/api/auth/clerk/accept-invite` returns 200 (`AccessInvitation.tsx` around 220).
- Identity-svc `services/identity-svc/src/services/clerk-collaboration-invite.ts:117-126` returns `review` (409) when no `identity_links` row exists for the Clerk subject and an existing account holds the invited address. That is deliberate: an existing account is never adopted on email possession.
- The fixture recipient is an existing CAREGIVER account with no identity link, and `ensureClerkFixtureUser` (`clerk-fixture-users.ts:34`) creates the Clerk user with no `external_id`. So this fails on every run.
- `AccessInvitation.tsx:195-202` maps everything except 410 and two 403 codes to the transient "try again" message.

**Change (Task A, test and fixture).**

1. Extract a pure classifier for the accept-invite response, for example `classifyAcceptInvite(status, body)`, with unit tests for 200, 409 `identity_review`, 409 `invitation_changed`, 410, 403 `mfa_required`, 403 `identity_mismatch`, and 5xx.
2. In `acceptInvitationWithClerkEmailCode`, after clicking Accept, wait for the POST `/api/auth/clerk/accept-invite` response. On any non-2xx, reject at once with the status and error code. In `acceptCollaborationAsRecipient`, map 409 `identity_review` to `CollaborationRecipientRefusal("collab-recipient-not-linked")` (`collab-recipient-exchange.ts:21`).
3. Call `armClerkTestingToken(page)` (`e2e/utils/clerk-testing-token.ts:149`) in this driver, as the other Clerk drivers do.
4. Link the recipient the way a migrated adult is linked, standing in for the release import: after the OTP step read `{ iss, sub }` with `clerkTokenClaims(page)` (`clerk-journey.ts:456`), call `seedCohort(api, { kind: "identity_link", email, clerkUserId: sub, issuer: iss })` (`clerk-journey.ts:181`), and assert with `clerkState` (`clerk-journey.ts:197`) that the link points at `recipient.userId` with role CAREGIVER. Only then click Accept. The link must target the converged recipient account, never a new one.
5. `seedCohort` reads `E2E_FIXTURE_AUTH_TOKEN`, falling back to `FIXTURE_AUTH_TOKEN` (`clerk-journey.ts:86-87`). The fixture lane only sets `FIXTURE_AUTH_TOKEN`. If that token is not accepted by the `clerk-cohort` route, do not work around it: put "add `E2E_FIXTURE_AUTH_TOKEN` to the fixture-lane step" under "Requests for the lead".
6. The spec must still prove: accept happens once, the learner grant reads back, the ID-based replay is rejected, and a lost success response resolves to the accepted state.

**Change (Task B, product UX).**

7. In `AccessInvitation.tsx`, route 409 `identity_review` to the `IdentityReview` surface, as `ExchangeRunner.tsx` already does, and give `invitation_changed` its own state with honest copy. Keep "couldn't reach the invitation service" for network failures and 5xx only. Component tests for each status (fail on base).

**Must still hold.** Do not change any identity-svc rule. Do not reduce `OTP_EXCHANGE_BUDGET_MS`; fail fast on a visible refusal instead. Do not loosen any assertion in the spec.

## AG-3 · Proposal: should invitation acceptance honour an explicit pre-link? (prompt P3, Task C)

Write `docs/agent-handoff/staging-evidence-2026-12-11/proposal-collab-prelink.md`, one page, no code.

- The case: a pre-Clerk adult whose first sign-in under account entry v2 comes through a collaboration invitation reaches the same 409, because the invitation path never runs the ordinary exchange that JIT-links pre-Clerk parents (journey J2). The user sees an error that repeats on every retry.
- The option: in `bootstrapClerkCollaborationInvite`'s no-link branch, honour an explicit pre-link (a `clerk_migration_ledger` row for this Clerk user whose user holds the invited address and the invited role), creating the link through the same idempotent path `resolveClerkIdentity` uses. Email possession alone never links.
- Give the security argument for and against, the exact files and functions that would change, and the tests that would prove it, including the negative cases (email match without a ledger row; ledger row for a different user; role mismatch).

The owner decides (O-1). If approved, the lead implements it as L-4.
