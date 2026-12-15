# One Product: Interaction Specification & Test Plan (D15)

- **Owner:** Antigravity (mobile app and cross-platform web behaviour: keyboard, touch, screen reader, responsive reflow, RTL, reduced motion, forced colours)
- **Scope:** Sign-in & Access frame, Family workspace (`ParentShell`), Educator workspace (`RoleAppShell`), Shared Learner Record, IEP authoring/review & Adult Assessment runner, Shared dialogs/toasts/date-time inputs, and Accessibility settings — aligned with D14 [`admin-dashboards/interaction-spec.md`](../admin-dashboards/interaction-spec.md) wherever parts are shared.
- **Base audited:** `integration/platform-redteam-2026-12-13` at `1a2342fe` (evidence head `6749aab79`)
- **Status:** Phase A (specification and test plan; no Phase B product code)

---

## 0. Global Invariants

These rules hold across all six frames (Access, Family, Educator, Admin, Learner, Public), all ten shipped locales (`en`, `es`, `fr`, `de`, `pt`, `ar`, `hi`, `ja`, `ko`, `zh`), and every web and native mobile screen.

### 0.1 Breakpoints, Zoom, and Reflow Ladder

| Width / Mode | Access Frame | Family & Educator Shells | Tables, Rosters & Queues | Long Forms & Learner Record |
| --- | --- | --- | --- | --- |
| **1440 px** (desktop) | Centered single card (`max-width: 482 px`; consent/signature `540 px`) on `#F9F8FE` page, top bar with official logo + language switch | Expanded sidebar (`256 px`, collapsible to `72 px` icon rail); top bar (`64 px`) with learner switcher (family) / area title (educator), notifications, language, account menu | Full semantic `<table>` with `<caption>`, sortable `<th scope="col" aria-sort>`, filter bar, count tiles | Content `max-width: 1160 px`; staff IEP 2-column layout (main tabs + side rail for tasks/proposals); horizontal URL-synced tab bar |
| **1112 px** (tablet landscape) | Same centered card (`482 / 540 px`) | Expanded sidebar (`232 px`) or collapsed `72 px` icon rail; top bar retains all controls without wrapping | Full `<table>` for primary columns; secondary metadata wraps in cell rather than forcing page overflow | Full horizontal tab bar; side rail stays beside content or docks cleanly below at `< 1024 px` |
| **834 px** (tablet portrait) | Same centered card with `24 px` inline gutter | `88 px` icon-and-label rail (`TabletRail`) + `More` modal drawer (`@aivo/overlay-kit`), OR drawer matching D14 §3; top bar always displays official logo (closing FA-15 gap at `480–833 px`) | Primary-column table or stacked card rows with zero horizontal page scroll; status icon+text and "as of" time always visible | Tabs wrap or scroll inside keyboard-reachable tablist (`overflow-x: auto`); side rail stacks cleanly below main record |
| **390 px** (phone) | Full-width card (`calc(100vw - 24 px)`) on `#F9F8FE`, stacked buttons, 64 px learner PIN keys in 3×4 grid | Fixed bottom tab bar with **≤ 4 primary destinations** + Account/More sheet (`CONTENT_BOTTOM_PADDING` prevents overlap); sticky top bar (`64 px`) shows official logo, learner switcher (family), notifications, account trigger | Stacked card rows showing the exact same columns in exact visual/reading order; **zero horizontal scroll** of primary columns (ED-12); status chip & "as of" timestamp never hidden (`ED-20`) | Single column; step indicator compact (`Step X of N`); error summary & conflict panel stack cleanly; data entry tiles 2×2 or 1-column full-width |
| **200% zoom** (WCAG 1.4.4, e.g. `1280×1024 → 640×512 CSS px`, `1440×900 → 720×450 CSS px`) | Card scales fluidly (`max-width: 100%`), zero horizontal overflow (`scrollWidth <= clientWidth`), no clipped labels | Enters `< 834 px` navigation mode cleanly; sticky header switches to `position: static` when viewport height `≤ 560 px` so chrome never consumes `> 25%` of height | Stacked card rows; count tiles & filters wrap cleanly without overlap | Multi-column form rows collapse to 1 column; sticky footer bars become static at short viewport heights |
| **320 CSS px** (WCAG 1.4.10 Reflow floor) | Full-width card (`8 px` inline padding), inputs & buttons wrap label text (`overflow-wrap: anywhere`), 64 px learner keys fit 3-up (`3×64 + 2×8 = 208 px`) with room to spare | Top bar controls remain `≥ 44 × 44 px` and wrap into at most 2 rows without overflow; bottom tab labels truncate gracefully or stack cleanly with `≥ 11 px` minimum and full `aria-label` | Stacked card rows; single-column metric cards (`minmax(0, 1fr)`) | Single-column forms; action groups (`Approve`, `Ask team`, `Decline`) stack vertically at equal full width |

### 0.2 Universal Input, Focus, Contrast, Typography, and Landmark Rules

- **Target sizes (D1, D11, D13, FA-17, ED-14, IA-21):**
  - Every adult interactive control (buttons, links in headers/nav/menus, sort headers, tab triggers, checkboxes/radios/switches, close icons, row action menus, retry/undo buttons) has a minimum hit area of **`44 × 44 CSS px`** on web and **`44 × 44 pt`** on iOS/Android (`TARGET.min` or `hitSlop`). Adjacent targets maintain `≥ 4 px` separation.
  - Every learner-touched control (learner picker cards, PIN keypad digits, Clear/Delete/Hear/Adult-help buttons, consent steps with learner present) has a minimum hit area of **`64 × 64 CSS px`** / **`64 × 64 pt`** (`ACCESS.learnerTarget`, D11/D13).
- **Typography & contrast (D1, FA-18, ED-17, IA-21):**
  - Inter everywhere (`Inter_400Regular` / `Inter_700Bold` on native, registered before first paint via CX2-1; Inter CSS faces on web; paired non-Latin family for Arabic/CJK/Devanagari).
  - Adult body and inputs `≥ 16 px` (`1rem`), metadata/secondary table columns `≥ 14 px`, no `12 px` content text (including legal consent/signature text and evidence tables, IA-21). Learner-facing text (picker, PIN gate) `≥ 18 px` (AU-18, AU-19).
  - Text contrast `≥ 4.5:1` (`#28233F` ink, `#5D5671` muted on `#FFFFFF`/`#F9F8FE`). Non-text control boundaries (inputs, checkboxes, radios, switches, chart marks) `≥ 3:1` (using `--access-control` `#817D94`, closing AU-8).
- **Single focus indicator & non-obscuration (D1, MT-9, FA-8, ED-9, IA-18):**
  - Every focusable web control uses `:focus-visible` with `outline: 3px solid var(--focus-ring-color)` (`#1649AD`) and `outline-offset: 2px` (or `4px` on learner PIN/access controls per `account-access.css`), **never** violet (`ring-primary`), ink (`outline-action`), or faint `ring-violet-300`. Only ONE focus indicator renders per control (closing AU-19 double ring).
  - Sticky topbars and fixed phone bottom bars are compensated via `scroll-margin-block-start: calc(var(--shell-header-height, 64px) + 16px)` and `scroll-margin-block-end: calc(var(--shell-bottom-nav-height, 72px) + 16px)` on all focusable descendants (WCAG 2.4.11 Focus Not Obscured).
- **Landmarks & headings (IA-22, AU-15):**
  - Exactly **one `<main id="main" tabIndex={-1}>`** per page. Embedded workspaces (`LivingIEP`, `IepIngestionFlow`, `IepTaskCenter`, `IepReadiness`, `RecommendationInbox`, `AgentWorkspace`, `IepCaseWorkspace`, `StaffIepAuthoring`) render `<section>` or `<div>`, never a nested `<main>`.
  - First Tab stop on every web frame (including Access, Family, Educator, and Flow shells) is the skip link (`<a href="#main">Skip to main content</a>`), visually hidden until focused (`min-height: 44px`, `z-index: 200`), moving focus directly to `<main tabIndex={-1}>` on activation.
  - On step/route transitions (Access steps, Onboarding steps, Form wizard steps), focus moves programmatically to the new step's `<h1>`/`<h2>` (`tabIndex={-1}` via `FocusHeading` on web; `AccessibilityInfo.setAccessibilityFocus` on native) so keyboard and screen-reader users immediately know where they landed.
