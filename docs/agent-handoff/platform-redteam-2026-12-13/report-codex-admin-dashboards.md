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

## Phase B · Step 4 verification follow-up · 2026-12-14 UTC

### 1. Revisions

I pulled the integration snapshot at `b2d9a2a0c382d28cf6ae113bf439f758f575bad4` and rechecked it at `aba839d6d2a569ba4f0a854665b2e9db81a3fb6f`. The branch already contained the accepted types (`ac14fcca`), Step 4 (`ae58d7e1`) and its report (`4fbcef90`). The baseline sources matched all 23 files in the UI package's source directory, 56 in the contracts source directory and five in the web gallery. The integration parent is `9d40c2dcfc29458ae83c7699a96f71eb9abcdae7`. The Step 4 correction is `8ba0c5b9df854755182677ab03f680efed3913eb`. The report-only commit follows it and can be resolved with `git log -1 --format=%H --grep='^docs(handoff): record step 4 dashboard regression checks'`.

### 2. CX2-5 Step 4 corrections closed for integration

At 390 CSS px the first and last marked dates in the first sparkline were Dec 4 and Dec 10. Tapping either marker reported the adjacent date. The button included padding around the SVG. The coordinate calculation used the width of the button. The test now compares the two ends of the drawing against the dates in its table.

| File | Change |
| --- | --- |
| `packages/admin-ui/src/TimeSeries.tsx` | Map the pointer to the SVG bounds and keep the surrounding button tappable. |
| `packages/admin-ui/src/TimeSeries.test.tsx` | Exercise both endpoints, the gap and the padding of a narrow sparkline. |
| `packages/admin-ui/src/Breakdowns.tsx` | Keep an estimated, partial or stale server percentage with its qualification in the ring's text and table. Draw a meter only for verified inputs. Hide the percentage if either operand is protected. |
| `packages/admin-ui/src/Breakdowns.test.tsx` | Exercise the three qualified states and the change to a withheld denominator. |
| `packages/admin-ui/src/shared.css` | Give plain links in chart row headings a box that respects the 44 px minimum. |
| `apps/web/src/app/design-system/admin-dashboards/DashboardGallery.tsx` | Name the language selector and keep focus inside the sample when retry, move or reset removes its button. |
| `catalog.ts` in that gallery | Add the selector label in all ten locales. |
| `gallery.css` | Let the label wrap and show keyboard focus on the example heading. |
| `__tests__/DashboardGallery.test.tsx` | Check the selector name across a language change and focus after retries, moving the sample card and resetting it. |

### 3. Verification

I used a pinned, partial checkout. I ran the original tests, then copied only the updated tests into a separate copy of the unchanged sources. All seven new tests failed there for the expected reasons. The same tests passed after the correction.

