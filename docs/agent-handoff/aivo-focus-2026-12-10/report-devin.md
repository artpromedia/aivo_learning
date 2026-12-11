# Handoff Report — Devin Lane (AIVO Focus, 2026-12-10)

## 1. Commits and SHAs

- **Base SHA:** `05f14d466326d62e0383aab9560ea9437d6628f5`
- **Local branch:** `focus/devin` (not pushed; no PR opened)
- **Implementation tip SHA (before this report commit):** `ea67ce7c6`
- **Commits in patch order:**
  1. `608964b3a` — `test(focus): add hermetic browser journeys for strict Focus lock` (D-1)
  2. `41129eb37` — `test(focus): add lifecycle tests for useBrowserFocusSession` (D-2)
  3. `33da5b5df` — `test(focus): read staging tutor from manifest and label lesson prerequisite failures` (D-3)
  4. `05487a92b` — `test(focus): expect outcome superseded on same-tab browser Focus replace` (D-4)
  5. `ea67ce7c6` — `fix(mobile): remove raw NUL byte and unused priorLockTaskPackages write in FocusSessionStore` (D-5)
  6. *(final commit)* — `docs(focus): add Devin lane handoff report` (this report)

## 2. Per-Work-Item Status

| Item | Status | Summary |
|---|---|---|
| **D-1** | Done | Added 7 independent hermetic browser journeys in `e2e/tests/ui/focus-strict-lock.ui.spec.ts` exercising real `/learner/stage/nova`, `/api/learn/focus/**`, and `/api/parent/learners/:id/focus/**` routes with no model calls and no route mocks. Proved mutation detection (`409` vs `200`) and reverted mutation. Delivered early in `focus-devin-1.patch`. |
| **D-2** | Done | Extended `apps/web/src/lib/focus/useBrowserFocusSession.test.ts` with 7 lifecycle tests (session start + `sessionStorage` replay, typed denial unprotected behavior, `visibilitychange`/`pageshow`/`online` reconcile, `offline_expiry` adoption, absolute deadline timer, `BroadcastChannel` conflict settlement, hidden-tab reconcile suppression). Hook (`useBrowserFocusSession.ts`) left untouched. |
| **D-3** | Done | Replaced hardcoded `TUTOR_SLUG = "nova"` in `e2e/tests/staging/focus-browser-strict-lock.spec.ts` with `resolveServableTutorSlug()` backed by single constant `LESSON_SERVABLE_ALIAS = "lesson.servable"` in `e2e/utils/focus-staging-prerequisites.ts`. Refuses to run when `lesson.servable` is not verified. Prefixed all prepare failures in `openFreshLesson` and `reloadShell` with `lesson prerequisite, not the Focus lock:`. No timeout, retry, serial block, or test title changed. |
| **D-4** | Done | Updated `e2e/tests/staging/focus-browser-strict-lock.spec.ts` (comment + assertion) and `e2e/tests/ui/focus-strict-lock.ui.spec.ts` (Journey 6) to expect `{ state: "settled", outcome: "superseded", releaseReason: "session_end" }` on same-tab supersede. Checked `LessonShellFocusLifecycle.test.tsx`: its mocks cover adult release and save-and-exit only, not supersede, so no change was needed. |
| **D-5** | Done (compile unverified: no Android SDK) | Removed unused `KEY_PRIOR_PACKAGES` write (and its raw `0x00` NUL byte at line 212) from `FocusSessionStore.kt`. `restorePolicyIfOurs` intentionally removes only `context.packageName` from the current `dpm.getLockTaskPackages(admin)` list so concurrent fleet edits survive release, so the saved package list was dead storage. Scanned all Android `lesson-lock` and iOS `aivo-focus` sources; added `apps/mobile/src/__tests__/focus-native-control-bytes.test.ts`. |

## 3. Changed Files

- `e2e/tests/ui/focus-strict-lock.ui.spec.ts` (new, D-1 + D-4)
- `apps/web/src/lib/focus/useBrowserFocusSession.test.ts` (modified, D-2)
- `e2e/utils/focus-staging-prerequisites.ts` (new, D-3)
- `e2e/utils/focus-staging-prerequisites.test.ts` (new, D-3)
- `e2e/tests/staging/focus-browser-strict-lock.spec.ts` (modified, D-3 + D-4)
- `apps/mobile/modules/lesson-lock/android/src/main/java/com/aivo/lessonlock/FocusSessionStore.kt` (modified, D-5)
- `apps/mobile/src/__tests__/focus-native-control-bytes.test.ts` (new, D-5)
- `docs/agent-handoff/aivo-focus-2026-12-10/report-devin.md` (new, report)