- **No hover-only information (WCAG 1.4.13):** Truncated titles, chart values, methodology notes, row actions, and trend arrows (`ED-12`) never rely on native `title` or `:hover`. All information is visible inline, accessible on `:focus-visible` and touch tap, or inside a keyboard-accessible disclosure/table.
- **Never colour alone:** Status pills, unread badges, support-level bars, AI proposal markers, and active nav items pair text + icon/pattern + border/outline.
- **Honest states:** Every data read separates `loading`, `unavailable` (with ≥ 44 px `Retry`), `empty` (confirmed by 200 response), `permission_limited`, `not_configured`, `stale`, and `ready`. A failed read never renders `0`, empty, or `"Add a learner"`.
- **RTL (`dir="rtl"` for `ar`):** CSS logical properties only (`margin-inline`, `padding-inline`, `inset-inline-start/end`, `border-inline-start/end`, `text-align: start`), closing FA-19 and ED-24. Directional icons (chevrons, back/forward arrows, collapse arrows) flip via `:dir(rtl) { transform: scaleX(-1); }`; non-directional icons (bell, lock, check, warning, clock, search) never flip. Emails, phone numbers, codes, and signed numbers wrap in `<bdi dir="ltr">`. Horizontal arrow keys (`ArrowLeft`/`ArrowRight`) in tabs, radio groups, and toolbars follow visual reading order (in RTL, `ArrowLeft` advances toward inline-end; `ArrowRight` moves toward inline-start).
- **Reduced motion (`prefers-reduced-motion: reduce`):** All transitions, drawer slides, skeleton pulses (`animate-pulse` in `StaffHomeChrome.tsx` ED-24, `DataFreshnessBadge` dot pulse FA-9), and chart animations snap immediately (`transition-duration: 0.01ms !important; animation: none !important`). On native, honour `AccessibilityInfo.isReduceMotionEnabled()` (using `MobileButton busy` without spinner animation).
- **Forced colours (`forced-colors: active`):** Never disable `forced-color-adjust` on UI chrome. Cards, buttons, active tabs/nav pills, badges, checkboxes, support bars, and focus outlines use explicit `1px`/`2px`/`3px solid` borders and system colours (`Canvas`, `CanvasText`, `Highlight`, `HighlightText`, `ButtonText`, `GrayText`, `LinkText`).

---

## 1. Shared Workspace Shells (`ParentShell` & `RoleAppShell`)

The Family workspace (`ParentShell`) and Educator workspace (`RoleAppShell`) reuse the D14 shell interaction contracts ([`admin-dashboards/interaction-spec.md`](../admin-dashboards/interaction-spec.md) §§1–6) with role-specific adaptations below.

- **WAI-ARIA APG Patterns:**
  - Navigation landmark: `<nav aria-label="Primary navigation">` (desktop sidebar, tablet rail, phone bottom tab bar).
  - Collapsed desktop icon rail (`72 px`): *Tooltip* (focus + hover, `Escape` dismissible) matching D14 §2.
  - Phone/tablet `More` sheet & account popovers: *Modal Dialog* (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `@aivo/overlay-kit` `useFocusTrap`) on `< 834 px`; *Disclosure Popover* (`aria-haspopup="dialog"`, `aria-expanded`, `aria-controls`) on `≥ 834 px`, avoiding mixed-child `role="menu"` violations (closing `ParentTopbar.tsx` and `Topbar.tsx` popover mismatch).
  - Learner switcher (Family): *Disclosure Popover* (`aria-haspopup="dialog"`, `role="dialog"`, `aria-label="Switch learner"`) containing a `role="radiogroup"` list of learners with `aria-checked`, followed by links (`Manage learners`, `Add learner`).
- **Keyboard Model:**
  - Consistent Tab order across all adult shells: `Skip link → Top bar (Logo link [if interactive] → Learner switcher [family] → Notifications → Language → Account menu) → Primary navigation (Sidebar/Rail on ≥ 834 px; Bottom tab bar on < 834 px) → Main content`.
  - Current destination marked with `aria-current="page"` on both web links and native `accessibilityState={{ selected: true }}` — including sub-routes (`/parent/learners/[id]/iep` marks `Plan`; `/teacher/students/[id]` marks `My class`; closing ED-22).
  - Opening `More` drawer, Account menu, or Learner switcher moves focus to the first interactive element (or Close button on phone sheet), traps focus while open on modal sheets, closes on `Escape` or outside tap, and **returns focus to the exact trigger button**.
  - Switching learners announces `"Switched to <Learner first name>"` in a polite `role="status"` live region (`ParentLearnerContext`) and keeps focus on the switcher trigger (or moves to `<main>` heading if the page resets).
- **Touch Model:**
  - Every topbar icon button (`Notifications`, `Language`, `Account`, `Learner switcher`) is `≥ 44 × 44 px` (fixing `size-10` 40 px in `ParentTopbar.tsx:25`, `Topbar.tsx:92`, and `size-9` 36 px collapse toggle in `DesktopSidebar.tsx:85`, FA-17).
  - Every account menu item, learner switcher row, and phone bottom tab is `≥ 44 px` tall (`48–56 px` for phone tabs with icon + visible text label, never icon-only).
  - Mobile adult sign-out button (`App.tsx:1231`) is `minHeight: 44, minWidth: 44`, `fontSize >= 14` (closing FA-17).
- **Screen Reader Announcements:**
  - Unread badge on Notifications/Messages is `aria-hidden="true"` visually; the trigger's accessible name carries the count (`"Notifications, 3 unread"`), and never announces `"0"` on a failed read.
  - Caregiver permissions: destinations a caregiver is not permitted to open are **absent from the DOM**, never rendered as disabled tabs (BRIEF §3.4).
- **Responsive, RTL, Reduced Motion, Forced Colours:**
  - Official `AivoLogo` renders at **every** width (`320–1440 px`) including collapsed sidebar (mark) and `480–833 px` tablet range (closing FA-15).
  - `ParentTopbar` physical `ml-auto`, `pl-1 pr-2.5`, `-right-0.5`, `mr-0.5`, `text-left`, `text-right` convert to `ms-auto`, `ps-1 pe-2.5`, `-end-0.5`, `me-0.5`, `text-start`, `text-end` (FA-19).
  - Reduced motion removes popover fade/drawer slide; forced colours give active nav item `Highlight` background + `HighlightText` + `2px solid Highlight` outline.

---

## 2. Sign-in & Access Frame

One shared frame on web (`(auth)/layout.tsx` rebuilt) and mobile (`AccessSurface` + `AccountEntry` / `PinGate`).

### 2.1 Adult Sign-in: Email-First, Password, One-Time Code, Organisation SSO & Passkeys

- **WAI-ARIA APG Patterns:**
  - Multi-step form with programmatic heading focus (`FocusHeading`, `<h1 tabIndex={-1}>`), native `<form>` semantics, `<label htmlFor>`, `aria-describedby` for hints/errors, `aria-invalid="true"` on invalid fields.
  - Status & error banners: `<div role="alert">` for blocking errors (invalid email, wrong credentials, rate-limited, offline); `<div role="status" aria-live="polite">` for non-blocking notices (code resent, session expired banner AU-21).
