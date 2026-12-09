# Account access verification

[Before and after captures](README.md)

The six checks used cumulative source snapshots in a partial workspace with focused dependencies. Web runs use Vitest, including PGlite integration tests and invitation tests with mocked transport. Mobile runs use Jest and React Native Testing Library. These are local results. The command output excerpts omit machine paths, warnings and unrelated console output.

| Slice | Source through | Distinct web tests passed | Mobile tests passed | Playwright collected | Playwright executed |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. Shared access system | `a1bf3cf3` | 464 | 17 | 16 | 0 |
| 2. Adult entry | `7ba5b1a3` | 464 | 17 | 16 | 0 |
| 3. Recovery and security | `2354710f` | 464 | 17 | 16 | 0 |
| 4. Invitations and codes | `21cac988` | 464 | 17 | 16 | 0 |
| 5. Learner entry | `c08540db` | 471 | 17 | 16 | 0 |
| 6. Mobile | `0673d08e` | 471 | 19 + 1 Arabic | 16 | 0 |

Five AuthAppPrompt tests ran in both the general and learner suites. The table counts each once. The last two web runs include seven new guardian reset tests. The final mobile run includes two new PIN keyboard checks. One additional Arabic language test ran separately. No existing test was edited.

Playwright could list the specs. The configured web server failed before the first test in every run because the local snapshot lacks a workspace dependency. This does not establish a defect in the complete repository. A full workspace type check also remains unverified. No authenticated provider exchange, production PIN write or native device journey was performed.

## Reproduce in a complete checkout

Use the repository's standard workspace setup and test environment. From apps/web run `pnpm exec vitest run` with the paths in the final web output below. From apps/mobile run `pnpm run test:components -- --runInBand --runTestsByPath` with the listed Jest paths. From e2e run the following command with and without `--list`.

```sh
pnpm exec playwright test tests/auth-rbac.spec.ts tests/parent-pin-handoff.spec.ts tests/ui/learner-signin-journey.ui.spec.ts
```

## 1. Shared access system

<details>
<summary>Show recorded output for slice 1</summary>

Web access

```text
 Test Files  31 passed (31)
      Tests  315 passed (315)
   Duration  12.21s (transform 2.68s, setup 0ms, collect 9.08s, tests 4.15s, environment 13.71s, prepare 2.06s)
```

Learner and database

```text
 Test Files  6 passed (6)
      Tests  69 passed (69)
   Duration  12.95s (transform 2.53s, setup 0ms, collect 7.52s, tests 11.46s, environment 2.15s, prepare 370ms)
```

Session

```text
 Test Files  2 passed (2)
      Tests  17 passed (17)
   Duration  1.02s (transform 500ms, setup 0ms, collect 943ms, tests 52ms, environment 0ms, prepare 137ms)
```

Invitation

```text
 Test Files  3 passed (3)
      Tests  68 passed (68)
   Duration  17.02s (transform 7.38s, setup 0ms, collect 14.16s, tests 8.15s, environment 2.08s, prepare 186ms)
```

Mobile

```text
Test Suites: 3 passed, 3 total
Tests:       17 passed, 17 total
Time:        2.785 s, estimated 6 s
```

Playwright collection

```text
Total: 16 tests in 3 files
```

Playwright launch

```text
[WebServer] [ERR_PNPM_WORKSPACE_PKG_NOT_FOUND] In apps/web: "@aivo/aac-bridge@workspace:*" is in the dependencies but no package named "@aivo/aac-bridge" is present in the workspace
Error: Process from config.webServer was not able to start. Exit code: 1
```

</details>

## 2. Adult entry

<details>
<summary>Show recorded output for slice 2</summary>

Web access

```text
 Test Files  31 passed (31)
      Tests  315 passed (315)
   Duration  15.63s (transform 3.71s, setup 0ms, collect 12.02s, tests 5.63s, environment 18.65s, prepare 2.49s)
```