| Local check | Before | After |
| --- | --- | --- |
| `pnpm --filter @aivo/admin-ui test` | Original 70 passed, 0 failed. With new tests 70 passed, 4 failed. | 74 passed, 0 failed in 6 files. |
| Web Vitest for the gallery and design-system page | Original 16 passed, 0 failed. With new tests 16 passed, 3 failed. | 19 passed, 0 failed in 2 files. |
| `pnpm --filter @aivo/admin-contracts test` | 216 passed, 0 failed. | 216 passed, 0 failed in 15 files. |
| Both package typechecks, strict gallery typecheck and targeted web ESLint | All four passed. | All four passed, 0 diagnostics. |
| Offline Chromium, sparkline endpoints and a single-character host link in a ranked table, English and Arabic at 390 and 1440 px | 8 passed, 12 failed. Eight wrong phone dates and four undersized links. | 20 passed, 0 failed. Each link measured 44 × 44 CSS px. |
| Offline Chromium, ten locales at seven widths, chart and table views | 70 passed, 0 failed. | 70 passed, 0 failed. Four axe scans reported zero violations. |
| `node scripts/ci/check-official-logo.mjs` | Passed. | 6 assets, 1 bundled copy, 9 embedded samples and 4 headers passed. |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` | 48 passed, 0 failed. Including all Step 4 paths 75 passed, 0 failed. | Same counts on both runs. |
| `pnpm prod:gaps` and `pnpm check:admin-e2e-wiring` | Both passed. | Both passed. The scan saw 306 source files, 114 navigation entries and zero API routes. |
| `pnpm turbo lint` | 0 tasks in the partial workspace. | 0 tasks. Only the targeted web ESLint run provides lint evidence. |

A separate keyboard run passed all 20 locale and width combinations at 390 and 1440 px. Four further English and Arabic interaction runs passed with simulated touch and keyboard. I checked the menu control target and decorative arrow colours separately where axe could not resolve them. The gallery uses local examples only.

### 4. Requests for the lead

Please run full workspace lint, the complete product scan and app checks when integrating this revision. The input lane can verify the same sparkline coordinates and focus outcomes in its shared input tests. No generated lesson workspace changed.

### 5. Expected behaviour

Hover and touch at either end of a sparkline should agree with the corresponding table row. A qualified percentage should retain its state and disappear if an operand becomes withheld. The flags, existing administrator routes and service reads are unchanged. A change to a live home or shell would be unexpected. The workflow tree is unchanged from the integration branch trigger review.

### 6. Remaining scope

I stopped at Step 4. No Step 5 shell, Step 6 home, live data binding, shared interaction hook, visual baseline or release change is included. Full application suites, databases, devices, real screen readers, Actions and staging were outside this run. The sponsor disclosure rule still requires the lead's independent reader test.

## Phase B. Findings 9 and 10, shared components and step 5

### 1. Revisions

This pass started at `519d74084b016c96be69356bb7d2259ef262318a`. The last dashboard implementation is `2056a3fdcfb55f6c800947bbde279d1d8a762e25`, retained byte for byte in the integration merge `9025bfc4`. This supersedes the earlier stop at step 4.

### 2. Status and file changes

**Finding 9, fixed in ff22b44f.** In `apps/web/src/app/design-system/admin-dashboards/`, `DashboardGallery.tsx` takes both order and native names from the locale contract. `__tests__/DashboardGallery.test.tsx` checks every option against it. No route was added or removed.

**Finding 10, fixed in d729409e.** In `apps/web/src/components/admin/`, `SponsorDashboard.tsx` distinguishes available usage, a cohort without learners, small cells, other privacy withholding and an unavailable source. Existing responses without the new state retain the older behavior. A failed report can be retried independently of the dashboard. `SponsorDashboard.test.tsx` covers the states, legacy data, request failures and retries. This corrects presentation only. The disclosure function, permissions and response shape are unchanged.

### D14 shared parts before step 6

The five required changes and the other issues in the same review are implemented. A 390 px shell with 16 px gutters keeps two KPI cards per row. A stale figure without its own matching, localized time shows its source and period only. A qualified figure cannot inherit a comparison label for a missing period. The server's nine explicit comparison reasons have separate labels. An unrecognized direction receives no favorable or adverse judgment. The page keeps the same child position during ready, partial and stale refreshes.

| File under `packages/admin-ui/src/` | Change |
| --- | --- |
| `KpiCard.tsx` | Select the matching snapshot label, comparison reason and direction. |
| `KpiCard.css` | Keep two columns at 358 px of usable width. |
| `KpiCard.test.tsx` | Test the nine reasons individually, stale labels, qualified figures, unknown directions and the shell breakpoint. |
| `SourceLine.tsx` | Omit the timestamp alone when no date matches. |
| `DashboardStates.tsx` | Retain the same wrapper and children on refresh. |
| `DashboardStates.test.tsx` | Check that the focused field stays mounted. |
| `Breakdowns.tsx` | Withhold the entire ring when any operand is withheld. Keep permitted links in both views, mark tones and direction, tolerate decimal rounding and explain the five-segment limit with a table fallback. |
| `Breakdowns.css` | Size the selected row's link independently of the listbox. |
| `Breakdowns.test.tsx` | Check withheld inputs, failed rows, decimals, tones and excess categories in both views. |
| `TimeSeries.tsx` | Add a distinct fourth series and localized direction. Preserve actual readings in a table for sparse dates or more than four series. Keep the sparkline readout in the layout. |
| `TimeSeries.css` | Use ink for the fourth trace and reserve the readout line before inspection. |
| `TimeSeries.test.tsx` | Check sparse dates, the fourth stroke and a silent reserved readout. |
| `Patterns.tsx` | Mark internal control groups explicitly. |
| `Patterns.css` | Limit board styles to the board's own elements. |
| `Patterns.test.tsx` | Keep host content outside the control groups. |
| `shared.css` | Limit button, link and table rules to the parts that own them. |
| `types.ts` | Require labels for table fallback, direction and tone. |
| `__fixtures__/dashboard.ts` | Give test charts the labels the host supplies. |

| Other file | Change |
| --- | --- |
| `apps/web/src/app/design-system/admin-dashboards/DashboardGallery.tsx` | Add estimated, permission-limited and not-configured KPI examples. |
| `apps/web/src/app/design-system/admin-dashboards/catalog.ts` | Supply all new labels in ten locales. |
| `apps/web/src/app/design-system/admin-dashboards/__tests__/DashboardGallery.test.tsx` | Verify each new state in the appropriate KPI field in every locale. |
| `packages/design-tokens/scripts/check-raw-colours.mjs` | Add all 28 original shared package source and gallery files to the adopted paths. |
| `packages/design-tokens/scripts/check-raw-colours.test.mjs` | Pin both directories' code and style coverage. |

The focused checks used the package sources and gallery directly with local aliases. No workspace configuration was changed. The original package passed 74 of 74 and gallery passed 15 of 15 before finding 9. The full revised tests were run against the original components and gallery with finding 9 applied, then against the fixes. Chromium tested the isolated gallery with the existing shells’ 16 px gutters at 390, 834, 1112 and 1440 px in English, Arabic and German. All 12 cases kept the row height during focus and hover, with no page overflow. The base showed one 358 px card per row at 390 px, a height change in every case and styles leaking to host content. The fixed row showed two 173 px cards with a 12 px gap. A live dashboard, a production build, a device and a screen reader were outside this check.

| Focused command | Base with new tests | Final |
| --- | --- | --- |
| `vitest run` for the six package files and the gallery with local test aliases | 78 passed, 39 failed | 117 passed, 0 failed. Package 101 and gallery 16 |
| `tsc --noEmit` targeted at the same sources with local workspace paths | 0 diagnostics on the original tests | 0 diagnostics |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` | 48 passed, 0 failed | 76 passed, 0 failed |
| `node --test packages/design-tokens/scripts/check-raw-colours.test.mjs` | 2 passed, 1 failed | 3 passed, 0 failed |

