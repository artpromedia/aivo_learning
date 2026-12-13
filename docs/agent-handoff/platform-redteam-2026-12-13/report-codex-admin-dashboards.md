# D14 · Admin dashboard review

## Phase A

### 1. Revision history

- Design starting point `ac94ee1976bbc4da3ca16133683fac4d9848067a` on `integration/platform-redteam-2026-12-13`, including the handoff merge `45043090` and schedule `ac94ee19`.
- Data reconciliation against `3b46f3903c24a95b7619b42d67c753965da4b06a`. Delivery parent `42051a035734055b9b67de26549f828d24ed592e`.
- Final sample commit `6396d51ce5741bb6e167c77453af9e18f96d2327`. Phase A delivery `ae0afb6476ff855e659e4de6ba7ca8c595c42b00` added this report.

### 2. CX2-5 status and files

**The owner approved Gate A for the D14 samples on 2026-12-13. Phase B is awaiting the lead’s opening record.** Start at [the local review](../../../design/samples/2026-12-admin/index.html) or read the [capture index and design decisions](../../../design/samples/2026-12-admin/README.md). The pages run from disk. All records are fictional.

| Under `design/samples/2026-12-admin/` | What changed |
| --- | --- |
| `index.html` | Live local previews, links to each pattern, first-use and Arabic views and six decisions. |
| `shell.html` | District, sponsor and platform navigation with expanded, rail and drawer choices. |
| `district.html` | Review deadlines, roster exceptions, enrolment, participation, licence capacity and caseload. |
| `school.html` | Class placement and health, daily completion, class support and review dates. |
| `sponsor.html` | Contract and seat use, suppressed impact, recent vouchers and local issuance preview. |
| `platform.html` | Super admin example with service status, sign-ups, AI spend estimate, billing and attention queue. |
| `queue.html` | District plan review search, count filters, dates, status and pagination. |
| `pipeline.html` | School rollout board for an authorized operator, with a keyboard-accessible move menu. |
| `settings.html` | District notifications, branding and privacy in tabs. |
| `parts.html` | White and tinted KPI rows, adverse rise, adverse fall and shared visualization examples. |
| `states.html` | Seven read states across KPI, chart and table, including retry and suppression. |
| `admin.css` | Local type, colour, spacing, focus, responsive shell, RTL and home layout. |
| `charts.css` | Series, chart marks, readouts, legends, comparison states and tables. |
| `patterns.css` | Layout for count filters, mobile rows, rollout columns and settings controls. |
| `ui.js` | Localized strings, existing Aivo logo, date and number helpers and inline icons. |
| `destinations.js` | Navigation labels and paths drawn from current sections and the live platform sidebar. |
| `review.js` | Shell assembly, search, pin controls, keyboard and dialog handling. |
| `homes.js` | Four fictional snapshots, attention links, activity, period choices and work filters. |
| `charts.js` | Same observations for tables and graphics, directional comparisons and accessible value readouts. |
| `examples.js` | Review index, navigation comparison, isolated parts and state examples. |
| `patterns.js` | Filter, page, move, reset, tab and local settings interactions. |
| `check.py` | Offline layout, focus, first screen, reflow, fonts, network, contrast and capture checks. |
| `contrast.py` | Relative luminance calculations for the documented surface and mark pairs. |
| `interactions.py` | Keyboard, touch, hover, table, suppression and workflow regressions. |
| `README.md` | Decisions, source constraints, chart questions, RTL rationale, measurements and links to each capture. |
| `shots/<page>-<width>.webp` | 44 English views across 11 pages at 390, 834, 1112 and 1440 px. Each file is linked in the capture index. |
| `shots/<home>-1440-ar.webp` | Four Arabic first screens. All eight 1440 px home images are cropped to 900 px high. |

This report is the only change under `docs/agent-handoff/`.

**Reconciliation.** The seven decisions from the inventory’s first section are reflected in the samples. District uses active schools, enrolment by school and roster connectivity in place of active learners, per-school learning and rollout stages. School uses classes and completion in place of period-active learners, and class placement in place of school-specific licences. Sponsor uses a 30-day cohort comparison because the impact read does not provide a daily series. Mastery growth is omitted. The suppressed cohort exposes no impact value, recoverable impact total, numeric mark or comparison. There are no named learners on the homes.

Only school completion and platform new learners have daily comparisons on the homes. They use consecutive complete days in the sample series. The other 14 cards have no earlier period. All 16 omit deltas and sparklines on first use. The platform example uses `PlatformShell` destinations from `PlatformSidebar.tsx`, with the proposed newer home. This does not decide the shell cutover.

The plan register has no review owner. The sample marks the column unavailable. Rollout uses the platform deployment store rather than district seat assignments. Its move menu follows Planning → Launching → Active ↔ In review. No sample sends a write.

### 3. Verification

I checked the branch by immutable revision through the repository API and ran the review from a local copy with the repository fonts and logo. At the base, `design/samples/` contained only `2026-12-clean/`. For the red test I pointed the new runners at an empty directory representing the absent review folder. This is a missing-page baseline, not a run against a built application.

