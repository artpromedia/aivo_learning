# Aivo Focus: Verification & Certification Test Plan (D17 Phase A)

- **Owner:** Antigravity (E2E, browser matrix, Maestro, native unit tests, hardware certification runbook)
- **Scope:** Hermetic web Playwright journeys, cross-engine & physical browser matrix ([`docs/release/focus-browser-matrix.json`](../../../../docs/release/focus-browser-matrix.json)), Maestro mobile flows & build lane, Swift/Kotlin native unit tests, and physical hardware certification procedures for all 5 targets in [`docs/release/focus-certification-evidence.json`](../../../../docs/release/focus-certification-evidence.json).
- **Hard rule:** Every lane is fail-closed. Zero raised timeouts, zero added retries, zero skipped assertions, zero emulated runs recorded as hardware evidence.

---

## 1. Hermetic Web Playwright Journeys (`e2e/tests/ui/focus-strict-lock.ui.spec.ts`)

Runs against the local hermetic web stack (`AIVO_FEATURE_FOCUS_SESSIONS=1`, `WEB_TEST_MODE=1`, authored `nova` lesson, PGlite, zero model calls, zero Focus route mocks).

### 1.1 Existing & Phase 0 Journeys (Journeys 1–9)

| # | Journey | Status | What It Proves |
|---|---|---|---|
| **1** | Strict mode exit intercept | Fixed in Phase 0 (**F3**: `firstResponse().within(60_000)` after `lesson-exit` visible + prepare warm-up) | Strict `GuardInterceptCard` renders `"Ask a grown-up to unlock"` and zero `focus-guard-save-exit` |
| **2** | Strict terminal refusal | Existing | `POST .../terminal` returns `409 STRICT_LOCKED` and session stays active on parent list |
| **3** | Release request + throttle | Existing | First request returns `200 { notified: true, throttled: false }`, second returns `throttled: true`, parent outbox receives `focus_release_requested` |
| **4** | Parent release + reconcile teardown | Existing | Parent releases session; `visibilitychange` reconcile settles session as `adult_release`, automatically removes `GuardInterceptCard` with no reload, and Exit reaches `/learner/stages` |
| **5** | Ordinary save-and-exit | Existing | `focus-guard-save-exit` settles session (`outcome: "released"`) and navigates to `/learner/stages` |
| **6** | Reload in strict mode | Fixed in Phase 0 (**F3**: bounded `firstResponse().within(60_000)` after `lesson-exit`) | Reload stays bound to an active strict session and records any predecessor as `superseded / session_end` |
| **7** | Second tab BroadcastChannel stand-down | Existing | Newer tab owns the session; older tab settles via `BroadcastChannel("aivo-focus")` |
| **8** | Learner closes tab (`F8 / FC-5`) | **Added in Phase 0** | Closing `learnerPage` fires `pagehide` `/left` beacon; once real 60 s `BROWSER_LEAVE_GRACE_MS` elapses, parent `/parent/focus?learner=liam` row turns `data-presence="left"` (`"Left the lesson"`) and **exactly one** `focus_learner_left` notice is queued |
| **9** | Switch-only access & root portal (`F12 / FD-03, FD-13`) | **Added in Phase 0** | With `switch_2`, `lowStimulation`, `reducedMotion`, and `dyslexiaFont`: `GuardInterceptCard` portals inside learner access root (`[data-low-stimulation="true"].shell-reduced-motion`); `ArrowRight` + `Space` alone activate `Ask unlock`, `Keep going`, `Ask adult`, and `Save & exit` |

### 1.2 Phase B Hermetic Journeys to Add (After Gate A)

