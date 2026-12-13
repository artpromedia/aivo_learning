# Admin dashboards rebuild (D14) — Antigravity report

Date: 2026-12-13
Branch: `integration/platform-redteam-2026-12-13`
Work item: `AG2-9` (behaviour and input on the admin dashboards)

---

## Phase A: Specification, gap audit, and test plan (no product code)

### 1. Commits

- **Starting SHA (base on `integration/platform-redteam-2026-12-13`):** `ac94ee19` (`docs(handoff): open d14 phase a and record its order, lanes and release plan`)
- **Phase A specification commit:** `12057b67` (`docs(admin-dashboards): add d14 interaction spec, gap audit and test plan`)
- **Last commit on `integration/platform-redteam-2026-12-13`:** this report commit (`docs(handoff): add codex d14 sample review notes to phase a report`)
- **Product code changed:** None (Phase A is specification, gap audit, test plan, and read-only sample review only; no visual tokens, Codex sample files, product components, flags, workflows, dependencies, or migrations changed).

### 2. Per work item

#### AG2-9 Phase A · Item 1 — Interaction specification
- **Status:** Closed.
- **What changed:**
  - `docs/agent-handoff/platform-redteam-2026-12-13/admin-dashboards/interaction-spec.md`: complete interaction specification covering global invariants (breakpoints `320`, `390`, `834`, `1112`, `1440 px` + `200% zoom`, `≥ 44 px` adult target floor, `≥ 16 px` body text, `4.5:1` / `3:1` contrast, skip link, non-obscured focus, honest states, RTL, `prefers-reduced-motion`, `forced-colors`) and all required parts: Sidebar (§1), Icon Rail (§2), Navigation Drawer (§3), Top bar search & Command/Jump Palette (§4), Notifications (§5), Profile Menu (§6), KPI Card (§7), unified Chart Interaction Layer + all 6 chart kinds (§8), Table with Filter & Sort (§9), Count Tiles (§10), Board / Pipeline (§11), Settings Tabs (§12), and the mobile app's single embeddable `AdminWorkspace.jsx` component (§13). Names the exact WAI-ARIA APG pattern used for every part.
- **Verification:** Reconciled against `SHARED-BRIEF.md`, `admin-dashboards/BRIEF.md`, `reference/admin-dashboards/README.md` (and all 8 stills), `evidence/admin-dashboards.md` (AD-1 to AD-22), and `lead-status.md` ("D14").
- **What could not be verified:** Physical iOS VoiceOver / Android TalkBack / hardware-keyboard tablet pass (Phase C; no mobile browser device lane in sandbox).

#### AG2-9 Phase A · Item 2 — Gaps today (code + local runtime audit)
- **Status:** Closed.
- **What changed:**
  - `docs/agent-handoff/platform-redteam-2026-12-13/admin-dashboards/interaction-spec.md` (§14): catalogued 25 concrete gaps (`G-01` to `G-25`) with exact `file:line` citations across `apps/web`, `apps/platform-admin`, and `apps/mobile/src/marketing/approved-family/src/native/AdminWorkspace.jsx`, verified by running both web apps locally (no staging calls).
- **Verification:** Direct source inspection at `ac94ee19`, existing unit suites for shells and charts, plus local Playwright runs and local viewport/DOM measurements against `apps/web` and `apps/platform-admin`.
- **What could not be verified:** Populated web dashboard chart states in the browser (web has no hermetic dashboard fixture source today — AD-22; verified in code and Vitest SSR tests).

#### AG2-9 Phase A · Item 3 — Test plan
- **Status:** Closed.
- **What changed:**
  - `docs/agent-handoff/platform-redteam-2026-12-13/admin-dashboards/interaction-spec.md` (§15): enumerated the four web specs (`e2e/tests/ui/admin-input-shell.ui.spec.ts`, `e2e/tests/ui/admin-input-charts.ui.spec.ts`, `e2e/tests/ui/admin-input-patterns.ui.spec.ts`, `e2e/tests/ui/admin-input-a11y.ui.spec.ts` under `e2e/playwright.config.ts` / `ui-chromium`), the platform spec (`e2e/tests/plane/admin-input-platform.plane.spec.ts` under `e2e/playwright.plane.config.ts` / `plane` + `plane-degraded`), accompanying Vitest/Jest unit tests, what each proves, and exact failure reasons on the untouched base.
