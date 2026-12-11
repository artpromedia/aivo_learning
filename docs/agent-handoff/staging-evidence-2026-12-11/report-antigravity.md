# Collaborator Report: Antigravity (AG-1, AG-2, AG-3)

## Commit Range

- **Base SHA started from:** `5871f34486359ebb1d6e66d73b3f8b778e08a765`
- **AG-1 commit SHA:** `41f589aef8d99e409f66482bda819d4b40a1824d` (`fix(auth): locate j10 step-up form by stable testid and bound diagnostics`)
- **AG-2 commit SHA:** `0c754dd9d31d2caf7ffcce4ed925721535c6b330` (`fix(auth): fail fast on accept-invite, link collab recipient, and handle 409 ui`)
- **AG-3 commit SHA:** `f198298d3c20fce46f07eff0ea27a1e46ffcf194` (`docs(auth): propose ledger pre-link rule for collaboration invitations`)
- **Last code/proposal SHA prior to this report commit:** `f198298d3c20fce46f07eff0ea27a1e46ffcf194`

## Work Items

### AG-1 · J10: find the step-up form by a stable hook (prompt P4)

- **Status:** closed
- **What changed:**
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx`: added `data-testid="auth-step-up"` and `data-step={step}` to the step-up `<form>`.
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.test.tsx`: added a transition test pinning `data-testid="auth-step-up"`, `data-step` across `start` → `enroll` → `verify`, both headings (`mfa.title` / `access.setupAuthenticator`), and their English catalog values (`"Confirm it's you"` and `"Set up your authenticator"`).
  - `e2e/utils/step-up-diagnosis.ts`: extracted `STEP_UP_DIAGNOSTIC_TIMEOUT_MS` (`1_000`), `collectStepUpStartDiagnostics` (recording `dataStep` and visible `h1` text `visibleHeading` with `{ timeout: 1_000 }` on every waiting read), and `readBoundedRefusalText`.
  - `e2e/utils/step-up-diagnosis.test.ts`: added unit tests verifying the 1 s bound on `isDisabled`, `getAttribute("aria-busy")`, `getAttribute("data-step")`, visible `h1` `innerText`, and refusal banner `innerText`, plus immediate termination when locators are absent.
  - `e2e/utils/clerk-journey.ts`: updated `completePrivilegedStepUp` to assert initial `"Confirm it's you"` on `getByTestId("auth-step-up")`, scope all subsequent locators to `getByTestId("auth-step-up")`, assert `data-step="enroll"` and `"Set up your authenticator"` on enrolment, require `data-step="verify"`, `"Confirm it's you"`, visible code input, and zero setup key at the enrolment-to-challenge transition, and collect bounded start diagnostics.
  - `e2e/tests/staging/clerk-adult-journeys.spec.ts`: verified `landing: /\/(admin|context)/` against commit `c81a0b1b` (`AIVO_FEATURE_ORG_ADMIN_V2="true"`); `roleHome("district_admin")` still returns `"/admin"`, `nextRouteForExchange` still returns `"/admin"` or `"/context"`, and `/admin/layout.tsx` + `/admin/page.tsx` render `OrgShell` and `OrgHome` in place at `/admin` with no redirect, so no spec change was needed.
- **Proof (fails on base, passes with commit):**
  - Confirmed failing on base: ran `PrivilegedVerification.test.tsx` with the new test against untouched `PrivilegedVerification.tsx` → `1 failed | 19 passed (20)` (`TestingLibraryElementError: Unable to find an element by: [data-testid="auth-step-up"]`). Passes `20/20` with AG-1.
  - `step-up-diagnosis.test.ts` passes `3/3`, proving every waiting diagnostic read passes `{ timeout: 1_000 }` and completes immediately when locators reject.
  - **Missing-form wall-clock bound (~30 s vs 390 s):** if the step-up form never appears, `expect(startForm).toBeVisible({ timeout: 30_000 })` throws at 30 s. If the form disappears after clicking Continue, `settle("start", ...)` times out at 30 s and `collectStepUpStartDiagnostics` runs at most 4 sequential 1 s bounded calls (`visibleHeading.innerText`, `form.getAttribute("data-step")`, `proceed.isDisabled`, `proceed.getAttribute("aria-busy")`), throwing within ~34 s instead of hanging until the 390 s test timeout. `readBoundedRefusalText` also caps `refusal.innerText` at 1 s.
- **Could not verify locally:** live staging run against a real Clerk development instance with TOTP MFA enrolled/challenged (forbidden by brief; staging prerequisite O-5 applies).

### AG-2 · Collaboration invitation acceptance (prompt P3, Tasks A and B)