Learner and database

```text
 Test Files  6 passed (6)
      Tests  69 passed (69)
   Duration  11.68s (transform 2.56s, setup 0ms, collect 7.17s, tests 8.64s, environment 4.49s, prepare 418ms)
```

Session

```text
 Test Files  2 passed (2)
      Tests  17 passed (17)
   Duration  1.66s (transform 553ms, setup 0ms, collect 1.04s, tests 64ms, environment 0ms, prepare 164ms)
```

Invitation

```text
 Test Files  3 passed (3)
      Tests  68 passed (68)
   Duration  17.30s (transform 7.98s, setup 0ms, collect 13.90s, tests 8.53s, environment 2.18s, prepare 195ms)
```

Mobile

```text
Test Suites: 3 passed, 3 total
Tests:       17 passed, 17 total
Time:        10.579 s
```

Playwright collection

```text
Total: 16 tests in 3 files
```

Playwright launch

```text
[WebServer] [ERR_PNPM_WORKSPACE_PKG_NOT_FOUND] In apps/web: "@aivo/aac-bridge@workspace:*" is in the dependencies but no package named "@aivo/aac-bridge" is present in the workspace
Error: Process from config.webServer was not able to start. Exit code: 1
```

</details>

## 3. Recovery and security

<details>
<summary>Show recorded output for slice 3</summary>

Web access

```text
 Test Files  31 passed (31)
      Tests  315 passed (315)
   Duration  13.03s (transform 2.55s, setup 0ms, collect 9.98s, tests 4.37s, environment 15.66s, prepare 2.08s)
```

Learner and database

```text
 Test Files  6 passed (6)
      Tests  69 passed (69)
   Duration  12.44s (transform 2.49s, setup 0ms, collect 7.04s, tests 10.09s, environment 3.66s, prepare 551ms)
```

Session

```text
 Test Files  2 passed (2)
      Tests  17 passed (17)
   Duration  1.61s (transform 971ms, setup 0ms, collect 1.94s, tests 59ms, environment 20ms, prepare 238ms)
```

Invitation

```text
 Test Files  3 passed (3)
      Tests  68 passed (68)
   Duration  15.38s (transform 6.50s, setup 0ms, collect 11.05s, tests 7.72s, environment 2.24s, prepare 185ms)
```

Mobile

```text
Test Suites: 3 passed, 3 total
Tests:       17 passed, 17 total
Time:        9.007 s
```

Playwright collection

```text
Total: 16 tests in 3 files
```

Playwright launch

```text
[WebServer] [ERR_PNPM_WORKSPACE_PKG_NOT_FOUND] In apps/web: "@aivo/aac-bridge@workspace:*" is in the dependencies but no package named "@aivo/aac-bridge" is present in the workspace
Error: Process from config.webServer was not able to start. Exit code: 1
```

</details>

## 4. Invitations and codes

<details>
<summary>Show recorded output for slice 4</summary>

Web access

```text
 Test Files  31 passed (31)
      Tests  315 passed (315)
   Duration  18.40s (transform 3.99s, setup 0ms, collect 15.34s, tests 8.23s, environment 20.82s, prepare 2.45s)
```

Learner and database

```text
 Test Files  6 passed (6)
      Tests  69 passed (69)
   Duration  16.09s (transform 4.15s, setup 0ms, collect 11.81s, tests 12.64s, environment 3.31s, prepare 799ms)
```

Session

```text
 Test Files  2 passed (2)
      Tests  17 passed (17)
   Duration  1.85s (transform 706ms, setup 0ms, collect 1.59s, tests 99ms, environment 0ms, prepare 160ms)
```

Invitation

```text
 Test Files  3 passed (3)
      Tests  68 passed (68)
   Duration  17.88s (transform 7.68s, setup 0ms, collect 13.24s, tests 9.21s, environment 1.84s, prepare 625ms)
```