**Step 5, structure delivered in 2056a3fd.** The scope is the lead's order table. Operators keep the current platform shell. The V3 customer frame follows the existing guard and feature reader. A sponsor page selects its own navigation from the active layout segment, including on client navigation. This adds no sponsor role. No new destination is invented for a feature without a route.

| File under `apps/web/` | Change |
| --- | --- |
| `src/app/admin/layout.tsx` | Select the frame after admission, verify the role against the organization context and preserve the existing flag-off path. |
| `src/app/admin/sponsor/page.tsx` | Keep one main landmark under the new frame. |
| `src/app/admin/__tests__/dashboard-shell.test.tsx` | Check admission, fallback, flag isolation, scope, navigation, sponsor and language cases. |
| `src/components/admin/v2/shell/OrgShell.tsx` | Export the existing campus options function for both versions. |
| `src/components/admin/shell/AdminNavDrawer.tsx` | Allow the new structure to supply its drawer presentation while keeping the old defaults. |
| `src/components/admin/v3/shell/renderConsoleFrame.tsx` | Prepare server-side scope, destinations, labels and account content. |
| `src/components/admin/v3/shell/ConsoleFrame.tsx` | Compose the header, rail, drawer, skip link, scoped controls and sponsor destinations. |
| `src/components/admin/v3/shell/ConsoleNav.tsx` | Select and label the current destination and support pinned entries. |
| `src/components/admin/v3/shell/console.module.css` | Apply responsive framing, logical spacing, focus and forced-color styles. |
| `messages/{ar,de,en,es,fr,hi,ja,ko,pt,zh}.json` | Add console labels in each shipping locale. |

