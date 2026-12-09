# Antigravity report: staging journey-evidence run 1282 (JE-3)

## 1. Branch and commits

- **Integration branch:** `integration/staging-1282-journey-evidence`
- **Starting SHA (initial checkout):** `08db74cbe9ba6b34de757c75c686fa8bfdbe7758` (fast-forwarded to `9746b5a0535068d35d967714186c9b3e78429769` before baseline checks and `9ae54181` before A-1)
- **Untouched product base SHA used for fail-on-base proof:** `748307f162f68069353a4a5943b84b329292953b`
- **Last code commit before this report:** `71e15621c7d245c1534c54af3ed67af601522d3e` (this report commit is the final commit on the integration branch; its SHA is stated in the final handoff message)

| Work item | Commit | Summary |
|---|---|---|
| A-1 | `cf31b00c` | `fix(web): require enrolled second factor before accepting complete step-up` |
| A-2 | `1b2b85cc` | `fix(web): surface error banner instead of looping on repeated mfa_required` |
| A-3 | `9c2d505d` | `fix(web): bound every clerk step-up call with a timeout` |
| A-4 | `f364192b` | `fix(web): handle step-up reverification inside the form without external modal` |
| A-5 | `bf62a3cd` | `feat(web): add actionable step-up errors and move focus to banner` |
| A-6 | `a044383d` | `test(web): expand privileged step-up timeout and catalog regression coverage` |
| A-7 | `395f196c` | `fix(e2e): attach non-secret diagnostics on J10 step-up start timeout` |
| A-8 | `71e15621` | `docs(auth): document clerk authenticator-app mfa prerequisite for v2` |

### SDK source findings (`@clerk/nextjs@7.7.6` / `@clerk/shared@4.29.1`)

1. **Path (a) is deterministic for a freshly signed-in user with no enrolled second factor:**
   - `node_modules/.pnpm/@clerk+shared@4.29.1_react-dom@19.2.7_react@19.2.7__react@19.2.7/node_modules/@clerk/shared/dist/authorization.mjs:147-169` (`checkReverificationAuthorization`), specifically lines `154-163`:
     - `factorVerificationAge` is `[factor1Age, factor2Age]` (`dist/types/session.d.ts:194`).
     - Under `case "second_factor":` (lines `160-163`): `if (factor2Age === -1) return factor1FreshEnough ? "pass" : "fail";`.
     - When a user has no enrolled second factor (`factor2Age === -1`) and just signed in (`factor1Age === 0`), Clerk's `second_factor` verification falls back to first-factor freshness and answers `status: "complete"`.
     - Meanwhile `services/identity-svc/src/routes/clerk-exchange.ts:275-284, 504-506` strictly requires `token.factorAge?.[1] >= 0` within `MFA_FRESHNESS_MS`. Calling `complete()` on `status: "complete"` therefore looped straight back into `403 mfa_required`, causing `ExchangeRunner` to remount a pristine `PrivilegedVerification` on `step = "start"` with no error banner.
2. **Path (b) is real whenever Clerk demands reverification:**
   - `node_modules/.pnpm/@clerk+shared@4.29.1_react-dom@19.2.7_react@19.2.7__react@19.2.7/node_modules/@clerk/shared/dist/react/index.mjs:2075-2205` (`useReverification` and `createReverificationHandler`):
     - `resolveResult` (lines `2079-2088`) intercepts `ClerkAPIResponseError` with code `"session_reverification_required"` (line `2075`) and converts it to a reverification hint.
     - When no `options.onNeedsReverification` callback is supplied (line `2112` — which was the case in `PrivilegedVerification.tsx:21-22`), `createReverificationHandler` creates a deferred promise (`createDeferredPromise()`, line `2103`), calls `params.openUIComponent?.({ level, afterVerification: complete, afterVerificationCancelled: cancel })` where `openUIComponent` is `useClerk().__internal_openReverification` (lines `2117-2121`, `2190`, `2200`), and awaits `resolvers.promise` (line `2130`).
     - That opens an external Clerk dialog outside the step-up `<form>` — or stalls forever if `__internal_openReverification` is absent or never settles.
3. **Path (c) is unguarded on base:** none of the Clerk calls in `PrivilegedVerification.tsx` had a timeout bound.

All three paths are fixed.

## 2. Work items

