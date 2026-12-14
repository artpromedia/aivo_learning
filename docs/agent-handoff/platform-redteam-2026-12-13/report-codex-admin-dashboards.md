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

## Phase B · Step 4 · 2026-12-14

### 1. Revision history

I began Step 4 at `72596e973e6a341c847ddd2d0a86800da966454d`, where the lead accepted the shared types in `ac14fcca`. I checked the updated completion prompt at `6444d5dd5fdc88ef7fa3b1e15f967e76016d19f2` before committing on that revision. The five intervening changes were documents. The implementation is `ae58d7e16dd0e3ca17b20735ee7b6de6a762fffa`. The following report-only commit completes this delivery. Resolve that commit with `git log -1 --format=%H --grep='^docs(handoff): record verification for shared dashboard components'`.

### 2. CX2-5 Step 4 closed for integration

The shared parts and their internal gallery are ready for the lead to check. The current homes and shells are untouched. I verified both readers and the false values in the base manifests. Neither staging overlay enables the new path. The next integration step is the shell, with the platform home staying in the existing operator shell.

| File in `packages/admin-ui/src/` | Change |
| --- | --- |
| `index.ts` | Exports the shared components and prop types from the existing package entry point. |
| `types.ts` | Defines host-supplied source, period, timestamp, state and chart labels. |
| `values.ts` | Narrows finite numeric states and keeps each withholding reason, empty read, restricted access and failure distinct. |
| `SourceLine.tsx` | Prints the supplied source, period and dated UTC label without generating dates. |
| `shared.css` | Binds component colours to shared tokens and defines card, focus, table, motion and forced-colour styles. |
| `KpiCard.tsx` | Provides white cards with tinted icon tiles, server-only comparisons, direction words, an optional drill link, disclosure and separate retry. |
| `KpiCard.css` | Adapts figure rows from four columns to two or one by container width. |
| `KpiCard.test.tsx` | Tests signed direction and meaning, missing history, unreadable values, stale timestamps and independent controls. |
| `DashboardStates.tsx` | Distinguishes explicit all-clear, issues and failed attention reads and handles loading, empty, stale, partial and terminal home states. |
| `DashboardStates.css` | Styles attention levels, state banners, link rows and non-animated loading blocks. |
| `DashboardStates.test.tsx` | Checks withholding, time and zone, clear and unavailable reads, retained snapshots and chart/table controls. |
| `ChartFrame.tsx` | Gives each chart a named group and persistent Chart and Table buttons. |
| `TimeSeries.tsx` | Shares the existing series validation and geometry across sparklines and trends, including missing days and keyboard, tap and pointer readouts. |
| `TimeSeries.css` | Styles series markers, dashed lines, scales, focus targets and in-flow readouts. |
| `TimeSeries.test.tsx` | Checks breaks at missing points, table parity, chronology, state words and keyboard selection. |
| `Breakdowns.tsx` | Renders ranked rows, rings, donut and stacked charts from typed inputs. Incomplete denominators cannot produce a percentage. |
| `Breakdowns.css` | Styles tracks, segment patterns, legends and readouts that stay clear of the marks. |
| `Breakdowns.test.tsx` | Covers missing totals, protected values, latest-row limits, tables and selection. |
| `Patterns.tsx` | Provides count filters, a table header, status labels, tabs and a board whose menu accepts every allowed destination from the host. |
| `Patterns.css` | Handles wrapping, narrow board columns, control sizing, RTL and focus. |
| `Patterns.test.tsx` | Checks selection, keyboard operation, menu dismissal, focus return and action callbacks. |
| `__fixtures__/dashboard.ts` | Supplies test-only labels, formats and provenance. |

| File in `apps/web/src/app/design-system/admin-dashboards/` | Change |
| --- | --- |
| `page.tsx` | Protects `/design-system/admin-dashboards` with the existing gallery visibility check and excludes indexing. |
| `DashboardGallery.tsx` | Demonstrates every part with fictional examples, including adverse rises, chart gaps, retries and a capped voucher read. |
| `catalog.ts` | Supplies the internal demonstration copy for en, es, fr, de, pt, ar, hi, ja, ko and zh. |
| `gallery.css` | Lays out the gallery using the existing tokens and container queries. |
| `__tests__/DashboardGallery.test.tsx` | Exercises the production guard, all ten locales, chart tables and recovery. |

