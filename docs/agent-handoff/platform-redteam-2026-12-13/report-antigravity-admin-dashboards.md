# Admin dashboards rebuild (D14) — Antigravity report

Date: 2026-12-13
Branch: `integration/platform-redteam-2026-12-13`
Work item: `AG2-9` (behaviour and input on the admin dashboards)

---

## Phase A: Specification, gap audit, and test plan (no product code)

### 1. Commits

- **Starting SHA (base on `integration/platform-redteam-2026-12-13`):** `ac94ee19` (`docs(handoff): open d14 phase a and record its order, lanes and release plan`)
- **Phase A specification commit:** `12057b67` (`docs(admin-dashboards): add d14 interaction spec, gap audit and test plan`)
- **Last commit on `integration/platform-redteam-2026-12-13`:** this report commit (`docs(handoff): update rebased spec sha in d14 phase a report`)
- **Product code changed:** None (Phase A is specification, gap audit, and test plan only; no visual tokens, product components, flags, workflows, dependencies, or migrations changed).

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
- **Status:** Not done — waiting on Codex's Phase A push (`design/samples/2026-12-admin/` does not exist on `integration/platform-redteam-2026-12-13` at `ac94ee19`; only `design/samples/2026-12-clean/` is present). Per `lead-status.md` ("D14 · Notes for Phase A · Antigravity item 3"), sample review starts once Codex's Phase A SHA lands in the lead log. Will review without editing the samples and append findings under "Requests for the lead" before the owner gate.

### 3. Commands run (baseline & local audit on untouched base `ac94ee19`)

Phase A changes no product code, so baseline and final counts are identical. All commands ran locally with zero staging or network-service writes.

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

### 4. Requests for the lead

1. **Web Playwright CI lane enumeration (`.github/workflows/e2e.yml`):** When Phase B lands, please list the four new web specs in `e2e.yml` (to satisfy `scripts/ci/__tests__/e2e-heavy-isolation.test.mjs`):
   - `tests/ui/admin-input-shell.ui.spec.ts`
   - `tests/ui/admin-input-charts.ui.spec.ts`
   - `tests/ui/admin-input-patterns.ui.spec.ts`
   - `tests/ui/admin-input-a11y.ui.spec.ts`
2. **Platform Playwright spec path & CI wiring (AD-21):** Because `e2e/playwright.plane.config.ts:38` sets `testDir: "./tests/plane"` and boots `@aivo/platform-admin` on ports 3200/3201 (whereas `e2e/playwright.config.ts` boots `apps/web` on port 3000), please confirm putting the platform input spec at `e2e/tests/plane/admin-input-platform.plane.spec.ts` (rather than `e2e/tests/ui/`) and wiring `playwright.plane.config.ts` into CI with the owner-chosen platform home flag (DECISIONS D14 choice 4).
3. **Web hermetic dashboard fixtures (AD-22):** `admin-input-charts.ui.spec.ts` and populated/suppressed assertions on District, School, and Sponsor depend on Devin's Phase A fixture mechanism landing so `apps/web` can render populated, empty, partial, unavailable, and suppressed states without backing services.
4. **Codex Phase A sample review (`design/samples/2026-12-admin/`):** Directory is not yet on the branch at `ac94ee19`. Once Codex pushes Phase A samples, notify Antigravity to execute Phase A item 4 (check target sizes, focus visibility, reading order, drawer, 390 px layouts, and hover-only information) before the owner gate.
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
