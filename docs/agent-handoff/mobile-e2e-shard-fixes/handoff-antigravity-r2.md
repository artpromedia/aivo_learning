# Handoff (Round 2) — Antigravity (Bugs 3 and 4, logcat verification, lesson refusal UX)

## 1. Base SHA and head SHA

- **Branch**: `antigravity/mobile-e2e-bug3-bug4-handoff-scroll`
- **Base SHA** (`origin/main`): `195069a37ec1934a574f7953c2ea06310e38470e`
- **Round 1 head SHA**: `82d0fc94501afb0c7376c59766d53dcb1fa8c3bc`
- **Round 2 implementation commit SHA**: `36aff16c5da85a641c348092972a8c215e48096d`
- **Head SHA**: This handoff commit (see reply for exact final commit SHA).

## Environment & toolchain check (required pre-check)

This session is **still running inside the remote Ubuntu 24.04 Linux cloud VM**, NOT on the owner's Mac:
- **OS**: `Linux devbox 6.18.65 #1-NixOS SMP PREEMPT_DYNAMIC x86_64 GNU/Linux` (`Ubuntu 24.04.5 LTS`)
- **Xcode / iOS Simulator**: **Missing / unavailable** (`xcodebuild` and `xcrun` not present; Linux host cannot run macOS/Xcode/iOS Simulator).
- **Android Emulator + Google Play system image**: **Missing / unavailable** (`/dev/kvm` does not exist; `/opt/android-sdk` has only `platform-tools/adb`, `build-tools`, `cmdline-tools`, and `platforms` — no `emulator` binary, no AVDs, and no system images).
- **Maestro CLI**: **2.8.0** (`/home/antigravity/.maestro/bin/maestro`).
- **Build & test toolchain**: `node v22.23.5`, `npm 12.2.2`, `pnpm 10.26.1`, `OpenJDK 21.0.13`, `adb` (`/opt/android-sdk/platform-tools/adb`).

All Part 1 (code, tests, workflow logcat step, iOS Universal Links analysis, Focus chip findings) and Part 3 (static/unit/typecheck verification) items are complete and green. Part 2 (device/emulator/simulator verification) could not run in this cloud Linux VM and is itemized in Section 4 with the exact commands for the owner's Mac.

## 2. Files changed in Round 2

### Part 1 Item 1 — Fixed the 4 tests broken by the round-1 `WebBrowser.openBrowserAsync` + `app.aivolearning.com` switch
- `apps/mobile/src/__tests__/teacher-weekly-caregiver-tasks.test.ts`: Updated line 39 to assert `WebBrowser.openBrowserAsync` instead of `Linking.openURL`.
- `apps/mobile/src/__tests__/curriculum-editor-writes.test.ts`: Updated line 141 to assert `WebBrowser.openBrowserAsync(` is used and `openHandoffBrowser(` runs after `await saveAtRevision()`.
- `apps/mobile/src/__tests__/components/d4-intent-runtime.test.tsx`: Mocked `expo-web-browser` and updated both `WebHandoff` tests to assert `WebBrowser.openBrowserAsync` with `https://app.aivolearning.com/teacher/review-queue?...`.
- `apps/mobile/src/__tests__/screens/support-recovery.test.tsx`: Mocked `expo-web-browser`, updated all D10 `WebHandoff` assertions to `WebBrowser.openBrowserAsync` + `https://app.aivolearning.com/...`, and updated the duplicate-launch test to hold `api.createWebHandoff` pending while asserting `"opening"` disabled state and context-change cancellation.

