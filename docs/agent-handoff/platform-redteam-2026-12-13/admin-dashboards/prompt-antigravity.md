# Prompt for Antigravity: behaviour and input on the admin dashboards (D14)

Hand this whole file to Antigravity.

---

You are Antigravity on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. The owner wants the platform admin, district admin and partner (sponsor) admin dashboards rebuilt. Codex designs them and Devin supplies the data. You own how they behave: on a phone and a tablet, by touch, by keyboard and with a screen reader. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `admin-dashboards/BRIEF.md` in the same folder (the target, the rules, who owns what)
3. `reference/admin-dashboards/README.md` and its stills (what the owner liked, and the guardrails)
4. `evidence/admin-dashboards.md` (AD-1 to AD-18; yours are AD-5, AD-6 and the input side of AD-17)
5. The code: `apps/web/src/components/shell/AdminResponsiveNav.tsx`, `apps/web/src/components/shell/AdminJumpPalette.tsx`, `apps/platform-admin/src/components/shell/` (`PlatformSidebar`, `PlatformNavDrawer`, `CommandPalette`, `NotificationsMenu`), the chart components (`apps/web/src/components/admin/charts/AdminCharts.tsx`, `apps/platform-admin/src/components/ui/charts.tsx`), and the tests `e2e/tests/ui/admin-a11y-matrix.ui.spec.ts` and `e2e/tests/ui/admin-dashboard-visual.ui.spec.ts`

If the `admin-dashboards` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## Why this lane matters here

The templates the owner likes are built for a mouse on a wide screen. Their charts speak only on hover, their rail is icons without names, their board moves cards only by dragging and their tables scroll sideways on a phone. A district administrator checks this dashboard on a phone between meetings, and some administrators use a keyboard or a screen reader for everything. Your work is what makes the new design usable for them.

The mobile app has no admin dashboard and this work does not add one (BRIEF section 8, choice 5). The dashboards are responsive web. The app's one admin component is item 7 below.

## Phase A: specification and plan (no product code)

1. **Interaction specification.** Write `admin-dashboards/interaction-spec.md`. For each part (sidebar, rail, drawer, top bar search and palette, notifications, profile menu, KPI card, each chart kind, table with filter and sort, count tiles, board, tabs) state: the keyboard model, including focus order and where focus returns; the touch model; what a screen reader announces, and when; the layout at 390, 834, 1112 and 1440 px, at 200% zoom and at 320 CSS px wide; right-to-left behaviour; reduced motion; forced colours. Follow the established ARIA patterns for navigation, dialogs, comboboxes, tabs and tables, and name the pattern you used.
2. **Gaps today.** Check the current shells and charts against the specification, running the apps locally only. List each gap with `file:line`.
3. **Test plan.** List the specs you will write under `e2e/tests/ui/admin-input-*.ui.spec.ts`: what each proves, and how you will show it fails on the base.
4. **Review Codex's samples before the gate.** Open `design/samples/2026-12-admin/` when Codex pushes it. Check target sizes, focus visibility, reading order, the drawer, the 390 px layouts and whether any information is on hover only. Put your notes in your report under "Requests for the lead". Do not edit the samples.

Commit, write the Phase A section of `report-antigravity-admin-dashboards.md` (sections as in SHARED-BRIEF), push, and stop. Tell the owner the SHA.

## Phase B: build (only after `lead-status.md` says the gate passed, and after Codex lands the shell structure)

1. **Shell.** Rail and drawer state remembered per person and organisation. The drawer traps focus, closes on Escape and returns focus to the control that opened it. The current page is marked for assistive technology. Each rail icon has an accessible name and shows its label on focus as well as on hover. A skip link reaches the main content.
2. **Search and jump.** The visible field in the top bar opens the existing palette, as do Ctrl and K and ⌘ and K. Results are announced with their count, arrow keys move, Enter goes, Escape closes and returns focus.
3. **Charts.** One interaction layer, in new files, used by every chart kind: arrow keys move between points, Home and End jump to the ends, a tap selects a point, and the value is shown in a readout that stays visible and is announced politely. "View as table" is a real control and its state is remembered. Nothing depends on hover.
4. **Tables and count tiles at 390 px.** Rows stack with the same information, in the same order, with no sideways scrolling for the primary columns. Count tiles are buttons that filter the table and say whether they are pressed.
5. **Board and tabs.** Every card can be moved from a "Move to" menu and by keyboard, with the move announced. Tabs follow the tab pattern and each tab has its own address.
6. **Tests.** Hermetic Playwright specs for the district, school, sponsor and platform homes at 390, 834 and 1440 px and in Arabic: a keyboard walk that reaches every control in visual order with focus always visible; drawer and palette open, close and return focus; chart inspection by keyboard and by tap; the table view of each chart; an automated accessibility scan with no new exclusions. Each spec fails on the base for the reason you state.
7. **The mobile app's admin component.** `apps/mobile/src/marketing/approved-family/src/native/AdminWorkspace.jsx`: bring it in line with the approved tokens, 44 px targets and screen-reader labels. No new screens.

In the shell files Codex owns structure and CSS and you own state, focus, keyboard and touch. Keep commits small, pull before you push, and never fix a Codex commit yourself: report it.

## Phase C: device pass

On the device lane the lead provides: iOS Safari with VoiceOver, Android Chrome with TalkBack, and a tablet with a hardware keyboard, for each home, the queue and the board. If you have no device lane, say so, and list exactly what was not checked. Do not run anything against staging yourself (SHARED-BRIEF rule 3).

Run the checks under "Verification" in `handoff-antigravity.md`, add each phase to your report with exact pass and fail counts, push, and stop.

## You are done when

A person using only a keyboard, only a phone, or a screen reader can read every figure on each home, inspect every chart, work a queue and move a card, and your specs prove it.