### A-1 · `complete` is not proof of a second factor — **closed**
- **Changed:**
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx`: added `hasVerifiedSecondFactor` and guarded `verification.status === "complete"` in `start()` so it only calls `complete()` when `user.totpEnabled` is true or the session/verification reports a verified second factor (`secondFactorVerification.status === "verified"` or `factorVerificationAge[1] >= 0`); otherwise execution continues to authenticator enrollment. Post-enrollment and post-challenge `complete()` calls are unchanged, and `services/identity-svc` remains the sole authority for AIVO session upgrade.
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.test.tsx`: added cases for `complete` at start with no enrolled factor (continues to enrollment), `complete` at start with an enrolled freshly verified factor (releases), and `complete` at start with another verified second factor on the session (releases).
- **Proof & fail-on-base:** `continues to authenticator enrollment when startVerification answers complete without an enrolled second factor` failed on detached worktree at base `748307f1` (called `onVerified` instead of calling `createTOTP` and rendering the setup key) and passes on this branch.
- **Not verified:** live Clerk Frontend API response payload shape on `staging.aivolearning.com`.

### A-2 · No silent loop — **closed**
- **Changed:**
  - `apps/web/src/components/auth/clerk/ExchangeRunner.tsx`: added `mfaRejectedAfterStepUp` state and `mfaSubmittedRef` + `retryAfterMfa` callback; when `runContextExchange` answers `mfa_required` again after `PrivilegedVerification` called `onVerified`, passes `verificationRejected={true}` instead of remounting a pristine first step.
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx`: accepts optional `verificationRejected` prop (default `false`), seeds and syncs error banner state with enabled Continue retry, and suppresses `FocusHeading` mount focus steal when `verificationRejected` is true so focus lands on the banner.
  - `apps/web/src/components/auth/clerk/ExchangeRunner.state-matrix.test.tsx`: merged `messages/access/en.json` into the `next-intl` mock, exposed `useSession`/`useUser` mocks so the real `PrivilegedVerification` runs inside `ExchangeRunner`, and added `mfa_required step-up re-entry guard (A-2)`.
- **Proof & fail-on-base:** `shows the error banner with a retry when the exchange answers mfa_required again after onVerified` failed on detached worktree at base `748307f1` (`q("auth-error-banner")` was `null`) and passes on this branch.
- **Not verified:** live staging round-trip with `identity-svc`.

### A-3 · Every Clerk call is bounded — **closed**
- **Changed:**
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx`: exported `STEP_UP_CALL_TIMEOUT_MS = 10_000` (matching `CodeVerifyScreen.tsx:34` `VERIFY_TIMEOUT_MS = 10_000` so two sequential calls stay well inside J10's 30 s wait), added `StepUpTimeoutError` and `boundCall` with unmount timer cleanup, and wrapped `startVerification`, `createTOTP`, `verifyTOTP`, `attemptSecondFactorVerification`, and `getToken`. Rethrows `StepUpTimeoutError` immediately in `start()` even when `!user.totpEnabled`. `Button` exposes `aria-busy={busy}` and `disabled` while in flight.
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.test.tsx`: added fake-timer timeout tests and `aria-busy` assertions for `startVerification`, `createTOTP`, `verifyTOTP`, and `attemptSecondFactorVerification`.
- **Proof & fail-on-base:** all four timeout tests failed on detached worktree at base `748307f1` (no alert rendered and button stayed busy) and pass on this branch.
- **Not verified:** real stalled network sockets against Clerk FAPI.

### A-4 · Reverification stays inside the form — **closed**
- **Changed:**
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx`: removed `useReverification` import and wrappers; calls `user.createTOTP()` and `user.verifyTOTP({ code })` directly under `boundCall`, detects `session_reverification_required` and `reverification_cancelled` (`isReverificationCancelledError` / Clerk error code), and renders an in-form error banner with a clear next step.
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.test.tsx`: replaced the `useReverification: (action) => action` identity mock with a spy asserted never to be called, and added tests for `session_reverification_required` rejecting on `createTOTP` and `verifyTOTP`.
- **Proof & fail-on-base:** both reverification tests failed on detached worktree at base `748307f1` (base invoked `useReverification` and did not render the in-form reverification banner) and pass on this branch.
- **Not verified:** live Clerk stale-session reverification rejection on staging.

### A-5 · Errors a person can act on — **closed**
- **Changed:**
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx`: added `StepUpErrorKind` classification (`unavailable`, `incorrect_code`, `reverification`, `service`) mapping to `auth.mfa.enrollmentUnavailable`, existing `auth.mfa.incorrect`, `auth.mfa.reverificationRequired`, and `auth.access.service`; passes `error` to `OtpInput` on rejected codes (`aria-invalid="true"`); moves focus to a `tabIndex={-1}` wrapper around `<Banner tone="error">` (`role="alert"`) whenever an error appears or mounts with `verificationRejected`.
  - `apps/web/messages/en.json`: added `auth.mfa.enrollmentUnavailable` and `auth.mfa.reverificationRequired` (plain copy, no error codes, no vendor names).
  - `apps/web/messages/{ar,de,es,fr,hi,ja,ko,pt,zh}.json`: added matching `auth.mfa.enrollmentUnavailable` and `auth.mfa.reverificationRequired` keys in the same commit (**unreviewed machine translation** across all 9 non-English locales).
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.test.tsx`: added tests for `feature_not_enabled`, missing `secret`, `form_code_incorrect`, unknown errors (`access.service`), mount-time banner focus, and 10-locale copy hygiene.
- **Proof & fail-on-base:** all five A-5 error/focus tests and the 10-locale copy test failed on detached worktree at base `748307f1` (base always rendered `access.service`, never moved focus to the banner, and lacked the new catalog keys) and pass on this branch.
- **Not verified:** screen-reader audio output with VoiceOver/NVDA (verified DOM `role="alert"` and `document.activeElement` in jsdom and Chromium).

### A-6 · Tests — **closed**
- **Changed:**
  - `apps/web/src/components/auth/clerk/PrivilegedVerification.test.tsx`: expanded from 2 tests to 18 hermetic tests covering all required cases in A-6 plus timeouts on all four Clerk step-up calls, enrollment code rejection, focus management, and 10-locale copy hygiene.
- **Proof & fail-on-base:** copied `PrivilegedVerification.test.tsx` and `ExchangeRunner.state-matrix.test.tsx` onto an untouched detached `git worktree` at `748307f1` and ran `vitest run`: **16 tests failed** (every new defect-proving test across A-1 through A-6, plus the enrollment test because base relied on `useReverification`) and 32 passed (the 29 pre-existing `ExchangeRunner` tests, the 1 pre-existing challenge test, and the 2 positive release non-regression checks). On this branch, all **48 of 48** pass.
- **Not verified:** nothing beyond jsdom + local browser verification below.

### A-7 · J10 helper diagnostics only — **closed**
- **Changed:**
  - `e2e/utils/clerk-journey.ts`: inside `completePrivilegedStepUp` only (`lines 1168-1228`), kept the exact `codeInput.or(refusal)` locator, 30-second bound, and `toBeVisible` assertion. Added a `page.on("response", ...)` listener around the start click that records only HTTP statuses for pathname `/api/auth/clerk/session` (cleaned up in `finally`). On timeout/error, attaches `j10-step-up-start-diagnostics.json` (and appends the non-secret JSON snapshot to the thrown error message) recording `formVisible`, `step`, `codeFieldPresent`, `setupKeyPresent`, `errorBannerVisible`, `continueButton` (`present`, `disabled`, `ariaBusy`), `clerkDialogPresent`, and `exchangeResponsesAfterClick` (`count`, `statuses`). No setup key text, tokens, secrets, or response bodies are ever read or attached.
- **Proof & fail-on-base:** verified via `NODE_OPTIONS="--max-old-space-size=4096" pnpm --dir e2e typecheck` (including `typecheck-guards.mjs`) and `node --test e2e/utils/*.test.ts` (122/122 pass). No separate unit test file was added in `e2e/utils/` to stay strictly within the declared file lane (`e2e/utils/clerk-journey.ts`, `completePrivilegedStepUp` only).
- **Not verified:** live timeout attachment capture inside a staging Playwright run.

### A-8 · Write down the instance prerequisite — **closed**
- **Changed:**
  - `docs/auth/account-entry-v2-release.md`: expanded deployment step 2 to specify that **Authenticator application (TOTP)** multi-factor must be enabled on the target Clerk instance, where operators check it (**Clerk Dashboard → Configure → User & Authentication → Multi-factor → Authenticator application**), the failure mode when disabled (`mfa_required` followed by enrollment unavailable), and the Decision D2 release step to enable it on staging first and match production before `AIVO_AUTH_ENTRY_V2=true` ships there.
- **Proof:** documentation change reviewed against D2 and Clerk SDK `TOTPResource` documentation (`user.d.ts:303-313`).
- **Not verified:** staging or production Clerk dashboard settings (per rules, neither instance was accessed).

## 3. Commands run (baseline vs final)

Baseline recorded on untouched integration branch (`9746b5a0535068d35d967714186c9b3e78429769`, after `pnpm install --frozen-lockfile`, `pnpm turbo build --filter="./packages/*"`, and standalone `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --no-package-lock --no-audit --no-fund` in `e2e/`). Final recorded at `71e15621c7d245c1534c54af3ed67af601522d3e`.

| Command | Baseline | Final |
|---|---|---|
| `pnpm --filter @aivo/web typecheck` (default 2 GB Node heap) | Exit 134 (V8 heap OOM at ~2046 MB) | Not re-run at 2 GB |
| `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web typecheck` | Exit 0 (0 errors) | Exit 0 (0 errors) |
| `pnpm --filter @aivo/web exec vitest run src/components/auth/clerk` | Exit 0 — 15 files, 140 passed, 0 failed (`PrivilegedVerification`: 2, `ExchangeRunner.state-matrix`: 29) | Exit 0 — 15 files, 158 passed, 0 failed (`PrivilegedVerification`: 18, `ExchangeRunner.state-matrix`: 30; +1 from Devin's `AccessInvitation.test.tsx` on integration branch) |
| `pnpm --filter @aivo/web lint` | Exit 0 — 0 errors (pre-existing warnings only; admin anti-mock 53 files pass; api-no-fabricated-success 163 sites pass) | Exit 0 — 0 errors (no new warnings; admin anti-mock 53 files pass; api-no-fabricated-success 163 sites pass) |
| `pnpm --filter @aivo/e2e typecheck` | Exit 0 — `No projects matched the filters` (`e2e` is outside `pnpm-workspace.yaml`) | Same (workspace filter does not include `e2e`) |
| `pnpm --dir e2e typecheck` (default 2 GB Node heap) | Exit 134 (V8 heap OOM at ~2043 MB) | Not re-run at 2 GB |
| `NODE_OPTIONS="--max-old-space-size=4096" pnpm --dir e2e typecheck` | Exit 0 (`tsc --noEmit` + `typecheck-guards: OK`) | Exit 0 (`tsc --noEmit` + `typecheck-guards: OK`) |
| `pnpm --filter @aivo/web i18n:check -- --namespaces auth --strict` | Exit 0 — 0 issues across 9 locales (non-strict at baseline) | Exit 0 — 0 issues across 9 locales (`--strict`) |
| `node --test e2e/utils/*.test.ts` | 122 passed, 0 failed (after pull) | 122 passed, 0 failed |
| Base-failure proof: `vitest run PrivilegedVerification.test.tsx ExchangeRunner.state-matrix.test.tsx` on detached worktree at `748307f1` | N/A | Exit 1 — 2 files failed, 16 failed, 32 passed |
| `npx commitlint --from 9ae54181 --to HEAD` | N/A | Exit 0 (all commits conform to Conventional Commits) |

### Local browser verification (Clerk mocked at module boundary)

Ran a scratch Vite harness outside the repository (`vite --config <scratch>/step-up-preview/vite.config.mjs` on `http://127.0.0.1:4173`, stopped after verification) importing the real `apps/web/src/components/auth/clerk/PrivilegedVerification.tsx` and real `apps/web/messages/{en,access/en}.json`, with `@clerk/nextjs`, `@clerk/nextjs/errors`, `next-intl`, and `next/link` mocked at the module boundary. Exercised all six states in Chromium with zero console or page errors:

1. **A-1 (`startVerification` returns `complete`, `totpEnabled: false`, `factorVerificationAge: [0, -1]`):** clicking Continue rendered the setup key `JBSWY3DPEHPK3PXP` and `#otp-input` (`6-digit adult verification code`), no alert banner, `onVerified calls: 0`, Continue disabled until 6 digits entered.
2. **A-2 (`verificationRejected={true}`):** mounted immediately with `role="alert"` banner `"We couldn’t finish that just now. Try again."`, focus landed on the `tabindex="-1"` banner wrapper containing `[role="alert"]`, Continue enabled (`disabled=false`, `aria-busy="false"`).
3. **A-4 (`createTOTP` rejects with `session_reverification_required`):** clicking Continue rendered `role="alert"` inside `<form>` with `"Your sign-in needs a fresh confirmation before setting up an authenticator app. Sign in again and try once more."`, zero external dialogs (`dialog` count = 0), focus on banner wrapper, Continue re-enabled.
4. **A-5 (`createTOTP` rejects with `feature_not_enabled`):** clicking Continue rendered `role="alert"` with `"Two-step authenticator setup isn't available for this account right now. Contact your administrator or support for help."`, focus on banner wrapper, Continue re-enabled.
5. **A-5 (`attemptSecondFactorVerification` rejects with `form_code_incorrect`):** after entering `123456` and clicking Continue, rendered `role="alert"` with `"That code didn't match. Check it and try again."`, `#otp-input` had `aria-invalid="true"`, focus on banner wrapper, Continue re-enabled.
6. **A-3 (`startVerification` never settles):** immediately after clicking Continue, button showed `aria-busy="true"` and `disabled=true` with no alert; after the 10-second `STEP_UP_CALL_TIMEOUT_MS` bound elapsed, rendered `role="alert"` with `"We couldn’t finish that just now. Try again."`, focus moved to the banner wrapper, and button returned to `aria-busy="false"` and `disabled=false`.

## 4. Requests for the lead

1. **Localization review:** All 9 non-English translations added in `apps/web/messages/{ar,de,es,fr,hi,ja,ko,pt,zh}.json` for `auth.mfa.enrollmentUnavailable` and `auth.mfa.reverificationRequired` are **unreviewed machine translations**; schedule native review before GA.
2. **Verification command note:** `pnpm --filter @aivo/e2e typecheck` exits 0 without checking anything because `e2e/` is intentionally outside `pnpm-workspace.yaml`. Use `NODE_OPTIONS="--max-old-space-size=4096" pnpm --dir e2e typecheck` (after installing standalone `e2e` deps) to actually typecheck `e2e`.
3. **Optional A-7 unit test:** If you want a dedicated `node:test` unit test for `completePrivilegedStepUp`'s diagnostic attachment, add one in `e2e/utils/` (kept out of this lane because our `e2e` lane was restricted to `completePrivilegedStepUp` in `e2e/utils/clerk-journey.ts`).

## 5. Predicted staging behaviour

- **Journey J10 (`clerk-adult-journeys.spec.ts::J10` — district staff controlled pre-link):**
  - **If Clerk Authenticator application (TOTP) MFA is enabled on the staging Clerk instance (Decision D2 completed before the run):** J10 passes. After first-factor email-OTP sign-in, `/api/auth/clerk/session` returns `403 mfa_required`, "Confirm it's you" opens, clicking Continue ignores a factorless `complete` from `startVerification` and calls `user.createTOTP()`, renders the setup key and `#otp-input`, `verifyTOTP` succeeds, Clerk issues a fresh TOTP challenge, `attemptSecondFactorVerification` completes, and `/api/auth/clerk/session` answers `200` with `DISTRICT_ADMIN` and lands on `/admin` or `/context`.
  - **If Clerk Authenticator application (TOTP) MFA is NOT yet enabled on the staging Clerk instance:** J10 fails promptly at `the step-up was refused at start: "Two-step authenticator setup isn't available for this account right now. Contact your administrator or support for help."` (within seconds, not a 30-second blank timeout). That proves the remaining blocker is the D2 Clerk dashboard setting, not this code.
  - **What would show instead if our diagnosis is wrong:**
    - If J10 fails at `refused at start` with `"Your sign-in needs a fresh confirmation before setting up an authenticator app. Sign in again and try once more."`, then Clerk demanded reverification even for a freshly signed-in session during `createTOTP` (requiring an in-form first-factor reverification step rather than sign-in restart).
    - If J10 fails at `refused at start` with `"We couldn’t finish that just now. Try again."`, then either a Clerk call hung past 10 s, rejected with an unmapped error code, or `identity-svc` returned `403 mfa_required` again after `onVerified`.
    - If J10 still hits the 30-second timeout in `completePrivilegedStepUp`, the new `j10-step-up-start-diagnostics.json` attachment and appended error line will state the exact form step, `continueButton.ariaBusy`/`disabled`, `clerkDialogPresent`, and `exchangeResponsesAfterClick` statuses directly in the job log.

## 6. New gaps found and not fixed (out of lane)

1. **`apps/web/src/components/auth/clerk/AccessSecurity.tsx:85-119`:** wraps `updateContact`, `savePassword`, and `endDevice` in bare `useReverification(...)` with no `onNeedsReverification` callback and no call timeout. Under the same `@clerk/shared@4.29.1` behavior found in A-4, a `session_reverification_required` response there will also depend on an external Clerk modal or hang if none is mounted.
2. **`apps/web/src/components/auth/clerk/ExchangeRunner.tsx:221`:** pre-existing ESLint warning (`react-hooks/exhaustive-deps`: unnecessary dependency `router` in `run`'s `useCallback`). Left untouched to keep `ExchangeRunner.tsx` edits strictly scoped to the A-2 re-entry guard.
3. **Node default 2 GB heap limit for full typechecks:** both `pnpm --filter @aivo/web typecheck` and `pnpm --dir e2e typecheck` OOM under Node's default ~2 GB heap and require `NODE_OPTIONS="--max-old-space-size=4096"` (or `6144` for `@aivo/web`).