Mobile

```text
Test Suites: 3 passed, 3 total
Tests:       17 passed, 17 total
Time:        11.106 s
```

Playwright collection

```text
Total: 16 tests in 3 files
```

Playwright launch

```text
[WebServer] [ERR_PNPM_WORKSPACE_PKG_NOT_FOUND] In apps/web: "@aivo/aac-bridge@workspace:*" is in the dependencies but no package named "@aivo/aac-bridge" is present in the workspace
Error: Process from config.webServer was not able to start. Exit code: 1
```

</details>

## 5. Learner entry

<details>
<summary>Show recorded output for slice 5</summary>

Web access

```text
 Test Files  31 passed (31)
      Tests  315 passed (315)
   Duration  19.07s (transform 4.84s, setup 0ms, collect 15.00s, tests 7.84s, environment 20.78s, prepare 3.30s)
```

Learner and database

```text
 Test Files  7 passed (7)
      Tests  76 passed (76)
   Duration  11.37s (transform 2.43s, setup 0ms, collect 6.55s, tests 7.99s, environment 2.77s, prepare 966ms)
```

Session

```text
 Test Files  2 passed (2)
      Tests  17 passed (17)
   Duration  852ms (transform 449ms, setup 0ms, collect 875ms, tests 47ms, environment 0ms, prepare 188ms)
```

Invitation

```text
 Test Files  3 passed (3)
      Tests  68 passed (68)
   Duration  17.81s (transform 6.95s, setup 0ms, collect 13.36s, tests 9.07s, environment 1.91s, prepare 201ms)
```

Mobile

```text
Test Suites: 3 passed, 3 total
Tests:       17 passed, 17 total
Time:        12.685 s
```

Playwright collection

```text
Total: 16 tests in 3 files
```

Playwright launch

```text
[WebServer] [ERR_PNPM_WORKSPACE_PKG_NOT_FOUND] In apps/web: "@aivo/aac-bridge@workspace:*" is in the dependencies but no package named "@aivo/aac-bridge" is present in the workspace
Error: Process from config.webServer was not able to start. Exit code: 1
```

</details>

## 6. Mobile

<details>
<summary>Show recorded output for slice 6</summary>

Web access

