# Build and E2E runbook

What is proven to work, what is not, and how to finish the parts that need a
machine this one isn't.

## Verified here

| Step | Command | Result |
| --- | --- | --- |
| JS bundle, all platforms | `npx expo export --platform all` | ✅ Android 8.33 MB / iOS 8.47 MB Hermes + web |
| Native project generation | `npx expo prebuild --platform android` | ✅ (after the tar fix below) |
| Typecheck | `npm run typecheck` | ✅ clean |
| Unit + contract | `npm test` | ✅ 234 pass |
| Component | `npm run test:components` | ✅ 24 pass |
| Localization | `npm run audit:copy` | ✅ clean |
| Design system | `npm run audit:design` | ✅ clean (typeface + colour tokens) |
| E2E flow consistency | `npm run audit:e2e` | ✅ 120 asserted strings matched |
| Maestro syntax | `maestro check-syntax .maestro/**` | ✅ all 20 files |
| Badge counters | `tsx --test test/badge-counters.test.ts` (family-svc) | ✅ 2 pass against live Postgres |

## Two build blockers found by actually building

Neither was visible from reading the code; both needed a real build attempt.

### 1. `tar` override broke `expo prebuild` — and therefore `eas build`

`apps/mobile/package.json` pinned `"overrides": { "tar": "^7.5.19" }`. tar 7
sets `__esModule: true` with no `default` export, and `@expo/cli` does
`_interopRequireDefault(require("tar")).default.extract(...)`. That resolves to
`undefined`, so prebuild died with:

```
Cannot read properties of undefined (reading 'extract')
```

`eas build` runs prebuild, so **the production native build path was broken**.

The override also bought nothing: the advisory it appears to target
(GHSA-r292-9mhp-454m) lists `<=7.5.20` as vulnerable, so the pinned 7.5.20 is
*inside* the vulnerable range, exactly like 6.x. Pinning `^6.2.1` restores the
CommonJS shape `@expo/cli` was built against with no change in exposure. This
is a build fix, not a security fix, and should not be described as one.

### 2. `minSdkVersion` was not declared in the managed config

`app.json`'s `expo-build-properties` set only `kotlinVersion`, so the generated
project fell back to a lower minSdk than React Native 0.76.9's prefab libraries
are built for:

```
No compatible library found for //ReactAndroid/hermestooling.
android.arm64-v8a: User has minSdkVersion 21 but library was built for 24
```

Declaring `minSdkVersion: 24` (plus `compileSdkVersion` 35 /
`targetSdkVersion` 34) in `expo-build-properties` is the managed-workflow fix:
it propagates on **every** prebuild, local and EAS, rather than being patched
into a generated directory that is regenerated and gitignored.

## Not completed here: the native APK

With both fixes, the Gradle build compiles everything — 479 tasks, all Kotlin
and Java — and stops at one third-party native step:

```
:expo-modules-core:configureCMakeDebug[arm64-v8a]
[CXX1210] .../expo-modules-core/android/CMakeLists.txt : No compatible library found
```

It fails identically for `x86_64`, so it is not ABI-specific.

**This is not a repo defect, and the diagnosis is worth keeping.** Running the
prefab CLI by hand with the exact arguments Gradle passes — same packages, same
ABI, `--os-version 24 --stl c++_shared --ndk-version 26` — **succeeds and emits
the libraries**:

```
java -jar <gradle-cache>/com.google.prefab/cli/2.1.0/cli-2.1.0-all.jar \
  --build-system cmake --platform android --abi x86_64 \
  --os-version 24 --stl c++_shared --ndk-version 26 --output /tmp/pf \
  <react-android-0.76.9-debug/prefab> <fbjni-0.6.0/prefab>
```

So the prefab packages are compatible; it is AGP's own
`GeneratePrefabPackages` glue that rejects them in this container. That points
at the local AGP/NDK/CMake installation, not the project — EAS builds in
Expo's pinned image. Anyone reproducing this should start from that CLI
command: if it succeeds and Gradle still fails, the toolchain is the variable.

