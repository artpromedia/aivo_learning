# 20 — Android 16 (API 36) readiness

Status of the Expo SDK 54 / React Native 0.81 / React 19.1 toolchain upgrade
against Android 16 behavioral changes. The app now declares
`compileSdkVersion 36` / `targetSdkVersion 36` / `minSdkVersion 24`
(`apps/mobile/app.json` → `expo-build-properties`), with
`newArchEnabled: false` kept EXPLICITLY (SDK 54 defaults it to `true`; the
legacy architecture is the accepted launch configuration — flipping it is a
deliberate future migration, not a config accident).

Toolchain facts (verified by running `expo prebuild --platform android` and
inspecting the generated project):

| Setting | Value | Where |
| --- | --- | --- |
| compileSdk / targetSdk | 36 / 36 | `app.json` expo-build-properties → `android/gradle.properties` |
| minSdk | 24 | same (dependency graph demanded nothing higher) |
| Kotlin | 2.2.20 | `app.json` expo-build-properties (see note below) |
| AGP / Gradle | RN 0.81 defaults (AGP 8.11) | RN template |
| New architecture | OFF (`newArchEnabled: false`) | `app.json` |
| Edge-to-edge | ON (`edgeToEdgeEnabled=true`, not disableable on SDK 54) | generated `gradle.properties` |
| Predictive back | ON (`android.predictiveBackGestureEnabled: true` → `android:enableOnBackInvokedCallback="true"`) | `app.json` → generated manifest |
| runtimeVersion | `{"policy": "fingerprint"}` — unchanged; the OTA gate (`scripts/ci/check-ota-native-safety.mjs`) is intact and now also classifies `apps/mobile/modules/**` and `apps/mobile/patches/**` as native-affecting | `app.json` |

**Kotlin note:** the stale `kotlinVersion 1.9.25` pin is gone. It is replaced
with `2.2.20` (not left to the RN 0.81 default of 2.1.20) because
react-native-iap 15.6.2's Android implementation (openiap-google 2.5.2,
Play Billing Library 9.1.0) is compiled with Kotlin 2.2.0 and its README
states Kotlin 2.2+ as a requirement. With the Android autolinking exclusions
for `react-native-iap` / `react-native-nitro-modules` now REMOVED
(`react-native.config.js`), that library compiles into the Android binary, so
its stated toolchain requirement governs.

## Per-area status

### Edge-to-edge (mandatory on Android 15+, no opt-out when targeting 36)
- **Config:** SDK 54 enables edge-to-edge unconditionally
  (react-native-edge-to-edge is built into RN 0.81 / Expo SDK 54); verified
  `edgeToEdgeEnabled=true` in the generated `gradle.properties`, and no config
  in this repo disables it. `react-native-safe-area-context` is at the SDK 54
  pinned `~5.6.0`; screens already consume safe-area insets through it.
- **CI:** every Maestro flow now runs on an **API 36** emulator
  (`.github/workflows/mobile-e2e.yml`, `api-level: 36`, target `google_apis`,
  x86_64), so any content-under-system-bar regression that hides a tappable
  element fails the flow that needs it.
- **Wave 2:** Billing/PlanStep rework must keep bottom CTAs inside safe-area
  insets (existing screens already do; new screens inherit the same layout
  primitives).

### Predictive back gesture
- **Config:** `android.predictiveBackGestureEnabled: true` in `app.json`;
  verified the generated manifest carries
  `android:enableOnBackInvokedCallback="true"`. RN 0.81's BackHandler interop
  drives in-app back navigation as before.
- **CI:** `android-back-navigation.yaml`, `deeplink-back-restores-context.yaml`
  and `deeplink-wrong-role-recovery.yaml` exercise hardware/gesture back on the
  API 36 emulator (nightly full suite; deeplink-tagged subset on PRs).
- **Wave 2:** none required; new screens must not register global BackHandler
  traps without an in-app destination (existing audit conventions apply).

### Orientation
- **Config:** `orientation: "default"` (rotation allowed) — no change needed.
  Android 16 ignores orientation/resizability locks on large screens (≥600dp);
  this app never locks orientation, so there is no manifest attribute for the
  platform to ignore. Layouts are flex-based; tablets are already a supported
  form factor (`ios.supportsTablet`, AIVO Pad).
- **CI:** flows run portrait on the API 36 emulator; no orientation-locked
  screen exists to regress.
- **Wave 2:** none.

### Keyboard / soft input
- **Config:** Expo template default `android:windowSoftInputMode="adjustResize"`
  (verified in the generated manifest). Under edge-to-edge, insets-driven
  resize is handled by RN 0.81 + safe-area-context 5.6.
- **CI:** login and form flows (`login-*.yaml`, `deeplink-parent-edit-form.yaml`,
  assessment flows) type through the on-screen keyboard on API 36.
- **Wave 2:** none.

### Camera & photos (homework capture)
- **Config:** `expo-image-picker ~17.0.11` (SDK 54 pin) with the existing
  permission strings. On Android 13+ it uses the system Photo Picker — no
  broad media permissions are declared or requested; camera capture prompts
  `CAMERA` at use.
