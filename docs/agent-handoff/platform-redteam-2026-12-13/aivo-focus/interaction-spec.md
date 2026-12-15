# Aivo Focus: Interaction Specification & Sample Review (D17 Phase A)

- **Owner:** Antigravity (cross-platform interaction behaviour: keyboard, touch, switch & gaze scanning, screen reader announcements, RTL, reduced motion, low stimulation, focus return)
- **Baseline reused:** Inherits all global invariants from D15 [`one-product/interaction-spec.md`](../one-product/interaction-spec.md) §0 (390 / 834 / 1112 / 1440 px + 200% zoom + 320 px reflow, Inter typography, `44 px` adult / `64 px` learner targets, single `#1649AD` focus ring, landmarks, skip link, no hover-only info, never colour alone, honest states, RTL logical CSS, reduced motion, forced colours) and §1 (Family & Educator shared workspace shells). This document specifies **only what Aivo Focus adds or tightens**, followed by a full interaction review of Codex's 166 screens in [`design/samples/2026-12-focus/`](../../../../design/samples/2026-12-focus/README.md).
- **Status:** Phase A specification — no Phase B visual or behavioural rebuild before Gate A.

---

## 1. Learner Focus Surfaces — What Focus Adds or Tightens Over D15

### 1.1 Targets, Typography & Calm Presentation (D10–D13)

- **Minimum hit targets:** Every learner Focus control (`FocusStatusChip`, `GuardInterceptCard` actions, `FocusBlockedCard` actions, `EmergencyAssist` Calm Corner & Get my adult buttons, details sheet close button, talk board phrases) is **`≥ 64 × 64 CSS px`** on web (`min-h-[max(64px,var(--learner-min-target,0px))]`) and **`≥ 64 × 64 pt`** on mobile, with **`≥ 8 px`** separation between adjacent buttons.
- **Minimum typography:** Every learner Focus string (card title, body, button labels, live status feedback, chip label) is **`≥ 18 px`** (`text-lg` / `18 pt` native).
- **No learner countdown timer (pending Choice 12, recommended):** Learner Focus surfaces do NOT display a ticking countdown or `"N min left"` urgency text on the learner pill or details card. If Choice 12 keeps any time indication for learners, it is static, hidden when `renderProfile.extraWaitTime` is active, and never updates a live region on a timer tick.
- **Calm, non-punitive presentation:** Zero pop-in/bounce/shake animations, zero `backdrop-blur` (solid translucent scrim `rgba(15, 23, 42, 0.45)` only), zero red/punitive tones on `GuardInterceptCard` or `FocusBlockedCard`.

### 1.2 Learner Access Root Containment (FD-13 — Enforced in Phase 0 F12)

