# Build and E2E runbook

What is proven to work, what is not, and how to finish the parts that need a
machine this one isn't.

## Verified here

| Step | Command | Result |
| --- | --- | --- |
| JS bundle, all platforms | `npx expo export --platform all` | ✅ Android 8.33 MB / iOS 8.47 MB Hermes + web |
| Native project generation | `npx expo prebuild --platform android` | ✅ |
| **Android APK** | `env -u JAVA_TOOL_OPTIONS ./gradlew assembleDebug` | ✅ 125 MB, 4 ABIs, 738 tasks |
| Typecheck | `npm run typecheck` | ✅ clean |
| Unit + contract | `npm test` | ✅ 234 pass |
| Component | `npm run test:components` | ✅ 24 pass |
| Localization | `npm run audit:copy` | ✅ clean |
| Design system | `npm run audit:design` | ✅ clean (typeface + colour tokens) |
| E2E flow consistency | `npm run audit:e2e` | ✅ 153 asserted strings matched, 42 pattern assertions flagged unverifiable, no hardcoded credentials |
| E2E coverage floor | `node --experimental-strip-types --test src/__tests__/e2e-coverage.test.ts` | ✅ 9/9 (appId + name on all 30 flows, journey depth per role) |
| Maestro syntax | `maestro check-syntax .maestro/**` | ✅ all 20 files at the time of the original run; the 13 deep-link files added since were YAML-validated (all parse as front-matter + commands) — `maestro test` in CI re-parses every file before driving the device |
| Badge counters | `tsx --test test/badge-counters.test.ts` (family-svc) | ✅ 2 pass against live Postgres |

## Two build blockers found by actually building

Neither was visible from reading the code; both needed a real build attempt.

### 1. `tar` override broke `expo prebuild` — RETIRED at SDK 54 (historical)

> **Status (Expo SDK 54):** fully retired. `@expo/cli` 54.x depends on
> `tar ^7.5.2` natively, so the `overrides.tar` pin, the
> `patches/@expo+cli+*.patch` workaround and both "Guard — tar/@expo/cli
> interop for prebuild" steps in `mobile-e2e.yml` were deleted. The section
> below is kept as the historical record of the SDK 52-era failure.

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

Declaring `minSdkVersion: 24` (now alongside `compileSdkVersion` 36 /
`targetSdkVersion` 36 and `kotlinVersion` 2.2.20 — the react-native-iap 15.6
Android rail requires Kotlin 2.2+) in `expo-build-properties` is the
managed-workflow fix:
it propagates on **every** prebuild, local and EAS, rather than being patched
into a generated directory that is regenerated and gitignored.

## The native APK — built

`app-debug.apk`, 125 MB, all four ABIs (arm64-v8a, armeabi-v7a, x86, x86_64),
`com.aivo.mobile`, at the time compileSdk 35 / targetSdk 34 (now 36/36 after
the SDK 54 upgrade), containing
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

## Device execution: `.github/workflows/mobile-e2e.yml`

This container still cannot run the flows — `/dev/kvm` does not exist and no
CPU virtualization extensions are exposed, so an Android emulator cannot
start:

```
You have 0 devices connected, which is not enough to run 1 shards.
```

What changed is that execution no longer depends on someone following this
runbook by hand: **`.github/workflows/mobile-e2e.yml` runs the flows on real
emulators in CI.**

> **Architecture note (Prompt 4, post-incident 2026-08-25 — see
> `25-e2e-incident-2026-08-25.md`):** the single build-then-run job described
> below was restructured after run 32806966311's 90-minute job-cap kill
> destroyed all evidence. The workflow now separates `android-build` /
> `ios-build` (the native binaries, built once, SHA-256-hashed into the
> certification manifest) from the sharded `android-e2e (shard N)` /
> `ios-e2e (shard N)` device jobs, which execute their journey-group shard
> (`apps/mobile/scripts/e2e-journey-groups.mjs` — deterministic packing that
> never splits a fixture-mutation domain) through the per-flow runner
> (`apps/mobile/scripts/run-maestro-flows.mjs`: one maestro process per flow,
> hard per-flow cap, journal + JUnit rewritten after every flow, ONE
> infrastructure-class retry, product assertion failures final, run-budget
> guard). Suite levels: PR = `smoke` plus flows impacted by eligible mobile
> changes (iOS also runs for those changes); an unlocalizable mobile change
> falls back to smoke + release-critical. The exact-release lane Deploy —
> Staging dispatches after every deployment and the nightly = `full` plus
> the WS5 device matrix (`android-device-e2e` / `ios-device-e2e`: small
> phone @ API 30 with large-font + reduced-motion a11y smoke, tablet, small
> iPhone, iPad). `android-e2e-cert` / `ios-e2e-cert` merge the shard
> journals into the machine-readable certification manifest
> (`scripts/ci/generate-e2e-certification.mjs`), `mobile-e2e-verdict`
> verifies the manifests for the exact release SHA
> (`scripts/ci/verify-e2e-certification.mjs`), and `mobile-release.yml`
> refuses to build or submit a SHA without a verified manifest set. The
> prose below describes the per-job mechanics that survived the
> restructure (KVM, prebuild flags, emulator options, scrubbing).

