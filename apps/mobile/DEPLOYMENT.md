# AIVO Mobile — CI/CD & releases

How a fix reaches a device, how versioning works, and the one-time setup.

The pipeline lives in [`.github/workflows/mobile.yml`](../../.github/workflows/mobile.yml)
and uses **EAS Update** (Expo's over-the-air service) for instant JS fixes plus
**EAS Build** for native binaries.

```
push to a branch ──▶ validate (typecheck + Metro export)                 every push / PR
manual dispatch  ──▶ verify-ota-evidence ─▶ publish-update               OTA, JS + assets only
                     (P01 mobile-ota verdict)  (eas update → production,  (publish_ota=true,
                                                mobile-production approval) ota_sha=<commit>)
manual dispatch  ──▶ build (eas build → store binary)                    native / SDK changes
```

## Shipping a JS fix over the air — how it works (P01: gated, never on push)

The `production` EAS branch is served to every store binary on the
`production` channel, so publishing to it is a **production mutation**. A push
to `main` therefore **never** publishes (it used to: run 35805407753 shipped
`966512ff` whose device lane then failed). An operator publishes ONE exact
commit:

```bash
gh workflow run mobile.yml --ref main \
  -f publish_ota=true -f ota_sha=<full sha> [-f ota_base_sha=<previous OTA sha>]
```

1. `verify-ota-evidence` runs the canonical candidate-evidence verifier in
   phase **`mobile-ota`** for that commit (`scripts/ci/candidate-evidence-policy.json`):
   a **GO production release** of it by `deploy-production.yml` (the backend the
   OTA talks to), green CI incl. the P07 DB certification, Security, gitleaks,
   SBOM signing, and **real Android/iOS/device certification** (the full
   Mobile E2E lane; a later failed lane for the same SHA HOLDs). Artifact
   `candidate-evidence-mobile-ota` records the verdict.
2. Only then does `publish-update` ask the **`mobile-production`** Environment
   reviewer, check out exactly `ota_sha`, run the native-safety gate over
   `ota_base_sha..ota_sha`, load the `production` profile's `EXPO_PUBLIC_*`
   values from `eas.json`, check that an export with them carries the
   production auth provider and Clerk key, and `eas update --branch production`.

> **Where an OTA gets its `EXPO_PUBLIC_*` values.** `eas update` does not read
> the `env` block of an `eas.json` build profile; it bundles with the process
> environment. The workflow therefore exports the `production` profile's
> `EXPO_PUBLIC_*` values (`scripts/ci/ota-profile-env.mjs env`) before the
> export, and `scripts/ci/ota-profile-env.mjs check` refuses to publish when the
> environment differs from the profile or when a bundle lacks the production
> Clerk publishable key (the proof that the bundler saw that environment). Without it an OTA would fall back to the
> legacy sign-in and drop Clerk on every installed app (RT-45). Change a
> production value in `eas.json`, never in the workflow; a step-level
> `EXPO_PUBLIC_*` override would fail the check. If an EAS environment on
> expo.dev is ever adopted instead (`eas update --environment production`), keep
> the check.

Apps built with the `production` channel (see `eas.json`) check for updates on
launch and apply the new JS bundle on the **next** launch
(`fallbackToCacheTimeout: 0` keeps startup instant). No App Store / Play Store
review, no reinstall. Operator flow and verification commands:
`docs/devops/candidate-evidence-verdict.md`.

> ⚠️ **OTA ships JavaScript + assets only.** Anything that changes the native
> layer — adding/upgrading a native dependency, bumping the Expo SDK, or editing
> native app config (icons, splash, permissions, `plugins`, bundle id) — **cannot**
> go out over the air. It needs a new native build (`build` job) and a store
> release. You don't have to police this by hand: the `fingerprint`
> `runtimeVersion` policy (below) makes EAS detect it and withhold an incompatible
> OTA on its own, and the workflow runs a **blocking pre-publish gate**
> (`scripts/ci/check-ota-native-safety.mjs`) before every `eas update` — it notes
> native-affecting changes under the fingerprint policy, and refuses to publish
> at all if `app.json` ever regresses to a non-fingerprint policy without the
> matching version bump (or fails to parse).

## Versioning & version tags

`runtimeVersion` is the **OTA compatibility key** — EAS only serves an update to a
binary whose `runtimeVersion` matches the update's. This repo uses the
**`fingerprint`** policy (`app.json`), so that key is a hash of the *native layer*
(native deps + native app config), computed automatically:

- **JS / asset fix** → fingerprint unchanged → the update reaches **every**
  installed app. Just merge to `main`. No version edits, no ceremony.
- **Native change** (native dep, SDK bump, icon/permission/plugin/bundle-id) →
  fingerprint changes → EAS **won't** serve the OTA to old binaries (they'd crash
  on it). You build a new binary and ship it through the stores; once installed it
  carries the new fingerprint and resumes receiving OTAs.