### Part 1 Item 2 — Fail closed on Android when Custom Tabs browser lookup returns empty or throws (never bounce back, never fail silently)
- `apps/mobile/src/screens/TeacherSyllabus.tsx`: Updated `openHandoffBrowser()` to throw on Android when `getCustomTabsSupportingBrowsersAsync()` throws or returns no `browserPackage`, instead of falling back to an implicit `ACTION_VIEW` `CustomTabsIntent` (which Android routes right back into `com.aivo.mobile` via the verified `app.aivolearning.com/teacher` App Link). `openOnWeb` enters `"failed"`, showing `launchFailed` + retry action.
- `apps/mobile/src/screens/WebHandoff.tsx`: Same fail-closed guard on Android; enters `"failed"` showing `launchFailed`, selectable `destination`, `"Share link"`, and `"Try browser again"`.
- `apps/mobile/src/screens/TeacherWeekly.tsx`: Same fail-closed guard on Android, plus replaced silent `.catch(() => {})` with explicit `handoffFailedUrl` state in `ClassFocusCard` rendering `launchFailed` alert, selectable URL, `"Share link"` button, and `"Try browser again"` link.
- `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/TeacherSyllabusReview.test.tsx`: Added tests for Android `getCustomTabsSupportingBrowsersAsync()` returning no browser and throwing (verifies `launchFailed` renders and `openBrowserAsync` is never called).
- `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/WebHandoff.test.tsx`: Added tests for Android `getCustomTabsSupportingBrowsersAsync()` returning no browser and throwing (verifies `launchFailed`, selectable link, Share link, Retry, and `openBrowserAsync` not called).
- `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/TeacherWeekly.test.tsx`: Added tests for Android `getCustomTabsSupportingBrowsersAsync()` returning no browser and throwing (verifies `launchFailed`, selectable URL, Share link, Retry, and `openBrowserAsync` not called).

### Part 1 Item 4 — Android logcat post-step proving exact path + `versionId` + `handoff=` UUID
- `.github/workflows/mobile-e2e.yml`: Added step `"Verify teacher curriculum web handoff URL in Android logcat"` right after the `android-e2e` Maestro runner step, gated on `teacher-curriculum-web-handoff` being in `matrix.shard.flows` or `matrix.shard.exclusiveFlows`, asserting `$RUNNER_TEMP/logcat.txt` contains `https://web.aivo-handoff.test/teacher/syllabus?versionId=${MAESTRO_CURRICULUM_HANDOFF_VERSION_ID}&handoff=<uuid>` (quoted in Section 5).

### Part 1 Item 5 — Lesson refusal UX (503 `lesson_generation_unavailable`, no dead ends)
- `apps/mobile/src/screens/TutorStage.tsx`: Upgraded the refusal branch (`lines 847-898`) to match web `LessonShellClient.tsx`: added `testID="lesson-prepare-refusal"`, rendered `refusal.readyTutors` offers (`"You can start one of these now"` + `"Start <subject>"` buttons navigating straight into the ready tutor stage via `navigate("stage", ...)`), and wrapped both ready-tutor CTAs and `"Try again"` / `"Go back"` in `<ScanTarget>` for switch-access parity. Did not touch `useLessonSession.ts` or `useLearnerStageSession.ts`.
- `apps/mobile/src/__tests__/components/lesson-shell-w2.test.tsx`: Strengthened `lesson_generation_unavailable` tests to assert `lesson-prepare-refusal`, `"Try again"` (calls `session.start()`) vs `"Go back"` (calls `setScreen("home")`), `readyTutors` button navigation (`navigate("stage", { stageTutor: "sage", ... })`), and that neither `lesson-root-welcome` nor `lesson-next` (or any template) renders.
- `apps/web/src/components/learner/lesson-shell/LessonShellPrepare503.test.tsx`: New Vitest integration test driving the **real** `LessonShellClient` + **real** `useLessonSession` (no mock of `useLessonSession`) when `prepareLessonShell` returns HTTP 503 `lesson_generation_unavailable`: asserts retryable shows `"Try again"` (re-triggers prepare), non-retryable shows `"Go back"` (`/learner/stages` or `/learner` for Today target) plus `readyTutors` links, and no lesson welcome/step/authored template ever renders.

## Part 1 Item 3 — iOS Universal Links & `SFSafariViewController` verification

- Inspected `apps/web/src/app/.well-known/app-links.ts:43-61`: confirms `/teacher` and `/therapist` are in `APP_LINK_PATH_PREFIXES` (served in AASA for `com.aivolearning.aivo`).
- Inspected `apps/mobile/node_modules/expo-web-browser/ios/WebBrowserModule.swift` and `WebBrowserSession.swift:12-49`:
  - `WebBrowser.openBrowserAsync(url)` creates `SFSafariViewController(url: url, configuration: configuration)` directly and presents it modally inside the app (`currentViewController?.present(viewController, animated: true)`).
