# Aivo Focus: Native Safety Specification (D17 Phase A)

- **Owner:** Antigravity (mobile & native runtime, cross-platform safety invariants)
- **Scope:** iOS (Family Controls shields + supervised Single App Mode), Android (managed Device Owner Lock Task Mode + standard Android screen pinning), in-session help, emergency release, offline adult unlock, OS emergency calls, reboot / kill / pairing loss / deadline recovery, and parent truth disclosures.
- **Status:** Phase A specification — **no Phase B native product code is written before Gate A and owner answers to Choices 6, 9, 10, 12, and 14.**
- **Store exclusion:** Focus remains **out of shipping store binaries** (`EXPO_PUBLIC_FOCUS_ENABLED="false"`, `AIVO_FOCUS_IOS` unset, `AIVO_LESSON_LOCK_ANDROID` unset) and **off in production** (`AIVO_FEATURE_FOCUS_SESSIONS="false"`). Nothing in this specification authorizes enabling a flag or store profile.

---

## 1. Platform Enforcement Truth & Capability Ceiling

Every native claim is derived strictly from live OS read-back (`AivoFocusModule.swift`, `LessonLockModule.kt`, `@aivo/focus-contract`). Neither build flags, server policies, nor historical tests may upgrade a capability claim.

| Platform / Management | OS Mechanism | Verified Signal | What It Actually Does | What Copy May NEVER Claim |
|---|---|---|---|---|
| **AIVO Pad (`aivoos_verified`)** | Android `DevicePolicyManager.setLockTaskPackages` + `startLockTask()` | `ActivityManager.getLockTaskModeState() == LOCK_TASK_MODE_LOCKED` + `isDeviceOwnerApp == true` + trusted AivoOS enrollment provenance | Blocks Home, Recents, notifications, and other apps until release or deadline | Cannot claim OS emergency calls are blocked (they remain reachable); cannot claim verified without live `LOCKED` read-back |
| **Managed Android (`managed_android_lock_task`)** | Android Device Owner / MDM Lock Task Mode (`MainActivity` `lockTaskMode="if_whitelisted"`) | `LOCK_TASK_MODE_LOCKED` + `isDeviceOwnerApp == true` | Blocks Home, Recents, notifications, and other apps until release or deadline | Never conflate with `LOCK_TASK_MODE_PINNED` |
| **Standard Android (`android_screen_pinning`)** | Android Screen Pinning (`startLockTask()` without Device Owner) | `ActivityManager.getLockTaskModeState() == LOCK_TASK_MODE_PINNED` (only after user accepts OS prompt) | Pins Aivo on screen; learner/adult can exit via the OS unpin gesture (`Back + Overview` or gesture swipe-and-hold); whether the OS asks for the device PIN/biometric depends on a system setting the app cannot read or set (FF-09) | NEVER say "Device locked", NEVER say "only an adult can exit", NEVER claim pinning succeeded while confirmation prompt is dismissed or pending |
| **Supervised iOS/iPadOS (`ios_supervised_single_app`)** | Autonomous Single App Mode via `UIAccessibility.requestGuidedAccessSession(enabled: true)` (requires Apple MDM supervision + autonomous SAM payload) | OS completion callback `success == true` AND `UIAccessibility.isGuidedAccessEnabled == true` (`AivoFocusModule.swift:521-553,732-736`) | Locks supervised iPad/iPhone to Aivo until `enabled: false` or deadline/MDM override | NEVER available on unsupervised devices; managed-app-config or env flags are never proof |
| **Standard iOS/iPadOS (`ios_family_controls`)** | Screen Time `FamilyControls` + `ManagedSettings` shields + `DeviceActivity` cleanup interval (`AivoFocusModule.swift:187-291`) | `AuthorizationCenter.shared.authorizationStatus == .approved` + non-empty tokenized `FamilyActivitySelection` + `ManagedSettingsStore` read-back active + `DeviceActivityCenter` interval registered | Shields ONLY the specific apps, categories, and web domains the adult chose on that device; Aivo itself stays open, Home Screen and unshielded apps remain open | NEVER say "locks the iPhone/iPad", NEVER say it prevents leaving Aivo, NEVER log or transmit shielded app/site identities (counts only: `{ apps, categories, domains }`) |
| **Standard iOS + Guided Access (`ios_family_controls_guided_access`)** | Shields + user-enabled OS Guided Access | Live `UIAccessibility.isGuidedAccessEnabled == true` observed via `guidedAccessStatusDidChangeNotification` | App observes Guided Access is active; Aivo cannot start or end Guided Access | NEVER claim Aivo started or controls Guided Access |
| **Unavailable / Fallback (`in_app_focus_only`)** | In-app navigation guard (`focusGuard.ts` / `GuardInterceptCard` / `FocusBlockedCard`) | Native `engage()` returned `unavailable`, `LOCK_TASK_MODE_NONE`, or shields failed read-back | Blocks in-app navigation exits (`FocusBlockedCard`) while lesson is active; other apps, Home, and system gestures remain open | NEVER report `phase: "locked"` or "Lesson Lock on" (fixed for legacy Pad controller in F14); always disclose "Focus protects Aivo itself — other apps on this device stay open" |