- **Keyboard Model:**
  - **Step 1 (Email / Identifier):**
    - Focus order: `Skip link → Language switch → Step heading (initial focus on step change) → Status/Error banner (if present) → Email input (autocomplete="username webauthn") → Continue primary button (ink) → Social/SSO provider group → Passkey button (if supported) → Secondary quiet text links (Create family account, Learner sign-in, Need help, Privacy)`.
    - `Enter` in the email field submits the identifier discovery request.
    - **Session ended (AU-21):** When redirected from an expired session (`/signin?adult=1&reason=expired&returnTo=<safe-path>`), the card renders a polite status notice (`"Your session ended. Sign in to return to where you were."`) above the email field, preserves `returnTo` through password/code/SSO/passkey/MFA/exchange, and returns the adult to that exact route after sign-in. Invalid or cross-origin `returnTo` values are rejected server-side and fall back to the role home.
  - **Step 2A (Password):**
    - Focus moves to `<h1>` (`"Enter your password"`). Includes a hidden/read-only `autocomplete="username"` input holding the discovered email so password managers save and autofill reliably (also applied to `WelcomeAcceptForm` AU-26).
    - Password field (`autocomplete="current-password"`) paired with a `44 × 44 px` Show/Hide toggle button (`aria-pressed={show}`, localized `aria-label` `"Show password"` / `"Hide password"`, never hard-coded English AU-25). Toggling Show/Hide keeps focus on the toggle button (or password input) without clearing the value.
    - Links below primary `Sign in` button: `"Email me a sign-in code"`, `"Forgot password"`, `"Use a different email"` (returns to Step 1 with focus on email input and previous email preserved).
  - **Step 2B (One-Time Code — `OtpInput`):**
    - Focus moves to `<h1>` (`"Check your email"`), then next Tab lands on a **single** `<input type="text" inputMode="numeric" autocomplete="one-time-code" maxLength={6}>` (never 6 split inputs that break paste, autofill, and screen-reader editing).
    - Normalizes Arabic-Indic (`٠-٩`) and Devanagari (`०-९`) digits to ASCII `0–9` on input/paste without jumping the caret unexpectedly.
    - `Enter` submits when 6 digits are entered; auto-submit is optional only if error state is cleared and focus moves to error banner on failure (never trapping the user in an infinite submit loop).
    - `"Resend code"` button: when on 30 s cooldown, stays in DOM with `aria-disabled="true"` (or `disabled`) and polite live region announces `"You can ask for a new code in 30 seconds"` once when cooldown starts and `"You can ask for a new code now"` when cooldown hits `0` (never announcing every second!).
  - **Step 2C (Organisation SSO):**
    - Email discovery returning `mode: "sso"` announces `"Redirecting to your organisation's sign-in…"` in `role="status"` before navigating to the IdP (web redirect; mobile `startSSOFlow` / system auth session).
    - If SSO fails or is cancelled, the user returns to Step 1 with focus on the `role="alert"` error banner and the email still populated. **A failed adult/district sign-in NEVER redirects to the learner picker (AU-2 / S7).**
  - **Step 2D (Passkeys):**
    - Conditional mediation (`autocomplete="username webauthn"`) runs silently on Step 1 when supported; cancelling or lacking conditional UI leaves the email input focused and completely unaffected.
    - Explicit `"Sign in with a passkey"` button triggers discoverable WebAuthn / native passkey prompt; cancelling returns focus to the passkey button without an error alert; failure announces a calm `role="alert"` fallback (`"Passkey unavailable. Use your email instead."`).
