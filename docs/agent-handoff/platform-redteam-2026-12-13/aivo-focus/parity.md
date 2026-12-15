# Aivo Focus: Cross-Platform Parity Plan (D17 Phase A)

- **Owner:** Antigravity (mobile & cross-platform parity)
- **Source of truth:** All **23 rows** of [`evidence/aivo-focus/function.md`](../evidence/aivo-focus/function.md) §1, mapped across **Web**, **iOS**, and **Android / AIVO Pad**.
- **Status:** Phase A parity plan — defines target parity, intentional OS-imposed differences, owner-gated choices, and the Phase B delivery sequence. No Phase B product code is written before Gate A.

---

## 1. Parity Matrix — All 23 Rows of `function.md` §1

Legend: **Shipped (flag-off)** = implemented and tested on branch behind off flags; **Phase B** = planned after Gate A; **OS limit (disclosed)** = platform cannot support this natively, so parity is honest disclosure + fallback; **Owner choice** = blocked on D17 BRIEF §8 decision.

| Row | Step | Role | Web (Current → Target) | iOS (Current → Target) | Android / Pad (Current → Target) | Parity Gap & Phase B Plan |
|---|---|---|---|---|---|---|
| **1** | Entitlement & plan | Parent | Built, flag-off (Stripe checkout + `billing-svc` resolver) → **Ready** (keep flag-off until Choice 14) | Partial, flag-off (Apple IAP verify/restore in `ParentFocus.tsx`, store-excluded) → **Phase B** (add server re-read receipt polish + honest unavailable copy while excluded) | Partial, flag-off (Google Play verify/restore in `ParentFocus.tsx`, store-excluded) → **Phase B** (same) | Web uses Stripe; mobile uses Apple IAP / Google Play only (store policy; web-origin subs show neutral manage-on-web hint). Never sell Focus in store builds while excluded. |
| **1b** | Entitlement | Platform admin | Partial (read-only in `focus-ops`) → **Phase B** (Devin/Codex: include browser entitlement view if needed) | Same (admin is web console) | Same (admin is web console) | Platform admin is web-only (`D14`); no mobile admin parity required. |
| **2** | Turning Focus on | Parent | Built, flag-off (`FocusPolicyCard` + `PUT .../focus/policy`) → **Ready** | **Missing** (`ParentFocus.tsx` has no policy editor, FF-10/FD-16) → **Phase B** (add `FocusPolicyCardNative` to `ParentFocus.tsx` backed by `GET/PUT .../focus/policy`) | **Missing** (same) → **Phase B** (same shared RN screen) | **Closes FF-10 / FD-16:** Mobile-only parents MUST be able to enable/disable Focus, choose mode, max duration, and protected session types from `ParentFocus.tsx` using the exact same `FocusPolicyConfig` wire contract as web. |
| **2b** | Turning Focus on | District admin | Partial (fleet policy in `DistrictDeviceConsole`; Finding 39 fixes unimplemented release roles) → **Phase B** (Devin/Codex) | n/a (district console is web) | n/a (district console is web) | District admin is web-only (`D14`). |
| **2c** | Turning Focus on | Teacher | Missing (no teacher Focus screens) → **Owner Choice 4 & 5** | Missing → **Owner Choice 4 & 5** | Missing → **Owner Choice 4 & 5** | Wait for owner answer on Choice 4 (which roles release) and Choice 5 (remote start). |
| **3** | Pairing a device | Parent | Built, flag-off (mint code + confirm + reassign check) → **Ready** | Partial, flag-off (`ParentFocus.tsx` `PairingCard`) → **Phase B** (align UI with D15/D17 family shell + add QR display parity) | Same → **Phase B** | Full functional parity across web + iOS + Android parent screens once native build lane compiles. |
| **3b** | Pairing a device | Learner device | n/a (browser sessions need no pairing) | Partial, flag-off (`FocusDeviceSetup.tsx`; Family Controls auth Swift not compiled) → **Phase B** (compile Swift in CI, run hardware certification, wire 10 locales in shield extension) | Partial, flag-off (BYOD pair + Pad managed enroll; Kotlin not compiled) → **Phase B** (compile Kotlin in CI, run Pad + standard Android hardware certification) | OS-specific onboarding steps: iOS requires Family Controls approval + `FamilyActivityPicker` + shield self-test; Android Pad uses zero-touch / QR Device Owner; standard Android explains pinning honesty. |
| **4** | Choosing a policy (ordinary or strict) | Parent | Built, flag-off (`browserLessonLock: "save_and_exit" \| "strict"`) → **Ready** | **Missing** (no policy editor on mobile, no strict on devices, FF-08) → **Owner Choice 6 + Phase B** | **Missing** (same, FF-08) → **Owner Choice 6 + Phase B** | See §2 below for the full **Choice 6** device-strict parity design. |
| **5** | Start from a lesson | Learner | Built, flag-off (`useBrowserFocusSession` in `LessonShellClient`) → **Ready** | JS built, flag-off (`useProtectedSession` in Tutor, Quizzes, Baseline, Homework, Discovery); Swift not compiled → **Phase B** (compile + hardware verify) | JS built, flag-off (same 5 surfaces); Kotlin not compiled; Phase 0 F14 fixed legacy Pad `unavailable`/`screen_pinning` honesty → **Phase B** (compile + hardware verify) | Note: Web currently starts Focus in `LessonShellClient` (tutor lessons & homework mode); verify Quizzes/Baseline web coverage in Phase B if policy protects them. |
| **6** | Start remotely | Parent, teacher | Missing (`protocol.ts` has no start command, FF-11) → **Owner Choice 5** | Missing → **Owner Choice 5** | Missing → **Owner Choice 5** | **Recommended (Choice 5):** Focus starts only when the learner opens a protected activity (no remote start). If owner chooses remote start, Devin adds command to `focus-contract` first. |
| **7** | Experience while locked | Learner | Partial (`GuardInterceptCard` on Exit & break End & save; tab-scoped; Phase 0 F12 fixed portal + switch/gaze access) → **Ready** (disclose tab limits honestly) | Partial (`FocusBlockedCard` + in-app guard + shields on picked apps; Phase 0 F12 fixed `ScanModalScope`/`ScanControlBar`/`ScanTarget`) → **Phase B** (add in-session 1-tap Calm/Adult help & adult unlock per `native-safety.md`) | Partial (Lock Task on Device Owner; Screen Pinning on standard Android; Phase 0 F12 + F14 fixed scan & mode honesty) → **Phase B** (add in-session 1-tap Calm/Adult help & offline adult unlock) | Platform ceilings differ by OS (§1 of `native-safety.md`); parity means **identical supportive UX, 64 px targets, 18 px text, switch/gaze access, 1-tap help, and truthful scope wording** on every platform. |
| **8** | Learner asks to leave | Learner | Partial (strict `"Ask a grown-up to unlock"` posts `release-request` with 5-min throttle; Finding 38 fixed in Phase 0) → **Ready** | **Missing** (`FocusBlockedCard` only reveals static text, FF-07) → **Phase B** (wire `POST /api/devices/focus/sessions/:id/release-request` into `FocusBlockedCard` once Devin lands the route) | **Missing** (same, FF-07) → **Phase B** (same) | **Closes FF-07:** See §2.2 below. Requires Devin's device release-request contract + route, then Antigravity wires `FocusBlockedCard` with the same recorded/failed/throttled feedback as web `GuardInterceptCard`. |
| **9** | Adult receives & answers | Parent | Partial (web Focus Center polls every 30 s + confirm modal; in-app row only in IEP list; no push, FF-02) → **Phase B** (Devin: unified parent notification feed + server sweep; Codex: Family shell integration per Choice 15) | Partial (`ParentFocus.tsx` releases device sessions; **Phase 0 F15 added confirm modal**; browser sessions invisible on mobile, FF-10; no push) → **Phase B** (add `BrowserSessionsCardNative` to `ParentFocus.tsx` + mobile push handler under Choice 11) | Same → **Phase B** (same) | **Closes FF-10 & FF-02:** Mobile `ParentFocus.tsx` MUST list and unlock **both** device sessions AND active browser sessions (calling `GET .../focus/browser-sessions` and `POST .../focus/browser-sessions/:id/release` with the same confirmation modal!). |
| **9b** | Adult answers | Teacher, district admin | Missing (release routes guardian-only, FF-04) → **Owner Choice 4** | Missing → **Owner Choice 4** | Missing → **Owner Choice 4** | Wait for Choice 4. If teachers/caregivers gain scoped release, Devin adds routes first, then Codex (web) and Antigravity (mobile) add confirmation-gated release cards. |
| **9c** | Adult answers | Platform admin | Missing for browser sessions (FF-12) → **Phase B** (Devin/Codex) | Partial (`focus-ops` device release; admin is web) | Partial (same) | Admin is web-only (`D14`). |
| **10** | Ending the session | All | Built (completion, ordinary exit, strict 409, adult release + auto-teardown on reconcile, supersede) → **Ready** | JS built (`FocusSessionMachine`); Swift `stopShieldedInterval` verify-after-clear not compiled → **Phase B** (compile + hardware test) | JS built (`FocusSessionMachine`); Kotlin `stopLockTask` verify not compiled → **Phase B** (compile + hardware test) | Exact parity in state vocabulary (`active`, `settled`, `completed`, `released`, `expired`, `superseded`, `recovery_required`). |
| **11** | Timeouts & crashes | System | Built (absolute server deadline, lazy expiry, 5–120 min) → **Ready** | Not compiled (`DeviceActivity` 15-min min / 16-min scheduled cleanup + `reconcile()`) → **Phase B** | Not compiled (3 native layers: watchdog, inexact alarm `FocusExpiryReceiver`, create/resume reconcile) → **Phase B** | All platforms enforce an absolute deadline offline so no learner is ever stranded; iOS 16-min unattended cleanup floor disclosed explicitly (`native-safety.md` §6). |
| **12** | App killed or device rebooted | System | Built (`pagehide` `/left` beacon + 60 s grace + 90 s stale heartbeat; Phase 0 F8 adds 8th hermetic E2E journey) → **Ready** | Not compiled (`DeviceActivityMonitorExtension` end callback + `reconcile()`) → **Phase B** | Not compiled (`FocusSessionStore` persisted record + `bootCount` + backwards-clock expiry on `OnCreate`; no `BOOT_COMPLETED`, `native-safety.md` §5.1) → **Phase B** | Honest per-OS behaviour documented in `native-safety.md` §5. |
| **13** | Network loss | System | Built (local guard snapshot holds until deadline; unlock failure shows `unlockFailed` + Calm fallback) → **Ready** | JS built (transient queue; recovery QR currently online-only & has no screen, FF-05) → **Phase B** (build offline Ed25519 recovery screen + local adult unlock screen per `native-safety.md` §3) | Same → **Phase B** (same) | True offline adult unlock required on mobile before any managed/supervised release. |
| **14** | Analytics | Platform | Dead code (`focus_*` events unused; browser writes audit rows only) → **Phase B** (Devin wires emitters; zero learner-PII/app-identity leakage) | Device sessions emit domain events → **Phase B** (align event schema across browser & device) | Same → **Phase B** | Privacy invariant: zero app names, zero URLs, zero window titles in any analytics or audit event. |
| **15** | Adult's record afterwards | Parent | Built, flag-off (last 10 browser sessions + device history) → **Ready** | Partial (`ParentFocus.tsx` fetches `listFocusSessions` but renders only `active[0]`, hiding `history` and browser history!) → **Phase B** (render recent device + browser session history in `ParentFocus.tsx`) | Same → **Phase B** | Mobile Focus Center displays both active sessions and recent history (device + browser) matching web. |
| **15b** | Record | Platform admin | Missing for browser sessions (FF-12) → **Phase B** (Devin/Codex) | Partial (web admin) | Partial (web admin) | Admin is web-only (`D14`). |
| **16** | Native build & store exclusion | Lead | n/a | Not compiled in CI; excluded from store profile (`check-release-scope.mjs`, prebuild audit) → **Lead adds non-shipping CI compile lane** (FF-06) | Same → **Lead adds non-shipping CI compile lane** (FF-06) | Focus stays out of store builds until Choice 14 + all hardware certification targets pass. |