### 3. Additional verification

The GitHub connector supplied a file mirror of the private repository. Direct Git checkout lacked credentials. The tests used local dependencies and temporary aliases outside the repo, with the original implementation plus the added tests for the red runs. The original and revised shell tests evolved in stages. The counts below are separate runs.

| Command or target | Before | After |
| --- | --- | --- |
| `node scripts/check-locale-single-registry.mjs` on the available paths | 1 blocking finding | 0 |
| Vitest, gallery with registry test | 15 passed, 1 failed | 16 passed |
| Vitest, SponsorDashboard and its focused TypeScript check | 1 passed, 9 failed | 10 passed, 0 failed. No focused type errors |
| Vitest, OrgChrome, AdminJumpPalette, AdminAccountAvatar and dashboard-shell | Original 21 passed. Initial nine boundary cases had 4 passes and 5 failures. Intermediate run had 33 passes and 2 failures. | 36 passed in 4 files, 0 failed |
| Chromium with the isolated frame, four contexts, ten locales, seven widths | No V3 frame | 280 passed, 0 failed |
| Partial TypeScript check including shell dependencies | No V3 frame | 413 diagnostics in the incomplete dependency tree. None located in changed shell files. Full typecheck pending |

The Chromium harness used local server slots and navigation fixtures. It checked 320, 390, 640, 834, 1111, 1112 and 1440 CSS px for overflow and target sizes. Additional checks covered the 72 px rail and restore, current item in forced colors, Help, drawer and Escape. This does not exercise an authenticated session.

### 4. Requests for the lead

Run the full workspace checks and signed-in layout tests in a complete checkout. Ship the web sponsor fix with the service rule or first. Coordinate step 7 input behavior, including pin persistence, focus and navigation, with the input lane. Confirm the step 3 view models before opening the homes and plan review queue for composition.

### 5. Expected behavior and failure signals

The gallery audit should find one locale authority. A new local language list would invalidate the fix. A withheld sponsor value should explain the privacy decision. A retry on withheld usage or a number where a value was withheld would be a regression. The shared parts should keep the focused field during refresh and withhold incomplete aggregates. Focus loss or a ring made from partial values would invalidate these changes. With the flag off, the existing page and shell should remain. With it on, opening a sponsor route should remove district destinations from both the sidebar and search. A visible district shortcut, an extra main landmark or changed role admission would fail integration.

### 6. Open work

Step 6 awaits the server builders, including the plan review queue and the platform home in its current shell. The question of two sponsor reads remains with the owner. No migration, service, switch, build wiring, deployment, workflow or route was changed. The complete web, platform, mobile, device and screen-reader checks were unavailable here. No approval or deployment is inferred from these local results.

## Integration follow-up, 2026-12-14

### 1. Revisions

The full checkout review of `2056a3fd` found two errors my initial partial check missed. The correction is `828a6bb199eca9db3fc4b990473c6a7237278e6c`.

### 2. Finding 16 and console labels

- `apps/web/src/app/admin/__tests__/dashboard-shell.test.tsx` now selects only the translation branches used by the frame and its navigation. Internal metadata and arrays cannot be passed as messages.
- `apps/web/src/components/admin/v3/shell/ConsoleFrame.tsx` names the district, school and special education labels explicitly. The former dynamic request expanded to four missing support-role labels in the call-site audit. Existing server admission is unchanged.

### 3. Evidence

The strict check against the web app's translation types at version 3.26.5 reproduced both TS2322 errors in the test and returned zero in that file after the fix. Vitest passed 36 of 36 across the four frame and shell files after the correction and again in the combined web run. The call-site audit found four unresolved role messages and one separate IEP key before the two corrections. It found zero defects in the final 495 files it scanned. The admin wiring check passed after retrieving the admin sources. The production gap check passed on 1,252 sources, 3 API routes and 114 navigation entries in the partial tree.

### 4. Requests for the lead