- **Status:** closed
- **What changed:**
  - `e2e/utils/accept-invite-diagnosis.ts`: added pure `classifyAcceptInvite(status, body)`, `readAcceptInviteErrorCode`, and `AcceptInviteRefusalError` covering 2xx, 409 `identity_review`, 409 `invitation_changed`, 410, 403 `mfa_required`, 403 `identity_mismatch` / `invite_email_mismatch`, 5xx, and other 4xx refusals.
  - `e2e/utils/accept-invite-diagnosis.test.ts`: added 8 unit tests covering every classification branch and error formatting.
  - `e2e/utils/collab-recipient-exchange.ts`: added `mapAcceptInviteError` (mapping 409 `identity_review` from accept-invite to `CollaborationRecipientRefusal("collab-recipient-not-linked")`) and `assertLinkedCollaborationRecipient` (verifying `clerk-state` has an active link to `recipient.userId` and a single active `CAREGIVER` holder).
  - `e2e/utils/collab-recipient-exchange.test.ts`: added unit tests for `mapAcceptInviteError` and `assertLinkedCollaborationRecipient` (happy path, missing link, wrong linked account, wrong role).
  - `e2e/utils/clerk-journey.ts`: in `acceptInvitationWithClerkEmailCode`, called `armClerkTestingToken(page)`, added optional `beforeAccept` hook after OTP sign-in refreshes the card, waited for `POST /api/auth/clerk/accept-invite`, and rejected immediately with `AcceptInviteRefusalError` on any non-2xx; in `captureExchange`, added `try/catch` cleanup around `act()` so immediate refusals tear down routes and the 200 s timer cleanly.
  - `e2e/utils/collab-recipient.ts`: updated `acceptCollaborationAsRecipient` to link the signed-in `{ iss, sub }` via `seedCohort(page.request, { kind: "identity_link", email, clerkUserId: sub, issuer: iss })`, assert via `clerkState` that the link targets `recipient.userId` with role `CAREGIVER` before clicking Accept, and map accept-invite `identity_review` refusals to `collab-recipient-not-linked`.
  - `apps/web/src/components/auth/clerk/AccessInvitation.tsx`: routed 409 `identity_review` to `<IdentityReview variant="adopt" />`, gave 409 `invitation_changed` its own state (`data-testid="invite-changed"`) with honest copy and a reload button, handled 403 `invite_email_mismatch` alongside `identity_mismatch`, kept `invite.error` ("We couldn't reach the invitation service. Try again in a moment.") strictly for network failures and 5xx, and mapped other non-5xx refusals to honest `access.inviteRefused` copy (and 429 to `code.rate`).
  - `apps/web/src/components/auth/clerk/AccessInvitation.test.tsx`: added component tests for 409 `identity_review`, 409 `invitation_changed`, 410, 403 `mfa_required`, 403 `invite_email_mismatch`, 500/502/503, network failure, and non-5xx permanent refusal (409 `account_role_mismatch`).
  - `apps/web/messages/access/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json`: added 4 new keys (`inviteChangedTitle`, `inviteChangedBody`, `inviteChangedAction`, `inviteRefused`) across all 10 access catalogs to maintain exact key parity required by `access-catalog.test.ts`.
- **Proof (fails on base, passes with commit):**
  - Confirmed failing on base: ran the updated `AccessInvitation.test.tsx` against untouched `AccessInvitation.tsx` → `5 failed | 17 passed (22)` (failures on `403 invite_email_mismatch`, `409 identity_review`, `409 invitation_changed`, network failure, and `409 account_role_mismatch`). Passes `22/22` with AG-2.
  - `accept-invite-diagnosis.test.ts` (`8/8`) and `collab-recipient-exchange.test.ts` (`7/7`) pass; `access-catalog.test.ts` (`10/10`) and `pnpm --filter @aivo/web i18n:check` (`0 issues across 9 locales`) pass.
- **Could not verify locally:** live staging browser run of `invitation-collaboration-acceptance.spec.ts` (Playwright Chromium binaries are not installed in this VM and staging runs are forbidden by brief). All spec assertions in `e2e/tests/staging/invitation-collaboration-acceptance.spec.ts` remain untouched and intact.

### AG-3 · Proposal: should invitation acceptance honour an explicit pre-link? (prompt P3, Task C)

- **Status:** closed
- **What changed:**
  - `docs/agent-handoff/staging-evidence-2026-12-11/proposal-collab-prelink.md`: added one-page, code-free decision proposal for owner decision O-1 covering the pre-Clerk collaboration-invite 409 case, the `clerk_migration_ledger`-only pre-link option, security arguments for and against, exact `identity-svc` files and functions that would change under L-4, and required positive and negative integration tests.
- **Proof:** documentation deliverable (53 lines, zero code blocks, verified exact symbols/lines against `clerk-collaboration-invite.ts`, `clerk-account-resolution.ts`, `clerk-exchange.ts`, and `clerk-collaboration-invite.test.ts`).
- **Could not verify locally:** N/A (owner decision input for O-1).

