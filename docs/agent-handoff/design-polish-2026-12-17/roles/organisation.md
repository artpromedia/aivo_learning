# Role review: district executives, school admins, special-education leads and partners

Read at `5acd13a7` with `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`, `AIVO_FEATURE_ONE_PRODUCT_ACCESS` and `AIVO_FEATURE_ADULT_EXPERIENCE_V2` assumed on. Paths are under `apps/web/src/` unless they start with `packages/` or `docs/`. Partners are sponsor administrators (foundations and non-profits; `NONPROFIT_ADMIN` and `FOUNDATION_ADMIN` both map to `sponsor_admin`, `lib/auth/identity.ts:25-26`). The lead re-read ORG-01 and ORG-03 and confirms them, and captured the district, school and sponsor homes locally (`../evidence/roles/`); the sponsor capture shows "Organization name unavailable" in the top bar and "Unable to load sponsor dashboard (503)" in red with an outline "Retry" pill.

Not read: where a district admin lands after accepting an invitation; `AdminJumpPalette` and `AdminNotificationsBell` internals; the SSO and SCIM page bodies.

## Journey map

**District executive.** Shell `ConsoleFrame` (`components/admin/v3/shell/ConsoleFrame.tsx`). Sidebar groups: Home; Set up (11 pages); People (8); Learning (6); Special education (4); Safety and compliance (9); and "Sponsor console"; each group adds its own "Overview" (`ConsoleNav.tsx:102`).

| Step | Route | Top component |
| --- | --- | --- |
| Invitation | `/district-access` | `DistrictInvitationEntry`, outside the console |
| Home | `/admin` | v2 `OrgHome` (`app/admin/page.tsx:80`); duplicated at `/admin/district/overview` with `ContentCertificationCard` |
| Needs attention | home section | `Home.tsx:91-166` |
| Schools | `/admin/district/schools` | `AdminPageHeader`, `AdminDataGrid`, `Modal` |
| Learners, adoption | `/district/learners`, `/district/analytics` (always 30 days), `/workspace/learning`, DA6 | `AdminDataGrid`, `AdminStatStrip`, `LearningPanel`, `LaunchFrame` |
| Board meeting | DA8 "Board report" under Set up → Guided launch; `/district/exports` under Safety; `/admin/evidence` | `BoardExport`, `AdminDataGrid`, a raw table |
| Settings | `/district/settings`, `/admin/settings` | section editors, `AdminSettingsClient` |
| Roster, SSO | `/district/integrations`, `/scim`, `/sso` | `AdminPageHeader`, `AdminStatStrip`, `AdminDataGrid` |
| Licences | `/district/usage` | meters only; no invoice or billing page |

**School admin.** `/admin` shows `OrgHome` plus `LaunchEntry`; every `/admin/school/*` page gets `SchoolScopeBar` above it (`app/admin/school/layout.tsx:98-103`).

**Special-education lead.** `/admin` shows the v3 `Overview`, the only rebuilt home in use (`app/admin/page.tsx:49`); the review queue is `/admin/school/{id}/sped?tab=deadlines` (`PlanReviewQueue`); other tabs switch to `SchoolSpedWorkspaceCanonical` or the legacy workspace.

**Partner.** `/admin/sponsor` (`lib/auth/roles.ts:48-49`); `ConsoleFrame` shows Home and Facilitators only (`ConsoleFrame.tsx:143-153`); the home is the legacy `SponsorDashboard` with seats, vouchers, impact and renewal on one page; `/admin/sponsor/facilitators` is `SponsorFacilitatorsConsole`; no page for cohorts, impact, billing or settings; "Manage" opens `/admin/settings` in the old shell.

## What the consoles are built from