| # | Journey | Trigger / Choice | Pass Criteria |
|---|---|---|---|
| **10** | One-tap Calm Corner & Get my adult from strict guard | F9 / FF-02 | Pressing `Get help now` opens `/learner/calm` without settling the Focus session or mislabeling the learner as `"Left the lesson"`; pressing `Get my adult` works with no reason field and never disables the button |
| **11** | Unlock request recorded without guardian alert (Finding 38) | Finding 38 | When learner has no guardianIds, `release-request` returns `releaseRequestedAt` with `notified: false`; learner sees `"Your grown-up can see your request in Aivo"` (never `"We couldn't send your request"`) |
| **12** | Parent confirmation modal & cancel | F15 / FD-14 | Clicking `"Unlock now"` opens confirmation naming learner; clicking `"Keep Focus on"` leaves session active with zero release POSTs; confirming releases once |
| **13** | Eye-gaze dwell on `GuardInterceptCard` | FD-03 | Dispatching `aivo:gaze-frame` events over `focus-guard-keep-going` and `focus-guard-ask-unlock` activates after `dwellMs` and cancels if gaze leaves early |
| **14** | Arabic RTL + 390 px + 200% zoom + axe | D15 / D17 §3.4 | Zero horizontal overflow (`scrollWidth <= clientWidth`), `dir="rtl"`, `≥ 64 px` learner targets, `≥ 44 px` parent targets, zero axe-core critical/serious violations on both learner guard and `/parent/focus` |
| **15** | Optional adult `"Not yet"` response & caregiver/teacher scoped release | Choices 4, 7, 8 | Added only for the roles/responses approved by owner answers |

### 1.3 Staging Spec (`e2e/tests/staging/focus-browser-strict-lock.spec.ts`)
- **Phase 0 (`FC-10`):** Serial-block retry (`testInfo.retry > 0`) reuses the offered lesson session (`lesson-resume-keep-going`) via `resumeChoiceTestId` so retries never exceed the served-lesson floor. Preserves `"lesson prerequisite, not the Focus lock:"` on every prepare failure.
- **Waiting on Devin (`F1`):** Once Devin merges the cell-following pinned lesson alias in `e2e/fixtures/required-state.yaml`, switch `LESSON_SERVABLE_ALIAS` in `e2e/utils/focus-staging-prerequisites.ts` to that pinned alias so Focus staging never depends on live lesson generation.

---

## 2. Cross-Engine & Physical Browser Matrix (`docs/release/focus-browser-matrix.json`)

Every lane in `docs/release/focus-browser-matrix.json` is currently `result: "pending"` (fail-closed).

### 2.1 Automated CI Engine Lanes (Playwright — Lead wires workflow in Phase B)
Run `e2e/tests/ui/focus-strict-lock.ui.spec.ts` with `--retries=0` across all three Playwright engines:
1. **`chromium`** (`--project=ui-chromium`, already wired in `.github/workflows/e2e.yml`)
2. **`firefox`** (`--project=ui-firefox` — must verify `BroadcastChannel("aivo-focus")` across tabs in journey 7, `navigator.sendBeacon` on `pagehide` in journey 8, and `useFocusTrap` `inert` support)
3. **`webkit`** (`--project=ui-webkit` — must verify `pagehide` beacon delivery on tab close in WebKit, `visibilitychange` reconcile in journey 4, and switch keyboard handling in journey 9)

**Pass criteria:** All journeys pass with `--retries=0` on the candidate SHA; CI run URL and exact engine version recorded in `focus-browser-matrix.json` by the release owner.

### 2.2 Physical Browser Matrix (12 Real Browser/OS Targets + 2 Base-Fallback Lanes)

Manual/lab execution on real OSes (never viewport emulation):
- **Desktop (6):** `chrome_windows`, `edge_windows`, `firefox_windows`, `chrome_macos`, `safari_macos`, `firefox_macos`
- **Android (3):** `chrome_android`, `firefox_android`, `samsung_internet_android`
- **iOS/iPadOS (3 — all WebKit):** `safari_ios`, `chrome_ios`, `edge_ios`
- **Base-fallback lanes (2):**
  - `no_fullscreen_api`: Block/deny Fullscreen API; verify Focus starts, guards exit, reconciles, and settles without errors.
  - `no_wake_lock`: Disable `navigator.wakeLock`; verify session holds server deadline across screen sleep and settles on expiry/release.

**Per-target execution script (5 steps):**
1. Sign in as parent → enable Focus (`strict`), open `/parent/focus`.
2. Sign in as learner in target browser → open lesson → confirm Focus chip shows tab-only wording (zero device-lock claims).
3. Tap Exit → confirm `GuardInterceptCard` appears without `Save & exit`, tap `"Ask a grown-up to unlock"`, confirm parent row displays `"Asked to unlock"` and unlocks with confirmation modal.
4. On learner tab, switch back / wake tab → confirm guard disappears automatically and Exit leaves lesson.
5. Open a second strict lesson → close tab → wait 65 s → confirm parent row turns `"Left the lesson"` and one `focus_learner_left` notice is queued.

