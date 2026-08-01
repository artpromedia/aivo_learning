# iOS Family Controls (AIVO Focus)

What ships in the repo, what Apple must grant before any of it can reach the
App Store, and the operator checklist for both. Everything below is either
DERIVED from this repo (cited) or an OPERATOR action with console access.
Nothing in this document claims an approval that has not been recorded.

> **RELEASE GATE — read this first.** iOS AIVO Focus is **NOT
> production-ready until Apple grants the Family Controls DISTRIBUTION
> entitlement** for the main app and all three extensions. Development
> builds work without it; App Store / TestFlight distribution signing
> FAILS without it. Focus readiness reporting stays **failed-closed**:
> until the grant is recorded (and a physical-device evidence run passes),
> no readiness surface may report the iOS Focus capability as available,
> and no parent-facing UI may sell or promise iOS device protection.

## 1. What the repo contains (DERIVED)

- Native module `apps/mobile/modules/aivo-focus/` — local Expo module
  (iOS-only `expo-module.config.json`, class `AivoFocusModule`):
  FamilyControls authorization (`.child` / `.individual`),
  FamilyActivityPicker (selection persisted to App Group storage on-device,
  **counts only** to JS), ManagedSettings shields, DeviceActivity one-shot
  session interval, Guided Access observation, honest supervised Single App
  Mode (`UIAccessibility.requestGuidedAccessSession` — the OS answer is the
  only accepted proof), app↔extension reconciliation with lazy deadline
  expiry (no stranded child).
- Extension sources `apps/mobile/modules/aivo-focus/ios/targets/`:
  - `AivoFocusDeviceActivityMonitor` → `com.aivolearning.aivo.DeviceActivityMonitor`
    (`com.apple.deviceactivity.monitor-extension`) — re-asserts shields at
    interval start / threshold events, clears them at interval end.
  - `AivoFocusShieldConfiguration` → `com.aivolearning.aivo.ShieldConfiguration`
    (`com.apple.ManagedSettingsUI.shield-configuration-service`) — branded
    shield: navy `#1A1A2E`, AIVO wordmark, "Focus Mode 🎯" (design doc 08).
  - `AivoFocusShieldAction` → `com.aivolearning.aivo.ShieldAction`
    (`com.apple.ManagedSettingsUI.shield-action-service`) — primary "Keep
    going" closes the shielded app; secondary "Ask an adult" defers. The
    shield is never dismissed from the extension.
- Config plugin `apps/mobile/plugins/withAivoFocus.js` (registered in
  `apps/mobile/app.json`): adds `com.apple.developer.family-controls` + App
  Group `group.com.aivolearning.aivo.focus` to the main target, creates the
  three extension targets (own bundle ids + entitlements files each).
  Deterministic and idempotent — verified by repeated `expo prebuild` runs.
  It does NOT write `ios.appExtensions`: that key is not part of the Expo
  config schema and `expo-doctor` fails the build on it. Per-extension EAS
  credentials are an operator step — see "Extension credentials" below.
- Contract/behavior tests: `apps/mobile/src/__tests__/aivo-focus-*.test.ts`
  (enum drift-locks against `packages/focus-contract`, counts-only privacy,
  typed errors, honest unsupervised refusal).

Privacy invariant (enforced by test): the FamilyActivity selection — which
apps/categories/websites a parent picked — never leaves the device, is never
logged, and only `{apps, categories, domains}` counts cross to JS/server
(`FocusCapabilityReport.iosSelection` in
`packages/focus-contract/src/protocol.ts`).

## 2. Apple Family Controls distribution entitlement (OPERATOR, blocking)

The Family Controls framework is public API, but **distribution** requires a
per-bundle-id entitlement grant from Apple:

1. Sign in at developer.apple.com with the Account Holder role and submit
   the request form ("Family Controls (Distribution)" — currently at
   `https://developer.apple.com/contact/request/family-controls-distribution`).
2. Request it for **all four bundle ids** — approvals are per app id:
   - `com.aivolearning.aivo` (main app)
   - `com.aivolearning.aivo.DeviceActivityMonitor`
   - `com.aivolearning.aivo.ShieldConfiguration`
   - `com.aivolearning.aivo.ShieldAction`
3. Describe the use case honestly: parent-consented, per-learner focus
   shielding during learning sessions inside a K-12 education app; no
   surveillance, no app-usage reporting off device (counts only), COPPA
   parental consent recorded server-side.
4. Approval typically takes days to weeks and arrives as the
   `com.apple.developer.family-controls` capability becoming assignable to
   those app ids in Certificates, Identifiers & Profiles. After approval,
   regenerate distribution provisioning profiles (EAS: `eas credentials`,
   select each target) so the profiles embed the distribution entitlement.
5. Record the grant date + Apple case id in
   `docs/release/store-submission-checklist.md`. Until that row exists the
   readiness report must keep iOS Focus failed-closed.