For a failed Mobile E2E shard, **Re-run failed jobs** is valid while the
seed-preflight run lease is unexpired (540 minutes): the rerun adopts the
fixture and served-release artifacts from the attempt that created them, and
certification selects the latest journal for each shard. Manifest adoption
continues to fail closed when that lease has expired.

- **`android-e2e` — blocking on pull requests.** ubuntu-latest with KVM
  enabled (the documented udev-rule step), `expo prebuild --platform android`
  + `gradlew :app:assembleRelease` (debug-signed by the Expo template, so no
  keystore secrets; `EXPO_PUBLIC_API_URL` is baked at build time from the
  `EXPO_PUBLIC_STAGING_API_URL` repo variable), then
  `reactivecircus/android-emulator-runner@v2` (API 36, x86_64) installs the
  APK and runs the planned shard flows. PRs run smoke plus flows mapped from
  changed mobile sources, Maestro helpers, or flow files; docs/test-only PRs
  retain Android smoke. The nightly schedule and `workflow_dispatch` (suite:
  full) run **every flow**, including the android-only resilience flows. One build
  landmine remains handled in the workflow: `JAVA_TOOL_OPTIONS` is cleared for
  the Gradle invocation (CXX1210). The tar/@expo/cli interop guard was removed
  with the SDK 54 upgrade (see the retired section above).
- **`ios-e2e` — enabled for eligible same-repository mobile PRs and planned
  schedule/dispatch lanes.** macos-15,
  `expo prebuild --platform ios` + `xcodebuild -sdk iphonesimulator` with
  code signing disabled — a simulator build needs **no Apple credentials**.
  Honest constraint, documented in the workflow too: an unsigned simulator
  build has no team identifier, so `app.aivolearning.com` universal links can
  never verify against the AASA file and https links open Safari instead of
  the app. The deeplink-tagged flows are therefore excluded on iOS (they
  execute for real on Android); running them on iOS needs a signed build on a
  device farm. `android` / `android-only` tags are excluded as before.
  `clerk-network` is excluded on iOS as well: the two flows that need live
  Clerk Frontend-API round-trips never complete there because the runner's
  iOS network stack opens QUIC-only (UDP/443) connections to the Clerk host
  with no TCP fallback — Android executes both green and carries that
  coverage. Evidence and the re-enable condition live on the `ios_tags` plan
  in `mobile-e2e.yml`.

The static gates still run first in that workflow (audit:e2e + the coverage
floor cost seconds; a drifted assertion should fail there, not 25 minutes
later as an emulator timeout), and Maestro's failure screenshots/hierarchies
are uploaded as artifacts when a device run goes red.

The flows in this repo state are therefore **authored, copy-verified, and
wired to execute in CI — but no flow has been executed in THIS container**,
and nothing below claims otherwise.

### The deep-link suite (deeplink tag)

Twelve flows added for executed device E2E of the ADR 0021 routing contract,
all using `openLink` with real `https://app.aivolearning.com/...` app links
(`autoVerify: true` so Android accepts the association on an emulator that
cannot reach the assetlinks endpoint):

| Flow | Proves |
| --- | --- |
| `deeplink-learner-quiz-cold` | cold-start link (app stopped → launch intent) opens the exact quiz take surface, session restored from secure store |
| `deeplink-learner-quiz-warm` | same link delivered to the foregrounded app (Linking url event) |
| `deeplink-homework-assignment` | assignment-specific homework session (or its honest not-found state) — never the generic intake |
| `deeplink-resource-slug` | exact article by slug: takeaway callout + share affordance |
| `deeplink-parent-curriculum-tab` | deterministic subview entry: the Curriculum tab is the visible pane |
| `deeplink-parent-edit-form` | the writable edit form (title, field label, save CTA), never the read-only profile |
| `deeplink-billing-upgrade-context` | `?learnerId=…&plan=premium` context survives into the billing screen (CTA names Premium) |
| `deeplink-stage-homework-mode` | `/learner/stage/nova?mode=homework` opens the stage (chrome asserted regardless of session state) |
| `deeplink-held-through-signin` | a link arriving signed-out is held through in-place sign-in and applied post-auth (uses the new `adult-sign-in-in-place` helper — relaunching would drop the held in-memory link) |
| `deeplink-wrong-role-recovery` | fail-closed wrong-role/wrong-account recovery surface for a learner opening a parent link (which variant renders depends on whether the seeded account holds the parent role) |
| `deeplink-multichild-pin-handoff` | learner TWO's homework link → learner TWO's pane copy → PIN gate greets learner TWO, never the first child |
| `deeplink-back-restores-context` | (Android) back after stacked links restores the PRIOR learner's profile context |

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