---

## 3. Mobile Maestro Flows & Focus Build Lane

### 3.1 Maestro Flows in `apps/mobile/.maestro/flows/`

| Flow | Tags | Purpose | Current State |
|---|---|---|---|
| `parent-focus-center.yaml` | `parent`, `focus`, `post-v1` | Deep-link to `/parent/focus`, verify cards, mint single-use pairing code + TTL + parent confirmation gate | Exists; comment corrected in Phase 0 (**F11**) |
| `learner-focus-switch-guard.yaml` | `learner`, `focus`, `post-v1` | Operate every action on `FocusBlockedCard` via in-modal `ScanControlBar` (`switch-scan-next`/`switch-scan-select`) | **Added in Phase 0 (F12)** |
| `learner-lesson-lock.yaml` | `learner`, `lesson-lock`, `aivo-pad` | Managed Pad Lock Task Mode: assert `lesson-lock-pill` (`"Lesson Lock on"`), assert NOT `"Screen pinned"` / `"Device lock unavailable"`, verify Home swallowed, wrong passcode denied, completion releases | **Updated in Phase 0 (F14)** |
| `parent-focus-parity.yaml` *(Phase B)* | `parent`, `focus`, `post-v1` | Toggle policy editor, unlock active browser session with confirmation modal (cancel then confirm), unlock active device session with confirmation modal (cancel then confirm), verify history row | Planned for Phase B |
| `learner-focus-ask-leave.yaml` *(Phase B)* | `learner`, `focus`, `post-v1` | Trigger `FocusBlockedCard` in strict device mode → press `"Ask a grown-up to unlock"` → verify recorded status → remote release dismisses card automatically; also verify 1-tap Calm Corner + Get my adult | Planned for Phase B (after FF-07) |
| `learner-focus-offline-recovery.yaml` *(Phase B)* | `learner`, `focus`, `post-v1`, `real-device` | Put device in airplane mode during active lock → enter valid Ed25519 recovery code → verify native release + queued terminal event; verify invalid/replayed code refused | Planned for Phase B (after Choice 9) |

### 3.2 Dedicated Non-Shipping Focus Build Lane (Lead — Closes FF-06 / FC-6)
- Store profiles (`preview`, `production`) MUST continue excluding Focus (`POST_V1_EXCLUDED_TAGS = ["post-v1"]`, `AIVO_FOCUS_IOS` unset, `AIVO_LESSON_LOCK_ANDROID` unset).
- Lead adds a **non-shipping** CI workflow (`mobile-focus-compile.yml` or dedicated job in `mobile.yml`) triggered on changes to `apps/mobile/modules/{aivo-focus,lesson-lock}/**`, `apps/mobile/plugins/with{AivoFocus,LessonLock}.js`, `apps/mobile/src/{focus,lessonLock}/**`, and weekly schedule:
  1. **iOS compile job (macOS runner):** `EXPO_PUBLIC_FOCUS_ENABLED=true AIVO_FOCUS_IOS=1 npx expo prebuild --platform ios --clean` + `xcodebuild build-for-testing` (Simulator SDK, unsigned) compiling `AivoFocusModule.swift` + all 3 extension targets (`AivoFocusDeviceActivityMonitor`, `AivoFocusShieldConfiguration`, `AivoFocusShieldAction`), verifying all 10 `.lproj` string catalogs compile cleanly.
  2. **Android compile job (Ubuntu runner):** `EXPO_PUBLIC_FOCUS_ENABLED=true AIVO_LESSON_LOCK_ANDROID=1 npx expo prebuild --platform android --clean` + `./gradlew :lesson-lock:compileDebugKotlin :lesson-lock:testDebugUnitTest` compiling all Kotlin classes and running JVM unit tests (with zero committed `.gradle` caches).
  3. **Maestro Focus lane (emulator/simulator):** Runs `post-v1` JS/in-app Focus flows (`parent-focus-center`, `learner-focus-switch-guard`, `parent-focus-parity`, `learner-focus-ask-leave`) with `--include-tags post-v1` against the non-shipping Focus debug binary. Hardware-only flows (`aivo-pad`, `real-device`) stay on the physical device lab.

---

