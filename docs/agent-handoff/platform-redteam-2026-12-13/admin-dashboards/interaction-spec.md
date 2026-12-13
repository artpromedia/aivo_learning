# Admin Dashboards Interaction Specification, Gap Audit & Test Plan (D14)

- **Owner:** Antigravity (behaviour, responsive layout, touch, keyboard, assistive technology)
- **Scope:** Platform admin (`/platform` in `apps/platform-admin`), district and school admin (`/admin`, `/admin/district/overview`, `/admin/school` in `apps/web`), partner/sponsor admin (`/admin/sponsor` in `apps/web`), and the mobile app's single embeddable admin component (`apps/mobile/src/marketing/approved-family/src/native/AdminWorkspace.jsx`)
- **Base audited:** `integration/platform-redteam-2026-12-13` at `ac94ee19`
- **Status:** Phase A (specification and plan; no product code changed)

---

## 0. Global Invariants

These rules apply to every part in this specification across all three consoles and all ten shipped locales (`en`, `es`, `fr`, `de`, `pt`, `ar`, `hi`, `ja`, `ko`, `zh`).

### 0.1 Breakpoints, Zoom, and Reflow Ladder

| Width / Mode | Shell Chrome | Home Grid (BRIEF §3) | Tables & Queues |
| --- | --- | --- | --- |
| **1440 px** (wide desktop) | Expanded sidebar (`256 px`) or user-toggled icon rail (`72 px`); full top bar with visible "Search or jump to…" field | 12-column grid; Rows 1–4 (toolbar, Needs Attention, 4 KPI cards, 8-col trend + 4-col target card) fit in 1440×900 without vertical scroll | Full multi-column `<table>`, sortable headers, filter bar |
| **1112 px** (tablet landscape / compact desktop) | Expanded sidebar (`232 px`) or user-toggled icon rail (`72 px`); top bar keeps search trigger, notifications, org/role identity, profile | 12-column grid; 4 KPI cards (4-up or 2×2 when rail is expanded and cards narrow below `220 px`); main trend (8-col) + target card (4-col) | Full `<table>` for primary columns; secondary metadata wraps rather than forcing page overflow |
| **834 px** (tablet portrait) | Navigation drawer behind top-bar menu button (`< 1112 px`); top bar retains menu button, org/role identity, search field/trigger, notifications, profile | 2-column grid; 4 KPI cards in 2×2; main trend full-width, target card full-width or paired with breakdown | Stacked card rows (`< 834 px` or primary-column table with zero horizontal page scroll) |
| **390 px** (phone) | Navigation drawer behind top-bar menu button; top bar single/compact row with ≥ 44×44 px menu, search, notifications, profile, and always-visible org/role identity | Single column; same reading order as desktop; KPI cards 2×2; charts full-width with persistent readout | Stacked card rows showing the exact same columns in the exact same order; zero horizontal scroll |
| **200% zoom** (WCAG 1.4.4, e.g. 1280×1024 → 640×512 CSS px, 1440×900 → 720×450 CSS px) | Enters `< 1112 px` drawer mode cleanly; sticky header switches to static/non-sticky when viewport height `≤ 560 px` so it never eats > 25% of the viewport | Stacks cleanly into 1–2 columns with zero horizontal overflow (`scrollWidth <= clientWidth`) and no text clipping | Stacked card rows; filter/sort controls wrap cleanly without clipping |
| **320 CSS px** (WCAG 1.4.10 Reflow floor) | Navigation drawer; top bar wraps cleanly into at most two rows with ≥ 44×44 px controls and zero horizontal overflow | Single column; KPI cards stack 1-up (`minmax(0, 1fr)`) so large numbers and deltas never truncate | Stacked card rows; zero horizontal scroll on document root |

### 0.2 Universal Input, Focus, Contrast, and Sizing Rules

- **Target sizes:** Every interactive control (buttons, links in nav/bars, sort headers, close icons, tabs, chart toggles, row action menus, count tiles, checkboxes/switches) has a minimum clickable/tappable hit area of **44 × 44 CSS px** (WCAG 2.5.8 AAA / BRIEF §4 rule 7). Adjacent touch targets have at least `4 px` separation (or non-overlapping 44×44 hit boxes).
- **Typography & contrast:** Body text ≥ `16 px` (`1rem`), table and card copy ≥ `16 px`, metadata/provenance ≥ `14 px` scalable with user font size. Normal text ≥ `4.5:1`; large text (≥ `24 px` or ≥ `18.67 px` bold) and chart marks / control boundaries ≥ `3:1` (WCAG 1.4.3, 1.4.11).
- **Visible focus & non-obscuration:** Every focusable control uses `:focus-visible` with a `≥ 2 px` solid high-contrast focus ring (`outline: 2px solid var(--focus-ring); outline-offset: 2px`, contrast ≥ `3:1` against both card and page). Sticky headers are compensated via `scroll-margin-block-start: calc(var(--admin-header-height) + 16px)` on all focusable descendants so keyboard focus is never hidden behind the top bar (WCAG 2.4.11).
- **Skip link:** First Tab stop in the DOM (`<a href="#main">` in `apps/web`, `<a href="#platform-main">` in `apps/platform-admin`). Visually hidden (`sr-only`) until focused; when focused, renders at `inset-block-start: 12px; inset-inline-start: 12px`, `min-height: 44px`, above sticky headers (`z-index: 200`). Activating moves focus directly to `<main tabIndex={-1}>`.
- **No hover-only information:** Nothing may appear exclusively on `:hover` (tooltips, chart readouts, methodology notes, row actions, truncated labels). Anything shown on hover must also appear on keyboard `:focus-visible` and touch tap, remain hoverable, and be dismissible with `Escape` (WCAG 1.4.13).
- **Never colour alone:** Status pills carry icon + text + colour; delta pills carry directional icon + signed number + screen-reader polarity text; chart series carry distinct stroke dash + marker shape + label; active nav items carry tinted pill + bold text + `aria-current="page"` + border/outline in forced colours.
- **Honest states:** `loading`, `empty`, `partial`, `stale`, `unavailable`, `not_configured`, `permission_limited`, and `suppressed` each have distinct copy and never substitute `0`. Every `unavailable` / failed read provides a keyboard-accessible `Retry` button (`≥ 44 px`).
- **Right-to-left (RTL):** All spacing, positioning, borders, and alignment use CSS logical properties (`margin-inline`, `padding-inline`, `inset-inline-start`, `border-inline-end`, `text-align: start`). Directional icons (chevrons, back/next arrows, collapse-rail arrows, external drill arrows) mirror via `:dir(rtl) { transform: scaleX(-1); }`. Non-directional icons (search, bell, check, warning, lock, clock) do NOT mirror. Horizontal keyboard arrows (`ArrowLeft` / `ArrowRight`) follow visual reading direction in tabs, toolbars, and horizontal menus (in RTL, `ArrowLeft` moves to the next item toward inline-end; `ArrowRight` moves to the previous item toward inline-start), except chronological time-series charts (see §8.1).
- **Reduced motion (`@media (prefers-reduced-motion: reduce)`):** All transitions (`drawer slide`, `rail width`, `chevron rotation`, `tooltip fade`, `skeleton shimmer`, `chart highlight`, `card move`) snap immediately (`transition-duration: 0.01ms !important; animation-duration: 0.01ms !important; animation-iteration-count: 1 !important`). Smooth scrolling falls back to `scroll-behavior: auto`.
- **Forced colours (`@media (forced-colors: active)`):** Never disable `forced-color-adjust` on UI chrome. Every card, button, active pill, badge, focus ring, progress track, and chart element uses explicit `1px`/`2px solid` borders or system colour keywords (`Canvas`, `CanvasText`, `Highlight`, `HighlightText`, `ButtonText`, `GrayText`, `LinkText`) so boundaries and selected states survive when background colours and box shadows are stripped.

---

## 1. Sidebar (Expanded, ≥ 1112 px)

- **WAI-ARIA APG Patterns:** *Navigation Landmark* (`<aside>` + `<nav aria-label="Primary navigation">`) combined with *Disclosure (Show/Hide)* for each collapsible destination group.
- **Structure & State:**
  - Top: Official Aivo logo link (`aria-label` to home) + collapse-to-rail toggle button (`aria-expanded="true"`, `aria-controls="admin-primary-nav"`).
  - First group: **Pinned** (short list of pages pinned by this person; omitted or shows quiet hint when empty). Each sidebar item has a secondary pin/unpin toggle button (visible on focus/hover or via item action menu, `aria-pressed={pinned}`, `aria-label="Pin <Page>"` / `"Unpin <Page>"`, ≥ 44×44 px when surfaced, or accessible via a dedicated "Manage pinned pages" dialog so the sidebar link list stays uncluttered).
  - Remaining groups: Role-filtered, server-authorized destination groups (district/school sections, sponsor home first for sponsors, platform console groups for operators).
  - Active destination: Marked with `aria-current="page"`. Its parent group auto-expands on route load so the current location is always visible; if the user manually collapses the active group, the group header displays a visible active-child indicator (border tick + `sr-only` `"contains current page"`).
  - **Persistence:** Expanded/collapsed group map, rail/expanded mode, and pinned hrefs persist per `(personId, organizationId)` in `localStorage` under a versioned key (`aivo.admin.nav.v3:${personId}:${orgId}`, falling back to `role` only when an operator has no org scope, and never storing learner/staff PII). Storage failures degrade silently to in-memory session state.
- **Keyboard Model:**
  - Focus order: Skip link → Top bar controls (or Sidebar logo → Collapse-to-rail toggle → Pinned links → Group disclosure buttons → Group links, matching visual start-to-end reading order; keep DOM order identical to visual order so Tab flows Logo → Collapse toggle → Nav groups → Top bar → Main, OR Top bar → Sidebar → Main consistently across all consoles — **standardize on:** `Skip link → Top bar (Menu/Rail toggle, Org/Role, Search, Notifications, Help, Profile) → Sidebar/Rail → Main`).
  - `Tab` / `Shift+Tab` move linearly through group disclosure buttons and visible destination links.
  - `Enter` / `Space` on a group header toggles `aria-expanded` and mounts/unmounts (or `hidden`-hides) the group's `<ul>` (`id` referenced by `aria-controls`). Focus remains on the group header button.
  - `Enter` on a destination `<Link>` navigates; `aria-current="page"` updates to the new route.
- **Touch Model:**
  - Every group toggle and destination link has `min-height: 44px` and full-row hit width.
  - Vertical scroll within `<nav>` (`overflow-y: auto; overscroll-behavior: contain`) without dragging the page body.
- **Screen Reader Announcements:**
  - Landmark: `"Primary navigation, navigation"`.
  - Group header: `"<Group name>, button, expanded"` / `"collapsed"` (plus `", contains current page"` when collapsed with active child).
  - Destination link: `"<Page name>, link, current page"` on active item; `"<Page name>, link"` on others.
  - Pinning/unpinning: Polite live announcement (`role="status"`): `"Pinned <Page name>"` / `"Unpinned <Page name>"`.
- **Responsive Layout:**
  - `1440 px`: Persistent `256 px` sidebar (or `72 px` when collapsed to rail).
  - `1112 px`: Persistent `232 px` sidebar (or `72 px` when collapsed to rail).
  - `834 px`, `390 px`, `320 px`, `200% zoom`: Sidebar is not rendered inline (`hidden`); navigation moves into the Drawer (§3).