Environment used: Ubuntu 24.04, JDK 21, Android SDK cmdline-tools 11076708,
platforms 35, build-tools 35.0.0, NDK 26.1.10909125, SDK CMake 3.22.1,
Gradle 8.10.2.

## Not completed here: running Maestro against a device

Maestro 2.7.0 is installed and every flow passes `maestro check-syntax`, but
`/dev/kvm` does not exist in this container and no CPU virtualization
extensions are exposed, so an Android emulator cannot start:

```
You have 0 devices connected, which is not enough to run 1 shards.
```

The flows are therefore **authored, syntax-checked and copy-verified, but not
executed**.

### What replaces a device, and what doesn't

`npm run audit:e2e` cross-checks every literal a flow waits for against the
English catalog. This is not a substitute for running the flows — it cannot
tell you a button is unreachable — but it closes the failure mode that actually
bites: someone rewords a heading, every test still passes, and the E2E suite
breaks silently on the next runner that has a device.

It caught a real error the day it was written: `teacher-journey.yaml` waited for
*"Your class's graded assignments, by category."* while the app renders
*"Graded assignments for your class, by category."* That flow would have hung
until timeout on a device.

The check is mutation-tested. Two earlier versions of it were **provably
vacuous** and were fixed:

- bidirectional containment let a typo pass because the catalog contained the
  fragment "at a glance";
- treating any `.` as regex syntax filed every assertion ending in a full stop
  as "unverifiable" — so `Note saved.` → `Note stored.` passed.

Both mutations now fail the check. A test that cannot fail is worse than no
test, so this property is worth re-verifying whenever the matcher changes.

## To finish on a machine with an emulator

```bash
# 1. Toolchain
export ANDROID_HOME=/path/to/sdk
sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0" \
           "ndk;26.1.10909125" "cmake;3.22.1" "emulator" \
           "system-images;android-35;google_apis;x86_64"

# 2. Build (both fixes above are already in the repo)
cd apps/mobile
npm ci && npx expo prebuild --platform android
(cd android && ./gradlew assembleDebug)

# 3. Device
avdmanager create avd -n aivo -k "system-images;android-35;google_apis;x86_64"
emulator -avd aivo -no-window -no-audio &
adb wait-for-device
adb install android/app/build/outputs/apk/debug/app-debug.apk

# 4. Flows — seed credentials come from the environment, never the repo
export MAESTRO_PARENT_EMAIL=... MAESTRO_PARENT_PASSWORD=...
export MAESTRO_TEACHER_EMAIL=... MAESTRO_TEACHER_PASSWORD=...
export MAESTRO_THERAPIST_EMAIL=... MAESTRO_THERAPIST_PASSWORD=...
export MAESTRO_CAREGIVER_EMAIL=... MAESTRO_CAREGIVER_PASSWORD=...
export MAESTRO_LEARNER_A_NAME=... MAESTRO_LEARNER_B_NAME=...
export MAESTRO_CAREGIVER_UNGRANTED_SECTION=Reports
export MAESTRO_PRO_SUBJECT=Science
maestro test .maestro
```

### Seed requirements the flows depend on

| Flow | Needs |
| --- | --- |
| `parent-learner-switch` | a parent with **two** learners, named by `MAESTRO_LEARNER_A_NAME` / `_B_NAME` |
| `parent-pro-subject-selection` | a learner on an **active Pro** plan; `MAESTRO_PRO_SUBJECT` eligible and currently unselected |
| `caregiver-restricted-section` | a caregiver grant that **withholds** `MAESTRO_CAREGIVER_UNGRANTED_SECTION` — if the seed grants everything, fix the seed rather than skipping the flow, or the permission test passes vacuously |
| `therapist-journey` | a caseload with at least one assigned learner (the note composer is learner-scoped) |
| `android-back-navigation` | Android only — `back` is the hardware key |
