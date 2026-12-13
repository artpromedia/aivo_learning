# Admin dashboards as built (2026-12-13)

Read-only review of the three dashboards the owner named, on `integration/platform-redteam-2026-12-13` at `f8561ec9`. Nothing was changed. Findings are numbered AD-1 to AD-18 so the prompts in `../admin-dashboards/` can cite them. AD-19 to AD-22 were added by the lead on 2026-12-13 at `7cff6911`, while preparing the release plan.

"Partner admin" has no console of that name in the code. This review takes it to mean the sponsor console for foundations and non-profits at `/admin/sponsor`. The owner has not yet confirmed that reading (DECISIONS D14, open choice 1).

## The three surfaces

| Dashboard | Route | Code | Size |
| --- | --- | --- | --- |
| District and school admin | `/admin/district/overview`, `/admin/school` | `apps/web/src/app/admin/district/**`, `apps/web/src/components/admin/v2/**`, `apps/web/src/lib/admin-dashboard/**` | 43 district pages, 19 school pages |
| Partner (sponsor) admin | `/admin/sponsor` | `apps/web/src/app/admin/sponsor/page.tsx`, `apps/web/src/components/admin/SponsorDashboard.tsx` | 1 page and a facilitators page |
| Platform admin | `/platform` | `apps/platform-admin/src/**` | 80 pages, 47 entries under `/platform` |

## District and school

- **AD-1 · The first screen is prose.** The home renders, in order: a toolbar with the period selector, a data status line, "Needs attention", a briefing, then "Key figures" (`apps/web/src/components/admin/v2/home/Home.tsx:39-246`). "Key figures" is three text cards. The learning measures sit inside closed `<details>` elements that read "Unavailable" when a measure has no source (`apps/web/src/components/admin/v2/home/Measures.tsx:45-51`, `:87-91`). No chart is visible before scrolling.
- **AD-2 · Usage is hidden.** "Usage and licences", the figures a district buyer asks about first, is a closed `<details>` at the bottom of the page (`Home.tsx:241-243`).
- **AD-3 · No figure shows a direction.** The KPI card can render a change against the previous period (`apps/web/src/components/admin/dashboard/AdminPrimaryKpiCard.tsx:50-56`), and the type allows it only against a real comparison series (`apps/web/src/lib/admin-dashboard/types.ts:132-133`). No builder supplies one. The only assignment in the web app sets it to `undefined` even when the source carries a 30-day change (`apps/web/src/lib/admin-dashboard/district-builders.ts:88`). When a change is shown, the card colours any rise green and any fall red (`AdminPrimaryKpiCard.tsx:51-53`), which is wrong for figures where a rise is bad, such as open safety reports.
- **AD-4 · Two homes ship.** The overview page picks `OrgHome` or the older `AdminDashboardShell` at run time (`apps/web/src/app/admin/district/overview/page.tsx:35`). `AIVO_FEATURE_ORG_ADMIN_V2` is `"true"` in the base manifest (`infra/k8s/web/base/feature-flags-configmap.yaml:117`). The visual baselines under `e2e/tests/ui/admin-dashboard-visual.ui.spec.ts-snapshots/` cover district, school and special education at 390, 800, 1100 and 1440 px and one right-to-left shot.
- **AD-5 · The navigation is a long list.** 53 destinations in six sections across the district and school consoles (`apps/web/src/components/admin/v2/sections.ts:24-76`). Groups can be collapsed one at a time (`apps/web/src/components/shell/AdminResponsiveNav.tsx:62-74`). There is no icon rail, and no way to pin the few pages an administrator uses daily.
- **AD-6 · The jump palette is easy to miss.** "Jump to…" with Ctrl or ⌘ and K exists and works from the keyboard (`apps/web/src/components/shell/AdminJumpPalette.tsx:32`, `:281`), but it is a small control, not a search field in the top bar.
- **AD-7 · The older anatomy crowds its cards.** In `docs/design/district-dashboard-failure-model/after-live-1440.png` each KPI tile carries several provenance chips, the page is cream, the sidebar lists about thirty items, and the charts are nearly empty. The honesty is right. The presentation makes every card look like a warning.

## Partner (sponsor)

- **AD-8 · One client component, four numbers.** `SponsorDashboard.tsx` (339 lines) fetches two endpoints from the browser (`:80`, `:83`), then renders four stat cards (`:212-236`: seats bought and assigned, active and dormant in 30 days, cost per active learner, term countdown), a voucher form (`:247`) and a table (`:296`). There is no chart, no trend and no "needs attention".
- **AD-9 · English only.** The component has no translation calls. Every other admin screen ships in ten locales, including Arabic.
- **AD-10 · It does not use the dashboard system.** It has its own fetch, loading and error handling instead of the source, builder and honest-state pattern in `apps/web/src/lib/admin-dashboard/`. A failed read is handled differently here from every other admin home.
- **AD-11 · It is filed under "Billing".** The navigation entry for `/admin/sponsor` uses the label key `admin.nav.billing` (`apps/web/src/components/shell/nav-config.tsx:149`). A sponsor's home is reached through a billing link.
- **AD-12 · Privacy rules that a redesign must keep.** The impact report carries `privacyPosture`, `minCellSize` and a `suppressed` flag per group (`SponsorDashboard.tsx:39-58`; service routes at `services/billing-svc/src/routes/sponsor-vouchers.ts:151`, `:178`). Any chart, total or change over time has to respect the same suppression.
- **AD-13 · No screen test.** No visual baseline and no entry in `e2e/tests/ui/admin-a11y-matrix.ui.spec.ts` covers the sponsor page. The service tests cover the data.

## Platform admin