- **Shells: three in use** (`ConsoleFrame`, v2 `OrgShell`, legacy `AdminConsoleShell` as the fallback under v3, `layout.tsx:27-38`, `ConsoleFrame.tsx:168`), and guided launch draws a fourth, nested rail (`district-launch/LaunchFrame.tsx:40-58`). Two nav definitions (`components/shell/nav-config.tsx:136-231`; `admin/v2/sections.ts:23-78`): under v3, school admins lose Continuity and Devices, special-education leads lose Classes, Learners, Reports and Support cases.
- **Homes: four designs** (v2 `OrgHome`, v3 `Overview`, legacy `SponsorDashboard`, legacy `AdminDashboardShell` when the organisation read fails).
- **Shared parts:** `@aivo/admin-ui` is imported by 2 files in the customer admin app; `Board`, `TrendChart`, `RankedBars`, `RingChart`, `DonutChart`, `AttentionStrip` and `Sparkline` have no callers; the legacy chart set (`admin/charts/AdminCharts.tsx`) still draws the home charts.
- **Headers:** `AdminPageHeader` in 52 files (20 px title); 14 files draw their own at 20 to about 41 px.
- **Buttons:** primitive `Button` (106 uses in 22 files, pill), `ADMIN_*_BUTTON` (11 files, `rounded-sm`), raw `<button>` 274 in 72 files, `AdminButton` 6 uses, launch `.primary` at 8 px, sponsor pages `#5b3df5` with `rounded-xl`.
- **Tables:** `AdminDataGrid` 78 uses, one sorts, three paginate; 24 raw tables.
- **Feedback:** toasts in 23 files, inline status lines in 52; at least 16 local badge or chip functions; the shared `StatusPill` once; four switch implementations.
- **Colour and copy:** 859 raw Tailwind palette classes in 74 files, about 190 hex values (`launch.css` 50, `SponsorFacilitatorsConsole` 34); six component-local string files beside the catalogues.
- **Type:** `text-xs` 805 and `text-sm` 641 against 69 `text-base`; the admin-dashboards brief asks for 16 px body text.
- **Against the teacher and family frames:** top bar 76 px vs 64 px; a drawer below 1112 px vs a sidebar, 88 px rail and phone bottom bar; ink badges vs pink-500; card radius 20 px token vs `rounded-lg` and `rounded-md` panels.

## Findings

