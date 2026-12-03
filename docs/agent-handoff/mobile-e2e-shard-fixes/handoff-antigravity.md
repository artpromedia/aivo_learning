# Handoff — Antigravity (Bugs 3 and 4: web handoff + iOS Settings scroll settle)

## 1. Base SHA and head SHA

- **Branch**: `antigravity/mobile-e2e-bug3-bug4-handoff-scroll`
- **Base SHA** (`origin/main`): `195069a37ec1934a574f7953c2ea06310e38470e`
- **Implementation commit SHA**: `0dafe152e44ea6ed8d645455045fe7d86ff571ff`
- **Head SHA**: This handoff commit (see reply for exact final commit SHA).

## 2. Files changed

### Bug 3 — Teacher web handoff (`expo-web-browser` + canonical origin + E2E env + tests + flow)
- `apps/mobile/src/screens/TeacherSyllabus.tsx`: Replaced `Linking.openURL` with `WebBrowser.openBrowserAsync` (via `openHandoffBrowser`, resolving Android Custom Tabs `browserPackage` explicitly to bypass verified App Link interception on `app.aivolearning.com/teacher`), defaulted `webOrigin()` to `https://app.aivolearning.com`, and set `handoffPending`/`"opened"` immediately upon launch before awaiting dismissal.
- `apps/mobile/src/screens/WebHandoff.tsx`: Replaced `Linking.openURL` with `WebBrowser.openBrowserAsync` (with explicit Android Custom Tabs `browserPackage`), defaulted `webOrigin()` to `https://app.aivolearning.com`, and set `"opened"` / cleared `busy.current` immediately so foreground receipt refresh is never blocked while the browser sheet is open.
- `apps/mobile/src/screens/TeacherWeekly.tsx`: Replaced `Linking.openURL` with `WebBrowser.openBrowserAsync` (with explicit Android Custom Tabs `browserPackage`), defaulted `webOrigin()` to `https://app.aivolearning.com`, and preserved `wentToWeb` + `AppState` return refresh.
- `.github/workflows/mobile-e2e.yml`: Added `EXPO_PUBLIC_WEB_ORIGIN: https://web.aivo-handoff.test` to the `android-build` and `ios-build` job `env:` blocks only (quoted in Section 5).
- `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/TeacherSyllabus.test.tsx`: Mocked `expo-web-browser` for the workspace smoke render.
- `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/TeacherSyllabusReview.test.tsx`: Mocked `expo-web-browser`, updated exact URL assertions to `https://app.aivolearning.com/teacher/syllabus?versionId=v1&handoff=<uuid>`, and added tests for Android `browserPackage` targeting, pending-promise `"opened"` + return refresh, and rejection failure handling.
- `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/WebHandoff.test.tsx`: Mocked `expo-web-browser`, updated exact URL assertions to `https://app.aivolearning.com/teacher/review-queue?...`, and added tests for Android `browserPackage` targeting, pending-promise `"opened"` + foreground refresh, and rejection failure handling.
- `apps/mobile/src/__tests__/screens/mobile-staff-caregiver/TeacherWeekly.test.tsx`: Mocked `expo-web-browser` and added tests for `class-sync-open-web` launching `https://app.aivolearning.com/teacher/classroom-sync?classId=class-42`, Android `browserPackage` targeting, and `AppState` return reload.
- `apps/mobile/.maestro/flows/teacher-curriculum-web-handoff.yaml`: Updated the browser assertion for Chrome Custom Tabs (asserting host `.*web\.aivo-handoff\.test.*`, Custom Tab close control `.*Close.*`, and `assertNotVisible: id: "source-view"` so the app cannot pass by foregrounding itself).

### Bug 4 — Adult Settings iOS scroll settle
- `apps/mobile/.maestro/flows/language-family-parent.yaml`: Added `waitToSettleTimeoutMs: 500` and restricted `centerElement: true` to Android only (`platform: Android` vs `platform: iOS`) on `family-language-action`, keeping all visibility/sheet/apply/back assertions intact.
- `apps/mobile/.maestro/flows/language-family-nonparent.yaml`: Added `waitToSettleTimeoutMs: 500` to the `language-row-uiLocale` scroll (already had no `centerElement`).
- `apps/mobile/.maestro/flows/language-settings-change.yaml`: Added `waitToSettleTimeoutMs: 500` to all Settings scrolls and restricted `centerElement: true` to Android only on `onFlowComplete` (`language-row-uiLocale`) and `"Guardado.*"` scrolls (kept `centerElement: true` on body `language-row-uiLocale` reveals to avoid breaking `e2e-flow-contracts.test.ts:414-426`; see Section 6).
- `apps/mobile/.maestro/flows/language-settings-restart-later.yaml`: Added `waitToSettleTimeoutMs: 500` to all Settings scrolls and restricted `centerElement: true` to Android only on `onFlowComplete`, `restart-reminder`, and `family-language-action` (kept `centerElement: true` on body `language-row-uiLocale` reveals to avoid breaking `e2e-flow-contracts.test.ts:414-426`; see Section 6).
- `apps/mobile/.maestro/flows/language-signin-reconciliation.yaml`: Added `waitToSettleTimeoutMs: 500` to the `language-row-uiLocale` scroll (kept `centerElement: true` to avoid breaking `e2e-flow-contracts.test.ts:414-426`; see Section 6).
- `apps/mobile/.maestro/flows/parent-pro-subject-selection.yaml`: Added `waitToSettleTimeoutMs: 500` and restricted `centerElement: true` to Android only on the Settings `"Manage billing"` scroll (which scrolls past the Security card).