Recheck full web typechecking, input behavior and complete release checks on the integrated tree. Finding 10 still needs the integration verdict.

### 5. Prediction

Both catalogue diagnostics should disappear. The role labels should resolve in the customer consoles. A missing key or any newly admitted role contradicts the expected result.

### 6. Remaining limits

The 67-gate run remains incomplete in this workspace. See [the D15 report](report-codex-one-product.md) for counts. Full application typechecking, release evidence and the Step 6 homes remain open.

## Follow-up · Finding 33

### 1. Integration revisions

Reviewed the report at `d40c6a0620543341869d36295240da561db3fe2f`. The link fix is `318eda5434b021129f660c3be8b2403cd7933c06`.

### 2. Work item

Finding 33 is closed in the focused resolver check. `apps/web/src/components/admin/v3/shell/ConsoleFrame.tsx` now names `/admin/sponsor/facilitators` directly. The parser previously combined a variable home with the suffix and inferred a nonexistent destination. No test or navigation permission changed.

### 3. Verification

The isolated `node check.cjs origin` harness extracted the actual parser and direct-route resolver from `apps/web/scripts/internal-navigation.test.ts` and reproduced one invalid destination in ConsoleFrame. `node check.cjs work` returned zero. The harness used real page paths and omitted unavailable alias configuration. `vitest run apps/web/src/app/admin/__tests__/dashboard-shell.test.tsx` with the local shell config passed 15 of 15, 0 failed.

### 4. Requests for the lead

Run the complete internal navigation test with the repository configuration.

### 5. Predicted behaviour

The resolver should find the sponsor page without reporting `/admin/facilitators`. If it still reports that path, inspect the indicated caller for another computed href. The sponsor navigation and nested selection tests should stay green.

### 6. Open gaps

The complete navigation suite needs the full tree, including Next configuration. This correction alone makes no claim about other navigation, hydration, permissions or staging.

## December 14 follow-up · Step 5 console frames

### 1. Integration revisions

I inspected the frame on `6f74dec6ec18b18f36e02f4e7d7d68cd4461d093`. Its immediate base was `89819c0643bf6b5d6794ac4f9ff67b8de44dc11b`. The correction is `e74045416ed02b537aa16ddacc979f4d3cd55d97` on the integration branch.

### 2. Work item

Step 5's panel mismatch is fixed in the isolated hydration tests. Sponsor navigation now distinguishes the page title, the logo action and the role. The existing admission decision, feature switch and district-to-sponsor exposure are unchanged.

| File | Change |
| --- | --- |
| `apps/web/src/components/admin/v3/shell/ConsoleFrame.tsx` | Give the organization, help and account panels distinct stable targets in the single dashboard header. Use the neutral administrator label for sponsors. Offer a district return link to a district administrator with a verified organization, outside sponsor command search. |
| `apps/web/src/components/admin/v3/shell/ConsoleNav.tsx` | Reuse the building icon for the district destination in the rail and drawer. |
| `apps/web/src/components/admin/v3/shell/renderConsoleFrame.tsx` | Pass the existing localized Home section label to the frame. |
| `apps/web/src/app/admin/__tests__/dashboard-shell.test.tsx` | Hydrate the four layouts under different React tree positions and check trigger, label and close targets. Verify both languages and the boundaries on return navigation and search. |

### 3. Verification

| Command | Previous code | Corrected code |
| --- | --- | --- |
| `vitest run src/app/admin/__tests__/dashboard-shell.test.tsx` with local aliases and isolated providers | 15 existing tests passed. With the new cases 15 passed and 7 failed | 22 passed and 0 failed, repeated |
| `TMPDIR=$PWD/localtmp node browser.cjs` in the local frame harness | 8 hydration mismatches across 8 cases | 0 across 8. All 24 panel open, Escape and focus-return checks passed before and after |
| `tsc --noEmit` with the partial fixture config | No complete baseline | No diagnostics in the four changed files. 19 diagnostics in support files with incomplete dependencies or fixture declarations. This run did not pass overall |