- **Verification:** Confirmed `e2e/playwright.config.ts:147` (`ui-chromium` matches `tests/ui/*.ui.spec.ts`), `e2e/playwright.plane.config.ts:38` (`testDir: "./tests/plane"`), and `.github/workflows/e2e.yml:407-411` (`admin-visual` lane).

#### AG2-9 Phase A · Item 4 — Review Codex's samples before the gate
- **Status:** Closed (reviewed `design/samples/2026-12-admin/` at Codex commits `6396d51c` / `ae0afb64`; zero sample files edited).
- **What changed:** Appended structured pre-gate review notes under §4 ("Requests for the lead", item 4) covering target sizes, focus visibility, reading order, drawer behaviour, 390 px layouts, RTL, and hover/focus-only information.
- **Verification:** Read all sample JS/CSS/HTML sources (`admin.css`, `charts.css`, `patterns.css`, `ui.js`, `charts.js`, `review.js`, `homes.js`, `patterns.js`, `examples.js`, `destinations.js`, `check.py`, `interactions.py`), visually inspected 12 `.webp` captures (`390`, `834`, `1440`, `1440-ar`), and ran a headless Chromium Playwright + `@axe-core/playwright` audit across all 11 HTML pages × 7 viewports (`390`, `834`, `1112`, `1440`, `640×512`, `720×450`, `320 px`) plus Arabic (`?lang=ar`) and live interactive checks (drawer, rail, palette, charts, sparklines, queue, pipeline, settings, and Tab walk).
- **What could not be verified:** Physical screen-reader speech output on iOS VoiceOver / Android TalkBack (Phase C).

### 3. Commands run (baseline, local audit, and Codex sample review)

Phase A changes no product code, so baseline and final product counts are identical. All commands ran locally with zero staging or network-service writes.