- **RTL:** Sidebar anchors to `inset-inline-start` (right side in Arabic), border on `border-inline-end`, chevron rotates `90deg` instead of `-90deg` when collapsed, text aligns `start`.
- **Reduced Motion:** Chevron rotation and sidebar width change snap immediately without transition.
- **Forced Colours:** Active destination pill gets `outline: 2px solid Highlight; outline-offset: -2px` and `background: Highlight; color: HighlightText`; group dividers use `1px solid CanvasText`.

---

## 2. Icon Rail (Collapsed Desktop, ≥ 1112 px)

- **WAI-ARIA APG Patterns:** *Navigation Landmark* + *Tooltip* (triggered on both `:focus-visible` and `:hover`, dismissible via `Escape` per WCAG 1.4.13) + *Disclosure Popover* (for grouped destinations when a rail icon represents a multi-item group).
- **Structure & State:**
  - Width: `72 px`. Shows the expand-sidebar toggle button (`aria-expanded="false"`, `aria-label="Expand navigation sidebar"`) at top, followed by Pinned destination icons and group/primary destination icons.
  - Every icon link/button has a real accessible name (`aria-label` or `<span className="sr-only">`) and a **styled visible tooltip/label popover** positioned on the inline-end edge (`inset-inline-start: calc(100% + 8px)`).
  - Native HTML `title` attributes MUST NOT be the sole label mechanism (they do not appear on keyboard focus or touch).
- **Keyboard Model:**
  - `Tab` / `Shift+Tab` move through expand button → pinned icon links → group/destination icon controls.
  - Focusing any icon immediately shows its visible label tooltip (linked via `aria-describedby` only if supplemental; primary name is the link/button text itself).
  - `Escape` dismisses an open tooltip (without moving focus) or closes an open group flyout popover and returns focus to the group icon button.
  - `Enter` / `Space` on a single-destination icon navigates directly; on a multi-item group icon opens a keyboard-trapped/focus-managed flyout popover beside the rail listing that group's destinations, focusing the first link.
  - Activating the expand toggle returns to the expanded Sidebar (§1) and keeps focus on the toggle button.
- **Touch Model:**
  - On touch-capable wide tablets (`≥ 1112 px`, e.g. iPad landscape), every rail icon is `≥ 44 × 44 px` (target `48 × 48 px` inside the `72 px` rail).
  - Tapping a single-destination icon navigates; tapping a group icon opens its flyout popover with full-text ≥ 44 px links; tapping outside closes the flyout.
- **Screen Reader Announcements:**
  - Expand toggle: `"Expand navigation sidebar, button, collapsed"`.
  - Single-destination link: `"<Page name>, link"` (or `", current page"`).
  - Group flyout trigger: `"<Group name>, button, collapsed, has popup dialog"` (or `menu`/disclosure); on open, focus enters the flyout labelled by `<Group name>`.
- **Responsive Layout:**
  - `1440 px` & `1112 px`: Available whenever the user collapses the sidebar; state remembered per `(person, org)`.
  - `< 1112 px` (`834 px`, `390 px`, `320 px`, `200% zoom`): Rail is hidden; Drawer (§3) is used instead.
- **RTL:** Rail anchors to right edge (`inset-inline-start: 0`); tooltips and flyout popovers open toward the left (`inset-inline-start: calc(100% + 8px)`), never overflowing off-screen; expand icon mirrors.
- **Reduced Motion:** Tooltip and flyout appear/disappear instantaneously without fade/slide delay.
- **Forced Colours:** Rail icons use `currentColor` (`CanvasText` / `LinkText`); active icon tile uses `Highlight` background + `HighlightText` stroke + `2px solid Highlight` outline; tooltips and flyouts carry `1px solid CanvasText` border and opaque `Canvas` background.

---

## 3. Navigation Drawer (`< 1112 px`: 834, 390, 320 px, and 200% Zoom)