| ID | Sev | What the person meets | Evidence | Fix |
| --- | --- | --- | --- | --- |
| ORG-01 | P0 | With the switch on, only the special-education home is rebuilt. Districts and schools keep the v2 home, partners the legacy page: three home designs inside one shell. | `components/admin/v3/home/readHome.ts:14` accepts only `sped_lead` (lead confirmed); the district, school and sponsor builders exist but nothing calls them (`lib/admin-dashboard/rebuilt-homes/district-home.ts:56`, `school-home.ts:65`, `sponsor-home.ts:220`) | Render all four through `renderHome` and `Overview`; retire `OrgHome`, `AdminDashboardShell` and `/district/overview`. |
| ORG-02 | P0 | The district and school first screen does not answer "how are we doing": four measures permanently "Unavailable", rollout health as links, usage and briefing collapsed, no trend, target or comparison. | `Measures.tsx:33-61,115-153,246`; `model.ts:42-47`; `Home.tsx:242-243` | ORG-01; until then, drop the always-unavailable rows. |
| ORG-03 | P0 | With the switch on, the v2 home loses its colours: the 21 `--org-*` variables in `Home.module.css` (and 11 in `learning.module.css`) are defined only in the v2 shell (`v2/shell/shell.module.css:1-7`), which the v3 frame does not render. | lead confirmed the definitions sit only in the v2 shell | Map them to `--access-*` now. |
| ORG-04 | P0 | The partner console is one English-only page: no attention items, no source or time, no chart, money always in US dollars, term status as a raw code, voucher codes shown once with no copy or download, "Request renewal" with no confirmation. | `SponsorDashboard.tsx`: no translation calls; `pendingRenewalRequests`, `asOf` unused (:38-39); `fmtUsd` ignores `currency` (:105-108); :335; :369-377; :191-214 | Build the sponsor home from its builder; add Seats and vouchers, Impact, Term and billing, Settings, as `admin-dashboards/BRIEF.md` section 11 says. |
| ORG-05 | P1 | The partner Facilitators page looks like another product: off-brand violet, a second logo, an "Org Console" chip, "(Email-First V2)", a 28 px "Revoke Scope" with no confirmation. | `SponsorFacilitatorsConsole.tsx:136-151,169,224,289-296`; 34 hex; English only | Rebuild on `AdminPageHeader`, `AdminDataGrid`, `AdminConfirmDialog`. |
| ORG-06 | P1 | The shell changes when a read fails: "Manage" takes a partner to the old shell; a failed membership read gives any admin the old shell and home; the partner's top bar reads "Organization name unavailable". | `ConsoleFrame.tsx:168,221-227`; `lib/.../org-admin-v2.ts:33-35`; `app/admin/page.tsx:80` | Always `ConsoleFrame`; the partner's name from the billing read; failure inside the frame. |
| ORG-07 | P1 | Every district admin sees "Sponsor console" in the sidebar, which then tries to read sponsor data for the district. | `ConsoleFrame.tsx:154-155`; `access.ts:40`; `SponsorDashboard.tsx:124-128,221-223` | Show it only to organisations with a sponsor programme. |
| ORG-08 | P1 | The board pack is hard to find: Board report under Set up → Guided launch, in English; no Reports group; Exports under Safety; "Evidence" is an operator page with English headings; no print layout. | `launch-routes.ts:11,36`; `Insights.tsx:157-166`; `app/admin/evidence/page.tsx:1-15,53-59`; `sections.ts:62` | A Reports group (Board report, Learning, Usage, Exports); Evidence out of customer nav; print CSS. |
| ORG-09 | P1 | Guided launch is a shell inside the shell: its own rail, logo, account block and palette (`#5d36a7`, teal focus `#187387`, page `#f5f5fb`), visible screen codes ("DA2"), English errors. | `LaunchFrame.tsx:40-63`; `launch.css:3-11,51-55`; `LaunchPage.tsx:40-49` | Stepper pages inside `ConsoleFrame` on tokens. |
| ORG-10 | P1 | Figures off the home name no source or time; v3 prints UTC, v2 prints local time. | 0 of 21 `AdminStatStrip` uses pass `provenance`; `Overview.tsx:45-51`; `PlanReviewQueue.tsx:150-160`; `Measures.tsx:184-186` | Provenance required; one labelled time zone (the organisation's). |
| ORG-11 | P1 | Reporting periods do not line up (home 7/30/90 days, term, year; Analytics always 30; partner 365; Usage monthly; special education a snapshot), and the home's choice does not carry to other pages. | `admin-contracts/dashboard.ts:147-153`; `analytics/page.tsx:58`; `v2/shell/navigation.ts:22-30` | One period control in the page header, carried in the URL. |
| ORG-12 | P1 | A new organisation's first run is scattered: the setup checklist is English, indigo and rose, sits below the figures and has no retry; four more setup entry points; schools and partners have none. | `DistrictFirstRunChecklist.tsx:36-44,96-173`; `Home.tsx:219`; `LaunchEntry.tsx:12` | One checklist as the first attention item for an empty organisation. |
| ORG-13 | P1 | School pages show organisation, campus and role twice (top bar and a scope bar whose campus control is a second violet). | `school/layout.tsx:98-103`; `SchoolScopeBar.tsx:121` | Drop the bar under v3. |
| ORG-14 | P1 | The same action differs on neighbouring pages: square "Import" beside pill "Add school"; a square violet link on Learners; a rounded violet outline on Analytics. | `schools/page.tsx:133-139`; `learners/page.tsx:86-91`; `analytics/page.tsx:58-63` | The single button family. |
| ORG-15 | P1 | Page titles from 20 to about 41 px; tabs above the title in the review queue; "Provision a learner" has its own English header and a second h1 after success. | `AdminPageHeader.tsx:72`; `Home.module.css:20-22`; `PlanReviewQueue.tsx:91-103`; `district/learners/provision/page.tsx:13-21` | One header: title about 28 px, lede 16 px. |
| ORG-16 | P1 | Old and unofficial colours: two settings switches drawn differently, warm `#F1ECE2` bars, traffic-light hex in analytics, the district brand colour defaulting to the logo violet, a violet focus ring in the v2 workspace. | `AdminSettingsClient.tsx:79`; `district/settings/page.tsx:322-324,409`; `analytics/page.tsx:18-21,113`; `workspace.module.css:17,26` | Tokens only. |
| ORG-17 | P2 | Tables cannot be sorted (1 of 78), rarely paginate (3), almost never bulk-select. | inventory above | Defaults in the shared table. |
| ORG-18 | P2 | Confirmations and feedback differ page to page. | inventory above | One dialog, one toast. |
| ORG-19 | P2 | Naming drift: "Sponsor console", "Sponsor Program", "Sponsor Org Console", "Funder impact report"; "Add a learner" opens "Provision a learner"; "licences" and "licenses"; every group repeats "Overview". | `SponsorDashboard.tsx:220,256,382`; `launch-routes.ts:8`; `Workspace.tsx:33-42` | Copy pass, one catalogue. |
| ORG-20 | P2 | Breakpoints differ from the teacher and family frames (v2 home 1160/950/760 px); the partner page adds a second padded wrapper. | `console.module.css:189-232`; `Home.module.css:340-355`; `sponsor/page.tsx:31` | 390, 834, 1112, 1440 px and one inset. |