| Command | Result (Pass / Fail / Skip) | Notes |
| --- | --- | --- |
| `pnpm --filter @aivo/learner-ui test` | **1,840 passed, 0 failed** (22 files) | Clean baseline |
| `pnpm --filter @aivo/stage-engine test` | **47 passed, 0 failed** (6 files) | Clean baseline |
| `pnpm --filter @aivo/scratch-pad test` | **94 passed, 0 failed** (6 files) | Clean baseline |
| `node apps/mobile/scripts/e2e-plan.mjs` | **Exit 0** (`android_shard_count=5`, `ios_shard_count=5`, `plan_digest=7d857906…`) | Clean baseline |
| `cd apps/mobile && npm run lint` | **0 errors, 31 warnings** | Clean baseline |
| `cd apps/mobile && NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | **0 errors** | Default 2 GB heap OOM'd (`exit 134`); passes cleanly with 4 GB heap |
| `cd apps/mobile && npm test` | **1,588 passed, 1 failed, 0 skipped** (1,589 total) | Single failure is `src/__tests__/lesson-walk-sim.test.ts` due to missing Python `yaml` module in VM (`ModuleNotFoundError: No module named 'yaml'`), pre-existing env gap on untouched base |
| `pnpm --filter @aivo/web exec vitest run src/components/shell/AdminJumpPalette.test.tsx src/components/admin/v2/shell/OrgChrome.test.tsx src/components/admin/charts/AdminCharts.test.tsx` | **24 passed, 0 failed** (3 files) | Existing web admin shell & chart unit tests |
| `pnpm --filter @aivo/platform-admin exec vitest run src/components/shell/__tests__/command-palette-keyboard.test.tsx src/components/shell/__tests__/notifications-menu.test.tsx src/components/shell/__tests__/plane-frame.test.tsx src/components/shell/__tests__/shell-i18n.test.tsx` | **17 passed, 0 failed** (4 files) | Existing platform shell unit tests |
| `pnpm --filter @aivo/platform-admin exec vitest run src/components/dashboard/__tests__/command-chart.test.tsx` | **2 passed, 0 failed** (1 file) | Existing `CommandChart` unit test |
| `cd e2e && E2E_CHROMIUM_PATH=/usr/bin/google-chrome pnpm exec playwright test -c playwright.plane.config.ts --project=plane tests/plane/plane-shell.plane.spec.ts` | **8 passed, 0 failed, 3 skipped** (`E2E_VISUAL` unset) | Local `apps/platform-admin` fixture harness (cold run 1st test hit 60s compile timeout; warm rerun 8/8 passed) |
| `cd e2e && E2E_CHROMIUM_PATH=/usr/bin/google-chrome pnpm exec playwright test -c playwright.config.ts --project=ui-chromium tests/ui/admin-a11y-matrix.ui.spec.ts` | **9 passed, 2 cold-compile timeouts, 1 incomplete** (interrupted at 10m wall-clock during concurrent local probe on single-process `next dev`) | Verified overlay focus-trap/inertness/Escape, 200% zoom, reduced motion, and axe scans locally on `apps/web` |
| Local headless Chromium DOM/target audit (`apps/web` `/admin`, `/admin/sponsor` @ `1440/1112/834/640/390/320 px` and `apps/platform-admin` `/platform` @ `1440/1112/834/640/390/320 px`) | **14 viewport snapshots measured, 0 script errors** | Confirmed nested `<main>` on `/admin/sponsor`, `0` interactive charts out of `3` rendered SVGs on `/platform`, `50` sub-44 px targets on web `/admin` @ 1440 px, and `79` sub-44 px targets on `/platform` @ 1440 px (including `248×18 px` `"View as table"` `<summary>`). Full table in `admin-dashboards/interaction-spec.md` §14.4. |
| Local headless Chromium + `@axe-core/playwright` audit of Codex samples (`design/samples/2026-12-admin/*.html` @ `390/834/1112/1440/640×512/720×450/320 px` EN + `390/1440 px` AR + interactive & Tab-walk checks) | **87 layout/target snapshots, 32 axe-core scans, 5 interactive suites, 2 Tab walks; 0 page errors** | **0** sub-44 px targets (including inside opened drawer, rail, and settings tabs), **0 px** horizontal overflow across all 87 snapshots, **0** missing `:focus-visible` outlines, **0** axe violations on 10/11 EN pages and 5/5 AR pages (1 moderate `landmark-unique` on `states.html`); specific interaction/CSS/ARIA findings logged in §4 item 4 below. |

### 4. Requests for the lead

1. **Web Playwright CI lane enumeration (`.github/workflows/e2e.yml`):** When Phase B lands, please list the four new web specs in `e2e.yml` (to satisfy `scripts/ci/__tests__/e2e-heavy-isolation.test.mjs`):
   - `tests/ui/admin-input-shell.ui.spec.ts`
   - `tests/ui/admin-input-charts.ui.spec.ts`
   - `tests/ui/admin-input-patterns.ui.spec.ts`
   - `tests/ui/admin-input-a11y.ui.spec.ts`
2. **Platform Playwright spec path & CI wiring (AD-21):** Because `e2e/playwright.plane.config.ts:38` sets `testDir: "./tests/plane"` and boots `@aivo/platform-admin` on ports 3200/3201 (whereas `e2e/playwright.config.ts` boots `apps/web` on port 3000), please confirm putting the platform input spec at `e2e/tests/plane/admin-input-platform.plane.spec.ts` (rather than `e2e/tests/ui/`) and wiring `playwright.plane.config.ts` into CI with the owner-chosen platform home flag (DECISIONS D14 choice 4).
3. **Web hermetic dashboard fixtures (AD-22):** `admin-input-charts.ui.spec.ts` and populated/suppressed assertions on District, School, and Sponsor depend on Devin's Phase A fixture mechanism landing so `apps/web` can render populated, empty, partial, unavailable, and suppressed states without backing services.
4. **Pre-gate review of Codex's Phase A samples (`design/samples/2026-12-admin/` at `6396d51c` / `ae0afb64`; no sample files edited):**
   - **What is solid (gate-ready baseline):**
     - **Target sizes:** `0` interactive controls below `44×44 px` across all 11 pages × 7 viewports (`320`–`1440 px` + `200% zoom`), Arabic RTL, opened drawer, icon rail, and settings/queue controls.
     - **Reflow & 390 px structure:** `0 px` horizontal overflow on all 87 snapshots; clean 2×2 KPI grid, vertical `pipeline.html` columns (no sideways board scroll), stacked rows on `queue.html` with preserved ARIA table roles, and clean `Suppressed` handling on `sponsor.html` (`Orchard` renders no bar, numeric value, or button).
     - **Focus visibility & topbar reading order:** Strong `3 px` focus ring (`#1649ad` + white halo) on every focusable control (`0` missing outlines on Tab walk); `scroll-margin-block: 100px 20px` keeps content targets clear of sticky `.topbar`; `review.js:108-115` (`moveSearch()`) physically reorders `[data-search]` in the DOM at `≤ 800 px` so keyboard Tab order matches the wrapped topbar.
     - **Drawer focus return:** Native `<dialog>` cleanly restores focus to `[data-nav]` on `Escape`, Close button, backdrop click, and nested `Edit pins` → `Escape` at both `390 px` and `834 px`.
   - **Interaction, WCAG 1.4.13, 390 px, and ARIA items to resolve when carrying the sample design into Phase B (no blocker on visual direction; flag before Gate A / Phase B build):**
     1. **Hover/focus tooltip dismissal & hoverability — WCAG 1.4.13 (`review.js:142-150`, `charts.js:170-175`):** Rail `#tip` correctly appears on both focus and hover (and mirrors cleanly in RTL: `tipX: 1180` vs `itemX: 1371`), **but** pressing `Escape` does not dismiss `#tip` (`tipVisibleAfterEscape: true` in EN and AR) and moving the pointer onto `#tip` immediately hides it (`tipVisibleHoveringTip: false`). Similarly, KPI `.spark` `.mini-tip` is not dismissible with `Escape` while focused (`miniTipVisibleAfterEscape: true`), and `.spark` lacks `aria-controls` linking to `.mini-data` (`ariaControls: null`). Also remove redundant `title` attributes from `ib()` (`ui.js:65`) so icon buttons do not trigger hover-only native browser tooltips alongside `aria-label`.
     2. **Chart readouts, ring overlap, null gaps, and `"Table"` toggle semantics (`charts.js:22,36-66,133-140,186-190`, `charts.css:55`):**
        - `.target .selection` (`position: absolute; top: 0`) **overlaps the top of the ring graphic** when active (`selRect: top 369–400` over `ringRect: top 369–555` at `390 px`) and clears on `onblur`/`onpointerleave` (`ringSelectionAfterBlur: ""`) instead of staying visible after tap/activation.
        - `.trend .readout` uses `aria-live="off"`, so touch taps do not announce politely to screen readers; and `trace()`/`lineSVG()` (`charts.js:36-50`) does not break lines on `null` observations (Phase B must render gaps for missing days, never connect across nulls or zero-fill).
        - `.toggle` (`charts.js:22,138-139`) mutates both `aria-expanded` (`false` → `true`) and its own accessible label (`"Table"` → `"Chart"`), announcing `"Chart, expanded"` when the table is open. In Phase B, keep a stable label (`"View as table"` with `aria-pressed` or a segmented `Chart`/`Table` tablist).
     3. **Drawer breakpoint sync & `aria-controls` (`review.js:66,116-124`):** `[data-nav]` lacks `aria-controls`, and resizing from `390`/`834 px` to `≥ 1112 px` while the drawer is open leaves `dialog.drawer[open]` open over the desktop sidebar (`drawerStillOpenAt1280: true`). Phase B must auto-close the drawer at `≥ 1112 px` and bind `aria-controls`.
     4. **Command / Jump palette APG Combobox contract (`review.js:74-83`):** Search input has no `role="combobox"`, `aria-expanded`, or `aria-controls`; `.results` has no `role="listbox"` / `role="option"` and no polite result-count live region (`hasLiveCount: false`); pressing `ArrowDown` in the search field keeps focus on `<input>` instead of navigating results while `Enter` silently activates the first match. Phase B must implement the full APG Combobox/Listbox keyboard contract from `interaction-spec.md` §4.
     5. **390 px CSS & mobile table defects (`patterns.css:26,174`, `charts.css:117-123`, `admin.css:127,137`):**
        - **`settings.html` at `390 px` (`shots/settings-390.webp`):** `.p-page :is(..., .p-row, ...)` (`align-items: center`, specificity `0,2,0`) overrides `@container pattern (max-width:530px) { .p-row { align-items: start } }` (`0,1,0`). Confirmed in live Chromium (`alignItems: "center"`, shifting the short `Email notifications` block to `left: 79 px` vs `27 px` on longer rows and centering all five switches at `left: 155 px`).
        - **Home `.workload` stacked table at `≤ 480 px` (`homes.js:97-103`, `charts.css:117-123`):** Sets `tbody`/`tr` to `display: block` and `th`/`td` to `display: flex` **without** `queue.html`'s explicit `role="table"/"rowgroup"/"row"/"cell"` (`tableRole: null`) and injects `::before { content: attr(data-label) }` without hiding it from AT. Phase B should unify all responsive tables on `queue.html`'s explicit ARIA roles + `aria-hidden` mobile label pattern.
        - **`Ctrl K` badge reappears on 390 px phones (`admin.css:127` vs `137`):** Hidden at `≤ 1111 px` then restored (`display: inline`) at `≤ 800 px`, showing desktop `"Ctrl K"` on phone widths (`shots/*-390.webp`). Keep shortcut hints hidden on touch / `< 1112 px` viewports in Phase B.
     6. **Minor ARIA/landmark/nav cleanup for Phase B (`examples.js:23,31,72,100-101`, `patterns.js:105,140-144,200-202`, `destinations.js:602,648,658,663`):**
        - `states.html` triggers 1 moderate axe `landmark-unique` violation (`390` & `1440 px`) because three `<section aria-labelledby="chart-...">` cards share the identical heading `"Learners by school"`.
        - `index.html` (`<nav class="topics">`) and `shell.html` (`<nav class="tabs">`) are unlabelled `<nav>` landmarks.
        - `settings.html` associates two `<label>` elements with each switch (`<label for="p-pref-i">` + wrapping `<label class="p-switch">`, `switchLabelCount: 2`); use a single association in Phase B.
        - `parts.html` Settings preview uses `aria-pressed` buttons instead of `role="tablist"` / `role="tab"`.
        - `pipeline.html` `<details>` move menu only exposes one fixed `nextStage` option (`firstCardOptions: 1`); Phase B should offer all valid target stages with APG Menu Button arrow-key navigation.
        - Platform sidebar destinations repeat `"Access & roles"` twice under `Administration` (`destinations.js:648,658`) and `"Security ops"` under both `Trust & Governance` and `Administration` (`:602,663`) — deduplicate in Phase B.
5. **Cross-lane structural notes for Codex before Phase B shell/card implementation:**
   - Do not nest `<details><summary>` inside `<Link>` on KPI cards (currently `AdminPrimaryKpiCard.tsx:89-101,120-128`, `G-20`); use a stretched-link heading `<Link>` with sibling disclosure/Retry buttons.
   - Remove the nested `<main>` wrapper in `apps/web/src/app/admin/sponsor/page.tsx:20` (`G-10`) in the new sponsor home path so `/admin/sponsor` has exactly one `<main>` landmark.
   - Keep `role="option"` elements free of nested `<button>` descendants (`G-07`, `G-25`) and use a named disclosure popover (`role="dialog"`) rather than `role="menu"` whenever account popovers embed static identity blocks or the `LanguageSwitcher` (`G-09`, `G-16`).
   - Render chart legend swatches and bar tracks with SVG or explicit forced-colour borders rather than bare CSS background spans (`G-19`).
6. **Phase C device lane:** Confirm whether a mobile-browser device lane (iOS Safari + VoiceOver, Android Chrome + TalkBack, hardware-keyboard tablet) will be available for Phase C, or if Phase C will record the exact unchecked matrix per `lead-status.md` ("Open with the owner").

### 5. Predicted behaviour

- **CI / Staging / Mobile E2E after this Phase A commit:** Zero product, workflow, flag, dependency, or test files changed; every existing CI job, staging check, visual golden, and Mobile E2E lane will behave identically to `ac94ee19`.
- **Phase B red-to-green prediction:** Before Phase B code lands (or with `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` off), all five new `admin-input-*` Playwright specs will fail for the exact `G-01`–`G-25` reasons documented in `interaction-spec.md` §15.1. After Codex's additive shell/component structure, Devin's fixtures, and Antigravity's Phase B behaviour layer land behind the flag, all five specs and their companion Vitest/Jest unit suites will pass with zero exclusions, zero retries added, and zero regressions on the flag-off path.

### 6. New gaps found and did not fix (Phase A is read-only / no product code)

All 25 gaps are documented with `file:line` in `admin-dashboards/interaction-spec.md` §14. Notable high-severity accessibility defects discovered beyond AD-1 to AD-22:
- **Nested `<main>` landmark on `/admin/sponsor` (`G-10`):** `apps/web/src/app/admin/sponsor/page.tsx:20` wraps `<SponsorDashboard>` in `<main>` inside `apps/web/src/app/admin/layout.tsx`'s shell `<main id="main">`.
- **Screen-reader delta direction stripped on platform KPI cards (`G-20`):** `apps/platform-admin/src/components/dashboard/PrimaryKpiCard.tsx:65-66` hides the directional arrow with `aria-hidden` and formats `Math.abs(kpi.deltaPct)%`, leaving assistive technology with an unsigned percentage and no up/down direction.
- **Nested interactive `<details>` inside `<Link>` on web KPI cards (`G-20`):** `apps/web/src/components/admin/dashboard/AdminPrimaryKpiCard.tsx:89-101,120-128` renders a `<details><summary>` methodology disclosure inside `AdminInteractiveCard`'s `<Link>`.
- **Escape fails to restore focus & missing dialog/listbox contracts (`G-08`, `G-16`, `G-25`):** `AdminNotificationsBell.tsx:36-38`, `PlatformTopbar.tsx:179-181` (`OperatorMenu`), and `AdminScopeSwitcher.tsx:37-39` close on `Escape` without returning focus to their trigger buttons; `AdminJumpPalette.tsx:334-352,426-458` and `AdminScopeSwitcher.tsx:87-88` nest `<button>` elements inside `role="option"` items.
- **Hover-only icon-rail labels (`G-11`, `G-13`):** Both `PlatformSidebar.tsx:175` and `PlaneFrame.tsx:148,154` rely solely on native HTML `title` attributes in icon-rail mode, which never appear on keyboard focus or touch.
- **Sub-44 px interactive targets across shells, drawers, notifications, tables, and chart disclosures (`G-02`, `G-03`, `G-05`, `G-08`, `G-09`, `G-10`, `G-11`, `G-12`, `G-14`, `G-15`, `G-16`, `G-18`, `G-21`, `G-23`):** Including `26×26 px` row action buttons (`apps/platform-admin/src/components/ui/AdminDataGrid.tsx:545`), `32×32 px` notification actions (`NotificationsMenu.tsx:393,402,449`), `36×36 px` drawer close buttons (`AdminResponsiveNav.tsx:253`, `PlatformNavDrawer.tsx:60`), and `~20–24 px` `"View as table"` `<summary>` toggles.
- **Missing modal-stacking guard on platform `Ctrl/⌘+K` (`G-14`):** `PlatformTopbar.tsx:68-77` opens `CommandPalette` even when another `[aria-modal="true"]` dialog (such as `PlatformNavDrawer`) is already open.
- **Physical directional CSS breaking RTL (`G-03`, `G-10`, `G-18`):** `ml-auto` in `AdminResponsiveNav.tsx:253`, `text-left` / `pr-4` in `SponsorDashboard.tsx:296-329`, and `text-left` in `apps/platform-admin/src/components/ui/charts.tsx:111`.