**How the data rules are applied.** Only a real server comparison on an eligible current figure can show a change. The absolute and relative changes come from the comparison contract. Neither is calculated from the last plotted points. A missing comparison removes the pill and sparkline. Every direction is explicit. Words accompany the arrow and sign. A withheld number produces its supplied state, without a numeric mark. The small-cell label does not disclose a group size. The capped voucher example says which rows are counted and omits the overall total. No queue owner is invented. The gallery contains no named learners. Its examples do not connect to any live service.

### 3. Verification

I used a revision-pinned source snapshot through the repository connector. Native Git could not authenticate. The checks below ran locally on the fetched package sources, the gallery and their check inputs. I used the existing repository test configurations and put the test dependencies outside the commit.

| Check | Baseline | Step 4 result |
| --- | --- | --- |
| `pnpm --filter @aivo/admin-ui test` | 6 passes, 0 failures on the original package. Adding the five new suites to that source failed collection in all five because the modules were absent. | 70 passes, 0 failures in six suites, including the original six checks. |
| `pnpm --filter @aivo/admin-contracts test` | 216 passes, 0 failures | 216 passes, 0 failures in 15 suites. |
| `pnpm --filter @aivo/admin-ui typecheck` and `pnpm --filter @aivo/admin-contracts typecheck` | Original UI typecheck and contract build passed. | Both passed with zero diagnostics. |
| Web Vitest, `src/app/design-system/__tests__/page.test.tsx` and `src/app/design-system/admin-dashboards/__tests__/DashboardGallery.test.tsx` | New route and tests absent. | 4 existing and 12 new tests passed, 0 failed. |
| Strict TypeScript and web ESLint on the new gallery | No gallery at base. | Both passed, 0 diagnostics. |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` | 48 adopted files passed. | 48 of 48 passed. Adding all 27 changed source and test files to the command gave 75 of 75. |
| `node scripts/ci/check-official-logo.mjs` | Passed with the original evidence and asset inputs. | 6 assets, 1 mobile copy, 9 embedded samples and 4 of 4 registered headers passed. |
| `pnpm prod:gaps` and `pnpm check:admin-e2e-wiring` | Both passed after populating the input directories. | Both passed. All 114 navigation destinations resolved. The product-gaps snapshot covered 306 source files and zero API handlers, so the full repository orphan scan remains for the lead. |
| `pnpm turbo lint` | No complete workspace available. | Turbo found three workspace packages and ran zero lint tasks. The separate targeted web ESLint pass above is the local lint evidence. |

The local harness bundled the actual React gallery and shared token CSS, then ran Chromium offline. All 70 cases passed across ten locales at 320, 390, 640 (forced colours), 720, 834, 1112 and 1440 CSS px. Each case switched all six charts to tables and back. The checks covered page overflow, control sizes, missing control targets, invalid numeric text and duplicate IDs. At 1440 × 900 the first chart row ended between 811 and 879 px across locales. This measures the gallery. The rebuilt homes still need their own measurements.

Four additional Chromium interaction passes covered English and Arabic at 390 and 1440 px, using keyboard and simulated touch. Four axe scans across chart and table views initially found a skipped heading level and repeated attention landmark names. After correction all four reported zero violations. I separately checked the move menu's control target and focus return, and verified the decorative arrow's ink on white. This is not physical assistive-technology evidence.

### 4. Requests for the lead

- Check `@aivo/admin-ui` and the internal gallery on the complete workspace, including full lint, app builds and the full product-gaps scan. No generated lesson workspace changed.
- Integrate Step 4 before Step 5. The component entry point is available for the input lane to review. Its shared interaction hooks, per-user chart preference, cross-route focus and browser specs are still separate work.
- Keep both flags off. The sponsor console will use the path for shell selection without changing admission. The plan reviews page and removal of learner names from the rebuilt homes remain coupled in Step 6. F05 also belongs to Step 6 when the evidence page moves to the platform console.

### 5. Predicted behavior

The package exports and gated gallery are additive. With the flags off, existing web and platform administrators should see their current routes, layouts and data. A production request for the gallery should return 404 unless the existing design-system override is enabled. A change to a live dashboard, a new service read or a changed flag-off baseline would contradict this scope. The integration push should start no workflow.

### 6. Gaps left open

No production shell or home has been connected. The platform and full web suites, mobile lanes, physical devices, real screen readers, visual baselines, CI and staging were not run for this delivery. Step 6 needs the accepted builders, privacy rules and authorized queue read. Sponsor usage cannot be assumed safe from component tests alone.