- **WAI-ARIA APG Pattern:** *Dialog (Modal)* (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`), backed by the shared `@aivo/overlay-kit` `useFocusTrap` hook.
- **Trigger:** Menu button in top bar (`<button type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={drawerId} aria-label="Open navigation">`, `≥ 44 × 44 px`).
- **Keyboard Model:**
  - `Enter` / `Space` on top-bar Menu button opens the drawer.
  - **Initial focus:** Moves to the drawer's Close button (or drawer heading container if `fallbackFocus: "container"`; first focusable inside drawer is the Close button so keyboard users can immediately confirm and dismiss, followed by Pinned and grouped navigation).
  - **Focus trap:** `Tab` / `Shift+Tab` cycle strictly inside the drawer; background page subtrees receive `inert` and body scroll is reference-counted locked (`@aivo/overlay-kit`).
  - **Group disclosures inside drawer:** Same `Enter`/`Space` toggle behaviour and same per-(person, org) persisted collapse + pinned state as the desktop sidebar.
  - **Close & focus return:**
    - `Escape` or activating the Close button or clicking the backdrop closes the drawer, releases `inert` and scroll lock, and **returns focus to the top-bar Menu trigger button**.
    - Activating a destination link closes the drawer and navigates (focus does not get yanked back to the menu button mid-navigation).
- **Touch Model:**
  - Full-height slide-over sheet anchored to `inset-inline-start`, width `min(320px, 88vw)`, leaving a tappable scrim strip on the opposite edge (`≥ 44 px` wide) to dismiss by tapping outside.
  - Close button (`≥ 44 × 44 px`) at top inline-end of the drawer header.
  - Every group toggle and destination link is `≥ 44 px` tall with `overscroll-behavior: contain` vertical scrolling.
- **Screen Reader Announcements:**
  - On open: `"Navigation, dialog"`, then focused Close button (`"Close navigation, button"`).
  - Background landmarks are `inert`, so virtual cursor cannot drift behind the drawer.
  - Active page inside drawer retains `aria-current="page"`.
  - On Escape close: `"Open navigation, button, collapsed"`.
- **Responsive Layout:**
  - `1440 px` & `1112 px`: Drawer trigger is hidden (`hidden`); desktop Sidebar/Rail is active.
  - `834 px`: Drawer width `320 px` over scrim.
  - `390 px` & `200% zoom`: Drawer width `min(320px, 88vw)` (`343 px` cap → `320 px` at 390, `281 px` at 320 px).
  - `320 CSS px`: Drawer width `min(276px, 86vw)`, long destination labels wrap (`overflow-wrap: anywhere`), zero horizontal scroll.
- **RTL:** Drawer enters from the right edge (`inset-inline-start: 0`), Close button sits on the left (`inset-inline-end`), scrim sits on the left.
- **Reduced Motion:** Drawer mounts/unmounts instantaneously with no slide or backdrop fade animation.
- **Forced Colours:** Drawer panel has `border-inline-end: 2px solid CanvasText` and opaque `Canvas` background; Close button has visible `1px solid ButtonText` border.

---

## 4. Top Bar Search Field and Command / Jump Palette

- **WAI-ARIA APG Patterns:**
  - Top bar trigger: *Button* with `aria-haspopup="dialog"`, `aria-expanded={open}`, `aria-controls={dialogId}`, `aria-keyshortcuts="Control+K Meta+K"`.
  - Palette overlay: *Dialog (Modal)* (`role="dialog"`, `aria-modal="true"`, `aria-label`) via `@aivo/overlay-kit` `useFocusTrap`.
  - Search input & results: *Editable Combobox with List Autocomplete* (`<input role="combobox" aria-autocomplete="list" aria-expanded={hasResults} aria-controls={listboxId} aria-activedescendant={activeOptionId}>` paired with `<div role="listbox" id={listboxId}>` and non-nested `<div role="option" id={...} aria-selected={...}>` items).
- **Important APG Fix:** Each `role="option"` MUST NOT wrap a nested `<button>` or `<a>` child (which causes `nested-interactive` semantics and breaks single-Tab combobox traversal). Options are `<div role="option" tabIndex={-1}>` activated via click/tap or `Enter` from the combobox input.
- **Top Bar Context & Identity (BRIEF §3):**
  - Alongside the search trigger, the top bar displays: sidebar/drawer toggle, organisation/tenant name + person's role (always visible at every width — compact stack on 390 px, never hidden), environment chip (platform console), notifications bell (§5), help button (shortcut reference dialog), and profile menu (§6).
- **Keyboard Model:**
  - **Open:** Clicking/activating the visible `"Search or jump to…"` top-bar trigger OR pressing `Ctrl+K` (Windows/Linux/ChromeOS) or `⌘+K` (macOS) from anywhere outside an active `[aria-modal="true"]` dialog opens the palette. (If another modal is open, `Ctrl/⌘+K` does nothing so modals never stack.)
  - **Initial focus:** Moves directly into the `role="combobox"` `<input>`.
  - **Navigating results:**
    - `ArrowDown`: moves `aria-activedescendant` to the next option (wrapping last → first, or clamping — wrap consistently across both apps so `CommandPalette` and `AdminJumpPalette` share one hook), scrolls active option into view (`scrollIntoView({ block: "nearest" })`).
    - `ArrowUp`: moves to the previous option (wrapping first → last), scrolls into view.
    - `Home` / `End`: when the query is empty OR via `Ctrl+Home`/`Ctrl+End` (and on `Home`/`End` when no text selection is active, matching existing `command-palette-keyboard.test.tsx`), jumps to the first / last option.
    - `Enter`: activates the currently highlighted option (navigates to its route/record, pushes navigation-only destination to session recents, closes palette).
    - `Tab` / `Shift+Tab`: trapped within the dialog (cycles between search input, clear button if non-empty, and visible Close button — never stepping through every individual listbox option).
  - **Close & focus return:** `Escape` (or backdrop click, or Close button) closes the palette, releases `inert` and scroll lock, and **returns focus to the exact element that had focus before opening** (whether opened via the top-bar search button or via `Ctrl/⌘+K` from page content).
- **Touch Model:**
  - Top bar trigger is a visible search-field-styled button (`min-height: 44px`, full pill width on `≥ 834 px`; compact `≥ 44 × 44 px` labelled or icon button at `320–390 px` so org/role, menu, bell, and profile fit without overflow).
  - Inside the palette: visible Close button (`≥ 44 × 44 px`) and Clear query button (`≥ 44 × 44 px`) so touch users never rely on `Escape`. Every `role="option"` row is `min-height: 44px` (`48 px` comfortable).
  - On phones (`< 768 px`), palette anchors near top (`top: 12px`, `max-height: calc(100dvh - 24px)`) so the on-screen virtual keyboard never covers the input or first results.
- **Screen Reader Announcements:**
  - Trigger: `"Search or jump to…, button, collapsed, has popup dialog, shortcut Control+K Meta+K"`.
  - On open: `"Jump to page or search, dialog"`, then `"Search or jump to…, combobox, expanded"`.
  - **Result count live region:** A single `<div role="status" aria-live="polite" aria-atomic="true" className="sr-only">` announces:
    - On query change (debounced ~250 ms after typing stops so it does not spam every keystroke): `"<N> results"` (or `"No matching pages or records"` when `0`).
    - When async learner/staff directory search starts: `"Searching directory…"` and when settled: `"<N> results: <P> pages, <L> learners, <S> staff"` (or `"Directory search unavailable; showing <P> pages"` on partial failure — never silently dropping failure).
  - Moving with arrows: AT reads the newly referenced `aria-activedescendant` option's name, group/kind badge (e.g. `"Go to"`, `"Action"`, `"In directory"`), and caption.
- **Privacy Rule:** Session recents store **navigation destinations only** — never learner or staff entity search hits (`AdminJumpPalette.tsx:27-30`).
- **Responsive Layout:**
  - `1440 px`: Full visible `"Search or jump to…  ⌘K"` field (`260–340 px` wide) in top bar; palette centered `max-width: 560 px`.
  - `1112 px`: Visible `"Search or jump to…  ⌘K"` field (`200–240 px` wide).
  - `834 px`: Visible compact `"Search…"` field (`160–200 px` wide) or `≥ 44 × 44 px` search button with visible label if space is tight in long locales (e.g. German).
  - `390 px`, `200% zoom`, `320 CSS px`: `44 × 44 px` search trigger in top bar (with `aria-label` starting with the visible search term, WCAG 2.5.3); palette spans `calc(100vw - 24px)`.
- **RTL:** Search icon on `inline-start`, shortcut badge (`Ctrl+K` / `⌘K` with `dir="ltr"`) on `inline-end`, option labels `text-align: start`, category badges on `inline-end`.
- **Reduced Motion:** Palette opens/closes instantaneously without backdrop blur fade or scale transform.
- **Forced Colours:** Dialog border `2px solid CanvasText`, active option `background: Highlight; color: HighlightText; outline: 2px solid Highlight`, input border `1px solid FieldText`.

---

## 5. Notifications

- **WAI-ARIA APG Pattern:** *Dialog (Modal on `< 834 px` bottom sheet; Non-modal or Modal Popover Dialog `role="dialog"` on `≥ 834 px`)* backed by `@aivo/overlay-kit` `useFocusTrap` (with `lockScroll: isPhone` and `inertBackground: isPhone` on desktop popover, or full modal trap consistently across both so Tab never escapes behind an open overlay).
- **Trigger:** Bell button in top bar (`≥ 44 × 44 px`), `aria-haspopup="dialog"`, `aria-expanded={open}`, `aria-controls={panelId}`, `aria-label="Notifications"` (when 0 or unknown) or `"Notifications, <N> unread"` (when unread count > 0). Visual badge (`99+` cap) is `aria-hidden="true"` so the count is not read twice. If the feed read fails, no badge is shown (never `"0"`).
- **Keyboard Model:**
  - `Enter` / `Space` on bell opens panel and moves focus to the panel's Close button or heading / first interactive control (`Mark all read` if unread > 0, else first notification link, else `Retry` if unavailable).
  - `Tab` / `Shift+Tab` cycle inside the panel (Close → Mark all read → notification row link → row Mark read/unread → row Dismiss → Load more → View all → Settings).
  - `ArrowDown` / `ArrowUp` / `Home` / `End` when focus is on a notification row link move directly between notification row links (skipping secondary row buttons for fast scanning).
  - `Escape`, Close button, or outside click closes the panel and **returns focus to the bell trigger button**.
- **Touch Model:**
  - Bell trigger `≥ 44 × 44 px`.
  - On `< 834 px` (phone/portrait tablet): renders as a bottom sheet (`max-height: 80dvh`, rounded top corners, visible `44 × 44 px` Close button, safe-area bottom inset padding).
  - Every row link, `Mark read/unread`, `Dismiss`, `Mark all read`, `Retry`, `Load more`, `View all`, and `Settings` button has `min-height: 44px` and `min-width: 44px` (for icon actions).
- **Screen Reader Announcements:**
  - Trigger: `"Notifications, 3 unread, button, collapsed, has popup dialog"`.
  - Panel open: `"Notifications, dialog"`.
  - Unread row link `aria-label`: `"Unread, <Severity>: <Title>"`; read row link: `"<Severity>: <Title>"`.
  - Single `<div role="status" aria-live="polite" className="sr-only">` announces every mutation outcome: `"Marked as read"`, `"Marked as unread"`, `"Notification dismissed"`, `"All notifications marked as read"`, `"Loaded <N> more notifications"`.
  - Failed mutation or failed initial load renders inline `role="alert"` with a `Retry` button (`≥ 44 px`) and honest `"Notifications unavailable"` copy (never `"All caught up"`).
- **Responsive Layout:**
  - `1440 px` & `1112 px` & `834 px`: Anchored popover `width: min(380px, calc(100vw - 32px))` aligned to `inset-inline-end: 0` below the bell.
  - `390 px`, `200% zoom`, `320 CSS px`: Full-width bottom sheet (`inset-inline: 0; bottom: 0; max-height: 80dvh`), zero horizontal overflow.
- **RTL:** Unread badge sits at `-top-1 -end-1` (top-left of bell in RTL); popover aligns `inset-inline-end: 0` (left edge of bell in RTL, staying inside viewport); row severity dot sits on `inline-start`, actions on `inline-end`.
- **Reduced Motion:** Bottom sheet / popover appear without slide/fade; loading skeleton pulse disabled (`animation: none`).
- **Forced Colours:** Unread dot gets `border: 2px solid Highlight` (filled `Highlight` for unread, hollow `Canvas` for read) so read vs unread stays distinguishable without background tint; panel border `2px solid CanvasText`.

---

## 6. Profile Menu

- **WAI-ARIA APG Pattern:** *Disclosure (Account Popover)* (`<button aria-expanded aria-controls>` controlling a `role="dialog"` / non-modal disclosure region) — **chosen over strict `role="menu"`** because the account popover holds a non-interactive identity header (name, email, role badge), links (`Account settings`), a `LanguageSwitcher` control (on web), an optional density selector (if retained on platform), and a `Sign out` form button. Using strict `role="menu"` with mixed non-menuitem controls violates ARIA ownership rules; using a named disclosure popover (`aria-haspopup="dialog"`, `role="dialog"`, `aria-label="Account menu"`) is 100% APG-compliant and works cleanly with screen readers in browse and focus modes.
  - *(Note: If a pure action-only menu is used anywhere without embedded form controls/headers, it follows WAI-ARIA APG Menu Button with `role="menu"`, `role="menuitem"`, `ArrowDown`/`ArrowUp`/`Home`/`End`, and roving focus.)*
- **Keyboard Model:**
  - Trigger (`≥ 44 × 44 px` button displaying avatar + person's name + role at `≥ 834 px`, avatar + accessible name on phone): `Enter` / `Space` opens popover and moves focus to the first interactive item inside (or Close button on phone sheet).
  - `Tab` / `Shift+Tab` cycle cleanly through all controls inside (`Account settings` link → `Language` control → `Sign out` button → `Close`).
  - `Escape` or outside click closes the popover and **returns focus to the profile trigger button**.
- **Touch Model:**
  - Trigger `≥ 44 × 44 px`; every link, selector, and `Sign out` button inside is `min-height: 44px` full-width.
  - On `< 834 px`, opens as an anchored sheet or bottom sheet within viewport bounds (`max-width: calc(100vw - 24px)`).
- **Screen Reader Announcements:**
  - Trigger: `"Account, <Display Name>, <Role>, button, collapsed, has popup dialog"`.
  - On open: `"Account menu, dialog"`, identity block readable via virtual cursor (`<Name>`, `<email dir="ltr">`, `<Role>`), followed by `"Account settings, link"`, `"Language, button"`, `"Sign out, button"`.
  - On Escape: `"Account, <Display Name>, <Role>, button, collapsed"`.
- **Responsive Layout:**
  - `1440 px` & `1112 px`: Avatar + name + role visible in top bar; popover `280 px` wide anchored `inset-inline-end: 0`.
  - `834 px`: Avatar + role visible in top bar; popover `280 px` wide.
  - `390 px`, `200% zoom`, `320 CSS px`: `44 × 44 px` avatar trigger in top bar (with org name and role still visible in the top bar identity area per BRIEF §3); popover `min(300px, calc(100vw - 24px))` or bottom sheet.
- **RTL:** Trigger aligns at `inline-end`; popover anchors `inset-inline-end: 0`; email address wrapped in `<bdi dir="ltr">` so `@` and domain never reorder.
- **Reduced Motion:** Popover opens/closes without fade or scale transition.
- **Forced Colours:** Avatar circle gets `border: 1px solid ButtonText`; popover gets `2px solid CanvasText` border; `Sign out` hover/focus border uses `Highlight`.

---

## 7. KPI Card

- **WAI-ARIA APG Patterns:**
  - Static KPI card: `<article aria-labelledby={titleId}>` (no click handler, no hover elevation).
  - Drillable KPI card: `<article aria-labelledby={titleId}>` with a real `<Link>` in the card heading (using CSS stretched-link `::after` covering the card surface, while any secondary sibling controls such as a Methodology disclosure button or Retry button sit at `position: relative; z-index: 2` **outside** the `<a>` element — strictly preventing nested interactive elements!).
  - Methodology note: *Disclosure (Show/Hide)* (`<button type="button" aria-expanded aria-controls>`), never nested inside `<a>`.
- **Anatomy & Honest Data Rules (BRIEF §3–4):**
  - Icon tile (decorative `aria-hidden="true"`), label (`<h3>`), large formatted number (`tabular-nums`), optional delta pill (ONLY with a real earlier period; otherwise quiet text `"No earlier period"`), optional sparkline (§8.6, ONLY with a real series), single quiet provenance line (source + "as of" time).
  - **Polarity-aware delta pill:** Each metric declares `polarity: "up_good" | "down_good" | "neutral"`. Visual colour follows meaning (e.g., open safety reports rising = warning/danger tone, never green). Pill ALWAYS contains:
    1. Directional arrow icon (`aria-hidden="true"`),
    2. Explicit signed value (`+12%` or `-4%`, never `Math.abs` alone),
    3. Screen-reader context `<span className="sr-only">` stating direction, comparison window, and polarity (e.g., `"up 12% compared with previous 30 days"`).
  - **Honest states:** `loading` (skeleton with `aria-busy="true"`), `empty` (truthful `0` + calm copy), `stale` (last verified value + `"Delayed · Data from <time>"`), `unavailable` (`"Unavailable"` + sibling `<button>Retry</button>` ≥ 44 px, never `0`), `not_configured` (setup label + link CTA), `permission_limited` (`"Not included for your role"`), `suppressed` (`"Suppressed (< N learners)"`).
- **Keyboard Model:**
  - Focus order inside a card: Card drill-down `<Link>` (if drillable) → Methodology disclosure `<button>` (if present) → Interactive sparkline plot (if interactive, single Tab stop; decorative if redundant) → `Retry` `<button>` (if unavailable).
  - `Enter` on drill-down link navigates; `Enter`/`Space` on Methodology toggles disclosure (`Escape` closes if open popover and returns focus to button); `Enter`/`Space` on `Retry` re-fetches and announces status politely.
- **Touch Model:**
  - Entire drillable card surface is tappable (`min-height: 112px`).
  - Secondary buttons (Methodology, Retry) have `≥ 44 × 44 px` hit boxes and stop propagation / sit above the stretched link so tapping Methodology never accidentally navigates.
- **Screen Reader Announcements:**
  - Reading order inside `<article>`: Label (`heading level 3`) → Value (or honest state word) → Delta with signed direction & comparison period (or `"No earlier period"`) → Source & as-of time.
  - Drillable card link accessible name reads cleanly (`"Enrolled learners — View learners"` or the full metric summary), never hiding the delta or state word.
- **Responsive Layout:**
  - `1440 px`: 4 KPI cards in 1 row (`grid-template-columns: repeat(4, minmax(0, 1fr))`), visible above the fold in 1440×900.
  - `1112 px`: 4-up when sidebar is collapsed to rail; 2×2 if sidebar is expanded and card width drops below `220 px` (`container-type: inline-size`).
  - `834 px` & `390 px`: 2×2 grid (`grid-template-columns: repeat(2, minmax(0, 1fr))`), large number scales fluidly (`clamp(1.5rem, 5vw, 2rem)`) with `overflow-wrap: anywhere` so long localised labels or currency values never clip.
  - `200% zoom` & `320 CSS px`: 1-column stack (`grid-template-columns: minmax(0, 1fr)` below `360 px` container width) with zero horizontal overflow.
- **RTL:** Icon tile and label align `start`; drill arrow sits at `inline-end` and mirrors horizontally (`scaleX(-1)`); signed numbers use `<bdi dir="ltr">` so `-4%` / `+12%` never flip to `4%-`.
- **Reduced Motion:** Hover border/shadow shifts and skeleton pulse disable (`transition: none; animation: none`).
- **Forced Colours:** Card gets `1px solid CanvasText`; delta pills get `1px solid CanvasText` border (relying on directional icon + sign, not fill tint); warning/danger threshold rings become `2px solid Highlight`.

---

## 8. Charts — Unified Interaction Layer & Per-Chart-Kind Contracts

Every chart across both `apps/web` and `apps/platform-admin` consumes **one shared headless interaction hook** (Phase B: e.g. `useChartInteraction` in a new file, no third-party chart library per BRIEF §4 rule 5). **Nothing depends on hover.**

### 8.1 Shared Chart Interaction Layer (Applies to All Six Chart Kinds)

- **WAI-ARIA APG Patterns:**
  - Chart container: `<figure role="group" aria-labelledby={titleId} aria-describedby={descId}>`.
  - Interactive data plot: *Roving Tabindex* container (`role="region"` or `role="listbox"` / `role="group"` with `aria-label="<Chart title> data points"`, avoiding `role="application"` so screen readers keep normal browse-mode navigation) containing a single keyboard Tab stop (`tabIndex={0}` on the currently active datum element or plot focus proxy with `aria-activedescendant`, so Tabbing past a 30-day chart takes **1 Tab press**, never 30!).
  - Persistent readout: `<output htmlFor={plotId} role="status" aria-live="polite" aria-atomic="true">` visibly rendered directly above or below the plot (never a floating hover-only tooltip that vanishes on blur or finger lift).
  - Table toggle: Real `<button type="button" aria-expanded={tableOpen} aria-controls={tableId}>View as table</button>` (or a `role="group"` segmented pair `Chart` / `Table` with `aria-pressed`), `min-height: 44px`, **state persisted** in `localStorage` per `(personId, orgId, chartPreferenceKey)` so an administrator who prefers tables does not have to re-open every chart on every load.
- **Unified Keyboard Model:**
  - `Tab` enters the chart card:
    1. `"View as table"` button (and optional `"Expand"` or `"See all"` drill link in header),
    2. Interactive plot (single Tab stop — lands on latest observed point for trends, or first item for bars/donuts/ranked lists; immediately shows that point in the visible readout),
    3. When `"View as table"` is open: keyboard-scrollable table region (`tabIndex={0}`, `role="region"`), then any links inside table cells.
  - Inside the focused interactive plot:
    - `ArrowRight` / `ArrowLeft`: moves selection to next / previous data point (for horizontal/time-series/donut/bar charts).
    - `ArrowDown` / `ArrowUp`: moves down / up items in vertical ranked bar lists; in multi-series trend charts, cycles active series emphasis (`All series` → `Series 1` → `Series 2`) while keeping the timestamp fixed.
    - `Home`: jumps to the first data point (index `0`).
    - `End`: jumps to the last data point (index `length - 1`).
    - `Escape`: resets active highlight to the summary/default state (readout remains visible showing the summary or latest point; focus stays on the plot).
  - **Null / unobserved gaps & suppressed cohorts:** Arrow keys MUST visit missing/suppressed indices and announce them explicitly (`"Dec 4: No observation"`, `"East Cohort: Suppressed, fewer than 10 learners"`) — never skipping them silently and never announcing `0`.
- **Unified Touch & Pointer Model:**
  - Tapping any point, vertical plot column, bar, slice, or legend row selects that datum and **pins the persistent readout** (stays visible after finger lift).
  - Pointer hit targets: every selectable bar/slice/column has an invisible hit band of at least `44 px` height (or nearest-X column snapping across the full plot height for dense 30-day trends) so fat-finger taps on a 390 px phone always land accurately without requiring pinpoint accuracy on a `6 px` dot.
  - Hover on fine pointers (`@media (hover: hover)`) may move the highlight to preview, but lifting/leaving does not hide the readout (returns to the pinned or latest point).
  - Horizontal drag/pan is NOT captured by the SVG so vertical page scrolling on phones is never blocked (`touch-action: pan-y`).
- **Unified Screen Reader Announcements:**
  - On plot focus: announces `"<Chart title>, <chart kind>, <N> data points. Use arrow keys to inspect values. Currently selected: <readout text>"`.
  - On every arrow move or tap: `<output role="status" aria-live="polite" aria-atomic="true">` updates with the concise, formatted point reading (e.g., `"Dec 12: Active learners 1,420; Enrolled 1,680"` or `"Oak Elementary: 84%, rank 1 of 6"`).
  - On toggling `"View as table"`: button state announces `"expanded"` / `"collapsed"` and the real `<table>` (`<caption>`, `<th scope="col">`, `<th scope="row">`) is exposed in the DOM with 100% numeric parity to the chart.
- **Unified Reduced Motion & Forced Colours:**
  - `prefers-reduced-motion: reduce`: crosshair glide, bar/arc entrance transitions, and ring sweep animations are disabled (`transition: none; animation: none`).
  - `forced-colors: active`: SVG gridlines use `GrayText`, axes/labels use `CanvasText`, primary series/bars use `CanvasText`, secondary series use `CanvasText` + distinct dash pattern (`6 4`, `2 4`) + distinct marker shape (circle/square/triangle), active selected point/bar/slice uses `Highlight` stroke (`≥ 3px`) + `Highlight` fill/outline, and legend swatches render as inline SVG (never empty CSS background `<span>`s!).

### 8.2 Per-Chart-Kind Specifics

| Chart Kind | Keyboard Navigation | Touch Model | Screen Reader Readout Format | 390 / 834 / 1112 / 1440 px, 200% Zoom, 320 px | RTL Behaviour |
| --- | --- | --- | --- | --- | --- |
| **1. Trend / Area Trend** (single & multi-series, with null gaps) | `ArrowRight`/`ArrowLeft` step by date/bucket; `Home`/`End` first/last date; `ArrowUp`/`ArrowDown` cycle focused series vs all-series summary | Tap anywhere in the plot column snaps to nearest X bucket; vertical crosshair + active marker rings pin readout; `touch-action: pan-y` | `"<Date>: <Series 1> <val>, <Series 2> <val>"` (or `"No observation"` for nulls; `"Suppressed"` for small cells) | 1440/1112: 8-col card (`height: 220px`), 6 X ticks. 834/390/200%: full-width (`height: 180px`), 4 X ticks. 320 px: 3 X ticks, legend wraps cleanly | Plot X-axis stays chronological LTR (`dir="ltr"` on SVG plot) so time order never reverses; `ArrowRight` = forward in time, `ArrowLeft` = back in time. Chrome, title, legend, readout, Y-axis label container mirror logically |
| **2. Vertical / Monthly Bar Chart** | `ArrowRight`/`ArrowLeft` step bar-to-bar; `Home`/`End` first/last bar | Tap any bar or its label column (≥ 44 px tall tap band) selects bar and pins readout | `"<Category>: <Value> <unit> (<N> of <Total>)"` | 1440/1112: vertical columns with value readout. 834/390/200%/320 px: if `> 6` bars or label width `< 44 px`, automatically switches to horizontal ranked layout or scrollable region with visible readout so labels never collide | Chronological monthly bars keep chronological order (`dir="ltr"` on SVG); non-temporal category bars follow document reading order (`ArrowLeft` = next in RTL) |
| **3. Ranked Horizontal Bar Breakdown** (schools, tenants, cohorts) | `ArrowDown`/`ArrowUp` (and `ArrowRight`/`ArrowLeft`) step rank-by-rank; `Home`/`End` top/bottom rank; `Enter` opens drill link if row is drillable | Tap any row (`min-height: 44px`) selects row and updates readout (or navigates if row is a link) | `"Rank <k> of <N>: <Label>, <Value> (<Share>%)"` or `"<Label>: Suppressed, fewer than <min> learners"` | 1440/1112: label + thin bar + value/pct in 3-col grid. 390/200%/320 px: label + value on row 1, full-width thin bar on row 2 so long school/tenant names never crush the bar | Bar grows from `inline-start` (right) toward `inline-end` (left); rank label at start, numeric value (`<bdi>`) at end |
| **4. Donut / Stacked Status-Mix Chart** (part-of-whole with center total) | `ArrowRight`/`ArrowLeft` (or `ArrowDown`/`ArrowUp`) step slice-by-slice (synced between SVG arcs and legend list); `Home`/`End` first/last slice | Tap any SVG slice OR its legend row (`min-height: 44px`) highlights that slice and pins readout | `"<Slice label>: <Value> (<Share>% of <Total> <centerLabel>)"` | 1440/1112/834: ring beside legend (`flex-wrap`). 390/200%/320 px: ring centered above stacked legend rows (`100%` width), zero clipping | Ring stays circular; legend moves to `inline-end` (left of ring in RTL); swatch on `inline-start` of each legend row |
| **5. Radial Gauge / Progress Ring (Target Card)** (real total/denominator only, BRIEF §4 rule 4) | Single focusable summary element (`role="meter"` or `role="progressbar"` with `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax={target}`, `aria-valuetext="<used> of <bought> (<pct>%)"`) + `"View as table"` / breakdown button | Tap toggles/pins exact numerator, denominator, remaining, and source readout | `"<Title>, meter, <used> of <bought>, <pct>%"` + one-sentence context beneath | 1440/1112: 4-col card beside 8-col trend. 834/390/200%/320 px: full-width card, ring `max-width: 180px`, sentence wraps cleanly | Gauge arc sweeps clockwise (universal dial) or logical start; chrome & sentence align `start`; percentage wrapped in `<bdi dir="ltr">` |
| **6. KPI Sparkline** (mini trend inside KPI card, real series only) | By default `aria-hidden="true"` when the KPI card already carries exact value + delta + comparison period (avoiding redundant Tab stops on 4 cards); if clicked/expanded or used standalone, adopts §8.1 roving keyboard/tap readout | Non-blocking inside drillable KPI card (tapping card drills through); standalone sparkline supports tap-to-inspect | Card announces value + delta + trend direction; standalone sparkline uses §8.1 readout | 1440/1112: inline beside or below value (`height: 36px`). 390: compact `height: 28px`. 320 px: full-width subtle strip below value | Chronological LTR stroke inside logical card container |

---

## 9. Table with Filter and Sort (Work Queue & Directory Tables)

- **WAI-ARIA APG Patterns:** *Table* (with *Sortable Columns*: `<th scope="col" aria-sort="ascending" | "descending" | "none">`), *Disclosure* / *Dialog* for filter controls, and *Menu Button* for per-row overflow actions.
- **Keyboard Model:**
  - Focus order: Section heading → Count tiles (§10, if queue page) → Search input → Filter button/controls → Clear filters (when active) → Table header sort buttons (left-to-right / start-to-end) → Row identity link / row actions → Pagination / `"See all"` link.
  - **Sorting:** Clicking or pressing `Enter`/`Space` on a column header `<button>` toggles sort (`none → ascending → descending`, or `asc ↔ desc`), updates `aria-sort` on the parent `<th>`, preserves focus on the header button, and updates the polite live region (`"Sorted by <Column>, ascending"`).
  - **Filtering & Search:** Typing in the search input (debounced) or applying a filter control updates rows and announces the new count via `<div role="status" aria-live="polite">`: `"Showing <N> of <M> items"` (or `"No items match your filters"` with a focusable `"Clear filters"` button).
  - **Row actions:** Overflow `...` trigger is `≥ 44 × 44 px` with `aria-haspopup="menu"`, `aria-expanded`, `aria-label="Actions for <Row name>"`; menu supports `ArrowDown`/`ArrowUp`/`Home`/`End`/`Enter`/`Escape` and returns focus to the row's action button on close.
  - **Scrollable wide table (desktop only, if secondary columns overflow):** Wrapped in `<div tabIndex={0} role="region" aria-label="<Table title>">` so keyboard users can scroll with arrow keys (WCAG 2.1.1).
- **Touch Model:**
  - Every sort header button, filter button, search input, clear button, row link, and row action button is `min-height: 44px` (`min-width: 44px` for icon triggers).
  - Status pills display **icon + text + colour** (never colour alone) and do not intercept taps meant for the row link.
- **Screen Reader Announcements:**
  - `<table>` has `aria-labelledby={headingId}` (or `<caption>`).
  - First identifying cell uses `<th scope="row">` so screen readers announce row context when navigating columns.
  - Sortable headers announce `"<Column>, sort ascending, column header, button"`.
  - Live status region announces filter/sort/count updates and partial-source warnings; error state announces via `role="alert"` with a `Retry` button.
- **Responsive Layout (390 px, 834 px, 1112 px, 1440 px, 200% Zoom, 320 CSS px):**
  - `1440 px` & `1112 px`: Full multi-column `<table>`, filter bar inline in card header.
  - `834 px`: Compact `<table>` if ≤ 4 primary columns fit with zero page overflow; otherwise stacked card rows.
  - **`390 px`, `200% zoom` (`640 px`), and `320 CSS px`:** Rows **stack into structured cards** (`<ul><li><article><dl>…</dl></article></li></ul>`) containing the **exact same information in the exact same column order** as the desktop table, with **zero sideways scrolling** for primary columns. Sort control switches to an accessible `<label> + <select>` (≥ 44 px tall) above the stacked list so phone and 200%-zoom users keep full sorting capability!
- **RTL:** Columns flow right-to-left naturally in HTML `<table>`; `text-align: start` for text, `text-align: end` with `<bdi>` for numbers; stacked `<dl>` rows place `<dt>` at `inline-start` and `<dd>` at `inline-end`.
- **Reduced Motion:** Row hover highlights and sort icon changes snap without transition; skeleton pulse stops.
- **Forced Colours:** Table borders `1px solid CanvasText`, status pills `1px solid CanvasText` + icon, sorted header indicator uses `Highlight` / `CanvasText` chevron, stacked cards have `1px solid CanvasText` border.

---

## 10. Count Tiles (Queue Filter Tiles)

- **WAI-ARIA APG Pattern:** *Toggle Button* (`<div role="group" aria-label="<Queue> status filters">` containing `<button type="button" aria-pressed={isSelected}>` tiles).
- **Keyboard Model:**
  - `Tab` / `Shift+Tab` move across the 4 count tiles (e.g., `Total`, `Pending`, `Open`, `Closed`).
  - `Enter` or `Space` activates the focused tile: sets `aria-pressed="true"` on the active tile and `"false"` on siblings (single-select filter; activating an already-pressed status tile other than `Total/All` toggles back to `Total/All`), updates URL query (`?status=pending`), and filters the table beneath.
  - Focus stays on the activated tile (never jumps away unexpectedly).
- **Touch Model:**
  - Each tile is a full-card `<button>` (`min-height: 76px`, always well above the 44 px floor) with clear active border + check/dot icon + bold label.
- **Screen Reader Announcements:**
  - Each tile: `"Pending, 12, toggle button, not pressed"` → on activation: `"pressed"` + polite live region (`role="status"`): `"Filtered to Pending: showing 12 items"`.
  - When a count source fails: tile reads `"Pending, Unavailable, toggle button"` (never `"0"`).
- **Responsive Layout:**
  - `1440 px` & `1112 px`: 4 tiles in 1 row (`repeat(4, minmax(0, 1fr))`).
  - `834 px` & `390 px`: 2×2 grid (`repeat(2, minmax(0, 1fr))`).
  - `200% zoom` (`640 px`): 2×2 grid.
  - `320 CSS px`: 2×2 grid if compact numbers fit, or 1-column stack (`minmax(0, 1fr)`) if text would overflow; zero horizontal scroll.
- **RTL:** Tile content aligns `start` (or centered consistently); status icon on `inline-start`, active checkmark on `inline-end`.
- **Reduced Motion:** Active border/elevation changes snap instantaneously.
- **Forced Colours:** Pressed tile uses `border: 3px solid Highlight; outline: 2px solid Highlight` (and explicit active icon/label) so pressed state is unmistakable when pastel/tinted backgrounds are removed.

---

## 11. Board (Pipeline / Kanban: School Rollout, Leads, Content Pipeline)

- **WAI-ARIA APG Patterns:**
  - Board container: `<section aria-labelledby={boardTitleId}>`.
  - Each stage column: `<section aria-labelledby={colHeadingId}>` containing heading (`<h3><Stage name> (<count>)</h3>`) and a semantic `<ul role="list">` of cards (`<li><article>`).
  - Card movement (non-drag primary mechanism, WCAG 2.5.7 Dragging Movements): WAI-ARIA APG *Menu Button* (`<button type="button" aria-haspopup="menu" aria-expanded aria-controls>` labelled `"Move <Card title> to…"`) opening a `<div role="menu">` of valid destination stage `<button role="menuitem">` options (excluding the current stage, or marking current stage `aria-disabled="true"`).
  - Pointer drag-and-drop (optional progressive enhancement on fine pointers only): NEVER the sole way to move a card.
- **Keyboard Model:**
  - Focus order: Board toolbar / stage selector (on phone) → Column 1 heading → Card 1 link/title → Card 1 `"Move to"` menu button → Card 2 … → Column 2 …
  - Opening `"Move to"` menu: `Enter` / `Space` / `ArrowDown` opens the menu and moves focus to the first destination stage `role="menuitem"`.
  - Inside `"Move to"` menu: `ArrowDown` / `ArrowUp` move between target stages (wrapping); `Home` / `End` jump to first / last stage; `Enter` / `Space` triggers the move; `Escape` or `Tab` closes the menu and returns focus to the card's `"Move to"` button without moving the card.
  - **Optional direct keyboard move shortcut:** While focus is on a card's `"Move to"` button, `Alt+ArrowRight` (move to next stage) / `Alt+ArrowLeft` (move to previous stage) — mirrored in RTL — executes the same move handler when a valid adjacent stage exists.
  - **Focus after move:** After the move completes (optimistically or on server confirmation), focus moves programmatically to the **moved card's `"Move to"` button (or card title) in its new destination column**, scrolling it into view (`scroll-margin-block-start` respected), so the keyboard/SR user stays anchored to their card and can immediately continue working.
  - **Failure rollback:** If the server rejects the move, the card returns to its original stage, focus follows the card back, and a `role="alert"` message announces `"Could not move <Card title> to <Stage>. Returned to <Original stage>."` with a retry option.
- **Touch Model:**
  - Every card's `"Move to"` button is `≥ 44 × 44 px` with clear text (`"Move to"`) + icon.
  - Tapping `"Move to"` on `< 834 px` opens a bottom-sheet action menu (`role="menu"` inside a focus-trapped sheet or anchored menu with ≥ 44 px stage buttons) so moving cards one-handed on a phone is effortless.
  - Priority pills show icon + text + colour (never colour alone).
- **Screen Reader Announcements:**
  - Column landmark: `"<Stage name>, <N> items, region"`.
  - Card `"Move to"` trigger: `"Move <Card title> to…, button, collapsed, has popup menu"`.
  - Menu item: `"Move to <Destination stage>, menu item"`.
  - **Move announcement:** Single `<div role="status" aria-live="polite" aria-atomic="true" className="sr-only">` announces: `"Moved <Card title> from <Source stage> to <Destination stage>. <Destination stage> now has <N> items."`
- **Responsive Layout:**
  - `1440 px`: All stage columns (typically 3–4) displayed side-by-side (`grid-template-columns: repeat(N, minmax(260px, 1fr))`), zero document horizontal scroll.
  - `1112 px`: 3–4 columns side-by-side if `≥ 220 px` each, or 2×2 grid / stage tabs.
  - **`834 px`, `390 px`, `200% zoom`, `320 CSS px`:** Never force a sideways-scrolling multi-column board on a phone! Render an accessible **Stage filter/tab strip** (showing each stage name + count, ≥ 44 px targets) above a single-column vertical list of cards in the active stage (OR collapsible stage accordions), so every card is full-width, readable, and movable to any other stage via `"Move to"` with zero horizontal scroll.
- **RTL:** Stage columns flow right-to-left (Stage 1 on the right → final stage on the left); `Alt+ArrowLeft` advances to the next stage in RTL, `Alt+ArrowRight` moves to the previous stage; card `"Move to"` menu aligns to `inline-end`.
- **Reduced Motion:** Card transitions, menu opens, and column highlight pulses are disabled; card moves appear cleanly in the target column.
- **Forced Colours:** Columns have `1px solid CanvasText`; cards have `1px solid CanvasText`; priority pills have `1px solid CanvasText` + icon; focused/selected menu item uses `Highlight` / `HighlightText`.

---

## 12. Tabs (Settings: District Settings, Sponsor Settings, Operator Account)

- **WAI-ARIA APG Pattern:** *Tabs (Manual Activation)* (`role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, roving `tabIndex={selected ? 0 : -1}`, paired with `<div role="tabpanel" id={panelId} aria-labelledby={tabId} tabIndex={0}>`).
  - Manual activation (`Arrow` moves focus, `Enter`/`Space` activates) is specified because each tab has its **own URL address** (e.g., `?tab=security` or `/settings/security`) and may trigger a route/data load; if all panel data is already loaded client-side, instant activation with `router.replace` is acceptable ONLY if focus never drops off the active `role="tab"` during URL sync.