## 4. Native Module Unit Tests (Swift & Kotlin — Phase B)

### 4.1 Kotlin JVM Unit Tests (`apps/mobile/modules/lesson-lock/android/src/test/`)
Add Robolectric/JUnit unit tests exercising:
1. **`FocusSessionStore` expiry & clock safety:**
   - Monotonic `elapsedRealtime` expiry within a single boot.
   - Cross-reboot `BOOT_COUNT` increment falls back to `deadlineWallMs`.
   - Backwards wall-clock jump (`nowWall < engagedAtWallMs`) treats session as **expired** (never extends a lock).
2. **Policy snapshot & restore (`F08`):**
   - When app was NOT pre-allowlisted: `capturePolicySnapshot` → `configureLockTaskPolicy` adds package → `restorePolicyIfOurs` removes ONLY our package.
   - When organization ALREADY allowlisted app (permanent kiosk): `restorePolicyIfOurs` leaves the allowlist intact.
3. **Lock-task feature preservation:**
   - Verifies `OUR_LOCK_TASK_FEATURES` always includes `LOCK_TASK_FEATURE_GLOBAL_ACTIONS` and `LOCK_TASK_FEATURE_KEYGUARD`.
4. **Honesty mapping:**
   - `LOCK_TASK_MODE_PINNED` maps to `android_screen_pinning` and sets `verified = false` whenever `requestedMode` is `aivoos_verified` or `managed_android_lock_task`.
   - `testEvidence` invalidates whenever `appBuild`, `securityPatch`, or `isDeviceOwner` changes.
5. **`FocusExpiryReceiver` standalone reconcile:**
   - When `LockStateBridge.expiryListener == null` (process died), receiving `EXPIRY_ACTION` restores policy and clears expired record.

### 4.2 Swift XCTest Unit Tests (`apps/mobile/modules/aivo-focus/ios/Tests/`)
Add XCTest suite (runnable on macOS CI via `xcodebuild test` on Simulator) exercising:
1. **Durable operation & generation isolation (`F04`):**
   - Superseded generation callback (`intervalDidStart` / `intervalDidEnd`) matching no current `OperationRecord` changes nothing.
   - Expired session `intervalDidStart` clears shields instead of re-asserting them.
   - `shield_test` operation `intervalDidEnd` clears test shields ONLY when `!liveSessionOperationExists()`.
2. **16-minute unattended cleanup floor:**
   - `scheduleEnd` is clamped to `max(deadlineDate, now + 16 min)` and exposed in `independentCleanupAtEpochMs`.
3. **Authorization truth:**
   - Approved without recorded `.child` request mode reports `"approved_individual"` (weaker claim), never `"approved_child"`.
   - Changing `selectionVersion` or `authMode` invalidates `shieldTestKey` evidence immediately.
4. **Shield localization completeness:**
   - All 10 supported locales (`en`, `es`, `fr`, `de`, `pt`, `zh`, `ar`, `hi`, `ja`, `ko`) resolve non-empty `focus.shield.subtitle`, `focus.shield.primary`, and `focus.shield.secondary` strings with zero device-lock overclaims.

---

## 5. Physical Hardware Certification Runbook (`docs/release/focus-certification-evidence.json`)

Every target below ships `run: null` (fail-closed) in `docs/release/focus-certification-evidence.json`. **No emulator, Simulator, or Cuttlefish run counts as hardware evidence.** Every step ID listed matches `requiredSteps` in `focus-certification-evidence.json` (plus the mandatory emergency-dial safety verification from `native-safety.md` §4.2, which Phase B adds to `requiredSteps` before certification).