- Source behavior (Apple Developer Documentation, *Supporting universal links in your app* / `SFSafariViewController`):
  - Passing an HTTPS URL directly to `SFSafariViewController(url:)` **always loads the URL inside `SFSafariViewController`** and never routes the initial URL through Universal Links back into the calling app (unlike `UIApplication.shared.open(_:)`, which evaluates AASA and re-opens the app).
  - Inside an open `SFSafariViewController`, same-domain navigations also stay within the Safari view controller; Universal Links only invoke an app on a user-initiated navigation to a *different* domain or explicit tap on the Smart App Banner / Open button.
  - Because `webOrigin()` now defaults to `https://app.aivolearning.com` (the canonical host, avoiding an apex `aivolearning.com` → `app.aivolearning.com` cross-domain redirect), `SFSafariViewController` stays on the web page without bouncing back into the app.
- No changes made to `app-links.ts` or `app.json`.

## Part 1 Item 6 — Focus chip ("We could not check focus") findings

- Inspected `apps/mobile/src/components/FocusSessionChrome.tsx:338-363` and `apps/web/src/components/learner/focus/FocusStatusChip.tsx:80-110`:
  - Both mobile and web render `"We could not check focus"` (`learner.focus.card.unknown.title`, `testID="focus-status-chip-unknown"`) **only when `read.readFailed === true`** (and both already style that chip in a neutral slate/surface tone rather than red/error, with `FocusDetailsSheet` + emergency help behind it).
  - When `readFailed === false` and `focus === null`, both mobile and web render **nothing** (neutral absent state).
  - Therefore the chip appeared on staging because the Focus status read failed (returned an HTTP error when device-tier Focus flags are disabled on staging) rather than returning a neutral `200 { focus: null }` / "not applicable" state. Fixing this belongs in the Focus status endpoint / reader contract (out of scope for this branch), so findings are recorded here without modifying Focus files.

## 3. Exact commands run and results

1. **TypeScript check** (inside `apps/mobile`):
   ```bash
   NODE_OPTIONS="--max-old-space-size=8192" npx tsc --noEmit
   ```
   - Result: **PASS** (exit 0, zero errors).

2. **All 7 touched mobile Jest suites** (inside `apps/mobile`):
   ```bash
   npx jest \
     src/__tests__/screens/mobile-staff-caregiver/TeacherSyllabus.test.tsx \
     src/__tests__/screens/mobile-staff-caregiver/TeacherSyllabusReview.test.tsx \
     src/__tests__/screens/mobile-staff-caregiver/WebHandoff.test.tsx \
     src/__tests__/screens/mobile-staff-caregiver/TeacherWeekly.test.tsx \
     src/__tests__/components/d4-intent-runtime.test.tsx \
     src/__tests__/screens/support-recovery.test.tsx \
     src/__tests__/components/lesson-shell-w2.test.tsx
   ```
   - Result: **PASS** — `Test Suites: 7 passed, 7 total`, `Tests: 147 passed, 147 total` (28.9 s).

3. **Mobile E2E audits, node tests, journey registers, and workflow YAML parse** (inside `apps/mobile`):
   ```bash
   npm run audit:e2e
   node --experimental-strip-types --test \
     src/__tests__/teacher-weekly-caregiver-tasks.test.ts \
     src/__tests__/curriculum-editor-writes.test.ts \
     src/__tests__/e2e-flow-contracts.test.ts \
     src/__tests__/e2e-coverage.test.ts
   node scripts/e2e-journey-groups.mjs && node scripts/e2e-journey-coverage.mjs
   ```
   - Result: **PASS** — `audit:e2e` exited 0; node tests **46/46 passed** (including `teacher-weekly-caregiver-tasks.test.ts` and `curriculum-editor-writes.test.ts`); `journey-group coverage OK`; `journey coverage OK`; `.github/workflows/mobile-e2e.yml` parsed cleanly with `js-yaml` (`EXPO_PUBLIC_WEB_ORIGIN: https://web.aivo-handoff.test` in both build jobs, logcat step present with expected `if:` expression).

4. **Maestro 2.8.0 YAML syntax check** (repo root):
   ```bash
   for f in teacher-curriculum-web-handoff language-family-parent language-family-nonparent language-settings-change language-settings-restart-later language-signin-reconciliation parent-pro-subject-selection; do
     echo -n "$f: "
     "$HOME/.maestro/bin/maestro" check-syntax "apps/mobile/.maestro/flows/$f.yaml" 2>&1 | tail -1
   done
   ```
   - Result: **PASS** — all 7 modified flows returned `OK`.

