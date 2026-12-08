# Handoff: Antigravity (JE-3, staff step-up screen that stays silent)

You are one of three implementation agents. Claude Code is the lead. Read `SHARED-BRIEF.md` first; its rules override anything here. Evidence is in `README.md`, section JE-3.

- **Branch:** the shared integration branch `integration/staging-1282-journey-evidence` (see `SHARED-BRIEF.md`, "One integration branch"). No branch of your own on the remote.
- **Commit trailer:** `Lane: antigravity`
- **Do not:** open a PR, start or re-run any GitHub Actions workflow, run anything against staging, force-push, or push to any ref except the integration branch.

## Why this lane matters

With account entry v2 on, district staff must verify a second factor before identity-svc issues a session. That requirement is correct and stays. The screen that collects it, "Confirm it's you", can sit on its first step after Continue with no code field and no error. A district administrator in that state cannot sign in and is told nothing. Journey J10 fails there on every run. Make every outcome of that screen visible and recoverable. Do not relax the requirement and do not change the J10 assertion.

## Your file lane

- `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx` and `PrivilegedVerification.test.tsx`
- `apps/web/src/components/auth/clerk/ExchangeRunner.tsx` and its tests, only for the re-entry guard in A-2
- `apps/web/messages/*.json`, the `auth` namespace keys this screen uses, all locales in the same commit; mark non-English strings as unreviewed machine translation in your report
- `e2e/utils/clerk-journey.ts`: `completePrivilegedStepUp` only (lines 1146-1200), diagnostics only
- `docs/auth/account-entry-v2-release.md` (the staff factor prerequisite)

Out of lane: `apps/web/src/components/auth/clerk/AccessInvitation.tsx` (the lead edits it for D1), `services/identity-svc/**` (the gate is correct), `e2e/tests/staging/clerk-adult-journeys.spec.ts`, `e2e/utils/clerk-fixture-users.ts`, the invitation specs (Devin), `infra/**`, `.github/**`.

## First: which silent path occurred

`PrivilegedVerification.tsx` at base has three ways to stay on `start` with nothing shown:

- (a) `session.startVerification({ level: "second_factor" })` answers `complete` (lines 35-38). `complete()` calls `onVerified`, the exchange runs again, identity-svc answers `mfa_required` again, and the step remounts at `start`.
- (b) `createTotp` is wrapped in Clerk's `useReverification` (line 21). Clerk may open its own verification prompt outside this form, and the promise stays pending.
- (c) A Clerk call never settles. No call has a timeout.

Decision D4: nobody waits for the J10 trace. The lead relays it only if the owner uploads it. If you have a browser and can read `@clerk/nextjs` in `node_modules`, establish from the SDK source what `useReverification` does when the session has no second factor, and what `startVerification` returns for a user with none enrolled. Cite the SDK file and line. Fix all three paths regardless of which one staging hit; the trace only tells us which fix the next run exercises.

## Work items, in priority order

### A-1 · `complete` is not proof of a second factor

In `start()`, a `complete` verification must not release the step when the user has no enrolled second factor (`user.totpEnabled` false and no other verified second factor on the session). Continue to enrolment in that case. After enrolment and after a challenge, `complete()` stays as it is. The AIVO session is still upgraded only by identity-svc reading a fresh second-factor claim; nothing in the browser may assert it.

### A-2 · No silent loop

If the exchange answers `mfa_required` again after this component reported `onVerified`, the user must see the error banner with a retry, not a pristine first step. Put the guard where the state lives (`ExchangeRunner.tsx` or a prop into this component), covered by a test in `ExchangeRunner.state-matrix.test.tsx`.

### A-3 · Every Clerk call is bounded

Wrap `startVerification`, `createTOTP`, `verifyTOTP` and `attemptSecondFactorVerification` so that a call that does not settle within a fixed bound sets the banner and clears `busy`. Pick the bound from the exchange's existing timing constants if one fits; otherwise define one named constant. While busy, the button must expose its busy state to assistive technology.

### A-4 · Reverification stays inside the form

If (b) is real, enrolment must not depend on a Clerk prompt rendered outside this form. Replace the `useReverification` wrapper with explicit handling: when Clerk demands reverification for `createTOTP` or `verifyTOTP`, either complete it with a control inside the form or show the banner with a clear next step. If the SDK source shows (b) cannot happen for a session that has just signed in, keep the wrapper, say why with the citation, and still cover a rejected reverification in a test.

### A-5 · Errors a person can act on

Today every failure shows the generic `access.service` copy. Keep it for unknown failures. Add distinct copy for: the second factor is not available for this account or sign-in service (enrolment unavailable), and the code was not accepted. No error codes, no vendor names. Focus moves to the banner when it appears, and the banner is announced.

### A-6 · Tests

`PrivilegedVerification.test.tsx` mocks `useReverification` as identity (line 15) and covers none of the above. Add cases: `complete` at start with no enrolled factor leads to enrolment; `complete` at start with an enrolled, freshly verified factor releases; a call that never settles shows the banner after the bound; reverification rejected shows the banner; exchange `mfa_required` after `onVerified` shows the banner. Each must fail on the base.

### A-7 · J10 helper diagnostics only

In `completePrivilegedStepUp` (`e2e/utils/clerk-journey.ts:1169-1173`), keep the locator, the 30-second bound and the assertion. When it times out, attach what the page shows: the form's step (code field present or not), the button's busy state, whether a Clerk-rendered dialog is present, and how many `/api/auth/clerk/session` responses with which statuses arrived after the click. No secrets, no setup key, no token in the attachment.

### A-8 · Write down the instance prerequisite

`docs/auth/account-entry-v2-release.md:16` says only "provisioned staff operator with the required workforce factor". State the concrete prerequisite: authenticator-app (TOTP) multi-factor must be enabled on the Clerk instance, and where an operator checks it. Decision D2: the owner enables it on staging and matches production before v2 ships there; record that as a release step. Do not check or change the instance yourself.

## Verification

```bash
pnpm --filter @aivo/web typecheck
pnpm --filter @aivo/web exec vitest run src/components/auth/clerk
pnpm --filter @aivo/web lint
pnpm --filter @aivo/e2e typecheck
```

If you have a browser, render the screen locally with Clerk mocked at the module boundary and record what a user sees in each new state. Say exactly what you ran.

## What a correct fix predicts on staging

J10 either passes (enrolment renders the setup key and code field, the challenge follows, the exchange answers 200) or fails at `refused at start` with a visible banner and the A-7 attachment naming the cause. A 30-second timeout with nothing on the page must no longer be possible. If J10 then fails with "enrolment unavailable", the cause is the Clerk instance setting (D2), not this code.