- **AD-14 · The redesigned home is switched on nowhere.** `/platform` returns `CommandHome` only when `AIVO_PLATFORM_CONTROL_PLANE_V2` is `"true"` (`apps/platform-admin/src/app/platform/page.tsx:48`, `apps/platform-admin/src/lib/control-plane.ts:5`). No Kubernetes manifest or workflow sets that variable: it appears only in `apps/platform-admin/.env.example`, documents and one test. Operators see the older home: page header, then sections of KPI cards, panels, the role work queue, recent activity and collapsed signals. `apps/platform-admin/CONTROL_PLANE.md` lists the service dependencies the newer home waits on.
- **AD-15 · No figure shows a direction here either.** `PrimaryKpiCard.tsx:58-66` can render a change. Nothing in `apps/platform-admin/src` assigns one.
- **AD-16 · Good parts to keep.** A command palette, a notifications menu, a navigation drawer, role-scoped work queues and audited recent activity already exist (`apps/platform-admin/src/components/shell/`, `apps/platform-admin/src/components/dashboard/`). The panels have real sources: sign-ups per day, billing status, AI cost by tenant, email mix, seat use by tenant, incidents by severity, tenant status, content pipeline, voucher redemptions (`apps/platform-admin/src/lib/dashboard/registry.ts:472-577`, `:936`, `:1088`, `:1197`, `:1343`).

## Shared

- **AD-17 · Three chart kinds, built twice.** Neither app has a chart library. The web console draws `AdminTrendChart`, `AdminBarsChart` and `AdminDonutChart` by hand in SVG with a table alternative (`apps/web/src/components/admin/charts/AdminCharts.tsx:61`, `:133`, `:311`, `:412`). The platform console has its own copies (`apps/platform-admin/src/components/ui/charts.tsx:141`, `:257`, `:337`, and `components/dashboard/CommandChart.tsx`). The panel types allow only `trend`, `bars` and `donut` (`apps/web/src/lib/admin-dashboard/types.ts:203-221`, `apps/platform-admin/src/lib/dashboard/types.ts:110-121`). There is no sparkline, area fill, gauge or progress ring, so the cards the owner likes cannot be built from today's parts.
- **AD-18 · Existing samples are too thin to build from.** `design/samples/2026-12-clean/district.html`, `school.html`, `operator.html` and `operator-detail.html` were made before this direction. They show three navigation items, four tiles, tables, progress bars and one donut. There is no sponsor sample.

## Release and tests (added by the lead, 2026-12-13)

Read at `7cff6911` in the code, the Playwright configs and the workflow files. No test was run.

- **AD-19 · The platform flag is wider than the home.** `controlPlaneEnabled()` is read in 27 files under `apps/platform-admin/src`: the home (`app/platform/page.tsx:48`), both sign-in pages (`app/login/page.tsx`, `app/login/mfa/page.tsx`), the root layout, which marks the page for the control plane's styles (`app/layout.tsx:41`), the console layout, which chooses `ControlPlaneShell` over `PlatformShell` (`app/platform/layout.tsx:21`), the tenants, access, learners and notifications pages, 16 pages under `app/platform/intel/`, and two data modules (`lib/platform-api/intel.ts`, `intel-program-path.ts`). Setting `AIVO_PLATFORM_CONTROL_PLANE_V2` to show the newer home switches all of that on. `CONTROL_PLANE.md` says not to enable it on unit tests alone and lists service work that remains.
- **AD-20 · No CI job compares a dashboard baseline.** `admin-dashboard-visual.ui.spec.ts:92` skips its goldens unless `E2E_VISUAL=1`. The spec is listed in a lane of `.github/workflows/e2e.yml`, but no workflow sets that variable, so the 13 dashboard goldens and the 9 shell goldens of `admin-visual-matrix.ui.spec.ts` are compared only when someone runs them by hand.
- **AD-21 · No workflow runs the platform console's browser tests.** `e2e/playwright.plane.config.ts` is referenced by no workflow, so `plane-overview.plane.spec.ts`, its 6 goldens and the 3 shell goldens run only by hand. That config does not set `AIVO_PLATFORM_CONTROL_PLANE_V2`, so no browser test renders `CommandHome` at all; Five unit test files mention the flag or the home.
- **AD-22 · The web browser lane has no dashboard data.** It runs `apps/web` with no backing services, so every card on the district, school and special education homes renders its `not_configured` state, and that is what the goldens pin (`admin-dashboard-visual.ui.spec.ts:8-10`). `apps/web/src/lib/admin-dashboard/` has no fixture source outside its unit tests. The platform console has one (`NEXT_PUBLIC_PLATFORM_FIXTURES`, `apps/platform-admin/src/lib/platform-api/client.ts:12`), which a production build refuses. A populated, empty, partial or suppressed home cannot be rendered in a web browser test today.

## What this means

1. The honest-state rules are a strength and stay. The work is to show the same true figures with a clear order, direction over time and a chart in the first screen.
2. Direction over time is a data task before it is a design task (AD-3, AD-15). Without a real earlier period there is no change pill and no sparkline.
3. The chart parts have to grow (AD-17) and should exist once, shared by both apps.
4. The sponsor page needs the most work: shell placement, the dashboard system, translations, charts and tests (AD-8 to AD-13).
5. The platform home needs a decision about the control plane flag before any redesign is visible to operators (AD-14).
6. Each console should end with one home, not two (AD-4, AD-14).
7. The rebuilt platform home needs its own way to be switched on, or the whole control plane has to be ready (AD-19).
8. The new baselines are worth little unless a CI job compares them, and the states in BRIEF section 7 need a fixture source for the browser lanes (AD-20 to AD-22).