Development builds (Xcode-managed dev signing, dev entitlement) do NOT need
the grant — that is the pre-approval testing path, not evidence of approval.

## 3. App Group registration (OPERATOR)

- Register App Group `group.com.aivolearning.aivo.focus` in Certificates,
  Identifiers & Profiles and assign it to all four identifiers above.
- The string is single-sourced in `apps/mobile/plugins/withAivoFocus.js`
  (`APP_GROUP`) and `modules/aivo-focus/ios/AivoFocusAppGroup.swift`
  (`identifier`); the contract test fails on drift. Never rename it in one
  place only, and never reuse it for non-Focus data.

### 3a. Extension credentials (OPERATOR)

The config plugin creates the three extension targets and their entitlements
files, but it cannot provision their signing credentials — and it must not
write `ios.appExtensions` into the app config (not in the Expo schema;
`expo-doctor` fails on it, which is a blocking CI gate). Before the first
EAS build that ships the extensions:

- In the EAS dashboard (or `credentials.json`), add build credentials for
  each extension identifier listed in §2, each carrying the App Group and
  Family Controls capabilities.
- Regenerate provisioning profiles for all four identifiers after the
  distribution entitlement is granted — profiles minted before approval do
  not carry the capability.

## 4. App Store Connect subscription product (OPERATOR)

- Create auto-renewable subscription **`aivo.focus.monthly`** ($9.99/month,
  per learner) in its **own subscription group** — it is an independent
  add-on, not an upgrade tier of `aivo.pro.monthly` / `aivo.premium.monthly`
  (same group would make them mutually exclusive; the add-on must coexist
  with either plan).
- Repo-side registration order (per `docs/mobile-app/17-release-and-eas.md`
  conventions): add the SKU to `packages/mobile-store-contract` FIRST, then
  the drift-locked mobile mirror (`apps/mobile/src/lib/storeIdentity.ts`),
  then billing-svc's Apple registry — separate wave; the store console entry
  and the code registry must land together.
- Store listing copy must follow design doc 01/board 1b: store-localized
  price only, "Capabilities differ by device", never "parental control
  app", never "locks any device".

## 5. Testing path (pre-distribution)

1. **Development build on a physical device** (Simulator does not enforce
   shields; Family Controls requires a real device signed into an Apple
   account): `eas build --profile development --platform ios` or local
   `npx expo prebuild -p ios && npx expo run:ios --device`.
2. On-device sequence: `requestAuthorization('child')` (device in the
   learner's Family Sharing group) or `'individual'` (test device) →
   `presentActivityPicker()` → `runShieldTest()` → `startShieldedInterval`
   → open a shielded app → the branded shield must render → "Keep going"
   closes it → `stopShieldedInterval()` → shielded app opens normally.
3. **TestFlight** builds use DISTRIBUTION signing — they require the §2
   grant. TestFlight is therefore the post-approval validation stage, not a
   way around it.
4. Guided Access / supervised Single App Mode: verify
   `requestSupervisedSingleAppMode()` rejects `E_NOT_SUPERVISED` on every
   unsupervised device, and engages only on an Apple Configurator- or
   MDM-supervised device with AIVO whitelisted for autonomous Single App
   Mode.

## 6. Physical-device evidence (release gate input)

Before iOS Focus readiness may flip on, record (screen recordings + device
logs, stored with the release evidence):

- shield render on a real device (navy shield, wordmark, "Focus Mode 🎯"),
- shield removal verified after `stopShieldedInterval` (verify-after-clear),
- monitor-extension cleanup: force-quit the app mid-session, wait out the
  interval, confirm shields cleared without the app,
- authorization denial path (parent declines) surfaces the honest
  permission-required state — no protection claim,
- unsupervised `E_NOT_SUPERVISED` refusal,
- a capability report containing ONLY counts (no bundle ids / app names) in
  the device→server payload capture.

## 7. Known limits (documented honestly)

- DeviceActivity enforces a ~15-minute minimum interval; shorter sessions
  rely on app-side stop + `reconcile()` lazy expiry (the schedule is
  cleanup insurance, and is clamped accordingly — see
  `AivoFocusModule.startShieldedInterval`).
- Below iOS 16 the module reports `unavailable`/`unsupported`; Focus falls
  back to guard-only per the capability matrix (design board 1a).
- Shield strings ship English-first from the extension bundle
  (`en.lproj/Localizable.strings` with in-code English defaults); the other
  nine locales are a follow-up wave (extensions cannot read the JS message
  catalogs).
- Extension `CFBundleShortVersionString` tracks `MARKETING_VERSION` (app
  `version` from app.json). EAS remote versioning bumps the app target;
  App Store validation warns (does not reject) on extension version skew —
  align during the release if the warning appears.