So there's **no "don't bump the version" rule** to remember (that was the trap
with the older `appVersion` policy): `version` is now purely the human/store label
and you can change it whenever you cut a release. Build numbers stay automatic
(`autoIncrement` + `appVersionSource: "remote"` in `eas.json`) — you never
hand-edit `buildNumber` / `versionCode`.

| "Version" | Where | Who sets it | Purpose |
| --- | --- | --- | --- |
| `runtimeVersion` (fingerprint) | computed by EAS | automatic | OTA compatibility — native-layer hash |
| build number | EAS (remote) | automatic | unique per store upload |
| `version` (e.g. `1.0.0`) | `app.json` + `package.json` | you, per store release | human/store label |

### Do we need version tags? Yes — for native (store) releases.

OTA updates are **auto-versioned by EAS** (each `eas update` gets an update group
ID at expo.dev → Updates), so individual JS pushes don't need a git tag.

**Native binaries do** warrant a tag — that's the artifact people install from the
stores. Convention:

```bash
# When you cut a native build for the stores:
git tag -a mobile-v1.1.0 -m "Mobile 1.1.0 — <SDK bump / native change summary>"
git push origin mobile-v1.1.0
```

Tags are intentionally **not** auto-pushed by CI, and the `build` job is manual —
a store release should be a deliberate act.

## One-time setup

You said the Expo account exists — these are the values to wire in:

1. **Link the EAS project.** From `apps/mobile`, logged in (`eas login`):
   ```bash
   eas init
   ```
   This creates/links the project and writes the real id into `app.json`.
   It replaces the `REPLACE_WITH_EAS_PROJECT_ID` placeholders in both
   `extra.eas.projectId` and `updates.url` (`https://u.expo.dev/<id>`).
   Commit the result.

2. **`EXPO_TOKEN` repo secret.** expo.dev → Account settings → Access tokens →
   create a token (a **robot** account is recommended for CI). Add it under
   GitHub → repo → Settings → Secrets and variables → Actions → **Secrets**.

3. **`EXPO_PUBLIC_*` values live in `eas.json`.** Store builds read them from
   the build profile, and the OTA publish exports the same profile's values
   (see "Where an OTA gets its `EXPO_PUBLIC_*` values" above), so the backend
   URL, auth provider and Clerk publishable key are set once, per profile. The
   `EXPO_PUBLIC_API_URL` repo variable is no longer read by the OTA publish.

4. **First native build** so there's a binary the OTA channel can update:
   ```bash
   EXPO_NO_CAPABILITY_SYNC=1 eas build --profile production --platform all
   eas submit --profile production --platform all   # or upload manually
   ```
   After this, a gated OTA dispatch (above) can update that binary.

## Channels & branches

`eas.json` defines three channels; each maps to the EAS branch of the same name:

| Profile / channel | Use | How it updates |
| --- | --- | --- |
| `development` | dev client | manual `eas update --branch development` |
| `preview` | internal QA builds | manual `eas update --branch preview` |
| `production` | store builds | **gated** — `mobile.yml` dispatch with `publish_ota=true` (mobile-ota verdict + `mobile-production` approval) |

Never point the production channel at another branch by hand
(`eas channel:edit production …`) or run `eas update --branch production`
locally: both bypass the P01 evidence gate. QA on `preview` first, then
publish the same commit through the gated dispatch.

## Triggering a native build

