# Proposal: mobile minimum-version gate route and client contract (Gate B line B6.10)

From Antigravity (mobile client, OTA interaction, and test plan half; Devin's service/route/cache half noted explicitly below for co-sign), for the owner, 2026-12-16. Written against `integration/platform-redteam-2026-12-13` at `2ff256ca`. **Nothing here is built.** The owner approved building a minimum-version gate (D21 choice 5 / D5.5), turned on only once the D19 store release is live on the owner's line; this proposal covers the new public route and contract required to build it.

## Why a new route and contract are needed

`evidence/cutover-baseline.md:79` confirms that no minimum-version or forced-update endpoint or client check exists today in `services/*/src` or `apps/mobile/src`. Installed copies of the pre-D19 store app would retain the old design indefinitely unless a server-driven minimum-version gate prompts or requires an update after the D19 store release is live.

Because the gate must run **before sign-in** (so signed-out phones on an expired build do not enter the retired sign-in screens), it cannot live behind an authenticated route such as `GET /api/users/me/flags`.

## Proposed backend contract (Devin's half — for Devin to verify and co-sign)

- **Route:** One public, unauthenticated, read-only endpoint in `services/identity-svc` (exposed via the web/API gateway BFF that mobile already talks to):
  - `GET /api/identity/mobile/version-policy` (or `/api/mobile/version-policy` if Devin prefers the gateway namespace)
- **Response (`200 OK`, `application/json`):**
  ```json
  {
    "contractVersion": "mobile-version-policy/1",
    "enforcement": "off",
    "ios": {
      "minSupportedVersion": "1.0.0",
      "storeUrl": "https://apps.apple.com/app/aivo-learning/id<app-store-id>"
    },
    "android": {
      "minSupportedVersion": "1.0.0",
      "storeUrl": "https://play.google.com/store/apps/details?id=com.aivo.mobile"
    }
  }
  ```
- **Cache rule and cost (for Devin to confirm):**
  - `Cache-Control: public, max-age=300, stale-while-revalidate=60` (5-minute edge/CDN cache; emergency rollback propagates within 5 minutes, or immediately via CDN purge).
  - Read purely from in-process environment variables — **zero DB queries, zero migrations, zero PII, negligible compute cost**.

## Settings that carry the policy, who sets them, and how they change

| Setting (env var / Helm ConfigMap key) | Type / Values | Default (shipped) | Meaning |
| --- | --- | --- | --- |
| `AIVO_MOBILE_VERSION_GATE_ENFORCEMENT` | `"off" \| "warn" \| "block"` | `"off"` | Gate mode. Ships `"off"` in every environment; never turned on until D19 is live on both stores and the owner approves the cutover line. |
| `AIVO_MOBILE_MIN_VERSION_IOS` | Strict SemVer `MAJOR.MINOR.PATCH` | `"1.0.0"` | Lowest iOS `nativeApplicationVersion` allowed without update prompt/block. |
| `AIVO_MOBILE_MIN_VERSION_ANDROID` | Strict SemVer `MAJOR.MINOR.PATCH` | `"1.0.0"` | Lowest Android `nativeApplicationVersion` allowed without update prompt/block. |
| `AIVO_MOBILE_STORE_URL_IOS` | HTTPS URL | App Store listing URL | Store deep link opened by the iOS update button. |
| `AIVO_MOBILE_STORE_URL_ANDROID` | HTTPS URL | `https://play.google.com/store/apps/details?id=com.aivo.mobile` | Store deep link opened by the Android update button. |

- **Who sets and changes the minimum version:** Only the release lead / owner via a reviewed Helm/Kubernetes ConfigMap PR (same governance as every other switch line — never edited by a lane, never changed automatically on build).
- **How it is turned on and rolled back:**
  1. Ship the code with `AIVO_MOBILE_VERSION_GATE_ENFORCEMENT="off"`.
  2. After the D19 binary (e.g. `1.1.0`) is verified live on both Apple App Store and Google Play, the owner approves a line setting `AIVO_MOBILE_MIN_VERSION_IOS` / `AIVO_MOBILE_MIN_VERSION_ANDROID` to the D19 version and `AIVO_MOBILE_VERSION_GATE_ENFORCEMENT="warn"` (soak window) and then `"block"` (hard cutover).
  3. **Instant rollback:** set `AIVO_MOBILE_VERSION_GATE_ENFORCEMENT="off"` in ConfigMap and redeploy/reload `identity-svc`; clients unblock on next foreground/launch (within `max-age=300` s) without a store release.

## Mobile client behaviour (Antigravity's half)

- **Version source:** Read the installed native binary version from existing `getBuildInfo().appVersion` (`apps/mobile/src/buildInfo.ts:34-48`, backed by already-installed `expo-application` `nativeApplicationVersion`). **Zero native-config changes (`app.json`, `eas.json`, `ios/`, `android/`) are required.**
- **Comparison:** Strict numeric SemVer tuple compare `[major, minor, patch]` (ignoring optional pre-release/build suffix for stability, or treating unparseable strings as `"unknown"`).
- **When it checks:** Once on app cold launch and again on `AppState` transition to `"active"` (debounced to at most once every 5 minutes, with a short 4-second fetch timeout so launch never stalls).
- **Fail-open safety:** On network error, timeout, HTTP 5xx, malformed JSON, missing platform block, or `appVersion === "unknown"` (e.g., local Expo Go / simulator dev harness), the gate **fails open** (allows the app to run normally) so an API outage never locks learners out of offline or cached lessons.
- **UI behaviour:**
  - `enforcement === "off"` or `appVersion >= minSupportedVersion`: renders nothing.
  - `enforcement === "warn"` and `appVersion < minSupportedVersion`: renders a calm, dismissible banner at top of the shell (dismissed for the current app session) with a ≥ 48 pt button opening `storeUrl` via `Linking.openURL`.
  - `enforcement === "block"` and `appVersion < minSupportedVersion`: renders a full-screen accessible update gate above the root navigator (blocking all old-design screens and deeplinks), with plain copy localized in all 10 mobile locales (`en`, `es`, `fr`, `de`, `pt`, `ar`, `hi`, `ja`, `ko`, `zh`), a ≥ 48 pt primary button opening `storeUrl`, and a secondary "Check again" button so a user who updated or recovered after rollback can re-check without force-quitting.

## Behaviour with over-the-air (OTA / EAS Update) updates

`apps/mobile/app.json:8-14` configures Expo Updates with `"runtimeVersion": { "policy": "fingerprint" }` and `fallbackToCacheTimeout: 0`:

1. **OTA updates do NOT change `nativeApplicationVersion` (`getBuildInfo().appVersion`).** An OTA JS bundle only ships to installs whose native fingerprint matches the binary already on the store.
2. **Consequence for D19 / D21:**
   - Any build whose native modules/fingerprint changed (such as D19's new native binary) **cannot** receive the new JS bundle over OTA anyway — it genuinely requires an Apple App Store / Google Play update, which bumps `app.json` `expo.version` (`nativeApplicationVersion`), satisfying `appVersion >= minSupportedVersion`.
   - For JS-only hotfixes published via EAS Update on top of an already-supported binary (`appVersion >= minSupportedVersion`), the version gate stays silent (`appVersion >= minSupportedVersion`) and does **not** falsely block users who have an up-to-date binary.
   - Operators must **never** bump `AIVO_MOBILE_MIN_VERSION_*` for a JS-only OTA release; bump it only when a new Store binary version (`expo.version`) is live on Apple App Store and Google Play.

## Test plan (all written failing-first before implementation)

1. **Backend route tests (`services/identity-svc`, Devin):**
   - Default env returns `200` with `enforcement: "off"` and `Cache-Control: public, max-age=300`.
   - Invalid `enforcement` or invalid SemVer env value fails closed to `enforcement: "off"` (never accidentally blocks all phones on a typo).
   - Unauthenticated request succeeds (no Bearer token required) and leaks no tenant/user data.
2. **Mobile unit + component tests (`apps/mobile`, Antigravity):**
   - **Below minimum** (`0.9.9` vs `1.1.0`): blocks under `"block"` (renders update screen, hides root navigator, opens `storeUrl` on tap), shows dismissible banner under `"warn"`, renders nothing under `"off"`.
   - **At minimum** (`1.1.0` vs `1.1.0`): allowed under `"block"` and `"warn"`.
   - **Above minimum** (`1.2.0` and `2.0.0` vs `1.1.0`, including multi-digit comparison `1.10.0 > 1.2.0`): allowed.
   - **Network failure / timeout / HTTP 500 / malformed JSON:** fails open (root navigator mounts normally; no crash or lock-out).
   - **Unknown version (`"unknown"` or empty string):** fails open (never locks out local dev builds).
   - **OTA invariance:** verified via unit test that a mocked `expo-updates` `updateId` change with the same `appVersion` evaluates identically against `minSupportedVersion` (binary floor only).
   - **Accessibility & i18n:** ≥ 48 pt hit targets, VoiceOver/TalkBack roles & labels, all 10 mobile message files include the update-gate keys (`npm run audit:copy` + `scripts/i18n-audit.mjs` pass).

## Cost and risk

- **Zero DB migrations, zero native-config changes, zero per-request DB load.**
- **Risk of misconfigured `minSupportedVersion` locking out current users:** mitigated by (a) shipping `enforcement: "off"` by default, (b) validating SemVer on the server (falling back to `"off"` on malformed env), (c) requiring explicit owner line + live store verification before enabling `"warn"` then `"block"`, and (d) instant ConfigMap rollback to `"off"`.

## The line to approve (Gate B6.10)

One public unauthenticated read-only route in `services/identity-svc`, `GET /api/identity/mobile/version-policy`, configured by `AIVO_MOBILE_VERSION_GATE_ENFORCEMENT` (default `"off"`), `AIVO_MOBILE_MIN_VERSION_IOS`, `AIVO_MOBILE_MIN_VERSION_ANDROID`, `AIVO_MOBILE_STORE_URL_IOS`, and `AIVO_MOBILE_STORE_URL_ANDROID`; plus the fail-open SemVer gate in `apps/mobile`. Built by Devin (route & env schema) and Antigravity (mobile client gate, localization, and tests) on the integration branch; turned on only after the D19 store release on the owner's line.