### 1.1 iOS Shield Extension Hard Limits (Settles Lead Finding 43a)

Apple's `ManagedSettingsUI.ShieldConfiguration` (`ShieldConfigurationExtension.swift:36-60`) and `ManagedSettings.ShieldActionDelegate` (`ShieldActionExtension.swift:24-66`) impose non-negotiable OS limits that Phase B UI and Codex's `learner/shield` sample MUST obey:

1. **Fixed UI slots:** `ShieldConfiguration` accepts ONLY `backgroundBlurStyle`, `backgroundColor`, `icon`, `title`, `subtitle`, `primaryButtonLabel`, `primaryButtonBackgroundColor`, and `secondaryButtonLabel` (maximum **2 buttons**; no custom SwiftUI views, no text fields, no Calm Corner button, no AAC talk board, no timer, no third action).
2. **Fixed action effects:**
   - Primary button (`Keep going`) returns `.close`: iOS closes the shielded app and returns to the **Home Screen** — a ShieldAction extension **cannot launch Aivo** or deep-link into Aivo. Copy must never say "Return to Aivo" as if the button opens Aivo directly.
   - Secondary button (`Ask an adult nearby`) returns `.defer`: the shield stays up; the extension has **no network access** and can only write a timestamp marker (`AivoFocusAppGroup.recordAdultHelpRequested()`) to App Group storage for Aivo to surface on its next foreground reconcile. Copy must refer to physical help nearby, never claim a message was sent.
3. **Missing extension localizations (new gap for Phase B):** `apps/mobile/plugins/withAivoFocus.js:79-85` currently bundles only **5** `.lproj` catalogs (`en`, `ja`, `fr`, `pt`, `de`) for `AivoFocusShieldConfiguration`. Before any iOS Focus build ships, Phase B MUST add the remaining **5** shipped locales (`es`, `zh`, `ar`, `hi`, `ko`) so Arabic/Spanish/Chinese/Hindi/Korean learners never see an English fallback on the OS shield.

---

## 2. In-Session Help, Emergency Release & Safety Controls (Closes FF-05)

### 2.1 One-Tap Help (Always Available, Never Gated)

Across EVERY Focus state (`engaged`, `break`, `degraded`, `recovery_required`, `quarantine`, `offline_expiry`, `release_requested`, `reconnecting`, `unknown`/read-failed) and on EVERY platform:

1. **Calm Corner (`Get help now`):** One tap opens the learner's Calm Corner (`/learner/calm` on web; native Calm screen on mobile) with **zero confirmation**, **zero "why?" prompt**, and **zero release call**. On mobile, `focusGuard.ts` MUST allow-list the Calm route and Emergency Help route inside every protected state (`PROTECTED_ALLOWLIST`).
2. **Notify Adult (`Get my adult`):** One tap records `emergency_assist_used` immediately to the durable offline analytics queue and sends `notifyMyAdult({ learnerId, reason: "get_my_adult" })` (no reason picker, no text input, no confirmation).
   - **Never disabled:** The button MUST NEVER carry `disabled` in any state, including while a network send or unlock request is in flight (preserving `EmergencyAssist.tsx` invariant #1; fixing sample `learner.js:516`).
   - **Honest delivery:** Shows `"Sent"` ONLY on a real server `notificationId`. When offline or unreachable, queues durably and shows `"This has not sent yet. Nobody has seen it."` with `"Try again"` active. When no guardian is on file, tells the learner plainly to show the screen to an adult nearby.
   - **Not mislabeled as leaving:** Opening Calm Corner from a protected lesson MUST mark the session state as `break` / `help_in_progress` (never triggering `focus_learner_left` "Lesson tab closed or left", closing FF-02's mislabeling defect).

### 2.2 Emergency Release (D17 Choice 10 — Clinical Sign-Off Recorded 2026-12-15)

`FocusSessionMachine.emergencyRelease()` (`focusSessionMachine.ts:1673-1677`) is currently dead in-session because its only caller is the relaunch cover (`App.tsx:1056-1064`), which a locked/pinned task cannot reach (FF-05).

**Clinical Lead decision (Ebere Ofem, 2026-12-15, `switch-on/answer-clinical-lead-2026-12-15.md`):** Approved with mandatory conditions (Focus Phase B remains **closed** pending the remaining owner choices, samples, and a physical device verification lane):

1. **Unilateral & completely offline:** A learner must ALWAYS be able to exit a native lesson lock unilaterally, **completely offline** (zero server dependency), and without adult approval, even during a server outage or up-to-120-minute session.
2. **Active access method supported (including switch access):** Reachable inside the locked session from the Focus details sheet and `FocusBlockedCard` (never hidden behind an unreachable relaunch cover) and fully operable via the learner's **active access method** (touch, keyboard, **switch scanning**, gaze dwell, screen reader).
3. **No cognitive gate — clear accidental-tap protection only:** Must NEVER require a math puzzle, reading test, or adult PIN. Prevent accidental single-tap exits ONLY via a clear **press-and-hold** (with accessible switch/keyboard equivalent) OR a **two-step confirmation** (e.g., `"Get help now"` opens Calm Corner in 1 tap without dropping the lock; inside the Help / Emergency sheet, `"I need to leave right now (Emergency)"`, >= 64 px target, invokes `FocusSessionMachine.emergencyRelease()`).
4. **Immediate or deferred adult notification & no mid-lesson re-lock:**
   - Calls native release (`stopLockTask()` + `restorePolicyIfOurs()` on Android; `stopShieldedInterval()` / `endSupervisedSingleAppMode()` on iOS) and verifies native read-back (`LOCK_TASK_MODE_NONE` / `!shieldsCurrentlyActive()` / `!isGuidedAccessEnabled`).
   - If verified: settles the session with `outcome: "released"`, `releaseReason: "emergency_assist"`, notifies the parent/adult **immediately** when online or **on reconnect** via durable outbox when offline, and guarantees the lock **does not re-engage until the next protected lesson**.
   - If native release fails read-back: transitions to `recovery_required` (NEVER claims released), displays exact OS escape instructions (power menu / keyguard / unpin gesture) and offline adult recovery controls, and keeps `"Try release again"` (`retryRelease()`) enabled.
5. **Zero punishment:** No cooldown penalty, no shaming text, no loss of saved lesson progress.
6. **Physical device proof before any public claim:** No product or public-site claim about the emergency exit may be published until verified on physical iOS and Android devices.

---

## 3. Offline Adult Unlock (Recovery Code & Local Adult Sign-In)

### 3.1 Critical Audit Finding: Current Recovery Token Is NOT Offline

`FocusDeviceAgentProvider.tsx:147-154` documents that `redeemRecoveryToken(token)` currently verifies an HMAC token **on the server** (`POST /api/devices/focus/recovery/redeem`), meaning it **fails when the device has no internet connection** — contradicting `parent.focus.release.recoveryBody` (`"Enter or scan this on the device to release the session without internet."`).

### 3.2 Phase B Offline Adult Unlock Specification (Pending Choice 9)

Two genuine offline adult unlock rails MUST exist inside the in-session locked chrome before any managed Android or supervised iOS build ships:

#### Rail A — Cryptographically Offline Recovery Code (Ed25519)
1. **Key provisioning:** During device pairing/enrollment (`POST /api/devices/focus/pair` or `/enroll`) and every policy sync, the server delivers the tenant/platform Ed25519 **public verification key(s)** (key-id + 32-byte pubkey, rotated with overlap) stored in `SecureStore` (`aivo.focus.recoveryPubKeys`). `@noble/curves` (`^1.9.7`) is **already a dependency** in `apps/mobile/package.json:44` — zero new runtime dependencies required.
2. **Token format:** When an adult clicks `"Get an offline recovery code"` in Focus Center (web or mobile), the server mints a short-lived signed payload `{ v: 1, kid, jti, deviceId, learnerId, iat, exp }` signed with the server's Ed25519 private key (TTL: 15 minutes), encoded as both a scannable QR and a compact base32 human-enterable code (`XXXX-XXXX-XXXX-XXXX`). Shown once, never stored in plaintext.
3. **Offline verification on device:**
   - Device checks: (a) valid Ed25519 signature under cached `kid`; (b) `deviceId` matches this device's enrolled `deviceId`; (c) `learnerId` matches active session's `learnerId`; (d) `now <= exp` (with ±5 min clock-skew tolerance, and rejecting tokens whose `jti` is in the device's local `usedRecoveryJtis` SecureStore set to prevent replay); (e) **zero network calls required**.
   - On valid offline verification: invokes `FocusSessionMachine.adultReleaseLocal("offline_recovery_code")`, calls native release, verifies OS read-back, marks `jti` consumed locally, and enqueues the durable terminal settlement (`releaseReason: "offline_recovery_code"`, `jti`) in `OfflineOutbox` to sync when connectivity returns.
   - On invalid/expired/wrong-device/replayed code: generic denial copy (`"That recovery code didn't work."` — never leaks which check failed) and lock stays intact.

#### Rail B — On-Device Individual Adult Sign-In (Choice 9)
1. **Entry gesture (Choice 9 recommended answer):** Adult unlock MUST NOT sit as a normal learner button on the learner's primary card or inside the learner's primary switch-scan cycle (fixing Codex sample `learner.js:376` / Finding 42a). Entry is gated behind a deliberate adult gesture (e.g., long-press 3 seconds on the Focus status badge OR 5 taps on the badge + `"Grown-up unlock"` confirmation, with an accessible fallback action in the Focus Details sheet labeled `"Adult unlock (grown-ups only)"` placed AFTER Calm Corner and Get my adult so switch learners never hit it by accident).
2. **Online & Offline verification:**
   - **Online:** Adult authenticates with their own individual Aivo credentials (email + password / passkey / OTP — NOT a shared 4-digit classroom passcode; per Choice 9, shared `LessonLockProvider` passcode is retired or gated behind individual adult auth on Focus v2) and server checks that the adult's role is permitted to release this learner (Choice 4).
   - **Offline fallback (when no network):** If the device has a cached adult verifier enrolled during device pairing (a device-local salted PBKDF2/scrypt verifier of an adult's local unlock PIN/passphrase or OS biometric via `LocalAuthentication` tied to the pairing parent), the adult can verify locally with zero network and trigger `adultReleaseLocal("local_adult_auth")`, queueing the signed audit event in `OfflineOutbox`.
   - **Every attempt audited:** Success and failure attempts (timestamp, actor id if known, method, native release verified flag) append to the durable local audit queue.

---

## 4. OS Emergency Call Path & Hardware Proof

A locked or pinned device MUST NEVER impede calling emergency services (911 / 112 / 999 / local equivalent).

### 4.1 Platform Guarantees
- **Android (Device Owner Lock Task Mode & Screen Pinning):**
  - `LessonLockModule.kt:45-59,176-178` explicitly configures `OUR_LOCK_TASK_FEATURES = LOCK_TASK_FEATURE_GLOBAL_ACTIONS | LOCK_TASK_FEATURE_KEYGUARD` on API 28+.
  - `LOCK_TASK_FEATURE_GLOBAL_ACTIONS` keeps the hardware power-button long-press menu (Power off / Restart / Emergency SOS on Android 12+).
  - `LOCK_TASK_FEATURE_KEYGUARD` ensures pressing the power button locks the screen and displays the OS Keyguard with its native **Emergency** button (`ACTION_EMERGENCY_DIAL`), which Android exempts from Lock Task restrictions.
  - Forbidden: `LessonLockModule` MUST NEVER disable keyguard, NEVER strip `GLOBAL_ACTIONS`, NEVER set `DISALLOW_OUTGOING_CALLS`, and NEVER install a system overlay or AccessibilityService over the dialer.
- **iOS (Family Controls Shields):**
  - Phone (`com.apple.mobilephone`) and system emergency SOS (side button + volume / 5-press SOS) cannot be shielded by `ManagedSettings` and remain permanently accessible.
- **iOS (Supervised Single App Mode):**
  - Hardware Emergency SOS (holding Side + Volume button or 5× Side button press) and Lock Screen Emergency call remain OS-controlled; hardware certification MUST confirm the exact key sequence on the target iPad/iPhone model (cellular vs Wi-Fi-only disclosed plainly).

### 4.2 Required Hardware Proof (Before Any Native Release)
The hardware test plan (`test-plan.md` §5) requires a recorded physical-device test step (`emergency_call_dialer_reachable`) on every managed Android and supervised iOS target proving:
1. While `LOCK_TASK_MODE_LOCKED` (or `ios_supervised_single_app`) is actively verified:
   - Press hardware Power → wake screen → tap Keyguard **Emergency** → confirm OS Emergency Dialer opens cleanly (do NOT dial 911; verify dialer UI renders and accepts key input, then cancel back).
   - Long-press hardware Power → confirm Global Actions menu (Power off / Emergency) opens cleanly.
2. Evidence: timestamped photo/video or screen-record hash linked in `docs/release/focus-certification-evidence.json`.

---

## 5. Failure Modes: Reboot (`BOOT_COMPLETED`), App Kill, Lost Pairing, Deadline

### 5.1 Decision on Android `BOOT_COMPLETED`

**Decision: Do NOT add `RECEIVE_BOOT_COMPLETED` or a `BOOT_COMPLETED` auto-relaunch receiver to `modules/lesson-lock/android/src/main/AndroidManifest.xml`.**

Rationale:
1. **Zero boot-loop stranding:** If a managed Pad reboots because of a crash, battery depletion, or an adult holding power to escape a stuck state, auto-relaunching into Lock Task Mode at `BOOT_COMPLETED` risks trapping a child in a boot loop if the deadline passed or the app is crashing.
2. **Existing native protection already handles reboots safely (`FocusSessionStore.kt:17-29, LessonLockModule.kt:486-491`):**
   - `FocusSessionStore` persists `{ operationId, engagedAtWallMs, deadlineWallMs, deadlineElapsedMs, bootCount }` AND a snapshot of pre-existing `setLockTaskPackages` before mutating it.
   - Across a reboot, `Settings.Global.BOOT_COUNT` increments, invalidating `deadlineElapsedMs`. `FocusSessionStore.reconcile()` evaluates `deadlineWallMs` (and treats any backwards wall-clock jump `< engagedAtWallMs` as **expired** so clock tampering never extends a lock).
   - `LessonLockModule.OnCreate` executes `performReconcile()` **before JavaScript initializes**. If the session expired while powered off, `FocusSessionStore.restorePolicyIfOurs()` removes Aivo from `lockTaskPackages` and clears the record so `MainActivity`'s `android:lockTaskMode="if_whitelisted"` NEVER forms an orphan lock on launch.
   - If the session is STILL within its deadline when Aivo next launches (either tapped by the learner or launched by AivoOS kiosk home), `FocusDeviceAgentProvider` + `LessonLockProvider.adoptServerSession()` re-engage the active session cleanly and re-arm the deadline watchdog + while-idle alarm.
3. **Store & security posture:** Keeping `RECEIVE_BOOT_COMPLETED` absent minimizes privileged background permissions and matches Android Enterprise best practices.

### 5.2 Complete Failure-Mode Matrix

| Failure Mode | iOS Family Controls | Supervised iOS (SAM) | Managed Android (Lock Task) | Standard Android (Pinning) | Web Browser (`scope: "tab"`) |
|---|---|---|---|---|---|
| **App force-killed / crashed mid-session** | `DeviceActivityMonitorExtension.intervalDidEnd` clears shields at `max(deadline, start + 16 min)` even with app dead (`AivoFocusModule.swift:222-232`). Next app launch runs `reconcile()`, clears any expired shields, and settles terminal row. | OS drops Single App Mode if app crashes/terminates; next launch reconciles against deadline and server state; never strands. | Android drops Lock Task when process dies; `FocusExpiryReceiver` while-idle alarm runs `FocusSessionStore.reconcile()` standalone to restore `lockTaskPackages` so `if_whitelisted` never re-locks on next launch (`FocusExpiryReceiver.kt:14-31`). | OS unpins when task dies; next launch reconciles and marks degraded/settled. | `pagehide` fires `/left` beacon; after 60 s `BROWSER_LEAVE_GRACE_MS` (or 90 s stale heartbeat) parent sees `"Left the lesson"` and one `focus_learner_left` alert queues. |
| **Device rebooted mid-session** | Shields persist until `DeviceActivity` end callback or next app launch `reconcile()`; past deadline, `reconcile()` clears immediately. | SAM clears on reboot; next launch checks deadline before re-engaging. | No `BOOT_COMPLETED` receiver (§5.1). On next app start, `OnCreate` checks `bootCount` + `deadlineWallMs` (backwards clock = expired), restores `lockTaskPackages` if expired, or re-arms watchdog + alarm if still live. | Pinning clears on reboot; next launch reconciles cleanly. | Tab gone; stale heartbeat (90 s) triggers `"Left the lesson"`; lazy expiry settles at server deadline. |
| **Device unpaired / credentials wiped / token revoked (401/403)** | `FocusDeviceAgentProvider` detects revocation on sync, immediately invokes verified `stopShieldedInterval()` (clearing shields + schedule), clears cached Focus policy, transitions to `idle` (never leaves an unpaired device shielded!). | Calls `endSupervisedSingleAppMode()` immediately on revocation/unpair, verifies exit, clears local session. | Calls `stopLockTask()` + `restorePolicyIfOurs()` + clears `FocusSessionStore` on unpair/revocation so an unpaired device can NEVER remain locked. | Calls `stopLockTask()` + clears session. | Next reconcile returns 401/403 or `settled`; guard tears down immediately. |
| **Absolute deadline reached while offline** | `reconcile()` and `DeviceActivityMonitorExtension` clear shields at `deadline` (unattended floor: `max(deadline, start + 16 min)`). `FocusSessionMachine` transitions `→ expired → releasing_platform → idle` and queues terminal event. | `FocusSessionMachine` watchdog calls `endSupervisedSingleAppMode()` at `localDeadline + 30 s` tolerance (`FOCUS_DEADLINE_TOLERANCE_MS`). | 3 independent native layers (`LessonLockModule.kt:73-90`): (1) main-looper watchdog while awake, (2) inexact while-idle `AlarmManager` (`FocusExpiryReceiver`), (3) reconcile on `OnCreate` + `OnActivityEntersForeground`. | Same 3 native layers + OS unpin gesture always available. | `browserGuardSnapshot` checks `Date.now() < localDeadline` locally (`guard.ts`) + server lazy-expires on any read (`browserSessions.ts:252`). |
| **Native release fails OS read-back** | `stopShieldedInterval` rejects `E_SHIELD_FAILED`. Machine enters `recovery_required`, NEVER reports `"Released ✓"`, surfaces retry + OS Screen Time guidance, alerts adult. | `endSupervisedSingleAppMode` rejects `E_INTERNAL`. Enters `recovery_required`, surfaces retry + MDM/restart guidance. | `stopLockTask` read-back != `LOCK_TASK_MODE_NONE`. Enters `recovery_required`, keeps `"Try again"` + offline unlock + OS power/keyguard escape guidance. | Enters `recovery_required`, tells user the OS unpin gesture. | N/A (tab guard tears down in JS on settle). |
| **Family Controls authorization revoked or Device Owner removed mid-session** | Next reconcile sees `authorization != approved`; downgrades capability honestly, surfaces `degraded` banner (`capability_downgraded`), clears local claim. | `isGuidedAccessEnabled` false → emits `onGuidedAccessChange`, marks `degraded`. | `LessonLockAdminReceiver.onDisabled` fires `LockStateBridge.notifyChanged()` immediately → capability downgrades to `in_app_focus_only` / `degraded`. | `OnActivityEntersForeground` polls `getLockTaskModeState()` → detects unpin gesture → emits `lockStateChanged` → marks `degraded`. | N/A. |

---

## 6. Exact Parent Disclosures Required Before Enabling Each Platform

Parents MUST see and acknowledge accurate platform disclosures before turning on Focus for a platform (in Focus Center setup, device pairing, and policy cards — exact wording refined with Codex in Phase B):

1. **Web browser (`scope: "tab"`):**
   > *"In a web browser, Focus works only inside this Aivo lesson tab. In strict mode, the Exit button asks a parent to unlock, and Focus Center shows when the lesson was last active or if the tab was closed. A browser cannot lock the computer or stop someone from closing the tab, switching tabs, or opening another app."*
2. **Standard Android (`android_screen_pinning`):**
   > *"On a standard Android phone or tablet, Focus uses Android Screen Pinning to keep Aivo on screen. Anyone using the device can leave pinning with Android's unpin gesture. Whether Android asks for your device PIN or screen lock after unpinning depends on your Android device's own security settings — Aivo cannot turn that setting on or verify it."*
3. **Managed Android / AIVO Pad (`managed_android_lock_task` / `aivoos_verified`):**
   > *"On a managed Android tablet or AIVO Pad, Focus uses Android Lock Task Mode to keep the device in Aivo until the lesson ends, an adult unlocks it, or the maximum session time (5–120 minutes) is reached. Emergency calling and the power menu always stay available. A learner can always open Calm Corner or ask an adult for help."*
4. **Standard iPhone / iPad (`ios_family_controls`):**
   > *"On an iPhone or iPad, Focus uses Apple Screen Time to shield only the specific apps, categories, and websites you pick on that device. Aivo never sees or stores the names of those apps or sites — only how many you chose. Focus cannot lock an unsupervised iPhone or iPad inside Aivo, and other unshielded apps stay open. If Aivo is closed completely, iOS guarantees shields clear at the session end time or after at least 16 minutes (Apple's minimum Screen Time interval)."*
5. **Supervised iPad / iPhone (`ios_supervised_single_app`):**
   > *"On an MDM-supervised iPhone or iPad authorized for Single App Mode, Focus keeps the device in Aivo until the lesson ends, an adult unlocks it, or the session time limit is reached. If the device is not supervised, Aivo cannot use Single App Mode."*
6. **Hardware & store availability disclosure (while Focus is excluded from store builds):**
   > *"Current App Store and Google Play versions of Aivo do not include Focus. Browser Focus is available only where enabled."*