5. **Web Vitest refusal tests** (repo root):
   ```bash
   pnpm --filter @aivo/web exec vitest run \
     src/components/learner/lesson-shell/LessonShellPrepare503.test.tsx \
     src/components/learner/lesson-shell/LessonShellPrepareRefusal.test.tsx
   ```
   - Result: **PASS** — `Test Files: 2 passed (2)`, `Tests: 18 passed (18)`.

6. **Logcat regex check**:
   - Verified `EXPECTED_URL_PATTERN` against a realistic `ActivityTaskManager: START u0 {act=android.intent.action.VIEW dat=https://web.aivo-handoff.test/teacher/syllabus?versionId=<id>&handoff=<uuid> pkg=com.android.chrome ...}` line with `grep -Eq` → matched cleanly.

## 4. What was not verified and why

All **Part 2 device/emulator/simulator checks** could not be executed because this session is still in a headless Ubuntu 24.04 Linux cloud VM with no macOS/Xcode/iOS Simulator and no `/dev/kvm`, Android emulator binary, or Google Play system image:

1. **Part 2.1 — Android emulator run of `teacher-curriculum-web-handoff.yaml` with `EXPO_PUBLIC_WEB_ORIGIN=https://web.aivo-handoff.test`**: Not run. Must be run on a local Mac/host with an Android Google Play AVD + Maestro 2.8.0 to confirm `.*web\.aivo-handoff\.test.*` and `.*Close.*` selectors and capture live Custom Tab screenshots.
2. **Part 2.2 — Real-origin Android & iOS verified App Link check + disabled-Chrome fallback check**: Not run. Needs a local Android emulator (with `app.aivolearning.com` approved via `adb shell pm set-app-links --package com.aivo.mobile 2 app.aivolearning.com` and then with Chrome disabled via `adb shell pm disable-user com.android.chrome` to observe the `launchFailed` recovery card) and an iOS simulator.
3. **Part 2.3 — iOS simulator & Android emulator runs of `language-family-parent.yaml` and updated Settings flows**: Not run (no simulator/emulator; also requires confirming no staging Mobile E2E run is in progress before running against staging).
4. **Part 2.4 — Local `learner-lesson-complete.yaml` run against staging after Phase A deploys**: Blocked on both (a) no local emulator/simulator in this VM and (b) waiting for the lead's go-ahead once PR 1 (Phase A) is live on staging with no Mobile E2E run in progress.

## 5. Hunks in shared files (cumulative against `origin/main`)

### `.github/workflows/mobile-e2e.yml`