### Why Android explicit `browserPackage` was added in Bug 3
Inspecting `expo-web-browser@15.0.11`'s Android native code (`WebBrowserModule.kt:89-130`) revealed that `WebBrowser.openBrowserAsync(url)` without `options.browserPackage` builds an **implicit** `ACTION_VIEW` `CustomTabsIntent` (`intent.package == null`). Because `apps/mobile/app.json` declares verified Android App Links (`autoVerify: true`) for `https://app.aivolearning.com/teacher` and `/therapist`, launching `https://app.aivolearning.com/teacher/...` via an implicit `CustomTabsIntent` would still be intercepted by Android and routed directly back into `com.aivo.mobile/.MainActivity`. Resolving the preferred/default Custom Tabs browser via `WebBrowser.getCustomTabsSupportingBrowsersAsync()` (which queries `https://expo.dev`) and passing `{ browserPackage }` sets `intent.setPackage(browserPackage)` on Android, forcing an explicit launch into Chrome Custom Tabs.

## 3. Exact commands run and results

1. **TypeScript check** (inside `apps/mobile`):
   ```bash
   NODE_OPTIONS="--max-old-space-size=4096" npx tsc --noEmit
   ```
   - Result: **PASS** (exit 0, zero errors).
   - Note: Running `npx tsc --noEmit` without `NODE_OPTIONS="--max-old-space-size=4096"` hit Node's default 2 GB heap OOM (`FATAL ERROR: Ineffective mark-compacts near heap limit`).

2. **Owned Jest suites** (inside `apps/mobile`):
   ```bash
   npx jest \
     src/__tests__/screens/mobile-staff-caregiver/TeacherSyllabus.test.tsx \
     src/__tests__/screens/mobile-staff-caregiver/TeacherSyllabusReview.test.tsx \
     src/__tests__/screens/mobile-staff-caregiver/WebHandoff.test.tsx \
     src/__tests__/screens/mobile-staff-caregiver/TeacherWeekly.test.tsx
   ```
   - Result: **PASS** — `Test Suites: 4 passed, 4 total`, `Tests: 47 passed, 47 total`.

3. **E2E flow audit, coverage, contracts, and journey registers** (inside `apps/mobile`):
   ```bash
   npm run audit:e2e
   node --experimental-strip-types --test src/__tests__/e2e-flow-contracts.test.ts src/__tests__/e2e-coverage.test.ts
   node scripts/e2e-journey-groups.mjs && node scripts/e2e-journey-coverage.mjs
   ```
   - Result: **PASS** — `audit:e2e` exited 0; `e2e-flow-contracts.test.ts` + `e2e-coverage.test.ts` passed **34/34**; `journey-group coverage OK` + `journey coverage OK`.

4. **Maestro 2.8.0 YAML syntax check** (repo root):
   ```bash
   MAESTRO_VERSION=2.8.0 bash scripts/ci/install-maestro-cli.sh
   for f in teacher-curriculum-web-handoff language-family-parent language-family-nonparent language-settings-change language-settings-restart-later language-signin-reconciliation parent-pro-subject-selection; do
     echo -n "$f: "
     "$HOME/.maestro/bin/maestro" check-syntax "apps/mobile/.maestro/flows/$f.yaml" 2>&1 | tail -1
   done
   ```
   - Result: **PASS** — all 7 modified flows returned `OK`.

5. **Workflow YAML parse check** (inside `apps/mobile`):
   ```bash
   node -e 'const fs=require("fs"); const y=require("js-yaml"); const doc=y.load(fs.readFileSync("../../.github/workflows/mobile-e2e.yml","utf8")); console.log("android-build EXPO_PUBLIC_WEB_ORIGIN:", doc.jobs["android-build"].env.EXPO_PUBLIC_WEB_ORIGIN); console.log("ios-build EXPO_PUBLIC_WEB_ORIGIN:", doc.jobs["ios-build"].env.EXPO_PUBLIC_WEB_ORIGIN);'
   ```
   - Result: **PASS** — both `android-build` and `ios-build` parse `https://web.aivo-handoff.test`.