- **Touch Model:**
  - One full-width ink primary button (`min-height: 48px`), provider buttons grouped with `≥ 48px` height and `8–12px` spacing, secondary actions styled as quiet underlined text links with `min-height: 44px` hit targets (fixing mobile's 7 stacked outline buttons AU-17).
  - Mobile `KeyboardAwareScrollView` keeps the active input and primary CTA above the virtual keyboard.
- **Screen Reader Announcements:**
  - Step transition: heading read via programmatic focus (`"Enter your password, heading level 1"`).
  - Enumeration-safe code prompt announced via `aria-describedby` / live region.
  - Errors announced immediately via `role="alert"` (web) / `accessibilityRole="alert"` + `AccessibilityInfo.announceForAccessibility` on iOS (native).
  - Busy state: primary button exposes `aria-busy="true"` / `accessibilityState={{ busy: true, disabled: true }}` so double-taps are ignored and AT announces `"busy"`.
- **Responsive (390 / 834 / 1112 / 1440 / 200% / 320 px), RTL, Reduced Motion, Forced Colours:**
  - Single-column card at all widths (`482 px` max on desktop/tablet, full-width on `390 / 320 px` and `200%` zoom). Email address and 6-digit code render with `dir="ltr"` (`<bdi dir="ltr">` / `writingDirection: "ltr"`) in Arabic. Reduced motion disables button/spinner transitions. Forced colours preserve `1px solid CanvasText` card border, `2px solid FieldText` input borders, and `3px solid Highlight` focus ring.

### 2.2 Learner Picker & PIN Gate (Including Switch Scanning & Non-Readers)

- **WAI-ARIA APG Patterns:**
  - Learner profile picker: *Radio Group* (`role="radiogroup"`, `aria-labelledby={headingId}`) with `role="radio"` `<button type="button">` cards (`aria-checked={selected}`, roving `tabIndex` on keyboard; **AND** switch-scan mode option where every button is natively Tab/scan-focusable via plain `<button>` semantics).
  - PIN keypad: Group of plain `<button type="button">` controls (`0–9`, `Clear`, `Delete`, `Show/Hide PIN`, `Go` / `Sign in`) — **never** `role="application"`, **never** clickable `<div>`s, **never** disabling keys the learner still needs.
  - Guardian PIN reset handoff dialog: *Modal Dialog* (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`).
- **Stored Learner Identity (AU-10, AU-18):**
  - Each learner tile displays the learner's **stored picture/avatar** (never assigned by list index `PICTURE_CHOICES[i % length]`, which shifts when a sibling is added/filtered), paired with their first name (`≥ 18 px`).
- **Supporting a Learner Who Cannot Read Their Name:**
  - Every learner tile shows a large, high-contrast, distinct stored picture (`≥ 64 × 64 px` icon/illustration/photo with `≥ 3:1` graphic contrast) above the first name.
  - A prominent `64 × 64 px` `"Read aloud"` / `"Hear instructions"` button (`Volume2` icon + localized label) sits directly beneath the heading on both picker and PIN views; activating it speaks the prompt in the active locale (`window.speechSynthesis` / `expo-speech`).
  - Focusing or tapping a learner tile optionally speaks the learner's name when read-aloud is active, and its `aria-label` is `"<First name>, <picture name>"` (e.g. `"Sam, Turtle"`) so VoiceOver/TalkBack and non-reading learners who know their animal/picture get immediate confirmation.
- **Switch Scanning Model (Single-Switch & Two-Switch):**
  - Every interactive element is a native `<button>` (web) or `Pressable accessibilityRole="button"` (native) with `≥ 64 × 64 px` hit area and `≥ 8 px` spacing.
  - Predictable visual-order scan sequence:
    1. `"Read aloud"` button
    2. Learner tiles (left-to-right / start-to-end, row by row)
    3. On PIN screen: PIN digits in telephone order `1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → Clear → 0 → Delete → Sign in`
    4. Secondary footer actions (`"Change learner"`, `"Ask a grown-up for help"` — placed **last** so switch users never scan past adult controls to enter their PIN).
  - On native mobile, `PinPad` and the learner picker participate in `SwitchScanProvider` (row-column scanning option on the 3×4 PIN grid reduces a 12-step linear scan to at most 4+3 = 7 switch presses!).
  - No automatic timeout that wipes entered PIN digits while a switch user is scanning between digits.
- **Keyboard Model:**
  - Picker: `ArrowRight`/`ArrowDown` and `ArrowLeft`/`ArrowUp` (RTL-mirrored) + `Home`/`End` move between learner tiles; `Enter`/`Space` selects the learner and advances to the PIN step, moving focus to the PIN heading (`"Hi <Name>, enter your PIN"`).
  - PIN screen: Keyboard users may either Tab/Enter the 64 px keypad buttons OR type physical number keys `0–9`, `Backspace`, `Escape`/`Delete` (clear), `Enter` (submit) when focus is inside the PIN card.
  - **Guardian PIN Reset (AU-18):** Activating `"Ask a grown-up"` / `"Forgot PIN"` opens a calm confirmation modal (`"Hand the device to a grown-up"`), authenticates the guardian, completes the PIN reset, and **returns directly to that specific learner's PIN entry** on both web and mobile (fixing mobile `Login.tsx:240` sending the adult to `Settings → Security`).
- **Touch Model:**
  - All learner tiles and PIN keys `≥ 64 × 64 px` (`≥ 64 pt` native), text `≥ 18 px` (fixing `text-xs` 12 px Clear key AU-19 and `14–16 px` mobile PIN text AU-18).
  - Official `AivoLogo` in header carries translated `alt` / `accessibilityLabel` (fixing `PinGate.tsx:36` AU-18).
- **Screen Reader Announcements:**
  - PIN progress indicators (`role="status"` or `aria-live="polite"`): announces `"1 of 4 digits entered"` (never reading the digit itself unless the learner toggled `"Show PIN"`).
  - Three distinct, calm, non-shaming error states (`role="alert"`):
    - Wrong PIN: `"That PIN didn't match. Try again."` (no attempt counter, no countdown; after 5 tries quietly surfaces `"Ask a grown-up"` button).
    - Locked: `"This PIN is taking a short break. Ask a grown-up or try again later."`
    - Unavailable: `"We couldn't check your PIN right now. Try again in a moment."` (never tells the child their PIN was wrong when the service is down!).
- **Responsive, RTL, Reduced Motion, Forced Colours:**
  - `390 px` & `320 px` & `200% zoom`: Learner tiles render 2-up (`minmax(136px, 1fr)`) at 390 px and 1-up or compact 2-up at 320 px; 3×4 PIN keypad (`64 px` keys, `8 px` gaps) fits inside `320 px` with zero overflow.
  - RTL: Keypad digits `1 2 3 / 4 5 6 / 7 8 9 / Clear 0 Delete` stay in universal numeric order (`dir="ltr"` on the keypad grid) while header, greeting, and buttons mirror logically.
  - Reduced motion: no key bounce or shake animation on wrong PIN.
  - Forced colours: Selected learner tile uses `3px solid Highlight` + `Highlight` badge; PIN dots use filled `CanvasText` vs `2px solid CanvasText` hollow circles so filled vs empty is 100% clear without fill colour.

### 2.3 Consent & Legal Signature

- **WAI-ARIA APG Patterns:**
  - Consent checkboxes: Native `<input type="checkbox">` (web) / `Pressable accessibilityRole="checkbox" accessibilityState={{ checked }}` (native), border `--access-control` (`#817D94`, contrast `≥ 3:1` on white, closing AU-8), full label row tappable (`min-height: 44px`).
  - External policy links (`Terms`, `Privacy`): announce `"opens in a new tab"` via visible icon + `sr-only` text (`target="_blank" rel="noopener noreferrer"`, closing AU-8), OR open an in-app accessible modal sheet.
  - IEP Consent Decision Group (`Approve / Grant`, `Ask the team`, `Decline`): equal-weight button group inside `<fieldset>` / `role="group" aria-labelledby={consentHeadingId}` (IA-5 / S6).
  - Legal Signature (`FamilySignature` / `ParentIepFamilyActions`): Required attestation checkboxes + typed full name `<input>` bound to server `contentHash`; never optimistic (waits for server confirmation before showing receipt).
- **Keyboard, Touch & Screen Reader:**
  - Full list of proposed changes renders above the legal consent text (with `"Show all <N> changes"` expanded or expandable inline, never silently truncated at `slice(0, 6)`). Any AI-originated change (`origin: "iep_agent" | "brain_engine"`) displays a visible text badge `"AI proposal"` (announced by AT before the change title, never relying on a `✦` glyph).
  - Prior value → new value renders with strikethrough + literal arrow + full `aria-label` (`"<Field>: from <old> to <new>"`).
  - Refusal/stale-version errors (`CONSENT_BINDING_STALE`, `CONSENT_REFERENCE_INVALID`, `CONSENT_DECISION_DENIED`) render as plain-language `role="alert"` panels with a `≥ 44 px` `"Refresh record"` action and put any technical reference code inside a collapsed `"Technical details for support"` disclosure (IA-25).
  - At `390 px`, `320 px`, and `200%` zoom, the three decision buttons (`Approve`, `Ask team`, `Decline`) stack full-width with identical height (`≥ 48 px`), identical border weight, and identical contrast (never making Decline smaller or lower-emphasis).

---

## 3. Long Forms (IEP Authoring, Assessment Runner, Consent & Settings)

Implemented in Phase B as reusable headless interaction hooks in new files (e.g. `useFormAutosave`, `useUnsavedChangesGuard`, `useVersionConflict`, `useFormErrorSummary`) shared by IEP authoring, the assessment runner, consent, and settings.

### 3.1 Multi-Section Navigation & Stepper

- **WAI-ARIA APG Pattern:** *Landmark Navigation* (`<nav aria-label="Form sections">`) with an ordered list `<ol>` where the active step carries `aria-current="step"` (fixing `IepCreateWizard.tsx:114` IA-8) and completed steps announce `"completed"` via `sr-only` text + checkmark icon (never colour alone).
- **Keyboard & Focus:** Activating a step button or `Next` / `Previous` validates the current section (if advancing), moves focus to the new section's `<h2 tabIndex={-1}>` heading, and scrolls it into view respecting `scroll-margin-block-start`. On `390 px` / `320 px` / `200% zoom`, the horizontal stepper collapses cleanly to a compact `"Step 3 of 8 · Goals"` disclosure button (`aria-expanded`) that opens the full step list on demand without overflowing horizontally.

### 3.2 Autosave

- **State Machine:** `idle` → `dirty` → `saving` → `saved { at }` | `error { code, retryable }` | `offline_cached { at }` | `conflict { serverVersion, updatedBy, updatedAt }`.
- **Behaviour:**
  - Per-section / per-row debounced save (`1,500 ms` after last keystroke or immediate on section blur/switch), with a stable `clientRequestId` per edit batch so retries are idempotent and never duplicate rows.
  - On partial save where a surface cannot persist every field (such as mobile `IepCreate` S9 / IA-9), **every entry the server did not persist stays stored locally on the device**, scoped to `[userId, tenantId, role]`, and the status banner explicitly lists which entries remain local and still need entering on the web.
- **Screen Reader Announcements:**
  - Single persistent status line (`<output role="status" aria-live="polite" aria-atomic="true">`) positioned beside the form header:
    - Announces `"All changes saved at <localized time>"` once save settles (never announcing on every keystroke).
    - On network failure: renders `role="alert"` `"Could not save changes. Your edits are kept on this device."` with a `≥ 44 px` `"Retry save"` button.

### 3.3 Unsaved Changes on Leaving

- **WAI-ARIA APG Pattern:** *Alert Dialog* (`role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`) via `@aivo/overlay-kit` `useFocusTrap`.
- **Behaviour:**
  - Browser reload/tab close: attaches native `beforeunload` listener strictly when `dirtyCount > 0 || status === "saving" || status === "error"` (closing IA-8 gap: zero `beforeunload` listeners today).
  - In-app navigation (shell links, Back button, tab switch when unsaved, mobile hardware back via `useUnsavedChanges`): intercepts navigation and opens the confirmation Alert Dialog with three explicit `≥ 44 px` choices when save is possible (`"Save and leave"`, `"Leave without saving"`, `"Stay on this page"`), or two when save cannot succeed (`"Stay on this page"`, `"Leave and keep local draft"`).
  - **Focus:** Initial focus lands on `"Stay on this page"` (safe default). `Escape` closes the dialog and **returns focus to the exact link/control that triggered navigation**.

### 3.4 Concurrent Edit Conflict State (IA-13)

- **Trigger:** Server rejects a section/row PATCH with HTTP `409` (`stale_version` / `contentHash` mismatch) because another team member saved newer changes since the current adult loaded the form.
- **WAI-ARIA APG Pattern:** *Alert Region* (`role="alert"` / `aria-labelledby`) paired with a structured comparison table/cards — **never** silently overwriting either adult's work.
- **Structure & Keyboard Model:**
  - Conflict banner mounts directly above the affected section (and links from the top error summary if multiple sections conflicted), moving focus to the conflict heading (`tabIndex={-1}`):
    - Plain message: `"<Editor name> updated this section at <localized time + zone>. Your changes were not saved so nothing is lost."`
    - Two clearly labelled comparison panes (`"Saved version by <Name>"` and `"Your unsaved edits"`), side-by-side at `≥ 834 px` and stacked vertically at `390 / 320 px` and `200% zoom`.
    - Two explicit `≥ 44 px` actions (no one-tap silent clobber):
      1. `"Keep my edits and save as latest"` (re-sends with the new `expectedVersion` after explicit confirmation);
      2. `"Load <Name>'s version"` (replaces local section with server state, offering a `"Copy my edits first"` button so nothing is lost).
  - After resolution, focus returns to the section heading and polite live region announces `"Conflict resolved. Showing latest saved version."`

### 3.5 Error Summary Linking to Fields

- **WAI-ARIA APG Pattern:** *Alert Summary* (GOV.UK / WAI-ARIA Form Validation pattern).
- **Keyboard & Focus Model:**
  - On submit (or step advance) with validation errors:
    1. A bordered error summary card (`<div role="alert" aria-labelledby="error-summary-title" tabIndex={-1}>`) mounts at the top of the form/section and receives programmatic focus immediately.
    2. Heading states exact count: `"Fix <N> items before continuing"`.
    3. Ordered list `<ul>` contains one `<a href="#<fieldId>">` per invalid field in DOM order, using the exact field label + concise fix instruction.
    4. Activating a link scrolls the field into view (`scroll-margin-block-start` clearing sticky headers), focuses the exact `<input>`/`<select>`/`<textarea>` (or first radio in a group), and the field carries `aria-invalid="true"` + `aria-describedby="<fieldId>-error"`.
  - Fixing a field clears its inline error on blur/change without jumping focus; re-submitting re-evaluates and removes the summary once 0 errors remain.

---

## 4. Record & Workspace Parts

### 4.1 Learner Record & Staff IEP Workspace Tabs in the URL (IA-22, BRIEF §§3.6–3.7)

- **Destinations & URL Slugs:**
  - **Shared Learner Record** (`/learners/[learnerId]?tab=<slug>` or role-scoped route): `overview`, `progress`, `plan`, `assessments`, `sessions`, `team` (tabs the viewer lacks permission for are omitted server-side).
  - **Staff IEP Case Workspace** (`/staff/iep/[learnerId]?tab=<slug>`): `overview`, `goals`, `supports`, `services`, `team`, `notices`, `versions`.
- **WAI-ARIA APG Pattern:** *Tabs with Manual or Automatic Activation* — **use Automatic activation for client-cached tabs and Manual activation (`Enter`/`Space`) for tabs that trigger a heavy network fetch or URL navigation**, OR standard *Navigation Tabs* (`<nav aria-label="...">` with `<a href="?tab=..." aria-current="page">`) where each tab is a real link!
  - **Recommended standard across both Learner Record and Staff IEP:** When panels swap client-side within one page component, use WAI-ARIA *Tabs* (`role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls={panelId}`, `role="tabpanel"`, `aria-labelledby={tabId}`, `tabIndex={0}` on panel only if panel starts with non-focusable content) synchronized with `searchParams` (`?tab=<slug>`) via `router.replace`/`pushState` so browser Back/Forward, page reload, and shared links always land on the exact tab (closing IA-22).
- **Keyboard Model:**
  - Single Tab stop into the `role="tablist"` (lands on active `role="tab"`).
  - `ArrowRight` / `ArrowLeft` (visual direction: reversed in RTL) move focus between tabs; `Home` / `End` jump to first / last tab.
  - `Enter` / `Space` activates the focused tab (updating `?tab=<slug>` in the URL and mounting its `role="tabpanel"`).
  - Next `Tab` moves from the active tab directly into the first focusable control inside the active `role="tabpanel"` (never stepping through inactive tabs).
- **Touch & Responsive (390 / 834 / 1112 / 1440 / 200% / 320 px):**
  - Every tab button has `min-height: 44px`, `padding-inline: 12px`, `white-space: nowrap`.
  - On `390 px` / `320 px` / `200% zoom`: tablist scrolls horizontally inside its own container (`overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x proximity`) with fade/chevron affordance (never causing document-root horizontal scroll) and automatically scrolls the active tab into view (`scrollIntoView({ inline: "nearest", block: "nearest" })`).
- **Screen Reader, RTL, Reduced Motion, Forced Colours:**
  - Announces `"<Tab name>, tab, selected, <k> of <N>"`; on activation, panel updates and polite live region announces `"Showing <Tab name>"` when content loads asynchronously.
  - Active tab uses `2px solid` bottom indicator (`Highlight` in forced colours) + bold text + `aria-selected="true"`.

### 4.2 Queue Tables, Roster Tables & Gradebook at 390 px (ED-12, ED-20)

- **WAI-ARIA APG Patterns:** Same as D14 §§9–10: semantic `<table>` (`<caption>`, `<thead>`, `<th scope="col" aria-sort="ascending" | "descending" | "none">`, `<th scope="row">`), `CountTiles` filter bar (`role="group"` of `<button aria-pressed>`), search `<input type="search">`, and `Menu Button` for row overflow actions.
- **Closing ED-12 & ED-20:**
  - Teacher roster (`/teacher/students`), gradebook (`/teacher/gradebook`), therapist caseload (`/therapist/caseload`), review queue (`/teacher/review-queue`), and facilitator roster (`/facilitator`) MUST be real `<table>` elements on `≥ 834 px` (replacing `div` grids and flat lists), with search, filter, and sort.
  - **At `390 px`, `320 px`, and `200% zoom` (zero sideways scroll of primary columns):**
    - Roster, caseload, and queue tables transform via CSS/responsive table layout into **stacked accessible rows** (each row card displays `<Column label>: <Value>` in the exact same column order as desktop, keeping `role="row"`/`role="cell"` or `<dl>` semantics intact so screen readers associate every value with its column header).
    - **Gradebook (multi-subject matrix):** Primary columns (Learner name + Overall/Status) stay visible without horizontal scroll; per-subject score cells either wrap cleanly into labelled subject chips inside each learner's stacked card at `390 px` OR provide a subject filter selector (`"Show subject: All / Math / Reading…"`) so a teacher on a phone never has to scroll horizontally across 10 columns. Full subject names are always printed (no hover-only `title` tooltip truncation, ED-12), and trend indicators carry text + directional icon (e.g. `"Improving"`, never an arrow glyph with an English hover `title`).
    - **Status and "as of" timestamp NEVER hide on phones** (closing ED-20: remove every `hidden sm:inline-block` / `hidden sm:block` on status pills and data timestamps; allow natural flex wrapping instead).
- **Keyboard, Touch, Screen Reader, RTL, Reduced Motion, Forced Colours:**
  - Identical to D14 §9: `44 × 44 px` sort buttons, filter tiles, search input, row links, and overflow buttons; polite live region announces `"Sorted by <Column>, ascending"` and `"Showing <N> of <M> learners"`; logical alignment in RTL; `1px solid CanvasText` row borders in forced colours.

### 4.3 Data Entry by Support Level — Fast & With Undo (ED-15, IA-11, BRIEF §3.10)

Used by therapists (`Goals and data`), teachers (goal evidence logging), and parents/caregivers recording supported practice.

- **WAI-ARIA APG Patterns:**
  - Support-level selector: *Radio Group* (`role="radiogroup"`, `aria-labelledby`) with **NO pre-selected default** (closing IA-11 so prompted work is never accidentally logged as independent).
  - Support-level options carry distinct **icon/pattern + text + colour** (never colour alone; note: exact vocabulary follows DECISIONS D15 "Keep as is" until clinical review changes it, displaying the form's server-defined labels truthfully — e.g. `Did it alone`, `With a prompt`, `Shown how`, `Not yet observed`).
  - Provenance fields: Observer (defaults to signed-in adult, editable/named) and Date/Time (defaults to today in user's locale/time zone, editable) are visible and required before saving a trial.
  - Paired history visualization: Uses D14 §8 `ChartFrame` pattern (support-level bar with pattern+fill + mandatory `"View as table"` toggle showing date, observer, setting, support level, source, status).
- **Keyboard Model (Rapid Session Entry):**
  - Focus order per goal card: Goal heading → Support-level radio group (`ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown` move and select; optional shortcut keys `1`, `2`, `3`, `4` when focus is inside the support-level group) → Optional quick note `<input>` → `"Record trial"` ink button (`Enter` submits).
  - After `"Record trial"` commits:
    - Focus stays on the goal's `"Record trial"` button (or returns to the support-level group with selection reset to none so the therapist can log the next trial in 2 keystrokes without re-Tabbing the whole page!).
    - A persistent inline/toast Undo bar appears (`"Recorded '<Level>' for <Goal>. Undo"`), reachable with one `Shift+Tab` / `Tab` or `Ctrl+Z` / `⌘+Z` (when not typing inside a text input).
- **Touch Model:**
  - Each support-level tile is `≥ 48 × 48 px` (`min-height: 48px`, full-width or 2×2 grid on `390 px`, 1-column on `320 px` / `200% zoom`), with `≥ 8 px` gap so fast single-handed taps never hit the wrong level.
  - `"Undo"` button is `≥ 44 × 44 px` and stays visible until the next trial or explicit dismiss (minimum 10 s window when toast-backed; server undo deadline honoured without countdown pressure).
- **Screen Reader Announcements:**
  - Selecting a level: `"<Support level>, radio button, checked, <k> of <N>"`.
  - Recording a trial: polite live region (`role="status"`) announces `"Recorded <Support level> for <Goal title> by <Observer>. Undo available."`
  - Undoing: announces `"Undid <Support level> entry for <Goal title>."`
  - Failure: `role="alert"` `"Could not save trial. Your selection is kept."` with `Retry` button (`≥ 44 px`).
- **RTL, Reduced Motion, Forced Colours:**
  - Logical grid flow; reduced motion disables bar fill animation and toast slide; forced colours give selected support tile `3px solid Highlight` + `Highlight` checkmark icon + distinct SVG hatch pattern on stacked bars.

### 4.4 Proposal Decisions With Equal Choices & Confirm Step (IA-2, IA-5, ED-11, BRIEF §§3.2 & 3.10)

Used for AI recommendations, therapist proposals, teacher review-queue decisions, and any change to an accommodation or goal in force.

- **WAI-ARIA APG Patterns:**
  - Proposal card: `<article aria-labelledby={proposalTitleId}>` with explicit text origin badge (`"AI proposal"` or `"Proposal from <Name>, <Role>"` — distinct style never shared with plan status IA-12), named deciding adult (`"Decided by: <Parent / Case manager>"`), full un-truncated change list (diff `from → to`, `"Show all <N> changes"` never hiding items past 6), rationale & evidence link, and `"Nothing changes until you decide"` rule.
  - Decision group: `role="group" aria-label="Proposal decision"` with **three equal-weight buttons** (`Approve` / `Grant`, `Ask team`, `Decline`) — identical height (`≥ 48 px`), identical border/surface weight, and non-coercive wording (IA-5).
  - Confirmation step: *Modal Alert Dialog* (`role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, `@aivo/overlay-kit` `useFocusTrap`).
- **Keyboard & Focus Model:**
  - Activating `Approve`, `Decline`, or an accommodation change in the plan in force (`S5` / `IA-2`) opens the Confirmation Dialog instead of mutating immediately (zero one-tap changes to a plan in force!).
  - Dialog states plainly:
    1. Learner name and exact item changing (e.g. `"Turn off 'Extended time' for Maya"`),
    2. What takes effect (and honest caveat: e.g. `"Approving records your decision; the plan updates when applied"`),
    3. Required reason field (`<textarea>` with `<label>` and `aria-describedby`) when changing an accommodation in force (S5),
    4. Who and when will be recorded in the plan history.
  - Initial focus enters the dialog heading (or reason `<textarea>` when required); `Tab`/`Shift+Tab` trap inside the dialog (`Reason` → `Cancel` → `Confirm <action>`); `Escape` or `Cancel` closes the dialog with **zero mutation** and returns focus to the button that opened it.
  - On confirm: button enters `aria-busy="true"` (single-flight lock preventing double submits, matching `ParentIepReviewCanonical.tsx:401`); no optimistic flip before server confirmation; on success dialog closes, focus moves to the updated proposal status badge/heading, and `role="status"` announces `"Decision recorded: <Outcome>"`. On failure, error renders inside the dialog (`role="alert"`) preserving the entered reason.
- **Touch, Responsive, RTL, Reduced Motion, Forced Colours:**
  - On `390 px`, `320 px`, `200% zoom`: equal-weight decision buttons stack 1-column full-width (`min-height: 48px`); confirm dialog renders as a scrollable centered modal or bottom sheet (`max-height: 85dvh`) so virtual keyboard never obscures the Reason field or Confirm button.
  - Forced colours: AI origin badge uses `1px dashed CanvasText` (visually distinct from solid-bordered status pills) + explicit `"AI proposal"` text.

---

## 5. Shared Parts

### 5.1 Dialogs & Toasts

- **Modal Dialogs (`Modal`, confirmation dialogs, drawers, sheets):**
  - **APG Pattern:** *Dialog (Modal)* (`role="dialog"` or `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, optional `aria-describedby`), backed by `@aivo/overlay-kit` `useFocusTrap`.
  - **Invariants:** Background subtrees receive `inert`; body scroll is reference-counted locked; `Escape` closes (except while an irreversible request is actively in flight, where Escape is ignored and busy state is announced); Close `×` button is `≥ 44 × 44 px` with localized `aria-label="Close"`; on close, focus **always returns** to the exact element that opened the dialog (or a named fallback if that element was removed by the action).
  - **Responsive:** Max width `540 px` on desktop/tablet; `calc(100vw - 24px)` or full-width bottom sheet (`max-height: 85dvh`, safe-area inset bottom padding) on `390 / 320 px` and `200% zoom`.
- **Toasts (`Toast` / native inline notices):**
  - **APG Pattern:** *Status* (`role="status"`, `aria-live="polite"`) for confirmations; *Alert* (`role="alert"`, `aria-live="assertive"`) for errors.
  - **Invariants:**
    - Never steal keyboard focus from the user's current control.
    - Informational toasts stay visible `≥ 6,000 ms`, pause auto-dismiss on `:hover` or `:focus-within`, and include a `≥ 44 × 44 px` Close button.
    - **Actionable toasts (`Undo`, `Retry`) NEVER auto-dismiss while the action is needed** (minimum 10 s or persistent until dismissed / superseded, WCAG 2.2.1), and render inside a labelled landmark region (`<section aria-label="Notifications">`) so keyboard users can jump to Undo easily.
    - Respect `prefers-reduced-motion: reduce` (no slide/bounce) and `forced-colors: active` (`2px solid CanvasText` border, opaque `Canvas` fill).

### 5.2 Date & Time Inputs in User's Locale & Time Zone (ED-10)

- **Display Formatting (Web & Mobile):**
  - Replace hardcoded `locale = "en"`, `timeZone: "UTC"` defaults in `apps/web/src/lib/time.ts` and hand-built English `am/pm` + `toDateString()` in `apps/mobile/src/screens/TherapistSessions.tsx:23-29` and device-locale `TeacherCalendar.tsx:17` with one locale+timezone-aware formatter backed by `Intl.DateTimeFormat(activeAppLocale, { timeZone: userTimeZone, ... })`.
  - Every scheduled session, meeting, and deadline displays the short time zone name (`timeZoneName: "short"`, e.g. `"3:00 PM EDT"` / `"١٥:٠٠ بتوقيت شرق أمريكا"`), so an educator outside UTC never mistakes 8 PM UTC for a 3 PM New York session.
  - Never fabricate an end time when `endsAt` is null (preserve GL-F05).
- **Date & Time Input Pattern:**
  - **WAI-ARIA APG Pattern:** Native `<input type="date">` / `<input type="time">` (or accessible 3-field `Day / Month / Year` numeric inputs for historical dates like DOB/IEP review dates) paired with visible `<label>`, localized format hint via `aria-describedby` (e.g. `"Example: May 20, 2026"` — never stale `"2025-2026"` / `"May 2027"` IA-8), and validation errors linked from the Error Summary (§3.5).
  - On mobile: native date/time picker modal OR labelled text input with explicit localized format hint, `minHeight: 44`, and clear keyboard type (`numbers-and-punctuation` / `numeric`).
  - **Keyboard & Screen Reader:** Full arrow/typing navigation without trapping Tab inside a custom calendar grid; if a calendar popover is offered, it follows the WAI-ARIA APG *Date Picker Dialog* (`role="grid"`, arrow navigation by day, `PageUp`/`PageDown` by month, `Escape` returns focus to calendar button) while keeping direct text typing always available.
  - **RTL:** Numeric timestamps and date inputs preserve readable digit order (`<bdi dir="ltr">` where appropriate for ISO/numeric formats) and labels align `start`.

### 5.3 Adult Accessibility Settings Panel (FA-10)

- **Scope:** Shared settings panel mounted at `/parent/settings?tab=accessibility`, `/caregiver/settings?tab=accessibility`, `/teacher/settings?tab=accessibility`, `/therapist/settings?tab=accessibility`, and mobile `Settings` (`Accessibility` section).
- **Controls:** Text size (`Standard 16 px` / `Large 18 px`), Motion (`Follow system` / `Reduce motion`), Contrast (`Standard` / `High contrast`), Read-aloud (`Off` / `Offer read-aloud button`).
- **Behaviour:** Every control is a native `<button>`/`<input type="radio">` or `Switch` with `≥ 44 × 44 px` hit area; changing a setting applies immediately to `<html>` / native theme context, persists to account preferences, and announces `"Saved: <Setting name> set to <Value>"` in a polite `role="status"` live region. Failed persistence reverts or shows an honest `role="alert"` retry banner without claiming the setting saved.

---

## 6. Test Plan (Phase A Item 3)

Every spec below is hermetic (mocked/fixture BFF responses, no staging calls per SHARED-BRIEF rule 3) and must be confirmed to **fail on the base** before Phase B lands, for the exact reason stated.

### 6.1 Web Playwright Behavioural Specs (`e2e/tests/ui/adult-input-*.ui.spec.ts`)

All specs use the `.ui.spec.ts` suffix so they run under the `ui` project of **`e2e/playwright.config.ts`** (`pnpm --filter @aivo/e2e exec playwright test --config=e2e/playwright.config.ts --project=ui e2e/tests/ui/adult-input-*.ui.spec.ts`). Every spec runs across viewports **`390×844`**, **`834×1194`**, **`1440×900`**, plus **`200% zoom` (`720×450`) / `320×568`**, **`dir="rtl"` (`ar`)**, **`reducedMotion: "reduce"`**, **`forcedColors: "active"`**, and **`@axe-core/playwright`** with zero new exclusions.

| Spec File | Config & Project | What It Proves | How It Fails on Base (`1a2342fe`) |
| --- | --- | --- | --- |
| `e2e/tests/ui/adult-input-access.ui.spec.ts` | `e2e/playwright.config.ts` (`--project=ui`) | Email-first sign-in keyboard walk, focus moving to new step `<h1>`, single `one-time-code` input normalizing Arabic/Devanagari digits, passkey cancel fallback, `reason=expired` + `returnTo` restoration (AU-21), learner picker `radiogroup` + switch-scan linear order + 64 px keys + `≥ 18 px` Clear key + single `#1649AD` focus ring (AU-19), guardian PIN reset returning to that learner, consent checkbox `≥ 3:1` border & new-tab notice (AU-8), skip link on `(auth)` frame (AU-15), axe 0 violations in `en` & `ar`. | Fails on base: `(auth)` layout has no skip link (AU-15), Clear key is `12 px` (`text-xs`, AU-19), `LearnerProfileForm` applies violet `ring-primary` double ring (AU-19), `session.ts` drops `returnTo` & no session-expired banner exists (AU-21), consent links lack new-tab announcement & checkbox border is `#E4E0EC` 1.3:1 (AU-8). |
| `e2e/tests/ui/adult-input-family-shell.ui.spec.ts` | `e2e/playwright.config.ts` (`--project=ui`) | `ParentShell` & unified family shell (parent + caregiver): skip link → topbar → nav → single `<main>`, `≥ 44 px` topbar buttons & menu items (FA-17), `#1649AD` focus ring with zero violet/ink focus overrides (FA-8), logo visible at `390`, `600`, `834`, `1440 px` (FA-15), learner switcher popover opens/closes/returns focus & announces switch, `More` drawer traps focus & restores focus on Escape, `?tab=accessibility` lands on real Accessibility settings panel (FA-10), `≤ 4` phone tabs, logical RTL layout in `ar` (FA-19), axe 0 violations. | Fails on base: `ParentTopbar` icon buttons are `40 px` (`size-10`), `DesktopSidebar` collapse is `36 px` (`size-9`, FA-17), `ring-primary` / `--action-bg` focus overrides `#1649AD` (FA-8), `?tab=accessibility` falls back to Account tab (FA-10), caregiver topbar hides logo at `480–833 px` (FA-15). |
| `e2e/tests/ui/adult-input-educator-tables.ui.spec.ts` | `e2e/playwright.config.ts` (`--project=ui`) | `RoleAppShell` for teacher & therapist: skip link, `≥ 44 px` controls (ED-14), `#1649AD` focus ring (ED-9), semantic `<table>` with `aria-sort` & search/filter on teacher roster, gradebook, and therapist caseload (ED-12), stacked card transformation at `390 px` & `320 px` with zero horizontal overflow, status chips & "as of" timestamps remaining visible at `390 px` (ED-20), locale + timezone formatted session times with named zone (ED-10), learner record URL-synced tabs (`?tab=`) with `ArrowLeft`/`ArrowRight` & Back/Forward persistence, axe 0 violations in `en` & `ar`. | Fails on base: roster and gradebook are `div` grids rather than `<table>` (ED-12), session status chip & report "as of" use `hidden sm:inline-block`/`hidden sm:block` so they vanish at `390 px` (ED-20), `TEACHER_COMPACT_BUTTON` / `STAFF_QUIET_BUTTON` are `36 px` (ED-14), focus uses ink/violet (ED-9), session times format in UTC/English (ED-10). |
| `e2e/tests/ui/adult-input-iep-forms.ui.spec.ts` | `e2e/playwright.config.ts` (`--project=ui`) | IEP authoring & case workspace: single `<main>` landmark (IA-22), URL-synced WAI-ARIA `tablist` tabs (`?tab=`), form stepper with `aria-current="step"` (IA-8), debounced autosave with polite status announcement, unsaved-changes `beforeunload` + modal AlertDialog returning focus on Stay, 409 concurrent edit conflict state showing both versions without silent overwrite (IA-13), error summary focusing and linking to invalid fields, equal-weight `Approve`/`Ask team`/`Decline` proposal buttons with full un-truncated change list & `"AI proposal"` marker + confirm modal with reason for accommodation changes (IA-2, IA-5), rapid support-level data entry with no pre-selected default + Undo (IA-11, ED-15), axe 0 violations in `en` & `ar`. | Fails on base: 8 IEP components render nested `<main>` (IA-22), `IepCaseWorkspace` tabs are local state & `LivingIEP` tablist lacks `aria-controls`/arrow keys (IA-22), no `beforeunload`/unsaved-changes dialog exists (IA-8), section PATCH sends no version & has no 409 conflict UI (IA-13), `IepCreateWizard` error is unlinked `<p>` without `role="alert"` (IA-8), `GoalProgressDetail` defaults channel to `independent` (IA-11). |
| `e2e/tests/ui/adult-input-assessment.ui.spec.ts` | `e2e/playwright.config.ts` (`--project=ui`) | Adult invited-assessor runner (`/assessment/[learnerId]`): renders inside access/workspace frame with official logo & language switch (IA-19), `#1649AD` focus ring (IA-17, IA-18), autosave per section, `"Not yet observed"` option, support-level radio group with no default, error summary on incomplete attest, keyboard walk & touch targets `≥ 44 px`, RTL `ar` & `390 px`, axe 0 violations. | Fails on base: `/assessment/[learnerId]` has no shell or language switch (IA-19), `FlowSurface.module.css` sets violet focus ring (`--action-bg`, IA-17), primary actions render violet outside `.theme-workspace` (MT-10). |

### 6.2 Mobile Unit & Component Tests (`apps/mobile`)

Run under **`npm test`** (`node --experimental-strip-types --test "src/__tests__/**/*.test.ts"`) and **`npm run test:components`** (`jest --config jest.config.cjs`), plus **`npm run audit:design`**, **`npm run audit:copy`**, **`npm run lint`**, and **`npm run typecheck`**.

| Test File | Runner | Phase | What It Proves | How It Fails on Base (`1a2342fe`) |
| --- | --- | --- | --- | --- |
| `apps/mobile/src/__tests__/inter-font-cx2-1.test.ts` | `npm test` | CX2-1 (now) | `Inter_400Regular.ttf` & `Inter_700Bold.ttf` + `Inter-OFL.txt` exist as valid TrueType fonts in `assets/fonts/`, are embedded in `app.json` (`expo-font`), registered in `App.tsx` bootstrap before `onOpened`, splash canvas aligned to `#F9F8FE` in `app.json` & `verify-launch-prebuild.py`, and every family in `NATIVE_TOKENS.font`/`fontWarm` is audited by `audit-design-tokens.mjs`. | Fails on base: Inter TTFs absent, not in `app.json` or `App.tsx`, splash still `#FBFAFE`, `audit-design-tokens.mjs` does not check `NATIVE_TOKENS` font registration. |
| `apps/mobile/src/__tests__/components/d15-phase0-s9.test.tsx` | `npm run test:components` | Phase 0 (now) | S9 (IA-9 & IA-10): partial canonical save in `IepCreate` retains every unsaved entry (`services`, `team`, `eligibility`, `dates`, `modifications`, `goal_measures`) in `secureKeyValueStore` (`aivo.iep.createDraft`), names each unsaved category still needing web entry, and offers an Open-on-web action; `CanonicalIepRoute` on `IEP_CANONICAL_NOT_ENABLED` renders plain web-opening message (no "Canonical IEP records" jargon) and a working web-link button for both family (`/parent/learners/:id/iep`) and staff (`/learners/:id/iep`), verified across all 10 locale JSON files. | Fails on base: `IepCreate.tsx:155` calls `clearLocalDraft()` erasing unsaved entries; `CanonicalIepRoute.tsx:212` renders jargon `"Canonical IEP records are not enabled for this organization."` with no web link. |
| `apps/mobile/src/__tests__/components/d15-phase0-mobile-parity.test.tsx` | `npm run test:components` | Phase 0 (now) | Mobile counterparts of S1, S3, S6: `WorkspaceHandoff` (S1) renders for all unsupported roles (`counselor`, `paraprofessional`, `case_manager`, `intervener`, `school_nurse`, admin roles) regardless of `accountEntryEnabled()`, names the role, never links back to a refused area, offers Sign out and a help contact; `ParentIepReviewCanonical` (S6) marks AI-originated `boundChange` (`iep_agent`/`brain_engine`) with a visible `"AI proposal"` label alongside all patches and equal Grant/Decline buttons; `CaregiverExtras`, `TeacherQuizzes`, `TeacherAssignments` (S3) never turn failed/missing counts into `0`. | Fails on base: `App.tsx:1125` only gates `WorkspaceHandoff` behind `accountEntryEnabled()` and `WorkspaceHandoff` has no help contact; `ParentIepReviewCanonical` never renders `boundChange.origin`; `TeacherQuizzes:204` / `TeacherAssignments:400` / `CaregiverExtras:61-62` fall back to `?? 0`. |
| `apps/mobile/src/__tests__/components/d15-access-parity.test.tsx` | `npm run test:components` | Phase B | `AccountEntry` uses ink primary (`ACCESS.adultAction`), quiet secondary links (not 7 outline buttons, AU-17), `PinGate` logo has translated `accessibilityLabel`, learner text `≥ 18 pt`, keys `≥ 64 pt`, stored learner picture (not index), and forgot-PIN returns to that learner (AU-18). | Fails on base: `MobileButton` on `AccessSurface` uses `ACCESS.accent` (violet), 7 stacked outline buttons, `PinGate:36` logo lacks `accessibilityLabel`, `PinGate:75-76` is `14–16 pt`, `Login:240` routes forgot-PIN to Settings. |
| `apps/mobile/src/__tests__/components/d15-adult-surfaces-parity.test.tsx` | `npm run test:components` | Phase B | Adult screens use `WORKSPACE.actionBg` ink primaries (MT-10), `C.bg` `#F9F8FE` page background (FA-21), `Respondent.tsx` renders official logo PNG instead of typed `"AIVO Learning"` (MT-12), `Assessment.tsx` loads role-specific instrument for invited teacher/therapist/caregiver (IA-23), `TherapistSessions` & `TeacherCalendar` format times in app locale + named timezone (ED-10), adult targets `≥ 44 pt` (FA-17). | Fails on base: `App.tsx:603,620` uses `C.slateSurface`, `Respondent:241` types `"AIVO Learning"`, `Assessment:13-16` uses parent `AssessmentForm`, `TherapistSessions:23-29` hand-builds English `am/pm`. |

### 6.3 Maestro Flows Affected by D15 (Updated in Same Phase B Commit with Stable `testID`s)

Maestro flows cannot run against staging from this lane (SHARED-BRIEF rule 3); every flow change is paired with component/unit tests and validated structurally via `npm run audit:e2e` and `node apps/mobile/scripts/e2e-plan.mjs`.

| Area | Maestro Flows in `apps/mobile/.maestro/flows/` | Screens Touched & Required Phase B Updates |
| --- | --- | --- |
| **Sign-in & Access** | `clerk-adult-signin.yaml`, `clerk-email-wrong-code.yaml`, `clerk-identity-review.yaml`, `clerk-learner-toggle.yaml`, `clerk-navigation-back.yaml`, `clerk-password-escape.yaml`, `clerk-start-methods.yaml`, `login-parent.yaml`, `login-caregiver.yaml`, `login-teacher.yaml`, `login-therapist.yaml`, `login-learner.yaml`, `language-pin-gate.yaml`, `language-preauth-persist.yaml`, `language-offline-preauth.yaml`, `language-signin-reconciliation.yaml`, `deeplink-multichild-pin-handoff.yaml` | Preserve stable `testID`s (`auth-signed-out-root`, `auth-entry-email-input`, `auth-entry-continue`, `auth-entry-password-input`, `auth-entry-password-submit`, `auth-learner-mode`, `auth-create-family`, `pin-gate-root`, `auth-pin-screen`, `auth-pin-exit`, `auth-pin-error`) while updating any assertions on secondary outline buttons → quiet links (AU-17) and learner picker picture tiles + forgot-PIN return path (AU-18). |
| **Onboarding & Invitations** | `activation-happy-path.yaml`, `activation-consent-decline.yaml`, `activation-plan-free-one-tap.yaml`, `activation-resume-after-kill.yaml`, `onboarding-school-district-control.yaml`, `onboarding-school-external-only.yaml`, `care-team-invitation-access.yaml`, `collaboration-invitation-acceptance.yaml`, `baseline-handoff.yaml` | Update consent step assertions for full change list + AI markers and equal Approve/Decline buttons; update onboarding stepper/frame testIDs; add invited-assessor role-instrument check when IA-23 lands. |
| **Family Workspace** | `parent-learner-switch.yaml`, `parent-curriculum-sources-plans.yaml`, `parent-focus-center.yaml`, `parent-pro-subject-selection.yaml`, `caregiver-journey.yaml`, `caregiver-restricted-section.yaml`, `billing-play-lifecycle.yaml`, `billing-play-no-stripe.yaml`, `billing-restore-empty.yaml`, `session-review.yaml`, `messages-notification-destinations.yaml`, `deeplink-parent-curriculum-tab.yaml`, `deeplink-parent-edit-form.yaml`, `deeplink-parent-edit-form-scheme.yaml`, `deeplink-billing-upgrade-context.yaml`, `deeplink-wrong-role-recovery.yaml`, `deeplink-wrong-role-recovery-scheme.yaml` | Align bottom-tab assertions with the 4-tab Family bar (`Home`, `Progress`, `Plan`, `Messages`, BRIEF §3.4) and Account menu (`Settings`, `Accessibility`, `Billing`, `Privacy`, `Care team`, `Sign out`); caregiver flows assert absent (not disabled) unpermitted destinations. |
| **Educator & IEP** | `teacher-journey.yaml`, `therapist-journey.yaml`, `iep-lifecycle.yaml`, `classroom-sync.yaml`, `teacher-curriculum-dirty-publish-blocked.yaml`, `teacher-curriculum-revision-publish.yaml`, `teacher-curriculum-web-handoff.yaml`, `cross-tenant-denial.yaml`, `language-settings-change.yaml`, `language-settings-restart-later.yaml`, `language-rtl-restart-now.yaml` | Update `iep-lifecycle.yaml` for retained unsaved local draft + web link on legacy tenants (S9); align teacher/therapist tab bar assertions with BRIEF §3.5 (`≤ 5` primary destinations, 4 tabs + More/Account on phone); verify `iep-create-canonical-continue` and `canonical-open-web-iep` testIDs stay stable. |