Run from `design/samples/2026-12-admin/` with Python, Playwright, Chromium and Pillow. The `CHROMIUM` environment variable selected the local Chromium executable. The baseline commands used `REVIEW_ROOT` set to the empty directory.

| Command | Base | Final passed / failed |
| --- | --- | --- |
| `python check.py` | 0 / 11 required pages, stopped before layout | 11 / 0 pages and 101 / 0 layouts |
| `python check.py --shots` | No pages to capture | 101 / 0 layouts, 48 lossless captures |
| `python interactions.py` | 0 / 24, missing local files | 24 / 0 interaction groups |
| `python contrast.py` | No sample styles to measure | 41 / 0 foreground and surface pairs |
| `for f in *.js; do node --check "$f" || exit 1; done` | No sample scripts | 7 / 0 scripts |

The 101 cases include 44 English, 16 Arabic, 22 reflow, 11 forced-colour and eight first-use views. Default and first-use checks require the whole attention strip, all four figures, main chart and target inside the 1440 × 900 viewport in both languages. The audit examined 11,585 rendered text instances and 3,687 control instances. The lowest text ratio was 5.93:1. The lowest documented control edge was 3.41:1 and the lowest chart mark was 4.82:1. The review index links all ten other pages and the browser ran offline.

One concurrent run produced 23 passes and one failure. A stationary pointer could replace a focused chart value when a scroll placed another row under it. A deterministic pointer-entry test reproduced this on all eight home/width combinations (16 passed, eight failed before the correction). Readouts now react to actual movement, focus and activation. The corrected run passed all 24, including the new check. The interaction groups cover 390 and 1440 px, chart tables, touch, keyboard, suppression, search, move menus, state handling and navigation.

Limits include Chromium only, simulated touch, 320 and 720 CSS px reflow in place of physical zoom controls, and no physical device or screen-reader run. The samples cover English and Arabic home views. Product tests, the ten-locale matrix, live authorization, service behavior, flag transitions and production visual baselines are outside this review. No install of the product workspace, CI, staging or Mobile E2E run was performed.

### 4. Requests for the lead

**Gate A update, 2026-12-13.** The owner approved the dashboard design following delivery of the Phase A samples. The approval applies to the visual direction. It does not open Gate B or authorize production rollout. At `ae468913`, the D14 section of [lead-status.md](lead-status.md) still lists Phase A.

1. Record the approval in [DECISIONS.md](DECISIONS.md) under D14 and open Phase B in the lead status when the flags are ready. The owner gave one approval without separate answers to the six choices. My working interpretation follows the review recommendations. Partner maps to sponsor, KPI cards use variant A, charts extend the existing SVG implementation, the newer platform home gets a separate switch, administration stays on responsive web and the theme stays light. Keep the current platform shell unless the lead records a different scope. The broad control-plane switch also changes sign-in and other surfaces.
2. Keep the web rebuild additive behind the lead-owned `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`, off by default and on only in staging initially. Retain current homes until the lead’s removal step. Both apps depend on `@aivo/admin-contracts` for chart geometry, series and formatting. Neither app shares a React dashboard component package with the other. Please provide a shared component location and build wiring for both apps, such as a lead-created `@aivo/admin-ui` workspace package. Keep the existing calculation helpers in `@aivo/admin-contracts`.
3. Resolve the data proposal at Gate B. Coordinate with the data lane on suppression, explicit failure states, safe queue projections, daily comparisons and deterministic browser fixtures. Verify real inputs against the approved build before recording baselines. Include the platform console in browser coverage.
4. Carry the [interaction review](report-antigravity-admin-dashboards.md) at `ae468913` into implementation. It found no visual blocker. My structural work will cover non-overlapping readouts, gaps for missing chart observations, stable chart/table labels, accessible stacked tables, unique landmarks, one sponsor main region, mobile settings alignment and shortcut visibility. Coordinate the drawer breakpoint, dismissible tooltips, focus return and keyboard search with the interaction lane.

### 5. Predicted behavior

CX2-5 Phase A adds only review files and this report. No workflow should run on the integration push. Application routes, default dashboards, build flags, staging responses and native journeys should stay unchanged. An integration-triggered run, product file in this diff, new runtime dependency or changed live home would contradict that scope. A product browser test can still show unconfigured dashboard cards until fixtures reach that lane. These 48 captures are review evidence only.

### 6. Gaps left open

- `services/billing-svc/src/lib/sponsor-vouchers.ts` can treat a failed usage read as zero or a failed impact read as empty. Retain an explicit unavailable state through the read and view model. The data lane also identified small-cell risks in totals, active/dormant seats and derived costs. Server-side suppression must prevent recovery through subtraction or division.
- Home queue projections in `school-builders.ts` and `sped-builders.ts` can carry learner names. Use aggregate or safe task rows and restrict learner details to authorized destinations.
- The plan review read lacks an owner. The district has no school rollout stage read. Only authorized platform operators can use the deployment flow. No additional reads, permissions or schema changes were introduced.
- Physical assistive-technology coverage, role-specific platform variants, hermetic fixture wiring and automated visual comparisons remain unverified. Production removal dates remain with the lead.