- **URL Addressability (BRIEF §3 & Prompt Phase B.5):**
  - Every tab maps to a canonical URL (`?tab=<slug>` or nested path segment). Direct navigation, page reload, browser Back/Forward, and shared links open that exact tab with `aria-selected="true"`.
- **Keyboard Model:**
  - `Tab` enters the `tablist` and lands ONLY on the currently selected tab (`tabIndex={0}`); non-selected tabs have `tabIndex={-1}`.
  - `ArrowRight` (next tab in LTR; previous in RTL) and `ArrowLeft` (previous in LTR; next in RTL) move focus between tabs, wrapping at ends.
  - `Home` / `End` move focus to the first / last tab.
  - `Enter` / `Space` activates the focused tab, updates URL, updates `aria-selected="true"`, and keeps focus on the newly active tab.
  - Pressing `Tab` from the active tab moves focus into the active `role="tabpanel"` (first interactive control inside, or the panel container if it contains no focusable controls).
  - Settings rows inside panel: one labelled control per row (`<label htmlFor>` + `<input>`/`<select>`/`<button role="switch" aria-checked>`), helper text linked via `aria-describedby`, Save/Cancel buttons at bottom.
- **Touch Model:**
  - Each tab button has `min-height: 44px` and horizontal padding `≥ 16 px`.
  - If tabs exceed viewport width at `320–390 px`, the `tablist` either wraps cleanly (`flex-wrap: wrap`, preferred for ≤ 4–5 settings tabs so all tabs stay visible without hidden overflow) OR scrolls horizontally inside a contained strip with active tab scrolled into view (`scrollIntoView({ inline: "nearest" })`) without causing document horizontal overflow.
  - Every settings row control (toggle switch, setup button, save button) is `≥ 44 × 44 px`.