The Chromium harness rendered the actual frame with isolated routing and services at 1440 px in English and 390 px in Arabic for district, sponsor, school and special education. The test reproduces a change in tree position without a change to markup. It does not identify the particular Next.js boundary in the original nine-page report.

### 4. Requests for the lead

Repeat the original development navigation run on all nine pages and the full web typecheck. Keep the sponsor admission decision with the owner.

### 5. Predicted behaviour

The browser and server should agree on panel IDs, popover targets and accessible associations on each route. An ID mismatch at a different element would point to a separate caller. Sponsor search should remain restricted to the two existing sponsor destinations.

### 6. Remaining gaps

The real Next.js production build, live tenant identities, device and screen-reader validation were outside this isolated exercise. No new home, access decision or rollout was made.

## Step 5 hydration and step 6 readiness · 14 December 2026

### 1. Integration revisions

I started this pass from `4dffcf68da44bce894ae0b76b9e98b7132f50c94`. The console fix and tests are in `8aea38a2a22de2a4660bc2964233af427cc8878b`. The same series includes the CX2-3 and CX3-1 work documented in `report-codex-wave2.md`.

### 2. Work item

**Frame hydration fixed in the isolated reproducer.** Next renders the server layout beside the segment assets. A lazy client frame that resolves during hydration can replay without its original sibling position. The resulting React ID differs across the server and browser, including IDs in page content. Keeping the position on a keyed server fragment avoids changing the DOM.

- `apps/web/src/components/admin/v3/shell/renderConsoleFrame.tsx` wraps the frame in the keyed fragment. No fixed IDs were added to children.
- `apps/web/src/app/admin/__tests__/dashboard-shell.test.tsx` exercises the real shared Board through AdminLayout with a lazy frame. It checks a generated ID in content, the Board label association, hydration errors, and district and school role labels in English and Arabic.

**Step 6 waits for step 3.** I checked the web dashboard directory again. The current school and special education builders still put learner names in row text and action labels. The new builders, sponsor read and plan-review queue read with tile-to-row equality checks are absent. The existing homes stay in place. I chose to rebuild the current deadlines tab at `/admin/school/[schoolId]/sped?tab=deadlines`. This keeps one list and the existing access path. Client wrappers will receive serializable models and obtain formatters from `@aivo/admin-contracts`. The first home needs an Arabic server and browser text comparison.

### 3. Verification

| Check | Before | After |
| --- | --- | --- |
| Original shell suite | 22 passed, 0 failed | All 22 still pass |
| Extended shell suite | 24 passed, 1 failed on the ID comparison | 25 passed, 0 failed |
| Negative control with the boundary removed and the district word replaced | 22 passed, 3 failed | 25 passed, 0 failed on the restored implementation |
| Isolated Next 15.5.28 development, delaying only the first frame module read by one microtask | 4 of 4 routes failed, 0 of 16 ID pairs matched | 4 of 4 passed, 16 of 16 pairs matched |
| Normal isolated Next development and production starts | Timing alone did not reliably reproduce the failure | 12 loads and 48 matching pairs per mode, 24 Board label pairs intact, zero browser errors |
| Scoped strict TypeScript and ESLint on the changed frame and test | No complete application baseline | Both passed in the isolated harness |

The controlled delay reproduced the lead's header pair `_R_5abmmlb_` and `_R_1abmmlb_`. Only the local browser harness delayed the read. The production harness ran its build separately from lint and typechecking. It used stand-ins for identity, service reads and supporting controls. The shared admin suite and branch check counts are in the accompanying Wave 2 report.

### 4. Requests for the lead

Please repeat the generated-ID check in the complete application. Devin's dashboard builders, queue read and equality proof are still needed before the homes and rebuilt deadlines tab land together. The sponsor link admission decision remains with the owner. F05 moves with the platform console in step 6.

### 5. Predicted behaviour

The server and browser should agree on generated IDs for shared parts and descendants of the console frame, even if its module resolves during hydration. A warning in a child, an orphaned label or a replaced Board node would invalidate the fix. No flag or menu access changed.

### 6. Remaining gaps

No signed-in tenant run, full application build, staging session, visual baseline change, workflow or deployment. The dashboard homes and queue remain pending their data source.