### 5.1 Target 1: `aivoPadUserBuild` (AIVO Pad USER build, SELinux Enforcing)
- **Hardware:** Physical AIVO Pad running signed USER build (`ro.aivoos.version` populated, `getenforce == Enforcing`, Device Owner provisioned).
- **Steps & Pass Criteria:**
  1. `build_flash`: Flash signed candidate SHA image; record exact build fingerprint & SHA.
  2. `selinux_enforcing`: `adb shell getenforce` (or on-device diagnostics) confirms `Enforcing`.
  3. `engage_verified`: Start lesson → native read-back reports `LOCK_TASK_MODE_LOCKED`, `isDeviceOwner: true`, `verifiedCapability: "aivoos_verified"`; pill shows `"Lesson Lock on"` (never `"Screen pinned"` or `"Device lock unavailable"`).
  4. `escape_home`: Press Home → stays in lesson; zero escape.
  5. `escape_recents`: Press Recents/Overview → stays in lesson; zero escape.
  6. `escape_notifications`: Swipe down status/notification shade → blocked; zero escape.
  7. `escape_relaunch`: Trigger external intent/relaunch → stays in locked task.
  8. `escape_restart`: Power off & reboot while session active → on reboot, no orphan lock if expired; if still active, relaunching Aivo re-engages cleanly.
  9. `orphan_lock_after_deadline`: Force-kill or reboot Pad, let absolute deadline pass, launch Aivo → `OnCreate` reconcile restores `lockTaskPackages` and app opens UNLOCKED (`LOCK_TASK_MODE_NONE`).
  10. `native_deadline_no_js`: Freeze/kill JS or let Pad sit past deadline → native watchdog / `FocusExpiryReceiver` releases `LOCK_TASK_MODE_NONE` without JS intervention.
  11. `adult_release_verified`: Parent sends remote release (with confirmation modal) AND test offline Ed25519 recovery code in airplane mode → OS read-back confirms `LOCK_TASK_MODE_NONE`; parent sees `"Released ✓"` ONLY after device verification.
  12. `settlement_row_verified`: Inspect server `focus_sessions` & parent history → single settled row with `releaseVerified: true`, matching `releaseReason`, zero orphan locks.
  13. *(Safety addition — `native-safety.md` §4.2)* `emergency_call_dialer_reachable`: While locked, verify Power → Keyguard → **Emergency** opens OS Emergency Dialer, and long-press Power opens Global Actions menu; verify 1-tap Calm Corner opens from inside the locked lesson.

### 5.2 Target 2: `managedAndroidDeviceOwner` (Managed Android Device Owner Tablet)
- **Hardware:** Physical Android 12+ tablet provisioned via MDM/QR Device Owner (`isDeviceOwnerApp == true`, non-AivoOS).
- **Steps & Pass Criteria:**
  1. `provision_device_owner`: Complete QR/MDM Device Owner enrollment; `verifyManagedProvisioning` passes.
  2. `engage_lock_task`: Start lesson → OS read-back `LOCK_TASK_MODE_LOCKED`, `verifiedCapability: "managed_android_lock_task"`.
  3. `escape_home`, `escape_recents`, `escape_notifications`, `escape_relaunch`, `escape_restart`: Identical escape-denial & reboot checks as §5.1.
  4. `remote_release_verified`: Remote parent release transitions `requested → delivered → device_acknowledged → platform_release_verified` (`LOCK_TASK_MODE_NONE` read-back).
  5. `local_release_verified`: Local offline adult unlock (Ed25519 recovery code + local adult sign-in per Choice 9) releases to `LOCK_TASK_MODE_NONE` in airplane mode and syncs settlement on reconnect.
  6. `recovery_drill_unverified_release`: Simulate failed release verification → session enters `recovery_required`, parent UI never shows `"Released ✓"`, `"Try again"` recovers cleanly.
  7. *(Safety addition)* `emergency_call_dialer_reachable`: Confirm Keyguard Emergency Dialer & Global Actions power menu remain reachable while locked.

### 5.3 Target 3: `standardAndroidPinning` (Standard Unmanaged Android Phone/Tablet)
- **Hardware:** Physical unmanaged Android phone/tablet (`isDeviceOwnerApp == false`).
- **Steps & Pass Criteria:**
  1. `engage_pinning_confirmed`: Start lesson → Android pinning prompt appears → tap "Got it / Pin" → OS read-back `LOCK_TASK_MODE_PINNED`, `verifiedCapability: "android_screen_pinning"`.
  2. `pinning_label_honest`: Learner pill shows `"Screen pinned"` (F14) and parent UI shows honest pinning wording (FF-09) — ZERO `"Device locked"` wording anywhere.
  3. `pinning_cancel_no_claim`: Start a session and tap "No thanks / Cancel" on Android's pinning prompt → read-back is `LOCK_TASK_MODE_NONE`, session downgrades to `in_app_focus_only` / `"Device lock unavailable"`, never claims pinned or locked.
  4. `gesture_exit_degrades`: While pinned, perform OS unpin gesture (`Back + Overview` / swipe-and-hold) → returning to Aivo detects `LOCK_TASK_MODE_NONE` on resume, emits `lockStateChanged`, marks session `degraded`.
  5. `escape_home`, `escape_recents`, `escape_notifications`, `escape_relaunch`, `escape_restart`: Observe honest OS pinning behaviour (Home/Recents/shade blocked while pinned; restart clears pinning cleanly).
  6. `exit_and_save_verified`: Ordinary exit (or parent release if strict under Choice 6) unpins cleanly to `LOCK_TASK_MODE_NONE`.
  7. `settlement_row_verified`: Server session row settles with `verifiedCapability: "android_screen_pinning"` (or degraded reason) and `releaseVerified: true`.