- **Screen Reader Announcements:**
  - Tablist: `"<Page> settings, tab list"`.
  - Tab: `"Security, tab, selected, 4 of 4"` (or `"not selected, 2 of 4"`).
  - Tabpanel: `"Security, tab panel"`.
  - Settings save/error outcomes: Polite `<div role="status" aria-live="polite">` for `"Settings saved"`; `role="alert"` for validation or server errors with focus moved to the error summary or first invalid field (`aria-invalid="true"`).
- **Responsive Layout:**
  - `1440 px` & `1112 px`: Horizontal tab strip with bottom active indicator (`2px` border) above single-column or 2-column settings card; each row has label + description on `inline-start`, single action/control on `inline-end`.
  - `834 px`: Horizontal tab strip; single-column settings rows.
  - `390 px`, `200% zoom`, `320 CSS px`: Tabs wrap cleanly into 2 rows if needed (zero document scroll); settings rows stack label/description above the full-width or start-aligned `≥ 44 px` control.
- **RTL:** Tab order flows right-to-left (`ArrowLeft` = next tab, `ArrowRight` = previous tab); settings row label on right (`inline-start`), control on left (`inline-end`).
- **Reduced Motion:** Active tab underline indicator and switch thumbs snap without transition.
- **Forced Colours:** Active tab gets `border-bottom: 3px solid Highlight; outline: 1px solid Highlight`; `role="switch"` thumb/track gets explicit `2px solid ButtonText` and `Highlight` fill when `aria-checked="true"`.