GitHub → Actions → **Mobile** → Run workflow → set **build** = true and pick a
**profile**. Or locally:
`EXPO_NO_CAPABILITY_SYNC=1 eas build --profile production --platform all`.
After any v1 iOS build, verify the main App ID still has Family Controls
Distribution and the Focus App Group enabled in the Apple Developer portal.
See [the capability-preservation runbook](../../docs/mobile-app/22-ios-family-controls.md#3b-preserve-apples-capabilities-during-v1-builds).

## iOS purpose strings (App Review 2.5.1 / 5.1.1)

The built `Info.plist` gets its permission purpose strings from `app.json`
plugin options — and every Expo plugin **injects a vague default** ("Allow
$(PRODUCT_NAME) to access your microphone") for each permission its native
module *could* use, whether or not the app uses it. Apple rejects builds for
exactly that: a purpose string for a feature the app doesn't have, or one that
doesn't say why access is needed (v1.0 build 40 was rejected for the
`expo-image-picker` microphone default and the `expo-secure-store` Face ID
default; neither capability is used anywhere).

The policy, enforced by hand in `app.json`:

- Declare a purpose string **only** for a permission a shipped flow actually
  requests; set every other permission a plugin offers to `false` so the key is
  stripped from the plist (`microphonePermission: false`,
  `faceIDPermission: false`).
- Write kept strings to say **what the user did, what is accessed, and what
  the data is used for** — never the "App needs X access" pattern.
- When adding a native dependency, check its config plugin for permission
  defaults (`grep -r UsageDescription node_modules/<pkg>/plugin/`) and either
  disable or overwrite each one, then verify the result with
  `npx expo config --type introspect` before requesting a store build.

## Troubleshooting

- **`verify-ota-evidence` HOLDs** → read its job summary: the reason codes name
  the missing evidence (e.g. `production-release:evidence-missing` — promote the
  commit through `deploy-production.yml` first; `mobile-device-certification:*`
  — get a green full Mobile E2E lane for that exact SHA). Nothing was published.
- **`publish-update` fails fast in "Preflight"** → exactly what the error says:
  either `EXPO_TOKEN` isn't set as a repo secret, or `app.json` still has the
  `REPLACE_WITH_EAS_PROJECT_ID` placeholder (run `eas init` and commit).
- **Update published but devices don't get it** → the installed binary's
  fingerprint doesn't match the update's (its native layer differs, so it needs a
  fresh build), or it was built on a different channel. Check expo.dev → Updates
  and the build's channel / runtimeVersion.
- **A fix won't take over OTA** → it's a native change; the workflow's
  "OTA native-safety gate" step will have said so in its `::notice` (fingerprint
  isolation withheld the update from stale binaries). It needs a `build` +
  store release, not an update.

## Android release optimization (R8) — Play Console "App optimization"

Play Console scores every uploaded AAB on shrinking / obfuscation /
optimization ("App optimization" on the bundle details page). Release builds
enable **R8 minification + resource shrinking** via `expo-build-properties`
in `app.json` (`enableMinifyInReleaseBuilds` +
`enableShrinkResourcesInReleaseBuilds`) — without them every score shows
red (`Low`, obfuscation ~1%, no R8 configuration reported).

What to know when touching this:

- **Keep rules** live in the same plugin block (`extraProguardRules`). The
  three entries are load-bearing: Nitro Modules (react-native-iap v15 binds
  Kotlin↔C++ over JNI by class name), Play Billing, and the local
  `com.aivo.lessonlock` module (outside the `expo.modules.*` namespace that
  expo-modules-core's consumer rules cover). Everything else (React Native,
  Expo modules, Hermes) ships its own consumer ProGuard rules — do **not**
  add blanket `-keep` rules for them; broad keeps directly lower the Play
  optimization score this exists to fix.
- **Crash symbolication is automatic.** For App Bundles, AGP embeds the R8
  mapping file inside the AAB (`BUNDLE-METADATA/…/proguard.map`); Play
  extracts it and deobfuscates crash/ANR stacks. No manual mapping upload.
- **R8 issues only surface in release builds.** The `android-e2e` workflow
  already builds `:app:assembleRelease`, so Maestro flows exercise the
  minified binary on every PR. Still: after any change to native deps or
  these rules, run a `preview` build and smoke-test the
  obfuscation-sensitive paths on the internal track before production —
  IAP purchase/restore, lesson lock engage/release, deep links, push
  notifications, and OTA update application.
- **This is a native-layer change** (plugin config → fingerprint change):
  shipping or editing it requires a new store build; it cannot go out OTA.
- Play may still advise "Upgrade to AGP version 9.0" — AGP is pinned by the
  Expo SDK (SDK 54 → AGP 8.x). That row resolves on a future SDK upgrade;
  it is advisory and does not block the optimization score improving.

## Universal links (deliberately NOT a catch-all)

The Android intent filters in `app.json` and the AASA/assetlinks responses the
web app serves (`apps/web/src/app/.well-known/`) claim **exactly** the
first-party paths the app renders natively — `/accept-invite`, `/welcome`,
`/invite`, `/reset-password`, `/quiz`, `/assessment`, `/profile-review` and the
five role shells (`/learner`, `/parent`, `/caregiver`, `/teacher`,
`/therapist`) — and **deliberately not `/`**. A catch-all would hijack every
emailed or shared `app.aivolearning.com` link into the app, including admin
consoles, marketing pages, legal/help content and web-only auth flows that
have no native surface; those must keep opening in the browser. Full path
list, env vars (Apple Team ID, Android signing fingerprints), rotation and
verification runbook: `docs/mobile-app/19-app-links-and-aasa.md`.