```text
 ✓ src/components/invite/AcceptInviteClient.test.tsx (16 tests) 708ms
 ✓ src/components/auth/clerk/ExchangeRunner.state-matrix.test.tsx (30 tests) 334ms
 ✓ src/components/auth/clerk/PrivilegedVerification.test.tsx (19 tests) 1250ms
 ✓ src/components/auth/clerk/UnifiedStart.test.tsx (18 tests) 264ms
 ✓ src/components/auth/clerk/EmailEntry.test.tsx (10 tests) 475ms
 ✓ src/components/auth/clerk/PhoneEntry.test.tsx (14 tests) 479ms
 ✓ src/components/auth/clerk/CallbackScreen.test.tsx (11 tests) 89ms
 ✓ src/components/auth/clerk/IdentityReview.test.tsx (7 tests) 87ms
 ✓ src/app/accept-invite/__tests__/recipient-routing.test.tsx (8 tests) 69ms
 ✓ src/components/auth/__tests__/AuthAppPrompt.test.tsx (5 tests) 110ms
 ✓ src/components/auth/clerk/WelcomeScreen.test.tsx (7 tests) 163ms
 ✓ src/components/auth/clerk/AccessEntry.test.tsx (9 tests) 227ms
 ✓ src/components/auth/clerk/EmailVerify.test.tsx (4 tests) 76ms
 ✓ src/components/auth/clerk/AccessSecurity.test.tsx (7 tests) 762ms
 ✓ src/components/auth/clerk/AccessInvitation.test.tsx (12 tests) 513ms
 ✓ src/components/auth/clerk/PhoneVerify.test.tsx (3 tests) 76ms
 ✓ src/lib/auth/__tests__/context-memory.test.ts (11 tests) 10ms
 ✓ src/components/auth/clerk/PasswordScreen.test.tsx (4 tests) 92ms
 ✓ src/lib/auth/__tests__/clerk-csp.test.ts (14 tests) 9ms
 ✓ src/lib/auth/__tests__/webauthn-browser.test.ts (8 tests) 7ms
 ✓ src/lib/auth/__tests__/capabilities.test.ts (16 tests) 14ms
 ✓ src/components/auth/clerk/AuthRouteReentryGuard.test.tsx (4 tests) 46ms
 ✓ src/lib/auth/learner-pin-remote.test.ts (7 tests) 17ms
 ✓ src/components/auth/__tests__/signout-forgets-unsaved-child.test.tsx (3 tests) 131ms
 ✓ src/lib/auth/__tests__/signed-return.test.ts (19 tests) 24ms
 ✓ src/lib/auth/__tests__/capability-diagnostics.test.ts (5 tests) 10ms
 ✓ src/lib/auth/__tests__/provider-mode.test.ts (18 tests) 8ms
 ✓ src/lib/auth/__tests__/auth-analytics.test.ts (11 tests) 5ms
 ✓ src/lib/auth/__tests__/cookie-crypto-fail-closed.test.ts (8 tests) 14ms
 ✓ src/lib/auth/__tests__/district-invite-link.test.ts (3 tests) 4ms
 ✓ src/lib/auth/__tests__/support-ref.test.ts (4 tests) 3ms
 Test Files  31 passed (31)
      Tests  315 passed (315)
   Duration  13.75s (transform 3.19s, setup 0ms, collect 11.17s, tests 6.07s, environment 14.08s, prepare 2.24s)
```

Learner and database

```text
 ✓ src/components/auth/__tests__/AuthAppPrompt.test.tsx (5 tests) 61ms
 ✓ src/components/auth/LearnerProfileForm.test.tsx (30 tests) 638ms
 ✓ src/components/auth/GuardianPinReset.test.tsx (7 tests) 942ms
 ✓ src/app/learner/pin/__tests__/page.test.tsx (4 tests) 11ms
 ✓ src/lib/auth/learner-return-to.test.ts (17 tests) 3455ms
 ✓ src/lib/auth/sign-in-learner.test.ts (6 tests) 3786ms
 ✓ src/app/(auth)/signin/learner/__tests__/learner-signin-guard.test.tsx (7 tests) 4ms
 Test Files  7 passed (7)
      Tests  76 passed (76)
   Duration  11.51s (transform 3.49s, setup 0ms, collect 7.66s, tests 8.90s, environment 2.69s, prepare 389ms)
```

Session

```text
 ✓ src/lib/auth/__tests__/session-integrity.test.ts (10 tests) 35ms
 ✓ src/lib/auth/__tests__/auth-no-store.test.ts (7 tests) 15ms
 Test Files  2 passed (2)
      Tests  17 passed (17)
   Duration  1.73s (transform 774ms, setup 0ms, collect 1.28s, tests 50ms, environment 1ms, prepare 651ms)
```

Invitation

```text
 ✓ src/components/invite/AcceptInviteView.test.tsx (5 tests) 727ms
 ✓ src/components/invite/AcceptInviteClient.i18n.test.tsx (60 tests) 7840ms
 ✓ src/components/invite/AcceptInviteClient.unverified.test.tsx (3 tests) 286ms
 Test Files  3 passed (3)
      Tests  68 passed (68)
   Duration  16.85s (transform 7.25s, setup 0ms, collect 12.83s, tests 8.85s, environment 1.83s, prepare 189ms)
```

Mobile

```text
PASS src/__tests__/components/account-entry.test.tsx (8.585 s)
PASS src/__tests__/components/otp-input.test.tsx
PASS src/__tests__/components/pin-pad-retry.test.tsx
PASS src/__tests__/components/access-pin-keyboard.test.tsx
Test Suites: 4 passed, 4 total
Tests:       19 passed, 19 total
Time:        11.035 s
```