```diff
diff --git a/.github/workflows/mobile-e2e.yml b/.github/workflows/mobile-e2e.yml
index bb3adf5c..b5c82327 100644
--- a/.github/workflows/mobile-e2e.yml
+++ b/.github/workflows/mobile-e2e.yml
@@ -1373,6 +1373,7 @@ jobs:
       # so the flows drive the app against the STAGING seed the MAESTRO_* vars
       # describe.
       EXPO_PUBLIC_API_URL: ${{ vars.EXPO_PUBLIC_STAGING_API_URL || 'https://staging.aivolearning.com' }}
+      EXPO_PUBLIC_WEB_ORIGIN: https://web.aivo-handoff.test
       # Clerk dual mode (ADR 0022): the staging-instance PUBLISHABLE key is
       # public by design; the fixed test-mode OTP only works for +clerk_test
       # addresses on the dev instance.
@@ -2241,6 +2242,28 @@ jobs:
             # each script line runs in its own /usr/bin/sh (see NOTE above).
             MRC=0; node scripts/ci/run-maestro-with-secure-pin.mjs -- node apps/mobile/scripts/run-maestro-flows.mjs --flows "$SHARD_FLOWS" --flows-dir apps/mobile/.maestro/flows --report-dir "$RUNNER_TEMP/maestro-report" --journal "$RUNNER_TEMP/maestro-report/journal.jsonl" --merged-junit "$RUNNER_TEMP/maestro-android-report.xml" --suite-name "android-shard$SHARD_ID" --per-flow-timeout 480 --flow-timeout "$SHARD_FLOW_TIMEOUTS" --budget-seconds "$SHARD_BUDGET_SECONDS" --main-budget-seconds "$SHARD_MAIN_BUDGET_SECONDS" --exclusive-flows "$SHARD_EXCLUSIVE_FLOWS" --gate-cmd "node apps/mobile/scripts/e2e-exclusive-gate.mjs" --gate-wait-seconds "$SHARD_GATE_WAIT_SECONDS" || MRC=$?; adb logcat -d > "$RUNNER_TEMP/logcat.txt" 2>/dev/null || true; exit $MRC
 
+      # Chrome Custom Tabs displays only the host in its toolbar (never the path
+      # or query), so prove the exact syllabus path, versionId, and handoff UUID
+      # left the app via Android's ActivityTaskManager intent record in logcat.
+      - name: Verify teacher curriculum web handoff URL in Android logcat
+        if: contains(format(',{0},{1},', matrix.shard.flows, matrix.shard.exclusiveFlows), ',teacher-curriculum-web-handoff,')
+        run: |
+          set -euo pipefail
+          if [ -z "${MAESTRO_CURRICULUM_HANDOFF_VERSION_ID:-}" ]; then
+            echo "::error title=Missing handoff version id::MAESTRO_CURRICULUM_HANDOFF_VERSION_ID is empty in android-e2e job env"
+            exit 1
+          fi
+          if [ ! -f "$RUNNER_TEMP/logcat.txt" ]; then
+            echo "::error title=Missing logcat::expected $RUNNER_TEMP/logcat.txt after teacher-curriculum-web-handoff"
+            exit 1
+          fi
+          EXPECTED_URL_PATTERN="https://web\\.aivo-handoff\\.test/teacher/syllabus\\?versionId=${MAESTRO_CURRICULUM_HANDOFF_VERSION_ID}&handoff=[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
+          if ! grep -Eq "$EXPECTED_URL_PATTERN" "$RUNNER_TEMP/logcat.txt"; then
+            echo "::error title=Web handoff URL missing from logcat::did not find ${EXPECTED_URL_PATTERN} in $RUNNER_TEMP/logcat.txt"
+            exit 1
+          fi
+          echo "Verified teacher curriculum web handoff URL with versionId and handoff UUID in Android logcat."
+
       # P04: a lesson-completion flow that passed on the device certifies only
       # when the SERVER agrees — the fixture parent sees the lesson (summaries
       # read) and its completion receipt says every effect landed exactly
@@ -3276,6 +3299,7 @@ jobs:
     timeout-minutes: 60
     env:
       EXPO_PUBLIC_API_URL: ${{ vars.EXPO_PUBLIC_STAGING_API_URL || 'https://staging.aivolearning.com' }}
+      EXPO_PUBLIC_WEB_ORIGIN: https://web.aivo-handoff.test
       # Clerk dual mode (ADR 0022) — same staging-instance wiring as android-build.
       EXPO_PUBLIC_AUTH_PROVIDER: dual
       EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: ${{ vars.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || 'pk_test_cmFyZS1iZWFnbGUtODAyLmNsZXJrLmFjY291bnRzLmRldiQ' }}
```

No other shared files (`staging-fixture-controller.mts`, `useLessonSession.ts`, `useLearnerStageSession.ts`) were modified.

## 6. Requests for other agents / lead, and open questions

1. **Owner / local Mac session required for Part 2**: Because this Antigravity session runs in a remote Linux devbox VM rather than on the owner's local Mac, Part 2 (Android emulator + iOS simulator verification) must be run either from a local Mac Antigravity session or directly on the owner's Mac with Xcode + iOS Simulator runtime and an Android API 36 Google Play emulator image (`system-images;android-36;google_apis_playstore;arm64-v8a`) + Maestro 2.8.0.
2. **No hook changes needed for Item 5**: `useLessonSession.ts` and `useLearnerStageSession.ts` already parse `prepareRefusal` (`retryable`, `readyTutors`) on 503 `lesson_generation_unavailable` and set `status: "error"` with `lesson: null`, verified end-to-end in `LessonShellPrepare503.test.tsx`.
3. **Focus chip follow-up**: To eliminate `"We could not check focus"` when device-tier Focus is intentionally disabled on staging, have the backend Focus status endpoint (or the Focus reader) return a neutral `readFailed: false, focus: null` state when Focus is disabled by feature flag, rather than an HTTP error that triggers `readFailed: true`.
4. **`actionlint`**: Not installed in this VM; lead should run `actionlint` on `.github/workflows/mobile-e2e.yml` during PR 2 integration (after merging Codex's, Devin's, and Antigravity's hunks).