6. **Cross-check of non-owned tests referencing modified screens** (inside `apps/mobile`, read-only inspection — see Section 6 for required lead updates):
   ```bash
   npx jest src/__tests__/screens/support-recovery.test.tsx src/__tests__/components/d4-intent-runtime.test.tsx src/__tests__/components/mobile-staff-caregiver-specs.test.tsx
   node --experimental-strip-types --test src/__tests__/teacher-weekly-caregiver-tasks.test.ts src/__tests__/curriculum-editor-writes.test.ts
   ```
   - Result:
     - `mobile-staff-caregiver-specs.test.tsx`: **PASS**
     - `d4-intent-runtime.test.tsx`: **FAIL** (2 tests at lines 180–215 still spy on `Linking.openURL` and expect `https://aivolearning.com/teacher/review-queue?...`)
     - `support-recovery.test.tsx`: **FAIL** (7 tests in `describe("D10 native browser handoff...")` at lines 105–149 still spy on `Linking.openURL` and expect `https://aivolearning.com/...`)
     - `teacher-weekly-caregiver-tasks.test.ts`: **FAIL** (1/3 — line 39 asserts `/Linking\.openURL/` in `TeacherWeekly.tsx`)
     - `curriculum-editor-writes.test.ts`: **FAIL** (1/9 — line 141 searches for `Linking.openURL(` in `TeacherSyllabus.tsx`)
   - None of these 4 files are in Antigravity's ownership list, so they were NOT edited here; exact fixes are listed in Section 6.

7. **Binary fingerprint test check** (repo root):
   ```bash
   node --experimental-strip-types --test scripts/ci/__tests__/mobile-binary-fingerprint.test.mjs
   ```
   - Result: 7 passed, 2 failed due to `ModuleNotFoundError: No module named 'yaml'` in the VM's Python environment (tests 7 and 9 shell out to `python3 -c "import yaml"`).

## 4. What was not verified and why