## Verification Commands (Baseline vs Final)

| Command | Baseline (`5871f344`) | Final (`f198298d`) |
|---|---|---|
| `pnpm --filter @aivo/web exec vitest run src/components/auth/clerk/PrivilegedVerification.test.tsx src/components/auth/clerk/AccessInvitation.test.tsx src/components/auth/clerk/InvitationRecoveryStates.test.tsx src/components/auth/clerk/IdentityReview.test.tsx src/i18n/access-catalog.test.ts` | 51 passed, 1 failed (52 total; 1 pre-existing passive-effect timing flake in `PrivilegedVerification.test.tsx:258`; 19/19 passed solo) | 63 passed, 0 failed (5 files, 63 tests) |
| `pnpm --filter @aivo/web exec vitest run src/components/auth/clerk/AccessEntry.test.tsx src/components/auth/clerk/ExchangeRunner.state-matrix.test.tsx` | not run on base | 39 passed, 0 failed (2 files: 9 + 30) |
| `node --test e2e/utils/clerk-entry-diagnosis.test.ts e2e/utils/collab-recipient-exchange.test.ts` (final adds `accept-invite-diagnosis.test.ts` and `step-up-diagnosis.test.ts`) | 17 passed, 0 failed (2 files, 4 suites) | 30 passed, 0 failed (4 files, 6 suites) |
| `node --test e2e/utils/*.test.ts` | not run on base | 152 passed, 0 failed (33 suites) |
| `NODE_OPTIONS=--max-old-space-size=4096 pnpm --dir e2e typecheck` | PASS (0 errors; `typecheck-guards: OK`) | PASS (0 errors; `typecheck-guards: OK`) |
| `pnpm --filter @aivo/web i18n:check` | PASS (`0 issue(s) across 9 locale(s)`) | PASS (`0 issue(s) across 9 locale(s)`) |
| `pnpm --filter @aivo/web exec eslint src/components/auth/clerk/PrivilegedVerification.tsx src/components/auth/clerk/PrivilegedVerification.test.tsx src/components/auth/clerk/AccessInvitation.tsx src/components/auth/clerk/AccessInvitation.test.tsx` | not run on base | PASS (0 warnings, 0 errors) |
| `pnpm audit:focus-truth` | PASS (`total=0 P0=0 P1=0 P2=0 P3=0`) | PASS (`total=0 P0=0 P1=0 P2=0 P3=0`) |
| `node scripts/ci/check-journey-manifest.mjs` | not run on base | PASS (`54 journeys validated`) |
| `pnpm turbo build --filter="./packages/*"` | FAILED in this VM (`Exec format error (os error 8)` from turbo child spawn); all packages compiled cleanly via `pnpm install --frozen-lockfile` `prepare` scripts | Same VM environment limitation (not a code failure) |

Note: full `NODE_OPTIONS=--max-old-space-size=6144 pnpm --filter @aivo/web typecheck` was not run locally because this VM has 7.9 GiB RAM; the lead runs full workspace typecheck on integration.

## Requests for the Lead

1. **Shared i18n matrix refresh (L-3):** AG-2 added 4 new keys (`inviteChangedTitle`, `inviteChangedBody`, `inviteChangedAction`, `inviteRefused`) to all 10 files under `apps/web/messages/access/*.json` (`en`, `ar`, `de`, `es`, `fr`, `hi`, `ja`, `ko`, `pt`, `zh`). Both `access-catalog.test.ts` and `pnpm --filter @aivo/web i18n:check` pass. Please refresh `docs/i18n/platform-i18n-matrix.json` if required by the i18n matrix check, and review/adjust the non-English translations if your MT pipeline prefers regenerated strings.
2. **Fixture-lane token verification (`FIXTURE_AUTH_TOKEN` vs `E2E_FIXTURE_AUTH_TOKEN`):** Verified in code that `services/identity-svc/src/routes/test-helpers.ts:1148-1154` uses the same `fixtureRequestAllowed` (`FIXTURE_AUTH_TOKEN`) check for `clerk-cohort` and `clerk-state` that `staging-fixture-controller-core.mts:4635,4654` already calls during converge using `FIXTURE_AUTH_TOKEN: ${{ secrets.FIXTURE_AUTH_TOKEN }}` (`.github/workflows/deploy-staging.yml:805`), and `clerk-journey.ts:86-87` falls back to `FIXTURE_AUTH_TOKEN` on the fixture-lane Playwright step (`deploy-staging.yml:856`). However, if the staging GitHub environment ever stores different values in `secrets.FIXTURE_AUTH_TOKEN` and `secrets.STAGING_FIXTURE_AUTH_TOKEN` (used by the Clerk lane at `deploy-staging.yml:963`), add `E2E_FIXTURE_AUTH_TOKEN: ${{ secrets.STAGING_FIXTURE_AUTH_TOKEN }}` to the fixture-lane step in `.github/workflows/deploy-staging.yml:856`.
3. **Owner decisions:**
   - **O-1:** Review `docs/agent-handoff/staging-evidence-2026-12-11/proposal-collab-prelink.md` to decide whether L-4 should honour `clerk_migration_ledger` pre-links in `bootstrapClerkCollaborationInvite`.
   - **O-5:** Confirm authenticator-app (TOTP) MFA is enabled on the staging Clerk instance before running `Deploy - Staging` (otherwise J10 will fail as refused).