---

## 2. Deep-Dive on Three Key Mobile Parity Workstreams (Phase B)

### 2.1 Mobile Parent Focus Center Parity (Closes FF-10 & FD-16)

Today `apps/mobile/src/screens/ParentFocus.tsx` has only 4 cards (`EntitlementCard`, `SessionCard` [device only], `DevicesCard`, `PairingCard`). A mobile-only parent cannot turn Focus on, change mode, see browser lessons, answer browser unlock requests, or view recent session history.

Phase B adds three parity components to `ParentFocus.tsx` (reusing the exact shared wire clients in `apps/web/src/lib/api/index.ts` and shared `parent.focus.*` keys in `apps/web/messages/*.json`):

1. **`BrowserSessionsCardNative`** (placed directly beside/below `SessionCard` under `"Right now"`):
   - Reads `api.listBrowserFocusSessions(learner.id)` on mount, foreground, and 30 s interval while visible.
   - Renders each active browser session with honest tab-only wording, mode (`ordinary` / `strict`), presence badge (`In the lesson now` / `Last seen N min ago` / `Left the lesson N min ago`), `"Asked to unlock ..."` ONLY when `releaseRequestedAt` is non-null, and `"Unlock now"` opening the **same confirmation modal** (`parent.focus.release.title`, `parent.focus.release.body`, `confirm`, `cancel`) before calling `api.releaseBrowserFocusSession(learner.id, row.id)`.
   - Renders recent browser session history (`history` array) below active rows.