- **Rule:** Every learner Focus overlay (`GuardInterceptCard`, `FocusStatusChip`'s `FocusDetailsSheet`, and any future emergency/recovery modal on web) MUST portal into the **nearest enclosing learner access root** (`[data-learner-lesson-shell]`, `[data-learner-studio-surface]`, or `[data-learner-shell]`), falling back to `document.body` only when no learner shell exists.
- **Why:** Portaling to `document.body` escapes `data-low-stimulation="true"`, `data-lowstim="on"`, `data-photosensitive="true"`, `data-learner-reading-surface="dyslexia"`, `.shell-reduced-motion`, `--learner-font-family`, `--learner-min-target`, and `--lowstim-page`. Portaling inside the access root guarantees every sensory accommodation applies identically to Focus modals while `@aivo/overlay-kit`'s `useFocusTrap` still marks all sibling nodes outside the modal `inert`.

### 1.3 Keyboard & Focus-Return Model (Learner Overlays)

| Surface | ARIA / Native Role | Initial Focus on Open | Escape / Back Behaviour | Focus Return on Close |
|---|---|---|---|---|
| **Web `GuardInterceptCard`** | `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby` (`useFocusTrap`) | Heading `<h2 tabIndex={-1}>` (screen reader reads calm title before first button) | `Escape` and scrim tap call **`onKeepGoing`** (SAFE DEFAULT: staying in the lesson is always the accidental default, never exiting) | Exact trigger element (`lesson-exit` or break `End & save`) when dismissed via Keep going OR when torn down automatically by an adult-release reconcile |
| **Web `FocusDetailsSheet`** | `role="dialog"`, `aria-modal="true"`, `aria-labelledby` (`useFocusTrap`) | Sheet heading / first focusable control inside trap | `Escape` and scrim tap close sheet | `focus-status-chip` trigger button |
| **Mobile `FocusBlockedCard`** | `<Modal>` + `accessibilityViewIsModal` + `<ScanModalScope>` | Heading (`accessibilityRole="header"`) announced via modal focus | Hardware Android Back (`onRequestClose`) calls **`dismiss` (Keep going)** — never exits the lesson | Returns focus to active lesson step control |
| **Mobile `LessonLockProvider` `OverridePrompt`** | `<Modal>` + `accessibilityViewIsModal` | Only opens for `phase === "locked"` (`lock_task`) or `phase === "pinned"` (`screen_pinning`); NEVER opens when `phase === "unavailable"` (F14) | Back/Cancel closes prompt and keeps active lock | Returns focus to `lesson-lock-pill` |
| **Proposed Native Adult Unlock / Recovery Modal (Phase B, Choice 9)** | `<Modal>` + `accessibilityViewIsModal` + `<ScanModalScope>` | Dialog title, then input field / QR scan trigger | Back/Cancel/Escape closes dialog and returns to locked lesson | Returns focus to the adult-entry trigger |

### 1.4 Switch Scanning, Eye-Gaze & Head-Pointer Model (FD-03 — Enforced in Phase 0 F12)

1. **Web (`@aivo/aac-bridge` via `LearnerAccessInputProvider`):**
   - Every actionable control inside `GuardInterceptCard` (`focus-guard-keep-going`, `focus-guard-ask-unlock`, `focus-guard-ask-adult`, `focus-guard-save-exit`), `EmergencyAssist` (`focus-calm-corner`, `emergency-assist-button`), and `FocusDetailsSheet` (`close`) MUST register via `useLearnerAccessTarget(id, label, onActivate, enabled)`.
   - `switch_1` (auto-scan) advances automatically at `profile.aacScanDelayMs` (learner-tunable); `Space` activates.
   - `switch_2` (2-switch step-scan) advances on `ArrowRight` (or `ArrowLeft` in RTL) and activates on `Space` (or `Enter` on focused button).
   - `eye_gaze` and `head_pointer` register full visual hit bounds (`≥ 64 × 64 px`) with `DwellClickController` / `HeadPointerController` using `accessSupport.dwellMs`, displaying a non-animated dwell-progress indicator (respecting `reducedMotion` via discrete/static fill ring) and cancelling immediately if gaze leaves the target before `dwellMs`.
   - Highlighted targets MUST set `data-aac-highlighted="true"` and render the `#1649AD` `3px` ring with `2px` offset.
   - **Scan order inside `GuardInterceptCard`:** `Keep going` → (`Ask a grown-up to unlock` OR `Find a grown-up nearby` → `Save & exit`) → `Get help now` (Calm Corner) → `Get my adult`. Adult-only local override controls (Phase B Choice 9) MUST NOT appear ahead of learner help actions in the scan order.
2. **Mobile (`SwitchScanProvider` + `ScanModalScope` + `ScanControlBar` + `ScanTarget`):**
   - Every native `<Modal>` hosting Focus actions (`FocusBlockedCard`, `FocusDetailsSheet`, and Phase B emergency/recovery sheets) MUST wrap its interior in `<ScanModalScope visible={visible}>` (constraining the scan cycle strictly to the modal's window so the scanner cannot wander onto the occluded lesson) and mount `<ScanControlBar inline />` inside the modal.
   - Every button inside the modal MUST be wrapped in `<ScanTarget onActivate={...} label={...}>`, supporting BOTH Aivo's on-screen `Next`/`Select` scan bar AND native iOS Switch Control / Android Switch Access (`accessibilityRole="button"`, `onAccessibilityTap`, `accessibilityActions={[{ name: "activate" }]}`).
   - On eye-gaze / head-pointer devices (`dwellMs > 0`), `ScanTarget` activates via `onPointerEnter` / `onPointerLeave` dwell timer with zero animation when `Reduce Motion` is enabled.

### 1.5 Screen Reader Announcements (Web & Mobile)

- **Persistent mounted live regions:** Every Focus live region (`role="status" aria-live="polite"` on web; `accessibilityLiveRegion="polite"` + `AccessibilityInfo.announceForAccessibility` on iOS) MUST remain mounted in the DOM/tree while its container is open — **never toggle `hidden` or mount/unmount the live region simultaneously with setting its text**, because VoiceOver/NVDA frequently drop the announcement on newly unhidden regions.
- **Exact announcements:**
  - Strict unlock request recorded (`releaseRequestedAt` present, Finding 38): `"Your grown-up can see your request in Aivo. You can keep going while you wait."` (polite).
  - Strict unlock request failed (`!releaseRequestedAt && !notified && !throttled`): `"We couldn't send your request. Try again or choose Get help now."` (polite).
  - `EmergencyAssist` outcomes: `"Sending…"` → `"Your adult has the message."` (plus recipient names when confirmed) OR `"This has not sent yet. Nobody has seen it."` (offline/queued) OR `"No adult is linked to your account. Show this screen to a grown-up nearby."` (never calling a queued or failed message sent).
  - Adult release reconcile (guard auto-dismisses): polite announcement on `#lesson-live` (`"Focus ended. You can leave the lesson now."`) while focus returns cleanly to `lesson-exit`.
  - No countdown announcements: live regions MUST NEVER announce ticking minutes.

### 1.6 Low Stimulation, Reduced Motion, RTL & High Contrast / Forced Colours

- **Low stimulation (`data-low-stimulation="true"` / `lowStimulation`):** Removes decorative gradients/shadows, uses `--lowstim-page` (`#F4F5F6`) surface, eliminates animations, keeps high-contrast borders (`≥ 3:1`).
- **Reduced motion (`.shell-reduced-motion` / `prefers-reduced-motion: reduce` / `isReduceMotionEnabled`):** Modals appear/disappear instantaneously (no slide/fade/scale); no pulsing status dots on parent live-session presence chips.
- **RTL (`ar`, `dir="rtl"`):** Logical margins/padding/borders (`ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`). Icons without directionality (target, life-buoy, waves, shield, lock, clock) stay unflipped; back/forward chevrons flip. Pairing codes, recovery codes, and session IDs render inside `<bdi dir="ltr">` (`writingDirection: "ltr"` on native).
- **Forced colours (`forced-colors: active`):** Dialog border `2px solid CanvasText`, buttons `2px solid ButtonText`, focus/scan highlight `3px solid Highlight`, status chips carry icon + text + `1px solid CanvasText` border (never colour alone).

---

## 2. Adult Focus Surfaces (Family, Educator, District, Platform Admin)

Inherits D15 §1 (Family `ParentShell` & Educator `RoleAppShell`), D14 (District & Platform Admin console frames), and tightens these Focus-specific behaviours:

1. **Mandatory release confirmation (F15 / FD-14):** Every remote unlock/release action (web browser unlock, web device release, mobile device release, and proposed teacher/caregiver/admin release) MUST open a modal confirmation dialog (`role="alertdialog"` / `accessibilityViewIsModal`) naming **both the learner AND the target device or browser tab** before firing any write API.
   - Initial focus: `"Keep Focus on"` (safe cancel default) or dialog heading; `Escape` / Android Back cancels with zero network writes.
   - Confirming closes the modal, disables duplicate submission (`aria-busy="true"`), and shows honest state progression (`Requested → Sent to device → Device acknowledged → Verifying release → Released ✓` — never optimistic `"Released ✓"` before device verification).
2. **Focus policy editor (`FocusPolicyCard` web & Phase B mobile parity):**
   - Master Focus toggle uses native `role="switch"` (`aria-checked`, `≥ 44 px` hit area).
   - Mode radios (`Ordinary` vs `Strict`) live inside `<fieldset>` / `role="radiogroup"` with honest plain-language descriptions directly tied via `aria-describedby`.
   - Roles that cannot release today are not offered as enabled checkboxes (F5 / Finding 39). Where a locked role such as `Parent` must remain enabled, use `aria-disabled="true"` with an inline hint (keeping it in tab order so screen-reader users understand why it is required, closing Finding 40c).
   - Explicit `"Save changes"` with unsaved-changes guard (D15 §3.3) or per-control server-confirmed save with polite `"Saved"` status and `role="alert"` rollback on failure.
3. **Device pairing & confirmation gate:**
   - Single-use pairing code renders with `<bdi dir="ltr">`, spaced digit accessibility label (`t("pairing.codeA11y")`), and explicit expiry timestamp.
   - Parent confirmation (`Confirm` / `Decline`, plus explicit reassignment warning when `reassignFromLearnerId` is present) keeps `Confirm` and `Decline` equal prominence (`≥ 44 px`).
4. **Live session presence & request alerts:**
   - Presence badges (`In the lesson now`, `Last seen N min ago`, `Left the lesson N min ago`) use icon + text + border (never colour alone) and never pulse under `prefers-reduced-motion`.
   - Request timestamp (`Asked to unlock ...`) renders ONLY when `releaseRequestedAt` is non-null (F4 / FF-03).

---

## 3. Review of Codex's `design/samples/2026-12-focus/` Samples (166 Screens)

Audited `design/samples/2026-12-focus/` (`README.md`, `learner.js`, `family.js`, `more.js`, `verify.cjs`, `verify-journeys.cjs`) against the rules above and the lead's prior review (`lead-status.md` Findings 41–45).

### 3.1 What Works Well in the Samples (Keep in Phase B)
- **Target sizes & typography:** Every learner control meets `≥ 64 px` (smallest measured `66 px`) and `≥ 18 px` text across all 4 widths (`390 / 834 / 1112 / 1440 px`) in English and Arabic with zero horizontal overflow.
- **No learner countdowns:** Zero ticking timers or minutes copy on learner screens (matches recommended Choice 12).
- **Safe Escape default:** `Escape` on `leave`, `strict`, `details`, and support screens returns cleanly to `lesson` (`learner.js:529-534`) without ending the session.
- **Calm state separation:** Distinct chips with icon + text for asked, waiting, not yet, released, ended, and offline; every adult release passes a confirmation screen naming learner and surface.
- **Focus return & initial heading focus:** Opening `leave`/`strict`/`details` focuses `<h1 tabindex="-1">` and returning to `lesson` restores focus to the opener (`learner.js:545-549`).

### 3.2 Interaction Gaps Found in the Samples (Must Be Resolved Before Phase B Rebuild)

The following concrete interaction defects were identified directly in `design/samples/2026-12-focus/learner.js` (in addition to lead Findings 41–45) and MUST be fixed in Phase B product code (and in the samples if refreshed):

| ID | Sample Location | Interaction Gap | Required Fix for Phase B |
|---|---|---|---|
| **IS-1** | `learner.js:514-517` (`case 'help'`) | Clicking `"Ask for help"` sets `btn.disabled = true`, locking out retries and violating `EmergencyAssist`'s core invariant #1 ("never disabled in any state"). | Never set `disabled` on `Get my adult` / `Ask for help`. Use `aria-busy="true"` while in flight and keep retry clickable on failure or queued-offline states. |
| **IS-2** | `learner.js:384,391,412` (`fl-caption`, `fl-feedback`) | Live regions (`role="status"`) start with the HTML `hidden` attribute and are unhidden on first message (`target.hidden = false`). Screen readers (VoiceOver, NVDA, JAWS) frequently fail to announce text injected at the same instant a live region becomes visible. | Keep `role="status"` live regions permanently mounted and unhidden (using `empty:mt-0` / visually empty styling when blank), updating only `textContent`. |
| **IS-3** | `learner.js:333-334,450-458,535-542` (switch mode) | Switch mode implements only 4-way keyboard arrow navigation on desktop; it does **not** specify single-switch auto-scan (`switch_1` timer + visual scan indicator + pause/restart), does **not** show mobile's in-modal `ScanControlBar` (`Next` / `Select` toolbar inside modals), and never shows eye-gaze / head-pointer dwell progress (expanding Finding 43e). | Phase B web must wire `useLearnerAccessTarget` (`switch_1`, `switch_2`, `eye_gaze`, `head_pointer`); mobile must wire `<ScanModalScope>` + `<ScanControlBar inline />` + `<ScanTarget>` on every Focus modal (done for `GuardInterceptCard` and `FocusBlockedCard` in Phase 0 F12). |
| **IS-4** | `learner.js:372-378` (`deviceActions` on `details`, `leave`, `strict`, `pad-locked`, `pad-pinned`) | Places `"Offline unlock"` and `"Grown-up sign-in"` directly in the learner's help section as ordinary focusable buttons. In switch/gaze scanning, a learner scanning for help or Calm Corner has to scan past adult authentication triggers (expanding Finding 42a). | Gate adult-only Pad sign-in behind an adult gesture (Choice 9) and keep adult override entries out of the learner's primary help scan group. |
| **IS-5** | `learner.js:396` (`learner/shield`) | Renders `learner/shield` as a full custom web card with kicker, body paragraph, and custom framing. As verified in `ShieldConfigurationExtension.swift:36-60` (settling Finding 43a), Apple's `ManagedSettingsUI.ShieldConfiguration` supports ONLY solid/blur background, icon, title, subtitle, and at most **2 buttons** (`.close` to Home Screen, `.defer` stay on shield). | Phase B iOS shield stays strictly within `ShieldConfiguration`'s 2-button API (`Keep going` → `.close`, `Ask an adult nearby` → `.defer`), adds the 5 missing `.lproj` catalogs (`es`, `zh`, `ar`, `hi`, `ko`), and documents honestly that Calm Corner / Get my adult live inside the Aivo app, not on the OS shield. |
| **IS-6** | `learner.js:529-534` (`keys` handler) | `Escape` returns to `lesson` on `leave`/`strict`/`details` and support screens, but does **not** dismiss `recovery` or `pad-access`, and modal states have no focus trap (`Tab` can leave the card). | Every Focus modal in Phase B uses `@aivo/overlay-kit` `useFocusTrap` (web) or `<Modal accessibilityViewIsModal>` + `<ScanModalScope>` (mobile), with `Escape`/Back cleanly returning to the safe prior state and restoring focus to the exact trigger. |
| **IS-7** | `learner.js:369-370,438-448,504-508` (pre-symbolic mode) | `"Next choice"` cycles `actualChoices` without announcing position/total (`"Choice 2 of 4"`) or providing a `"Previous"` step, forcing a learner who overshoots to cycle all the way around. | In Phase B pre-symbolic Focus cards, announce `"Choice {n} of {total}: {label}"` politely and keep a calm, reversible step cycle (or direct 2-choice layout when only 2 actions exist). |
| **IS-8** | `learner.js:396-400` (390 px fold, confirming Finding 43f) | On 390 px phone viewports, the help row (`Calm corner`, `Ask for help`, `Talk board`) sits below the fold on 97 of 160 symbol/switch layouts because illustration + card stack above it. | On narrow/compact learner layouts (`≤ 480 px` or large text/symbol mode), keep the primary help action (`Get help now` / `Get my adult`) reachable in the first viewport or pinned without overlapping interactive controls (non-obscuring bottom dock, matching D15 §0.2). |
| **IS-9** | `learner.js:354-355` (`fl-graph` number line) | Number line renders `dir="ltr"` cleanly (good for RTL math), and `aria-pressed` updates on click — ensure Phase B lesson integration never lets Focus chrome intercept arrow keys inside interactive lesson widgets when Focus card is closed. | Keep `GuardInterceptCard` keyboard listeners and `useLearnerAccessTarget` registrations strictly gated on `open === true` (already enforced in F12). |