Mobile Arabic

```text
PASS src/__tests__/components/account-entry-language.test.tsx
Test Suites: 1 passed, 1 total
Tests:       1 passed, 1 total
Time:        4.886 s
```

Playwright collection

```text
Listing tests:
  [api] › auth-rbac.spec.ts:21:9 › RBAC — unauthenticated is 401 › GET /api/brain/master → 401 without session
  [api] › auth-rbac.spec.ts:21:9 › RBAC — unauthenticated is 401 › GET /api/brain/fleet → 401 without session
  [api] › auth-rbac.spec.ts:21:9 › RBAC — unauthenticated is 401 › GET /api/devices → 401 without session
  [api] › auth-rbac.spec.ts:21:9 › RBAC — unauthenticated is 401 › GET /api/progress/liam/bkt → 401 without session
  [api] › auth-rbac.spec.ts:21:9 › RBAC — unauthenticated is 401 › GET /api/learn/surfaces/liam → 401 without session
  [api] › auth-rbac.spec.ts:21:9 › RBAC — unauthenticated is 401 › GET /api/learn/special-needs/liam → 401 without session
  [api] › auth-rbac.spec.ts:42:9 › RBAC — wrong role is 403 › GET /api/brain/master as learner → 403 (learner lacks brain:read)
  [api] › auth-rbac.spec.ts:42:9 › RBAC — wrong role is 403 › GET /api/devices as teacher → 403 (device:manage is admin-only)
  [api] › auth-rbac.spec.ts:42:9 › RBAC — wrong role is 403 › GET /api/progress/liam/bkt as learner → 403 (learner lacks progress:read)
  [api] › parent-pin-handoff.spec.ts:30:7 › learner-profile layout links the PIN gate with liam's own identity
  [api] › parent-pin-handoff.spec.ts:30:7 › learner-profile layout links the PIN gate with maya's own identity
  [api] › parent-pin-handoff.spec.ts:48:5 › the profile layout is auth-gated (no PIN-gate link leaks to anonymous)
  [ui-chromium] › ui/learner-signin-journey.ui.spec.ts:46:7 › learner PIN login journey (real browser) › learner signs in through the profile tile + PIN pad and lands on their home
  [ui-chromium] › ui/learner-signin-journey.ui.spec.ts:85:7 › learner PIN login journey (real browser) › a wrong PIN shows the honest bad-PIN alert and never mints a session
  [ui-chromium] › ui/learner-signin-journey.ui.spec.ts:105:7 › adult sign-in fails closed without identity-svc (real browser) › submitting email+password surfaces the unavailable alert and mints NO session
  [ui-chromium] › ui/learner-signin-journey.ui.spec.ts:124:7 › signed-out protection (real browser) › visiting /learner with no session redirects to sign-in
Total: 16 tests in 3 files
```

Playwright launch

```text
[WebServer] [ERR_PNPM_WORKSPACE_PKG_NOT_FOUND] In apps/web: "@aivo/aac-bridge@workspace:*" is in the dependencies but no package named "@aivo/aac-bridge" is present in the workspace
Error: Process from config.webServer was not able to start. Exit code: 1
```

</details>

## Localized return check

A separate static render of ParentShell with stubbed navigation, identity and context dependencies checked the final localized path adjustment. It checked whether navigation was included and that the child content rendered once. This check does not exercise authorization.

```text
PASS /parent/home pinReset=1 accessV2=true navigation=false
PASS /ar/parent/home/ pinReset=1 accessV2=true navigation=false
PASS /parent/home (no query) accessV2=true navigation=true
PASS /parent/home pinReset=1 accessV2=false navigation=true
PASS /parent/security pinReset=1 accessV2=true navigation=true
```