## To run locally on a machine with an emulator

CI (`.github/workflows/mobile-e2e.yml`) is the canonical executor; these steps
reproduce it by hand.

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

# 4. Flows — seed credentials come from the environment, never the repo.
#    In CI these map from repo secrets (credentials/PINs/tokens) and repo
#    variables (ids/names) — the full list lives at the top of
#    .github/workflows/mobile-e2e.yml.
export MAESTRO_PARENT_EMAIL=... MAESTRO_PARENT_PASSWORD=...
export MAESTRO_TEACHER_EMAIL=... MAESTRO_TEACHER_PASSWORD=...
export MAESTRO_THERAPIST_EMAIL=... MAESTRO_THERAPIST_PASSWORD=...
export MAESTRO_CAREGIVER_EMAIL=... MAESTRO_CAREGIVER_PASSWORD=...
export MAESTRO_LEARNER_NAME=... MAESTRO_LEARNER_PIN_D1=1  # …D2..D4
export MAESTRO_LEARNER_A_NAME=... MAESTRO_LEARNER_B_NAME=...
export MAESTRO_LEARNER_ID=... MAESTRO_LEARNER2_ID=...
export MAESTRO_QUIZ_ID=... MAESTRO_ASSIGNMENT_ID=... MAESTRO_RESOURCE_SLUG=...
export MAESTRO_INVITE_TOKEN=...
export MAESTRO_FOREIGN_LEARNER_ID=... MAESTRO_FOREIGN_LEARNER_NAME=...
export MAESTRO_CAREGIVER_UNGRANTED_SECTION=Reports
export MAESTRO_PRO_SUBJECT=Science
maestro test .maestro                          # full suite
maestro test .maestro --include-tags deeplink  # the PR-blocking subset
```

### Seed requirements the flows depend on

| Flow | Needs |
| --- | --- |
| `parent-learner-switch` | a parent with **two** learners, named by `MAESTRO_LEARNER_A_NAME` / `_B_NAME` |
| `parent-pro-subject-selection` | a learner on an **active Pro** plan; `MAESTRO_PRO_SUBJECT` eligible and currently unselected |
| `caregiver-restricted-section` | a caregiver grant that **withholds** `MAESTRO_CAREGIVER_UNGRANTED_SECTION` — if the seed grants everything, fix the seed rather than skipping the flow, or the permission test passes vacuously |
| `therapist-journey` | a caseload with at least one assigned learner (the note composer is learner-scoped) |
| `android-back-navigation` | Android only — `back` is the hardware key |
| `deeplink-learner-quiz-*` | `MAESTRO_QUIZ_ID` is a **published, not-yet-submitted** quiz assigned to the `MAESTRO_LEARNER_NAME` learner (the flows never tap submit, so they stay re-runnable) |
| `deeplink-homework-assignment` | `MAESTRO_ASSIGNMENT_ID` is a **ready** (ingested) homework assignment for that learner; a missing seed is caught by the honest not-found copy instead of a hang |
| `deeplink-resource-slug` | `MAESTRO_RESOURCE_SLUG` names a guide **with a written article** (`parent.resources.articles.*`), e.g. `building-reading-stamina-at-home` |
| `deeplink-parent-*` / `deeplink-held-through-signin` | `MAESTRO_LEARNER_ID` is the learner named `MAESTRO_LEARNER_A_NAME` on the parent's roster |
| `deeplink-billing-upgrade-context` | the server plan catalog names its premium tier "Premium" |
| `deeplink-multichild-pin-handoff` | `MAESTRO_LEARNER2_ID` / `MAESTRO_LEARNER_B_NAME` is the parent's second learner, with **≥1 not-started lesson run** so a "Start" CTA renders (the flow stops at the PIN gate — no PIN entered) |
| `deeplink-back-restores-context` | Android only — `back` is the hardware key; needs both learner id/name pairs, distinct first names |
| `deeplink-wrong-role-recovery` | which recovery variant renders (wrong-role vs wrong-account) depends on whether the learner profile's account also holds the parent role; the flow accepts exactly those two LinkRecovery titles and nothing else |
