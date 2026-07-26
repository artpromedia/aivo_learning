# Build and E2E runbook

What is proven to work, what is not, and how to finish the parts that need a
machine this one isn't.

## Verified here

| Step | Command | Result |
| --- | --- | --- |
| JS bundle, all platforms | `npx expo export --platform all` | ✅ Android 8.33 MB / iOS 8.47 MB Hermes + web |
| Native project generation | `npx expo prebuild --platform android` | ✅ (after the tar fix below) |
| **Android APK** | `env -u JAVA_TOOL_OPTIONS ./gradlew assembleDebug` | ✅ 125 MB, 4 ABIs, 738 tasks |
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

## The native APK — built

`app-debug.apk`, 125 MB, all four ABIs (arm64-v8a, armeabi-v7a, x86, x86_64),
`com.aivo.mobile`, compileSdk 35 / targetSdk 34, containing
`libreactnative.so`, `libexpo-modules-core.so` and `classes.dex`. 738 Gradle
tasks, BUILD SUCCESSFUL.

Getting there needed a third fix beyond the two above, and it is worth writing
down because the error message points nowhere near the cause.

### `[CXX1210] No compatible library found` — caused by `JAVA_TOOL_OPTIONS`

The build failed at `:expo-modules-core:configureCMakeDebug`, for every ABI,
with:

```
[CXX1210] .../expo-modules-core/android/CMakeLists.txt debug|arm64-v8a
        : No compatible library found
```

That message means "prefab rejected the native packages" — and prefab had not
rejected anything. AGP's debug log shows its own prefab invocation exiting **0**,
with exactly the arguments the packages support (`--os-version 24 --stl
c++_shared --ndk-version 26`).

The cause is that AGP reads the prefab process's **stderr** to decide whether it
succeeded. This environment exports `JAVA_TOOL_OPTIONS` (proxy + truststore
settings), so every JVM it launches prints

```
Picked up JAVA_TOOL_OPTIONS: -Djavax.net.ssl.trustStore=... -Dhttps.proxyHost=...
```

to stderr before doing anything. AGP treats that line as prefab output and
reports a rejection that never happened.

**Fix: clear `JAVA_TOOL_OPTIONS` for the Gradle invocation.**

```bash
env -u JAVA_TOOL_OPTIONS ./gradlew assembleDebug
```

This is an environment interaction, not a repo defect — but it will bite any CI
image or corporate proxy setup that sets `JAVA_TOOL_OPTIONS` globally, and the
diagnosis is otherwise a long dead end. How it was isolated, in case it recurs
in another form:

1. Run the prefab CLI by hand with AGP's exact arguments → it succeeds.
2. Vary only `--stl` → `c++_static` / `none` reproduce AGP's exact message,
   proving the message means "STL mismatch" and nothing else.
3. Read AGP's `--debug` log → its own prefab call used `c++_shared` and exited
   0, so the message could not be about the arguments.
4. Read `build/intermediates/cxx/.../logs/<abi>/prefab_stderr.txt` → it contains
   only the `Picked up JAVA_TOOL_OPTIONS` line.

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

# 2. Build (the repo-side fixes are already committed). Clear
#    JAVA_TOOL_OPTIONS — see the CXX1210 section above.
cd apps/mobile
npm ci && npx expo prebuild --platform android
(cd android && env -u JAVA_TOOL_OPTIONS ./gradlew assembleDebug)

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