1. **Android emulator build & run of `teacher-curriculum-web-handoff.yaml` (Bug 3 step 4)**: Not run. This agent runs inside a remote Ubuntu 24.04 Linux cloud VM with no `/dev/kvm`, no Android emulator binary, and no Android system images installed under `/opt/android-sdk`. Therefore:
   - Live Custom Tab screenshots were not captured.
   - The Custom Tab close button selector `text: ".*Close.*"` (targeting Chrome Custom Tabs' `close_button` `contentDescription="Close tab"`) and host selector `text: '.*web\.aivo-handoff\.test.*'` were verified against Chromium's `custom_tabs_toolbar.xml`, `audit:e2e`, `e2e-coverage.test.ts`, and `maestro check-syntax`, but **must be confirmed on an Android emulator** before/during the staging E2E run.
   - Note: `id: "com.android.chrome:id/close_button"` could not be used directly in the YAML because `apps/mobile/src/__tests__/e2e-coverage.test.ts:211` enforces that every `id:` selector in `.maestro/flows/*.yaml` exists as a `testID=` in `apps/mobile/src/`.
2. **Real-origin verified App Link manual check on Android (Bug 3 step 5)**: Not run for the same reason (no Android emulator/device in this VM). The code-level fix (`getCustomTabsSupportingBrowsersAsync()` + `{ browserPackage }` + `https://app.aivolearning.com`) directly addresses both the apex→app redirect and Android's implicit `ACTION_VIEW` App Link interception, but **still requires one real-origin emulator/device check** with `app.aivolearning.com` `pathPrefix: /teacher` verified to confirm Chrome Custom Tab does not hand control back to `com.aivo.mobile`.
3. **iOS simulator and Android emulator runs of `language-family-parent.yaml` and Settings flows (Bug 4 step 4)**: Not run. This VM is Ubuntu Linux (no macOS / no Xcode / no iOS Simulator, and no Android emulator). All 6 modified Settings flows were verified with `maestro check-syntax` (2.8.0), `audit:e2e`, `e2e-flow-contracts.test.ts`, and `e2e-coverage.test.ts`.

## 5. Hunks in shared files

### `.github/workflows/mobile-e2e.yml`

```diff
diff --git a/.github/workflows/mobile-e2e.yml b/.github/workflows/mobile-e2e.yml
index bb3adf5c..aed78cce 100644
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
@@ -3276,6 +3277,7 @@ jobs:
     timeout-minutes: 60
     env:
       EXPO_PUBLIC_API_URL: ${{ vars.EXPO_PUBLIC_STAGING_API_URL || 'https://staging.aivolearning.com' }}
+      EXPO_PUBLIC_WEB_ORIGIN: https://web.aivo-handoff.test
       # Clerk dual mode (ADR 0022) — same staging-instance wiring as android-build.
       EXPO_PUBLIC_AUTH_PROVIDER: dual
       EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: ${{ vars.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY || 'pk_test_cmFyZS1iZWFnbGUtODAyLmNsZXJrLmFjY291bnRzLmRldiQ' }}
```

No other shared files were modified.

## 6. Requests for other agents / lead, and open questions

1. **Lead (Claude Code) — update 4 non-owned mobile tests that still assert `Linking.openURL` / `https://aivolearning.com`**:
   - `apps/mobile/src/__tests__/teacher-weekly-caregiver-tasks.test.ts:39`: update `assert.match(src, /Linking\.openURL/)` → `assert.match(src, /WebBrowser\.openBrowserAsync/)`.
   - `apps/mobile/src/__tests__/curriculum-editor-writes.test.ts:141`: update `body.indexOf("Linking.openURL(")` → `body.indexOf("openHandoffBrowser(")`.
   - `apps/mobile/src/__tests__/components/d4-intent-runtime.test.tsx:180-215`: mock `expo-web-browser` (`openBrowserAsync`, `getCustomTabsSupportingBrowsersAsync`) instead of spying on `Linking.openURL`, and update expected origin from `https://aivolearning.com` to `https://app.aivolearning.com`.
   - `apps/mobile/src/__tests__/screens/support-recovery.test.tsx:105-149`: mock `expo-web-browser` (`openBrowserAsync`, `getCustomTabsSupportingBrowsersAsync`) instead of spying on `Linking.openURL`, update expected origin from `https://aivolearning.com` to `https://app.aivolearning.com`, and note that the duplicate-launch test at line 130 (`expect(button).toBeDisabled()` with `h("opening")`) should hold `api.createWebHandoff` pending rather than `openBrowserAsync` (since `WebBrowser.openBrowserAsync` intentionally transitions to `"opened"` immediately while the iOS sheet stays open).

2. **Codex / Lead — logcat post-step assertion for exact handoff path & receipt**:
   - Because Chrome Custom Tabs displays only the host (`web.aivo-handoff.test`) and never the path/query in its toolbar, `teacher-curriculum-web-handoff.yaml` asserts the host + Close control + `assertNotVisible: id: "source-view"`.
   - Android shards already dump `adb logcat -d > "$RUNNER_TEMP/logcat.txt"` (`.github/workflows/mobile-e2e.yml:2242`). Adding a shard post-step check when `teacher-curriculum-web-handoff` ran — verifying `logcat.txt` contains `https://web.aivo-handoff.test/teacher/syllabus?versionId=$MAESTRO_CURRICULUM_HANDOFF_VERSION_ID&handoff=` (or asserting the handoff receipt via API) — will prove the exact path and `handoff=` receipt end-to-end on Android CI.

3. **Lead — optional `e2e-flow-contracts.test.ts` follow-up for `language-row-uiLocale` on iOS**:
   - `apps/mobile/src/__tests__/e2e-flow-contracts.test.ts:414-426` currently asserts `rows.every((reveal) => reveal.center)` for all body `language-row-uiLocale` reveals in `language-settings-change.yaml`, `language-settings-restart-later.yaml`, and `language-signin-reconciliation.yaml`.
   - Because `e2e-flow-contracts.test.ts` is outside Antigravity's ownership, those body `language-row-uiLocale` scrolls kept `centerElement: true` (with `waitToSettleTimeoutMs: 500` added), while `family-language-action`, `restart-reminder`, `"Guardado.*"`, `"Manage billing"`, and `onFlowComplete` scrolls were switched to Android-only `centerElement: true`. If `language-row-uiLocale` ever hits the same iOS settling stall, update `e2e-flow-contracts.test.ts:414-426` to permit platform-gated `centerElement: true` (Android-only) on `language-row-uiLocale` and split those 4 reveals to match.

4. **Owner / Lead — manual emulator/device verification before closing Bug 3 & Bug 4**:
   - Run `teacher-curriculum-web-handoff.yaml` on a local Android emulator with `EXPO_PUBLIC_WEB_ORIGIN=https://web.aivo-handoff.test` to verify the Custom Tab toolbar selector (`.*Close.*` and `.*web\.aivo-handoff\.test.*`).
   - Run the one-time real-origin manual check on an Android emulator/device with `app.aivolearning.com` `pathPrefix: /teacher` verified to confirm `WebBrowser.openBrowserAsync(url, { browserPackage })` stays inside the Custom Tab instead of bouncing back to `com.aivo.mobile`.
   - Run `language-family-parent.yaml` on an iOS simulator and Android emulator.