---

## 13. Mobile App Admin Component (`AdminWorkspace.jsx`)

No admin dashboard is added to the mobile app (BRIEF §8 choice 5). The single existing embeddable native component (`apps/mobile/src/marketing/approved-family/src/native/AdminWorkspace.jsx`) is brought in line with D14 in Phase B item 7:

- **Tokens (D1):** Cool white page ground, white card surfaces, violet-tinted ink (`#1F1A2E` / D1 ink), ink primary actions (Retry button), violet selection/focus accent, hairline border tokens, body text ≥ `16 pt` (`17 pt` kept).
- **Touch targets:** Search `TextInput` (`minHeight: 48`), optional clear-search `Pressable` (`44 × 44 pt`), every queue item `Pressable` (`minHeight: 56`, always `≥ 44 pt`), Retry `Pressable` (`minHeight: 44`, `minWidth: 44`).
- **Screen readers (VoiceOver & TalkBack):**
  - Header title: `accessibilityRole="header"`.
  - Notice banner: `accessibilityRole="alert"` when warning/error notice, or grouped readable text.
  - Search input: `accessibilityRole="search"`, `accessibilityLabel={labels.search}`, plus a polite live region (`accessibilityLiveRegion="polite"`) announcing filtered match count when search is non-empty.
  - Queue items: `accessibilityRole="button"`, explicit composite `accessibilityLabel` combining title, subtitle, and status (so TalkBack/VoiceOver announce one cohesive item), and `accessibilityHint` from injected `labels`.
  - Retry button: `accessibilityRole="button"`, explicit `accessibilityLabel={labels.retry}`.
- **RTL & Reduced Motion:** Uses `start`/`end` alignment (`I18nManager.isRTL` safe, no physical `left`/`right` margins); no custom motion to suppress.

---

## 14. Gaps Today (Verified Code & Local Runtime Audit)

Audited at `integration/platform-redteam-2026-12-13` (`ac94ee19`) across `apps/web`, `apps/platform-admin`, and `apps/mobile`.

### 14.1 Web Admin Shells (`OrgShell` / `OrgChrome`, `AdminConsoleShell`, `AdminResponsiveNav`, `AdminJumpPalette`, `AdminNotificationsBell`, `Topbar`, `Popover`, `SponsorDashboard`)

| # | Area | Gap | Exact Location (`file:line`) |
| --- | --- | --- | --- |
| **G-01** | Sidebar / Rail (`AD-5`) | `OrgChrome` has a fixed `234px`/`220px` sidebar with no collapse-to-icon-rail toggle, no icon-rail mode, no collapsible sub-groups, no Pinned group, and no per-(person, org) persistence. | `apps/web/src/components/admin/v2/shell/OrgChrome.tsx:104-108`, `apps/web/src/components/admin/v2/shell/shell.module.css:16-26,154-168` |
| **G-02** | Sidebar / Rail (`AD-5`) | `AdminRailNav` groups are static `<h2>` headings (not collapsible), has no user collapse-to-rail toggle, no Pinned group, and no persistence; links are `min-h-[36px]` (`≥1024px`) / `min-h-[40px]` (drawer), below the 44 px floor. | `apps/web/src/components/admin/shell/AdminRailNav.tsx:25-45,69-77,93-94` |
| **G-03** | Sidebar / Rail (`AD-5`) | `AdminResponsiveNav` persists group collapse per `(role, orgId)` only (not per person), has no desktop collapse-to-rail toggle, no Pinned group, uses a `<768px` bottom tab bar instead of `<1112px` drawer; More sheet close button is `size-9` (`36×36 px`, under 44 px) and uses physical `ml-auto` (breaks RTL). | `apps/web/src/components/shell/AdminResponsiveNav.tsx:63,129-201,249-256` |
| **G-04** | Breakpoints | Drawer threshold is inconsistent and does not match D14's `<1112px` rule: `OrgChrome` switches at `≤1060px`, `AdminNavDrawer` at `<834px`, `AdminResponsiveNav` at `<768px`. | `apps/web/src/components/admin/v2/shell/shell.module.css:163`, `apps/web/src/components/admin/shell/AdminNavDrawer.tsx:28`, `apps/web/src/components/shell/AdminResponsiveNav.tsx:201` |
| **G-05** | Drawer & Triggers | `OrgChrome` menu, scope, help, and account triggers omit `aria-expanded` and `aria-controls`; navigation drawer renders inside centered `Modal` instead of an edge-anchored drawer. `AdminNavDrawer` open and close buttons are `size-10` (`40×40 px`, under 44 px). | `apps/web/src/components/admin/v2/shell/OrgChrome.tsx:111-114,128-141`, `apps/web/src/components/admin/shell/AdminNavDrawer.tsx:35,50` |
| **G-06** | Jump Palette (`AD-6`) | `AdminJumpPalette` trigger collapses to icon-only below `1250px` in `OrgChrome` (and `<768px` elsewhere), so no visible search field shows at 1112 px or 834 px. | `apps/web/src/components/shell/AdminJumpPalette.tsx:366-370`, `apps/web/src/components/admin/v2/shell/shell.module.css:154-160` |
| **G-07** | Jump Palette (`AD-6`) | `AdminJumpPalette` has **no polite live region announcing total result count**; nests focusable `<button>` inside `role="option"` `<li>` (APG violation); omits `aria-autocomplete="list"`; hard-codes `aria-expanded="true"` even with 0 results; omits `Home`/`End` keys; only scrolls active option into view when `workspace` prop is truthy. | `apps/web/src/components/shell/AdminJumpPalette.tsx:300-302,334-352,381-395,407-410,426-458` |
| **G-08** | Notifications (Web) | `AdminNotificationsBell` trigger is `size-10` (`40×40 px`) outside `OrgChrome`, uses deprecated `aria-haspopup="true"`, omits `aria-controls`; popover has **no `role="dialog"`, no accessible name, no focus capture or trap, Escape does NOT restore focus to the bell**, unavailable state has **no Retry button**, and no arrow-key list navigation. | `apps/web/src/components/admin/AdminNotificationsBell.tsx:31-45,60-68,80-134` |
| **G-09** | Profile Menu (Web) | `Popover` sets `role="menu"` without `ArrowDown`/`ArrowUp`/`Home`/`End` or initial item focus, and `AdminConsoleTopbar`/`Topbar` place non-menu identity `<div>` inside `role="menu"` (APG violation); triggers are `size-10` (`40×40 px`, under 44 px). | `apps/web/src/components/primitives/Popover.tsx:70-79`, `apps/web/src/components/admin/shell/AdminConsoleTopbar.tsx:76-105`, `apps/web/src/components/shell/Topbar.tsx:90-119,139` |
| **G-10** | Sponsor Console (`AD-8` to `AD-13`) | `/admin/sponsor` renders a **nested `<main>` inside the layout's `<main id="main">`**; filed under `admin.nav.billing` and missing from `v2/sections.ts`; failed load has no Retry button; number input (`py-1`), checkbox, and Export CSV link (`py-2`, no `focus-visible`) are `<44 px`; impact table uses `overflow-x-auto` with no keyboard scroll region, no `scope="col"`, physical `text-left`/`pr-4` (breaks RTL), and scrolls sideways at 390 px. | `apps/web/src/app/admin/sponsor/page.tsx:20`, `apps/web/src/components/shell/nav-config.tsx:149`, `apps/web/src/components/admin/v2/sections.ts:23-77`, `apps/web/src/components/admin/SponsorDashboard.tsx:155-163,191-196,255-271,295-334` |
| **G-25** | Scope Switcher (Web) | `AdminScopeSwitcher` trigger uses `py-2` (`~34 px`, under 44 px); Escape closes **without returning focus to the trigger**; `ul[role="listbox"]` nests focusable `<button>` elements inside `role="option"` `<li>` items (APG violation) and lacks `ArrowDown`/`ArrowUp`/`Home`/`End` keyboard navigation. | `apps/web/src/components/admin/AdminScopeSwitcher.tsx:37-39,74,81-104` |

### 14.2 Platform Admin Shells (`PlatformShell`, `PlatformTopbar`, `PlatformSidebar`, `PlatformNavDrawer`, `CommandPalette`, `NotificationsMenu`, `PlaneFrame`)