## 4. Proving Tests and What Could Not Be Verified

### Proving tests

- **D-1 full run (before D-4 contract flip):** 7/7 Playwright journeys passed in `ui-chromium` (`2.6m`) against the local web server with PGlite, real seeded learner `liam` / parent `ppl-sarah` / tutor `nova`, and entitlement granted via `POST /api/e2e-fixtures/focus-entitlement`.
- **D-1 regression mutation proof:** Temporarily mutated `apps/web/src/server/services/focus/browserSessions.ts` (`if (current.lockMode === "strict")` -> `if (false && current.lockMode === "strict")`) and ran Journey 2 (`-g "2. strict mode: learner terminal"`). Test failed as expected with `Expected: 409, Received: 200`. Reverted immediately (`git checkout -- apps/web/src/server/services/focus/browserSessions.ts`).
- **D-2:** 11/11 tests in `useBrowserFocusSession.test.ts` pass (4 existing pure tests + 7 new lifecycle tests); 71/71 total across the 5 web Focus test files.
- **D-3:** 4/4 new hermetic tests in `e2e/utils/focus-staging-prerequisites.test.ts` pass; `staging-fixture-chromium` lists exactly 20 tests in 4 files with all 5 Focus titles unchanged.
- **D-5:** Control-byte scan confirmed `FocusSessionStore.kt` byte offset 8813 (`0x00`) was the only raw control byte across all non-`.gradle` source files in `apps/mobile/modules/lesson-lock/android` and `apps/mobile/modules/aivo-focus/ios`. `focus-native-control-bytes.test.ts` (2 tests) passes; 254/254 total mobile Focus/lesson-lock tests pass and `apps/mobile` `tsc --noEmit -p .` exits 0.

### Could not be verified in this lane

- **Staging execution:** Prohibited by lane rules; staging spec changes (D-3, D-4) verified via `e2e typecheck`, `playwright test --list --project=staging-fixture-chromium`, and hermetic helper tests.
- **D-4 supersede runtime behavior:** Server change (`outcome: "released"` -> `outcome: "superseded"`) lives in Antigravity's lane (`browserSessions.ts`). Journey 6 in `focus-strict-lock.ui.spec.ts` and the staging spec now assert `outcome: "superseded"` and must be integrated with Antigravity's patch in the combined PR.
- **Android Kotlin compilation (D-5):** No Android SDK, `kotlinc`, or `gradle` is installed on this VM (only `javac`). Compilation must be verified by the lead's CI compile job.

## 5. Exact Verification Commands and Pass/Fail Counts

### Baseline (on `05f14d466326d62e0383aab9560ea9437d6628f5`, after installing workspace + e2e + mobile deps)

| Command | Result |
|---|---|
| `node --test e2e/utils/*.test.ts` | 122 passed, 0 failed |
| `NODE_OPTIONS=--max-old-space-size=4096 pnpm --dir e2e typecheck` | Pass (exit 0) |
| `(cd e2e && npx playwright test --list --project=staging-fixture-chromium)` | Pass — Total: 20 tests in 4 files |
| `pnpm --filter @aivo/web exec vitest run src/lib/focus src/components/learner/lesson-shell/LessonShellFocusLifecycle.test.tsx` | 5 files, 64 passed, 0 failed |
| `(cd apps/mobile && node --experimental-strip-types --test src/__tests__/*focus*.test.ts src/__tests__/*lesson-lock*.test.ts)` | 252 passed, 0 failed *(note: `pnpm --filter @aivo/mobile` returns no matching workspace because `apps/mobile` is outside the pnpm workspace)* |
| `pnpm audit:focus-truth` | PASS (`total=0 P0=0 P1=0 P2=0 P3=0`, 5767 files) |

### Final (on `ea67ce7c6`)