2. **`FocusPolicyCardNative`**:
   - Reads `api.getFocusPolicy(learner.id)` and writes `api.updateFocusPolicy(learner.id, config)`.
   - Controls: Master Focus toggle (`role="switch"`), Browser lesson lock mode (`Ordinary` vs `Strict`), Device mode (pending Choice 6), Maximum session duration (`5–120 min`), Protected session types (`tutor_lesson`, `tutor_homework`, etc.), and Release-authority disclosure (showing only roles permitted under Choice 4).
   - Honest platform disclosures inline (`native-safety.md` §6).
3. **`SessionHistoryCardNative`**:
   - Renders `sessions.history` (device sessions) alongside browser history, showing truthful outcome badges (`Completed`, `Released by adult`, `Expired`, `Superseded`, `Recovery required`) with timestamps.

### 2.2 Device Ask-to-Leave Flow (Closes FF-07)

Today web strict mode lets a learner press `"Ask a grown-up to unlock"`, which records `releaseRequestedAt` on the server and notifies guardians, whereas mobile `FocusBlockedCard` only reveals a static text hint and sends nothing.

Phase B parity design (coordinated with Devin's contract/route):
1. **Contract & Route (Devin):** Add `POST /api/devices/focus/sessions/:id/release-request` (device-token or learner-session auth, 5-minute cooldown matching `RELEASE_REQUEST_COOLDOWN_MS`, recording `releaseRequestedAt` on the `focus_sessions` row and queueing the same guardian notification outbox + push under Choice 11).
2. **Mobile `FocusBlockedCard` (Antigravity):**
   - When the active device session is in strict mode (Choice 6) or requires adult release:
     - Renders `"Ask a grown-up to unlock"` (64 pt target, wrapped in `ScanTarget`) alongside `"Keep going"` and inline `EmergencyAssistNative` (`Get help now` → Calm Corner + `Get my adult`).
     - Pressing `"Ask a grown-up to unlock"` calls the release-request endpoint, shows recorded confirmation whenever `releaseRequestedAt` is returned (matching Finding 38), shows `"We couldn't send your request. Try again or choose Get help now."` on failure/offline (never losing 1-tap help), and handles throttled replays honestly.
   - When the parent releases the device session remotely, `FocusDeviceAgentProvider` receives the `focus_release` command on sync/push, verifies native release, and **automatically dismisses `FocusBlockedCard`** without requiring a reload or app restart (mirroring web's A-6 reconcile teardown).

### 2.3 Strict Mode on Devices (Pending Owner Choice 6)

Today `exitAndSave` in `TutorStage.tsx:588-611` calls `focusSession.exit()`, which settles `released` with no adult on iOS/Android even when the parent thinks Focus is strict (FF-08).

Two clean options await **Choice 6**:
- **If Choice 6 = Strict applies on managed devices (and optionally on standard Android/iOS with honest OS-limit disclosure):**
  - Extend `FocusPolicyConfig` (Devin) with `deviceLessonLock: "save_and_exit" | "strict"` (or unify `lessonLockMode`).
  - On mobile, when `strict` is active, `exitAndSave` in `TutorStage.tsx` (and protected Quiz/Homework exit) funnels through `FocusBlockedCard` in strict mode (`Keep going`, `Ask a grown-up to unlock`, `Get help now` Calm Corner, `Get my adult` — NO learner `Save & exit` bypass!).
  - `FocusSessionMachine.endEarly()` refuses learner-initiated terminal release when `lockMode === "strict"` (matching server 409 `STRICT_LOCKED`), allowing settlement ONLY via lesson completion, verified adult release (remote, offline recovery code, or local adult sign-in), absolute deadline expiry, or Choice 10 emergency release.
  - Standard Android & standard iOS copy still discloses honestly that OS unpinning or switching to unshielded apps remains possible at the OS level.
- **If Choice 6 = Strict stays browser + managed Pad only (standard phones/tablets stay ordinary save-and-exit):**
  - Policy editor separates browser/Pad strict from standard BYOD devices explicitly so no parent is misled into thinking `"strict"` locks an unmanaged phone.

---

## 3. Dependency Order for Phase B Execution

1. **Gate A approval** (owner answers Choices 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15).
2. **Devin lands contract + API routes:** Device `release-request` (FF-07), strict device policy field (Choice 6), Ed25519 recovery key distribution & minting (`native-safety.md` §3.2), unified parent notification feed + server leave sweep (FF-02), and scoped role routes (Choice 4).
3. **Antigravity lands mobile & web behaviour:** `ParentFocus.tsx` parity (`BrowserSessionsCardNative`, `FocusPolicyCardNative`, history), `FocusBlockedCard` strict & ask-to-leave (FF-07/FF-08), in-session 1-tap help & offline Ed25519/local adult unlock screens (FF-05), iOS shield 5 missing `.lproj` locales, and all automated tests in `test-plan.md`.
4. **Lead enables non-shipping native CI compile jobs (FF-06)** and runs physical hardware certification (`test-plan.md` §5) before any store profile changes (Choice 14).