| # | Area | Gap | Exact Location (`file:line`) |
| --- | --- | --- | --- |
| **G-11** | Platform Sidebar & Rail (`AD-5`) | `PlatformSidebar` persists collapse per `role` only (not per operator/person), has no desktop collapse-to-rail toggle, no Pinned group, drawer breakpoint is `<834px` instead of `<1112px`; group toggle omits `aria-controls` and is ~28 px tall; nav links are `min-h-9` (`36 px`, under 44 px); icon-rail labels rely **only on native `title` (hover-only, invisible on keyboard focus)**; icons omit `aria-hidden`; sign-out button is `h-8` (`32 px`). | `apps/platform-admin/src/components/shell/PlatformSidebar.tsx:38,118,139-148,171-186,217-222` |
| **G-12** | Platform Drawer | `PlatformNavDrawer` menu trigger is `h-10 min-w-10` (`40×40 px`) and omits `aria-controls`; drawer close button is `h-9 w-9` (`36×36 px`) with no `focus-visible` ring. | `apps/platform-admin/src/components/shell/PlatformNavDrawer.tsx:46,60` |
| **G-13** | ControlPlane `PlaneFrame` | `collapsed` and `density` state are React-only (never persisted); collapsed rail labels rely **only on `title` (hover-only, not shown on focus)**; `PlaneFrame.module.css` has no `@media (forced-colors: active)` or `@media (prefers-reduced-motion: reduce)` rules; bell is a plain `<Link>` with no unread count or panel. | `apps/platform-admin/src/components/shell/PlaneFrame.tsx:101-106,148-157,230-232`, `apps/platform-admin/src/components/shell/PlaneFrame.module.css:1-124` |
| **G-14** | Platform Topbar & Palette (`AD-6`) | `PlatformTopbar` search trigger is `h-10` (`40 px`, under 44 px), shows its visible text field **only at `2xl:` (`≥1536px`)** (icon-only even at 1440 px), omits `aria-haspopup="dialog"`, `aria-expanded`, and `aria-keyshortcuts`; global `⌘K` listener does not guard against an already-open `[aria-modal="true"]`. In `CommandPalette`, search icon omits `aria-hidden`, option rows lack `min-h-[44px]`, and there is no visible Close button for touch users. | `apps/platform-admin/src/components/shell/PlatformTopbar.tsx:68-77,106-116`, `apps/platform-admin/src/components/shell/CommandPalette.tsx:88-106,127` |
| **G-15** | Platform Notifications | `NotificationsMenu` bell is `h-10 w-10` (`40×40 px`) and omits `aria-controls`; panel uses `role="region"` despite `aria-haspopup="dialog"` on the bell; hand-rolled Tab trap does not `inert` background or lock scroll; mark-read, dismiss, and settings buttons are `h-8 w-8` (`32×32 px`), and `Mark all`/`Retry`/`View all` are `<44 px` without `focus-visible` rings. | `apps/platform-admin/src/components/shell/NotificationsMenu.tsx:123-139,268-275,301-318,388-406,436-452` |
| **G-16** | Platform Profile Menu | `OperatorMenu` trigger is `h-10 w-10` (`40×40 px`) and omits `aria-controls`; Escape closes **without returning focus to the trigger**; `role="menu"` lacks `ArrowDown`/`ArrowUp`/`Home`/`End` and initial focus, places static identity `<div>` inside `role="menu"`, and menu items lack `min-h-[44px]` and `focus-visible` styles. | `apps/platform-admin/src/components/shell/PlatformTopbar.tsx:162-241` |

### 14.3 Charts, KPI Cards, Tables, Count Tiles, Board, Tabs, & Mobile `AdminWorkspace.jsx`

| # | Area | Gap | Exact Location (`file:line`) |
| --- | --- | --- | --- |
| **G-17** | Charts — Input (`AD-17`) | Both production chart kits (`AdminCharts.tsx`, `charts.tsx`) are static server SVGs: **zero keyboard navigation (`Arrow`/`Home`/`End`), zero tap point selection, no persistent readout bar, no polite live region**. `CommandChart.tsx` adds a range input on `trend` only (no tap on SVG, no keyboard/tap on `donut` or `bars`). | `apps/web/src/components/admin/charts/AdminCharts.tsx:133-495`, `apps/platform-admin/src/components/ui/charts.tsx:141-411`, `apps/platform-admin/src/components/dashboard/CommandChart.tsx:9-68` |
| **G-18** | Charts — Table Toggle & Semantics (`AD-17`) | `"View as table"` is an uncontrolled `<details><summary>` (`~20–24 px` tall, under 44 px) whose state is **never remembered**; `charts.tsx` table wrapper lacks `overflow-x-auto`, `tabIndex={0}`, `role="region"` and uses physical `text-left` (breaks RTL); both kits omit `<th scope="row">`. | `apps/web/src/components/admin/charts/AdminCharts.tsx:61-107`, `apps/platform-admin/src/components/ui/charts.tsx:84-132`, `apps/platform-admin/src/components/dashboard/CommandChart.tsx:70-81` |
| **G-19** | Charts — Kinds, Type Scale & Forced Colours (`AD-17`) | No radial gauge/progress ring or KPI sparkline exists; chart labels/legends use `text-xs` (`12 px`); neither kit has `@media (forced-colors: active)` styles; legend swatches (`charts.tsx:232,395`) and horizontal bar fills (`AdminCharts.tsx:355-359`, `charts.tsx:290-292`) rely on CSS background colours that disappear in forced colours. | `apps/web/src/components/admin/charts/AdminCharts.tsx:260-292,353-360,460-478`, `apps/platform-admin/src/components/ui/charts.tsx:221-237,288-295,386-401` |
| **G-20** | KPI Cards (`AD-3`, `AD-15`) | `AdminPrimaryKpiCard` nests an interactive `<details><summary>` (`min-h-6` = 24 px) **inside** the `<Link>` of `AdminInteractiveCard` (`nested-interactive` violation). Both KPI cards colour all positive deltas green regardless of polarity; `PrimaryKpiCard` strips the sign via `Math.abs` while hiding the arrow (`aria-hidden`), leaving screen readers with `"12%"` and no direction! | `apps/web/src/components/admin/dashboard/AdminPrimaryKpiCard.tsx:51-57,89-101,120-128`, `apps/web/src/components/admin/ui/AdminInteractiveCard.tsx:58`, `apps/platform-admin/src/components/dashboard/PrimaryKpiCard.tsx:42,58-68,90-97` |
| **G-21** | Tables & Queues | `AdminRoleWorkQueue` and `RoleWorkQueue` switch to stacked cards only at `<sm` (`<640px`), so at `640–833px` (200% zoom) the table overflows horizontally; status pills lack status icons; no filter/sort controls on home queues. `AdminDataGrid` sort headers sit inside `h-9` (`36 px`, under 44 px) with no polite sort announcement; platform `AdminDataGrid` row action menu button is `26×26 px` and mobile card actions are `min-h-[32px]`. | `apps/web/src/components/admin/dashboard/AdminRoleWorkQueue.tsx:33,82-125`, `apps/platform-admin/src/components/dashboard/RoleWorkQueue.tsx:27,71-106`, `apps/web/src/components/admin/ui/AdminDataGrid.tsx:223-242`, `apps/platform-admin/src/components/ui/AdminDataGrid.tsx:444-454,545,632` |
| **G-22** | Count Tiles | `AdminStatStrip` and `StatStrip` render static `<dl>`/`<div>` tiles — not filter `<button aria-pressed>` controls. | `apps/web/src/components/admin/ui/AdminStatStrip.tsx:89-120`, `apps/platform-admin/src/components/ui/StatStrip.tsx:63-87` |
| **G-23** | Board & Tabs | No accessible Kanban/pipeline board exists yet. Existing `role="tablist"` widgets lack roving `tabIndex`, `ArrowLeft`/`ArrowRight`/`Home`/`End`, `aria-controls`, and `role="tabpanel"`; `DistrictReadinessClient` tabs have no URL address; `AdminDataGrid` tabs are `~34 px` tall (under 44 px). | `apps/platform-admin/src/components/ui/AdminDataGrid.tsx:349-367`, `apps/web/src/components/admin/district-readiness/DistrictReadinessClient.tsx:233-251` |
| **G-24** | Mobile `AdminWorkspace.jsx` | Uses warm cream/forest marketing theme (`paper: "#FFFAF1"`, `ink: "#143F35"`, `cream: "#FFF3DA"`) instead of D1 tokens; row `Pressable` lacks composite `accessibilityLabel`/`accessibilityHint` and explicit `minHeight: 44`; Retry button lacks `accessibilityLabel` and uses violet instead of ink; search input lacks `accessibilityRole="search"` and live match count for non-empty results. | `apps/mobile/src/marketing/approved-family/src/native/AdminWorkspace.jsx:3,61,75-166`, `apps/mobile/src/marketing/approved-family/src/native/theme.js:3-14` |

### 14.4 Live Local-Runtime Measurements (`apps/web` & `apps/platform-admin`, Local Dev Only)

Measured against local `apps/web` (`http://127.0.0.1:3000`, `AdminConsoleShell` path with `admin-svc` unset) and local `apps/platform-admin` (`http://127.0.0.1:3200`, `NEXT_PUBLIC_PLATFORM_FIXTURES=true` with 3 real rendered charts) via headless Chromium at `ac94ee19` (zero staging calls):

| Surface & Width | Overflow (px) | `<main>` / Nested | Chart SVGs / Interactive | Targets `< 44 px` | Live-Measured Sub-44 px Examples (`w × h px`) & Source |
| --- | --- | --- | --- | --- | --- |
| `web` `/admin` (District) @ 1440 / 1112 | `0` / `0` | `1` / `0` | `0` / `0` (AD-22) | `50` / `50` | Logo link `69×28` (`AdminConsoleTopbar.tsx:58`), `Jump to…` `142×38` (`AdminJumpPalette.tsx:366` `md:py-2`), `Notifications` `40×40` (`AdminNotificationsBell.tsx:68`), all sidebar nav links `227×36` (`AdminRailNav.tsx:93`), period links `68–99×36` (`AdminPeriodRange.tsx:23`), methodology `<summary>` `34×22` (`AdminPrimaryKpiCard.tsx:92`) |
| `web` `/admin` (District) @ 834 | `0` | `1` / `0` | `0` / `0` | `18` | Logo `69×28`, `Jump to…` `142×38`, `Notifications` `40×40`, all 5 period links `68–99×36` |
| `web` `/admin` (District) @ 640 (200% zoom) / 390 / 320 | `0` / `0` / `0` | `1` / `0` | `0` / `0` | `17` / `17` / `17` | `Open navigation` `40×40` (`AdminNavDrawer.tsx:35`), `Notifications` `40×40`, all 5 period links `68–99×36`, methodology `<summary>` `34×22` |
| `web` `/admin/sponsor` @ 1440 / 390 | `0` / `0` | **`2` / `1` (nested!)** | `0` / `0` | `35` / `2` | **Confirmed nested `<main>` (`apps/web/src/app/admin/sponsor/page.tsx:20` inside `layout.tsx`)**; `Open navigation` `40×40`, `Notifications` `40×40`, sidebar links `227×36` |
| `platform-admin` `/platform` @ 1440 / 1112 | `0` / `0` | `1` / `0` | **`3` / `0`** | `79` / `79` | Brand link `229×32` (`PlatformTopbar.tsx:88`), `Jump to…` `78×40` (icon-only chip even at 1440 px, `PlatformTopbar.tsx:111-114`), `Notifications` `40×40`, `Operator menu` `40×40`, group toggles `239×30` (`PlatformSidebar.tsx:144`), sidebar links `239×37` (`PlatformSidebar.tsx:177`), breadcrumb link `79×15` (`WorkflowNav.tsx:34`), period links `66–80×30` (`DashboardToolbar.tsx:45`), `Refresh` `96×36` (`RefreshButton.tsx:33`), **`View as table` `<summary>` `248×18`** (`charts.tsx:104`), drill links `97×18` (`InsightPanel.tsx:98`) |
| `platform-admin` `/platform` @ 834 | `0` | `1` / `0` | **`3` / `0`** | `73` | Icon-rail links `59×36` (with hover-only `title`), `Jump to…` `78×40`, `Notifications` `40×40`, `Operator menu` `40×40` |
| `platform-admin` `/platform` @ 640 (200% zoom) / 390 / 320 | `0` / `0` / `0` | `1` / `0` | **`3` / `0`** | `22` / `21` / `17` | `Menu` `85×40` / `40×40` (`PlatformNavDrawer.tsx:46`), `Jump to…` `40×40`, `Notifications` `40×40`, `Operator menu` `40×40`, breadcrumb `79×15`, period links `66–80×30`, `Refresh` `96×36`, `View as table` `248×18`, drill links `97×18` |