| Command | Result |
|---|---|
| `node --test e2e/utils/*.test.ts` | 126 passed, 0 failed (+4) |
| `NODE_OPTIONS=--max-old-space-size=4096 pnpm --dir e2e typecheck` | Pass (exit 0) |
| `(cd e2e && npx playwright test --list --project=staging-fixture-chromium)` | Pass — Total: 20 tests in 4 files |
| `pnpm --filter @aivo/web exec vitest run src/lib/focus src/components/learner/lesson-shell/LessonShellFocusLifecycle.test.tsx` | 5 files, 71 passed, 0 failed (+7) |
| `(cd apps/mobile && node --experimental-strip-types --test src/__tests__/*focus*.test.ts src/__tests__/*lesson-lock*.test.ts)` | 254 passed, 0 failed (+2) |
| `(cd apps/mobile && node_modules/.bin/tsc --noEmit -p .)` | Pass (exit 0) |
| `pnpm audit:focus-truth` | PASS (`total=0 P0=0 P1=0 P2=0 P3=0`, 5768 files) |

### Local UI Spec Command (D-1)

```bash
cd e2e && \
AIVO_FEATURE_FOCUS_SESSIONS=1 \
WEB_TEST_MODE=1 \
FIXTURE_AUTH_TOKEN=local-focus-e2e-token \
E2E_DB_NAMESPACE=focus-strict-lock-local \
npx playwright test tests/ui/focus-strict-lock.ui.spec.ts --project=ui-chromium
```

- **Result (pre-D-4 flip):** 7 passed, 0 failed (`2.6m`).
- **Mutation proof command:** same env + `-g "2. strict mode: learner terminal"` -> failed `Expected: 409, Received: 200`.

## 6. Requests for the Lead

1. **Wire D-1 into Playwright config / CI:** `e2e/tests/ui/focus-strict-lock.ui.spec.ts` requires `AIVO_FEATURE_FOCUS_SESSIONS=1`, `WEB_TEST_MODE=1`, a non-empty `FIXTURE_AUTH_TOKEN` (shared between the web server and the Playwright process so `POST /api/e2e-fixtures/focus-entitlement` succeeds), and an isolated `E2E_DB_NAMESPACE`. It uses the repo's existing seeded `liam` (learner), `ppl-sarah` (parent), and `nova` (tutor) with zero model calls.
2. **Confirm `lesson.servable` alias name (D-3):** `e2e/utils/focus-staging-prerequisites.ts` reads `resolvedId("lesson.servable", "tutorSlug")` behind one constant `LESSON_SERVABLE_ALIAS`. Update only that constant if the controller uses a different alias name.
3. **Integrate D-4 together with Antigravity's D2 server change:** Both `focus-browser-strict-lock.spec.ts` and `focus-strict-lock.ui.spec.ts` now expect `outcome: "superseded"` with `releaseReason: "session_end"` on same-tab replace; merge alongside Antigravity's `browserSessions.ts` patch.
4. **Android CI compile job (D-5):** Add the Gradle/Kotlin compile check for `apps/mobile/modules/lesson-lock/android` in CI since this VM has no Android SDK.
5. **Verification command note:** `apps/mobile` is not a pnpm workspace member, so `pnpm --filter @aivo/mobile test -- lesson-lock focus` matches no workspace; run `node --experimental-strip-types --test src/__tests__/*focus*.test.ts src/__tests__/*lesson-lock*.test.ts` inside `apps/mobile`.

## 7. Predicted Staging Behavior

- When the fixture controller verifies `lesson.servable` and provides `tutorSlug`, the 5 staging Focus journeys open `/learner/stage/<tutorSlug>` and exercise the real strict lock, supersede (`outcome: "superseded"`), release-request throttling, parent release + `visibilitychange` reconcile, and ordinary save-and-exit.
- If `lesson.servable` is missing or unverified in the manifest, `beforeAll` skips with `lesson prerequisite, not the Focus lock: fixture alias "lesson.servable" is not present and verified...`, naming the missing prerequisite instead of failing under the first Focus journey title.
- If a lesson prepare still fails or times out during `openFreshLesson` or `reloadShell`, the first line of the error begins with `lesson prerequisite, not the Focus lock:` so the run summary immediately separates lesson-gate refusals from Focus lock regressions.

## 8. New Gaps Not Fixed

- **D-1 setup-degrade latency:** Locally without `learning-svc` running, the first prepare hits the BFF and degrades (`503`) before falling through to the web-local mirror. `focus-strict-lock.ui.spec.ts` handles this cleanly via `isSetupDegrade` / `awaitPrepareReady`, matching the staging spec.
- **No local Android compilation:** Verified control-byte hygiene and TypeScript tests only; full Kotlin compilation awaits CI with an Android SDK.