- **CI:** not device-exercised (emulator has `-camera-back none`); the
  permission strings and picker wiring are unchanged from the shipping SDK 52
  behavior, and expo-doctor passes 18/18 on the new pins.
- **Wave 2:** none.

### Microphone
- **Config:** the app records NO audio (`expo-speech` is TTS-only, no
  recording API exists in source), so `android.permission.RECORD_AUDIO` was
  REMOVED from `app.json` for the store release — an unused mic permission
  fails Play review and would falsify the Data Safety form. Re-add it only
  together with a real recording feature.
- **CI:** static audit (`audit:e2e`) verifies flows/app ids; nothing to
  device-exercise while no recording feature ships.
- **Wave 2:** none.

### Notifications
- **Config:** `expo-notifications ~0.32.17` (SDK 54 pin) with the existing
  icon/color plugin config; `POST_NOTIFICATIONS` runtime permission flow
  (Android 13+) is handled by the library and the guarded `src/push.ts`
  integration, unchanged by 16.
- **CI:** `push-deeplink-open.yaml` covers the notification→deep-link entry
  path on the API 36 emulator.
- **Wave 2:** billing-lifecycle notification deep links (grace period /
  on-hold recovery) land with agent D's RecoveryCard kinds; the entry path
  they rely on is covered today.

### Sharing (reports)
- **Config:** `expo-sharing ~14.0.8` + `expo-file-system ~19.0.23` (SDK 54
  pins; the version-pin contract test in
  `src/__tests__/report-actions.test.ts` was updated to the SDK 54 ranges).
  FileProvider-based share sheet is unchanged on API 36.
- **CI:** share/download success-ordering contract tests run in `npm test`;
  device share-sheet interaction is not Maestro-driven (system UI).
- **Wave 2:** none.

### Deep links / app links
- **Config:** unchanged — `applinks:app.aivolearning.com` (iOS) and the
  autoVerify intent filter with 12 path prefixes (Android). API 36 changes
  nothing about Digital Asset Links verification. See doc 19 for AASA/assetlinks.
- **CI:** the deeplink-tagged Maestro subset is the blocking PR gate, now on
  API 36.
- **Wave 2:** WS8 app-links smoke (agent E) adds the staging assetlinks/AASA
  smoke; no toolchain work left here.

### Background / process recovery
- **Config:** no foreground services, no exact alarms, no boot receivers —
  none of the Android 16 background execution changes apply. State recovery
  after process death goes through secure-store session + fingerprint-scoped
  OTA (`expo-updates ~29.0.19`, `fallbackToCacheTimeout: 0`).
- **CI:** `offline-resume.yaml` (airplane-mode resilience, android-only tag)
  runs in the nightly full suite on API 36.
- **Wave 2:** pending-purchase recovery UX (billing lifecycle) is agent D
  scope; the process-recovery substrate it needs is covered.

### Lesson Lock (lock task / screen pinning, device owner)
- **Config plugin** (`plugins/withLessonLock.js`): still applies
  `android:lockTaskMode="if_whitelisted"` to `.MainActivity` — verified
  present in the SDK 54 prebuild output.
- **Native module** (`modules/lesson-lock`, Kotlin): reviewed against
  compileSdk 36 —
  - `getParcelableExtra` uses the API 33+ typed overload with a guarded
    deprecated fallback below 33 (deprecation is warn-only, not a compile
    break);
  - both exported components (`LessonLockAdminReceiver`,
    `LessonLockProvisioningActivity`) declare explicit `android:exported`
    with `BIND_DEVICE_ADMIN` protection — compliant with the exported-
    component enforcement that has been mandatory since targetSdk 31 and
    unchanged at 36;
  - lock-task APIs (`setLockTaskPackages`, `startLockTask`,
    `lockTaskModeState`) have no restrictions added in API 36 for device-owner
    or pinning use;
  - `useDefaultAndroidSdkVersions()` in its `build.gradle` inherits
    compileSdk/minSdk from the app (36/24) — no hardcoded SDK levels to drift.
  No source changes were required.
- **CI:** `learner-lesson-lock.yaml` exercises the screen-pinning path on the
  API 36 emulator (nightly full suite). Device-owner lock-task requires a
  provisioned device and stays a manual/AivoOS-lab check (doc 18).
- **Wave 2:** none.

## What CI runs where (post-upgrade)

- `mobile.yml` validate: typecheck, `npm test` (376 node:test), `test:components`
  (jest-expo 54, 49 tests), copy/design/e2e audits, 4 parity audits, OTA-gate
  self-test, Metro export (all platforms) — all verified green on the SDK 54
  tree.
- `mobile-build.yml` validate: expo-doctor (18/18 green on SDK 54) + export;
  native-build: EAS cloud build (unchanged).
- `mobile-e2e.yml`: prebuild + gradle assembleRelease + Maestro on **API 36**
  emulator; the tar/@expo-cli interop guard steps were REMOVED — @expo/cli in
  SDK 54 depends on tar ^7 natively, so the `overrides.tar` pin and the
  `patches/@expo+cli+*.patch` were deleted outright.