Key additional `file:line` gaps surfaced directly by the local live measurements:
- `apps/web/src/components/shell/AdminJumpPalette.tsx:366`: `md:size-auto md:py-2` shrinks the trigger height from `44 px` to `38 px` at `≥ 768 px`.
- `apps/web/src/components/admin/dashboard/AdminPeriodRange.tsx:23`: Period links use `min-h-[36px]` (`36 px` tall at every viewport).
- `apps/web/src/components/admin/shell/AdminConsoleTopbar.tsx:58` & `apps/platform-admin/src/components/shell/PlatformTopbar.tsx:88`: Topbar brand home links measure `69×28 px` and `229×32 px`.
- `apps/platform-admin/src/components/shell/WorkflowNav.tsx:34`: Breadcrumb root link measures `79×15 px`.
- `apps/platform-admin/src/components/dashboard/DashboardToolbar.tsx:45`, `RefreshButton.tsx:33`, `InsightPanel.tsx:98`: Period links (`30 px`), Refresh button (`36 px`), and panel drill links (`18 px`) are all below 44 px.

---

## 15. Phase B Test Plan

### 15.1 Spec Inventory, Playwright Configs, and CI Lanes

Per `lead-status.md` ("D14 · Lanes" and "Notes for Phase A"), the web browser project (`ui-chromium` in `e2e/playwright.config.ts:147`) matches only `e2e/tests/ui/*.ui.spec.ts`, and `scripts/ci/__tests__/e2e-heavy-isolation.test.mjs` requires every `tests/ui/*.ui.spec.ts` file to be enumerated in `.github/workflows/e2e.yml`. Platform-admin specs run against `@aivo/platform-admin` via `e2e/playwright.plane.config.ts` (`testDir: "./tests/plane"`), which is not yet wired in any CI workflow (AD-21).

| Spec File | Playwright Config & Project | Consoles / Routes Covered | What It Proves | How We Confirm It Fails on Base (Flag-Off / Unpatched) |
| --- | --- | --- | --- | --- |
| `e2e/tests/ui/admin-input-shell.ui.spec.ts` | `e2e/playwright.config.ts` (`ui-chromium`) | District (`/admin`, `/admin/district/overview`), School (`/admin`), Sponsor (`/admin/sponsor`) at `390`, `834`, `1112`, `1440 px`, `200% zoom` (`640×512`), `320 px`, and Arabic (`ar`, `dir="rtl"`) | Skip link reaches `#main`; keyboard walk reaches every visible control in visual order with visible focus ring and non-obscuration; sidebar collapses to icon rail (`≥1112px`) and persists per `(person, org)` across reload; rail icons have accessible names and show visible tooltip on `:focus-visible` (not hover-only); `<1112px` drawer traps focus, inerts background, closes on `Escape`, and returns focus to menu trigger; `aria-current="page"` unique; visible top-bar search field and `Ctrl+K`/`⌘+K` open palette, live region announces result count, arrows/`Home`/`End`/`Enter` work, `Escape` returns focus; notifications and profile menus trap/return focus and meet ≥44 px targets; reduced motion & forced colours pass; zero horizontal scroll. | Run against untouched base (`AIVO_FEATURE_ADMIN_DASHBOARDS_V3` off / pre-Phase B): fails because `OrgChrome` has no collapse-to-rail toggle (`G-01`), menu button omits `aria-expanded` (`G-05`), `AdminJumpPalette` lacks a result-count live region and nests buttons in options (`G-07`), `AdminNotificationsBell` lacks `role="dialog"` / Escape focus restoration (`G-08`), and `/admin/sponsor` renders a nested `<main>` (`G-10`). |
| `e2e/tests/ui/admin-input-charts.ui.spec.ts` | `e2e/playwright.config.ts` (`ui-chromium`) | District, School, and Sponsor homes (populated, empty, partial, unavailable, and suppressed fixture states via Devin's Phase B hermetic fixture mechanism, AD-22) at `390`, `834`, `1440 px`, and Arabic (`ar`) | Every chart kind (trend/area, vertical bars, ranked horizontal breakdown, donut/status mix, radial target gauge) is inspectable by keyboard (`Tab` once into plot, `ArrowRight`/`ArrowLeft`/`ArrowUp`/`ArrowDown`/`Home`/`End`) and by tap (`page.tap` / pointer click) with a persistent visible readout and polite `role="status"` live announcement; null gaps and suppressed sponsor cohorts are explicitly announced and never reported as `0`; `"View as table"` is a `≥44 px` real `<button aria-expanded>` whose state persists across reload and matches chart values 1:1; zero hover-only dependencies; forced-colours SVG contrast/borders intact. | Run against untouched base: fails immediately because `AdminCharts.tsx` renders static server SVGs with no interactive plot focus target, no arrow/tap point readout (`G-17`), and an unpersisted `<details><summary>` table toggle `<44 px` (`G-18`). |
| `e2e/tests/ui/admin-input-patterns.ui.spec.ts` | `e2e/playwright.config.ts` (`ui-chromium`) | Queue page (plan reviews / safety reports), Pipeline board (school rollout), Settings tabs (district & sponsor settings) at `390`, `834`, `1440 px`, `320 px`, `200% zoom`, and Arabic (`ar`) | Count tiles are `<button aria-pressed>` controls that filter the table and announce updated count; sortable columns update `aria-sort` and announce sort order; at `390 px`, `320 px`, and `200% zoom` table rows stack with identical data in identical order and zero sideways scroll; every board card moves via `"Move to"` menu and keyboard (`Enter`/`Space`/arrows/`Alt+Arrow`) with polite move announcement and focus following the moved card; Settings tabs follow WAI-ARIA APG Tabs (roving `tabIndex`, `ArrowLeft`/`ArrowRight` mirrored in RTL, `Home`/`End`, `aria-controls`, `role="tabpanel"`) and each tab has a real URL address surviving reload & Back/Forward; every target `≥44 px`. | Run against untouched base: fails because `AdminStatStrip` tiles are non-interactive `<dl>` blocks (`G-22`), `AdminRoleWorkQueue` scrolls sideways at `640 px` (200% zoom) and lacks sort/filter (`G-21`), no accessible board exists (`G-23`), and existing `role="tablist"` lacks roving tabindex, arrow navigation, and URL persistence (`G-23`). |
| `e2e/tests/ui/admin-input-a11y.ui.spec.ts` | `e2e/playwright.config.ts` (`ui-chromium`) | District, School, Sponsor homes + Queue + Board + Settings at `390`, `834`, `1440 px`, and Arabic (`ar`) | Automated `@axe-core/playwright` WCAG 2.2 AA scan (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) with **zero exclusions** and **zero serious/critical violations**, covering default state, drawer open, palette open, notifications open, profile menu open, chart table view open, and `"Move to"` menu open; also verifies ≥44 px bounding boxes on all interactive controls and no nested-interactive elements on KPI cards. | Run against untouched base: fails on `/admin/sponsor` (`landmark-no-duplicate-main`, `G-10`), `AdminPrimaryKpiCard` (`nested-interactive` `<details>` inside `<a>`, `G-20`), and `<44 px` target assertions on topbar/drawer/chart-table controls (`G-02`, `G-05`, `G-08`, `G-18`). |
| `e2e/tests/plane/admin-input-platform.plane.spec.ts` *(path subject to lead confirmation; see note below)* | `e2e/playwright.plane.config.ts` (`plane` with fixtures + `plane-degraded` with no backends) | Platform home (`/platform`), Leads/Support queue, Pipeline board, Operator account settings at `390`, `834`, `1112`, `1440 px`, `200% zoom`, `320 px`, and Arabic (`ar`) | Proves the identical shell, rail/drawer persistence, visible search trigger + `CommandPalette` (with count announcement & modal guard), `NotificationsMenu` (dialog role, `useFocusTrap`, ≥44 px actions), `OperatorMenu` (Escape focus return), unified chart keyboard+tap readout & persistent `"View as table"`, queue count tiles & stacked 390 px rows, board `"Move to"` keyboard move & announcement, URL-addressed settings tabs, degraded/unavailable Retry flows, and zero-exclusion axe WCAG 2.2 AA scan on `@aivo/platform-admin`. | Run against untouched base (`playwright.plane.config.ts`): fails because `PlatformSidebar` has no collapse toggle and relies on hover-only `title` in icon rail (`G-11`), `PlatformTopbar` hides the visible search field below `1536px` (`G-14`), `OperatorMenu` fails to restore focus on Escape (`G-16`), `NotificationsMenu` uses `32×32 px` icon buttons and `role="region"` (`G-15`), `charts.tsx` has static SVGs with no keyboard/tap readout (`G-17`), and `PrimaryKpiCard` hides delta direction from AT (`G-20`). |

### 15.2 Accompanying Hermetic Unit & Mobile Tests (Phase B)

Per `SHARED-BRIEF.md` ("Tests you must add"), every Phase B code change is also paired with fast hermetic unit tests:
1. **Shared chart interaction hook unit tests** (Vitest + Testing Library): verifies roving index, `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Home`/`End`/`Escape`, RTL direction handling, null-gap and suppressed-cohort announcements, tap selection pinning, and `localStorage` `"View as table"` persistence (including private-mode storage-throw resilience).
2. **Shell state & focus unit tests** (Vitest): verifies per-`(personId, orgId)` rail/group/pinned persistence, rail tooltip visibility on `:focus-visible` and dismissal on `Escape`, palette live-region count updates, and modal-stacking guard on `Ctrl/⌘+K`.
3. **Board & tabs hook unit tests** (Vitest): verifies `"Move to"` menu keyboard loop, focus transfer to moved card, polite announcement text, rollback `role="alert"` on rejected move, and URL-synced roving-tabindex tabs.
4. **Mobile `AdminWorkspace.jsx` Jest test** (`apps/mobile/src/marketing/approved-family/__tests__/AdminWorkspace.test.tsx`): verifies D1 tokens, `≥ 44` target heights on search/rows/retry, explicit `accessibilityLabel`/`accessibilityRole`/`accessibilityLiveRegion`, and RTL-safe layout.

### 15.3 Dependencies for the Lead Before Phase B Tests Run in CI

1. **Web dashboard fixtures (AD-22):** `admin-input-charts.ui.spec.ts` and populated/suppressed assertions on District/School/Sponsor depend on Devin's Phase A fixture proposal landing so `apps/web` can render deterministic populated, empty, partial, unavailable, and suppressed states without backing services.
2. **CI lane enumeration (`e2e.yml`):** When Phase B adds the four `e2e/tests/ui/admin-input-*.ui.spec.ts` files, the lead registers them in `.github/workflows/e2e.yml` (so `e2e-heavy-isolation.test.mjs` stays green).
3. **Platform Playwright CI wiring (AD-21):** Confirm the platform spec path (`e2e/tests/plane/admin-input-platform.plane.spec.ts` under `e2e/playwright.plane.config.ts`) and wire `playwright.plane.config.ts` into CI with the owner-selected platform home flag (choice 4).