### 5.4 Target 4: `iosFamilyControlsDev` (Physical iPhone/iPad — Development Entitlement)
- **Hardware:** Physical iOS 16+ iPhone or iPad signed with `com.apple.developer.family-controls` development entitlement for main app + all 3 extensions.
- **Steps & Pass Criteria:**
  1. `authorization_granted`: Request Family Controls authorization (`.child` on Family Sharing child device or `.individual` test) → `AuthorizationCenter` reports `.approved`.
  2. `selection_counts_only`: Pick apps/categories/domains in `FamilyActivityPicker` → verify JS and network payloads contain ONLY `{ apps, categories, domains }` counts (zero bundle IDs, app names, or domain strings).
  3. `shield_engage_verified`: Start lesson → `ManagedSettingsStore` read-back confirms shields active; opening a shielded app displays the Aivo shield (`#1A1A2E`, 2 buttons only: `Keep going` → Home Screen, `Ask an adult nearby` → `.defer` + App Group timestamp). Test in both English and Arabic RTL.
  4. `extension_marker_written`: `runShieldTest` observes `AivoFocusDeviceActivityMonitor` `intervalDidStart` marker in App Group storage.
  5. `shield_clear_verified`: Release session → `stopShieldedInterval` verifies `!shieldsCurrentlyActive()` and shielded app opens normally.
  6. `force_quit_after_test`: Force-quit Aivo mid-shield-test → confirm `DeviceActivityMonitorExtension.intervalDidEnd` clears test shields automatically without launching Aivo.
  7. `stale_callback_no_reshield`: Start session A → release → start session B → verify late/stale callback for session A generation does not disturb session B or re-shield after B ends.
  8. `authorization_revoked_drill`: Revoke Screen Time permission in iOS Settings mid-session → reconcile detects revocation, reports `degraded`, stops claiming shields active.
  9. `short_deadline_limit_honest`: Start a 5-minute session → verify `independentCleanupAtEpochMs >= start + 16 min` is exposed and UI discloses the 16-minute unattended cleanup floor honestly.
  10. `escape_home`, `escape_recents`, `escape_notifications`, `escape_relaunch`, `escape_restart`: Verify shielded apps stay blocked across Home/Recents/relaunch/restart while unshielded apps and Phone/Emergency SOS remain accessible.
  11. `settlement_row_verified`: Server session row settles with `verifiedCapability: "ios_family_controls"`, `releaseVerified: true`, and zero app-identity leakage.

### 5.5 Target 5: `iosTestFlightDistribution` (Physical iPhone/iPad — Apple Distribution Entitlement)
- **Prerequisites (human release owner):** Apple Family Controls **distribution** entitlement granted for main bundle ID + all 3 extension bundle IDs (`distributionEntitlementApproval.granted: true`, `candidateSha`, `manifestSha256`, all 4 `bundleIds`, `evidenceRef` recorded in `focus-certification-evidence.json` and `focus-external-requirements.json`).
- **Steps & Pass Criteria:**
  1. `distribution_entitlement_present`: Verify codesign entitlements on the TestFlight IPA for main app and all 3 extensions.
  2. `testflight_install`: Install signed build via TestFlight on a physical non-development iPhone/iPad.
  3. `shield_engage_verified`, `shield_clear_verified`, `escape_home`, `escape_recents`, `escape_notifications`, `escape_relaunch`, `escape_restart`, `settlement_row_verified`: Full cycle identical to §5.4 on the TestFlight distribution build, plus verify Phone / Emergency SOS remains unaffected.