4. **Rebase conflicts:** None.

## Predicted Staging Behaviour

- **J10 (`staging-clerk-chromium`, `clerk-adult-journeys.spec.ts`):**
  - *Expected if diagnosis is right and O-5 (TOTP MFA enabled on staging Clerk) is met:* first-factor exchange returns `403 mfa_required`, `PrivilegedVerification` opens `"Confirm it's you"` with `data-testid="auth-step-up" data-step="start"`, clicking Continue transitions to `data-step="enroll"` with `"Set up your authenticator"` and a setup key, enrolling transitions to `data-step="verify"` with `"Confirm it's you"` and no setup key, the fresh TOTP challenge yields a `200` exchange linked to `DISTRICT_ADMIN`, and the browser lands on `/admin` (or `/context`). Clerk matrix finishes `21 of 21`.
  - *What would show instead if diagnosis or prerequisite is wrong:*
    - If TOTP MFA is disabled on the staging Clerk instance (O-5 unmet): J10 fails fast (within seconds of Continue) as refused at `start` with the enrollment-unavailable banner text instead of timing out at 390 s.
    - If Clerk blocks or stalls step-up for another reason: J10 fails in ~34 s (not 390 s) with `j10-step-up-start-diagnostics.json` naming `formVisible`, `dataStep`, `visibleHeading`, `continueButton`, `clerkDialogPresent`, and `exchangeResponsesAfterClick`.
- **Collaboration invitation acceptance (`staging-fixture-chromium`, `invitation-collaboration-acceptance.spec.ts` tests at ~266 and ~323):**
  - *Expected if diagnosis is right:* `armClerkTestingToken` prevents Turnstile wedging; after OTP verification refreshes the card, `acceptCollaborationAsRecipient` reads `{ iss, sub }`, links the Clerk subject to the converged `CAREGIVER` account via `seedCohort(identity_link)`, confirms via `clerkState` that the link points to `recipient.userId` with role `CAREGIVER`, clicks Accept, `POST /api/auth/clerk/accept-invite` returns `200`, the exchange returns `200` for `recipient.userId`, both tests pass (proving single acceptance, learner grant readback, 409 ID replay rejection, and lost-success-response recovery).
  - *What would show instead if diagnosis is wrong:*
    - If `FIXTURE_AUTH_TOKEN` is rejected by `clerk-cohort` / `clerk-state`: `seedCohort` or `clerkState` fails immediately with `staging-test-mode` (404) or `fixture clerk-cohort answered <status>`, pointing directly at the token wiring.
    - If `POST /api/auth/clerk/accept-invite` still returns `409 identity_review`: the test fails in seconds (never 200 s) with `CollaborationRecipientRefusal("collab-recipient-not-linked")`, and the page renders `IdentityReview` (`data-testid="auth-identity-review"`) instead of `"We couldn't reach the invitation service"`.
    - If `POST /api/auth/clerk/accept-invite` returns `409 invitation_changed` (cookie mismatch): the test fails in seconds with `AcceptInviteRefusalError` (`HTTP 409 (invitation_changed)`), and the page renders `data-testid="invite-changed"`.

## New Gaps Found and Not Fixed

1. **Pre-existing passive-effect focus flake in `apps/web/src/components/auth/clerk/PrivilegedVerification.test.tsx:258`:** `keeps generic access.service copy for unknown failures and focuses the banner` asserts `expect(document.activeElement?.contains(alert)).toBe(true)` synchronously right after `findByRole("alert")`, whereas line 226 wraps the same assertion in `waitFor(...)` because the focus effect runs after the alert mounts. Under parallel test contention on the untouched base it failed once (`18/19`), then passed `19/19` solo and `20/20` in the final parallel run. Left untouched as unrelated to AG-1.
2. **Parallel `clerk_migration_ledger` collision check in identity-invitation acceptance:** `services/identity-svc/src/routes/clerk-exchange.ts:768-785` has the same `clerk_migration_ledger` collision check for non-collaboration identity invitations. Out of lane (`services/**`) and called out as a scope note in `proposal-collab-prelink.md`.
