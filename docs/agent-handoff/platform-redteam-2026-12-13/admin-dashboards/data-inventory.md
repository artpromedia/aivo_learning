# D14 Admin Dashboards — Data Inventory, View-Model & Architecture Proposal (Phase A)

- **Base SHA:** `ac94ee197` (`integration/platform-redteam-2026-12-13`)
- **Lane:** Devin (data, read endpoints, view-model contracts, fixtures)
- **Scope:** Every figure in `BRIEF.md` section 3, every KPI and panel in `apps/web/src/lib/admin-dashboard/` and `apps/platform-admin/src/lib/dashboard/`, and every sponsor figure in `apps/web/src/components/admin/SponsorDashboard.tsx` and `services/billing-svc/src/routes/sponsor-vouchers.ts`.

---

## 1. Figures in BRIEF Section 3 With No Source Today (Action for Codex)

Per `BRIEF.md` section 3 and `prompt-devin.md` Phase A item 1, Codex must **remove or relabel** these in the Phase A samples unless the owner approves the corresponding Gate B addition in `../proposal-d14-dashboard-data.md`:

| Console | BRIEF Section 3 Figure | Status Today | What Codex Should Show Instead (Without Gate B) |
| --- | --- | --- | --- |
| **District** | KPI: *Learners active in the period* | **No source today.** `GET /admin/districts/:id/overview` returns enrolled `learners.total` and `learners.delta30` (newly created), not active learners in the period. (`lesson_sessions` exists in Postgres — one more query under Gate B.) | Use **Active schools** (`schools.total`) or **Rostered schools** (`rosterHealth`), both sourced today. |
| **District** | Breakdown: *Learning by school, ranked* | **No source today.** `district_mastery_daily` is tenant-level (`tenant_id, day`), not per-school. `learnersBySchool` ranks **enrolled learners by school** (top 5 + other). | Relabel as **Enrolled learners by school** (`learnersBySchool`) or **Upcoming plan reviews by school** (`districtSped.bySchool`). |
| **District** | Status mix: *Rollout health* | **No dedicated district rollout-stage source.** `school_deployments` milestones are platform-scoped (`/api/admin-svc/platform/deployments`). District overview has `rosterHealth` (rostered vs not rostered schools) and `pilots` (`active`, `starting_soon`, `paused`, `completed`). | Use **Roster health (schools rostered vs not)** or **Pilot programs by state**. |
| **School** | KPI: *Learners active in the period* | **Not returned as a scalar today.** `school-overview.ts:299-320` already loads campus `lesson_sessions` (`learnerId`), so distinct active learners is derivable in memory (Gate B additive field). | Use **Lesson completion rate** (`lessonActivity.completionRate`) or **Classes** (`classes.total`), sourced today. |
| **School** | KPI & Target card: *Licences in use out of licences bought* | **No source at school scope.** Seat limits (`tenants.seat_limit`, `seat_pools.total`) are organization-level, not per-school. | Use **Roster completeness** (`rosterHealth`: learners in classes out of total learners) as the school target ring. |
| **Sponsor** | Main trend: *Learning minutes or attendance over the window* | **No daily/weekly series returned today.** `buildSponsorImpactReport` returns scalar totals only. `learning_usage_sessions` has `created_at` + `active_seconds`, so a daily/weekly series is one more query (Gate B additive field), suppressed whenever `overall.learnerCount < 5`. | Omit the trend chart in the no-Gate-B sample (or show explicit "no daily series yet" honest state) until Gate B approves the series field. |
| **Sponsor** | Impact table: *Mastery growth (%)* | **No source today.** Hardcoded `null` at `services/billing-svc/src/lib/sponsor-vouchers.ts:868`. | Omit mastery growth from all sponsor samples and tables. |

---

## 2. Data Inventory

Legend for **Earlier period**:
- **Already returned**: endpoint already returns a real prior-window value of equal length.
- **One more query**: underlying table stores timestamped rows (`created_at`, `started_at`, `day`, etc.), so an equal-length prior window can be queried without a schema migration (requires additive contract field in Gate B).
- **No**: point-in-time mutable snapshot table with no historical snapshot table (or countdown metric where a prior-period delta is meaningless). Card must render explicit `comparison: { kind: "none", reason }`.

### 2.1 District Console (`/admin/district/overview`)

Primary read: `GET /admin/districts/:districtId/overview?period=` (`services/admin-svc/src/routes/district-overview.ts:143`, reader `services/admin-svc/src/lib/district-overview-read.ts:198`, web source `apps/web/src/lib/admin-dashboard/sources/district.ts:147`, builder `apps/web/src/lib/admin-dashboard/district-builders.ts:70`).
Independent read: `districtIep` (`apps/web/src/lib/admin-dashboard/sources/district.ts:347`) → `GET /api/iep/district/:tenantId/summary` (`iep-svc`) for cutover tenants, or web-local `getDistrictIepSummary` (`@/server/services/iep/compliance`).

| Figure | Console | Source (service, route, `file:line`) | Unit | Freshness & "as of" | Period & TZ today | Earlier period (equal length)? | Daily/weekly series? | Real target total? | Rise is | Privacy limits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Enrolled learners** (KPI `learners`) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview-read.ts:279-320`, `district-builders.ts:80-96`) | count (learners) | Live SQL + snapshot fallback (`stale` carries `snapshotAt`); `readAt` = query time; no `sourceAsOf` | Snapshot (`district_released_at IS NULL`); `delta30` is trailing 30d UTC (`now - 30d`) | **One more query** (`learners.created_at` supports new-enrollments in current vs prior window; true historical total snapshot = **No** because `district_released_at` is mutable, though `created_at < prevEnd AND (district_released_at IS NULL OR district_released_at >= prevEnd)` approximates it) | **One more query** (daily new enrollments from `learners.created_at`) | Yes (`tenants.seat_limit` when set) | Good (growth) / Neutral | Aggregate count only; no learner PII |
| **Learners active in the period** *(BRIEF §3)* | District | **NO SOURCE TODAY** (table `lesson_sessions` exists; not queried in `district-overview-read.ts`) | count (learners) | N/A | N/A | **One more query** (Gate B: query `lesson_sessions` for `[since, now)` and `[since - W, since)` in UTC) | **One more query** (daily distinct active learners from `lesson_sessions.started_at`) | Yes (`learners.total` enrolled) | Good | Aggregate count only; no learner PII |
| **Active schools / programs / partner sites** (KPI `schools`) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview-read.ts:242-274`, `district-builders.ts:98-111`) | count (schools) | Live SQL + snapshot fallback; `readAt` only | Snapshot; `schoolsDelta30` = created in last 30d UTC | **No** for historical total (schools can be deleted); **One more query** for new schools created per window | No | No | Good / Neutral | Tenant-scoped aggregate |
| **Licences / seats in use (Seat utilization)** (KPI `seat-utilization` & Target card) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview-read.ts:242-274,279-320`, `district-builders.ts:114-135`) | percent (`enrolled / seatLimit`) | Live SQL + snapshot fallback; weakest-input state (`organizationSummary`, `learners`) | Snapshot | **No** (`tenants.seat_limit` has no history table) | No | **Yes** (`tenants.seat_limit`; `not_configured` when null/0) | Neutral (warn `>= 85%`) | Tenant-scoped aggregate |
| **Plan reviews due (IEP reviews)** (KPI `iep-reviews`) | District | `iep-svc` `GET /api/iep/district/:id/summary` or web `getDistrictIepSummary` (`sources/district.ts:347-453`, `district-builders.ts:138-169`) | count (`overdue + due30`) | Live SQL; independent failure domain; `readAt` only | Snapshot (overdue + next 30d UTC) | **No** (mutable `review_date` / `lifecycle_state`, no historical snapshot table) | No | **Partial** (`active` IEPs total exists, so overdue/due out of active IEPs is a real denominator) | **Bad** (more overdue/due reviews is worse) | Canonical `iep-svc` suppresses small cohorts (`count: null` → `partial` state, never fabricated) |
| **Roster / SIS health** (KPI `roster-health`) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview-read.ts:397-440`, `district-builders.ts:172-191`) | ratio (`rostered / schoolsTotal`) | Live SQL + snapshot fallback; `readAt` only | Snapshot | **No** (`integration_connections.status` is mutable) | No | **Yes** (`schoolsTotal`) | Good (more rostered) | Tenant-scoped aggregate |
| **Compliance score** (KPI `compliance`) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview.ts:401-439`, `district-builders.ts:195-237`) | percent (0–100) | Live SQL; `not_configured` when tenant has not started compliance | Snapshot | **No** (current control evidence state; no historical score table) | No | **Yes** (`controlModel.length` controls) | Good | Evidence counts/dates only; artifact keys/notes withheld |
| **Participation over the period** (Panel `participation-trend`) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview-read.ts:377-392`, `district-builders.ts:326-362`) | percent of learners (`onTrack`, `mastery`, `atRisk`, `needsSupport`) | Live SQL over `district_mastery_daily`; `sourceAsOf` = latest observed `day` (`T00:00:00.000Z`) | Resolved period (`7d`/`30d`/`90d`/`term`/`year`, default 30d), UTC day keys (`YYYY-MM-DD`) | **One more query** (read `day >= prevSince AND day < trendSince` from `district_mastery_daily`) | **Yes — already returned** (daily `trendDays`, null gaps for unobserved days) | No (100% scale) | Good (`onTrack`, `mastery`) / Bad (`atRisk`, `needsSupport`) | Tenant-level daily aggregate; no learner PII |
| **Enrolled learners by school** (Panel `learners-by-school`; *BRIEF §3 calls it "Learning by school"*) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview-read.ts:279-320`, `district-builders.ts:363-393`) | count (learners) | Live SQL + snapshot fallback | Snapshot (top 5 schools + collapsed `other`) | **No** (no per-school historical enrollment snapshot) | No | **Yes** (`learnersBySchool.total`) | Neutral | School names + counts only; no learner PII |
| **SPED reviews by school** (Panel `sped-by-school` & Queue) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview.ts:388-399`, `district-builders.ts:394-457`) | count (upcoming IEP reviews, caseload, interventions) | Live SQL + snapshot fallback | Next 120d + overdue (UTC) | **No** (mutable review dates) | No | No | **Bad** (more overdue/upcoming reviews) | School-level counts only; no learner names |
| **Plan reviews by state** *(BRIEF §3 Status mix)* | District | `districtIep` (`sources/district.ts:316-331`) | count (IEPs by state: `active`, `overdue`, `reviewsDueIn30Days`, `drafts`, `awaitingSignatures`) | Live SQL; independent source | Snapshot | **No** | No | **Yes** (sum of lifecycle buckets) | Neutral / Bad (`overdue`, `awaitingSignatures`) | Canonical `iep-svc` small-cohort suppression applies |
| **Pilots / rollout status** (Source `seats` / `pilots`) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview-read.ts:324-373`) | count (pilot programs by `active`, `starting_soon`, `paused`, `completed`) | Live SQL + snapshot fallback | Snapshot + `delta30` (created in 30d) | **No** (mutable status) | No | **Yes** (`programsTotal`) | Good (`active`/`completed`) | Tenant-scoped aggregate |
| **Recent activity** (`auditActivity`) | District | `admin-svc` `GET /admin/districts/:id/overview` (`district-overview-read.ts:446-475`, `district-builders.ts:460-478`) | event rows (newest 6) | Live SQL; `sourceAsOf` = newest `created_at` | Latest 6 rows (UTC timestamps) | N/A (feed) | N/A | N/A | Neutral | Allowlisted customer-visible action codes only (`customerVisibleActionCodes()`) |
| **Needs attention** (`iep-overdue`, `schools-not-rostered`, `seat-utilization`, `iep-due-soon`, `setup-term-calendar`) | District | Derived from `districtIep`, `rosterHealth`, `organizationSummary+learners`, `periodResolution` (`district-builders.ts:242-322`) | count + severity | Inherits source freshness | Snapshot / resolved period | N/A (exception list) | N/A | N/A | **Bad** (0 = all clear) | Aggregate counts only |

### 2.2 School & Special Education Consoles (`/admin/school`, `/admin/school/sped`)

Primary read: `GET /admin/schools/:schoolId/overview?period=` (`services/admin-svc/src/routes/school-overview.ts:212`, web sources `apps/web/src/lib/admin-dashboard/sources/school.ts:134` & `sped.ts:54`, builders `school-builders.ts:66` & `sped-builders.ts:42`).

| Figure | Console | Source (service, route, `file:line`) | Unit | Freshness & "as of" | Period & TZ today | Earlier period (equal length)? | Daily/weekly series? | Real target total? | Rise is | Privacy limits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Enrolled / active learners** (KPI `learners`) | School | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:264-273`, `school-builders.ts:68-77`) | count (learners) | Live SQL; `readAt` only | Snapshot (`newLearners30d` = trailing 30d UTC) | **One more query** for new enrollments; **No** for historical total | **One more query** (daily created from `learners.created_at`) | No (seat limit is district-level) | Good / Neutral | Campus-scoped (`campusLearnerFilter`), no learner PII on KPI |
| **Learners active in the period** *(BRIEF §3)* | School | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:299-320` — `sessionsRead` already loads `learnerId` in window, not exposed as scalar yet) | count (distinct learners with session) | Live SQL | Resolved period (default 30d), UTC | **One more query** (extend `sessionsRead` to `[termSince - W, now)`) | **One more query** (group `lesson_sessions` by UTC day) | **Yes** (`counts.learners`) | Good | Campus-scoped aggregate |
| **Staff (teachers)** (KPI `staff`) | School | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:274-285`, `school-builders.ts:78-88`) | count (active teachers) | Live SQL; `readAt` only | Snapshot (`deactivatedAt IS NULL`) | **No** (mutable deactivation) | No | No | Neutral | Campus-scoped count |
| **Classes** (KPI `classes`) | School | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:286-298`, `school-builders.ts:89-99`) | count (classes) | Live SQL; `readAt` only | Snapshot (`newClasses30d` = trailing 30d UTC) | **One more query** for new classes; **No** for historical total | No | No | Neutral | Campus-scoped count |
| **Lesson completion rate** (KPI `completion` & Panel `completion-trend`) | School | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:299-320`, `school-builders.ts:104-122,235-260`) | percent (`completed / started`), empty when 0 sessions | Live SQL over `lesson_sessions` | Resolved period (default 30d), UTC day keys (`utcDayKey`) | **One more query** (query `[termSince - W, termSince)` from `lesson_sessions`) | **Yes — already returned** (`termTrend`: daily `completionRate` + `sessions`) | **Yes** (100% / `sessionsInWindow`) | Good | Campus-scoped aggregate; no learner PII |
| **Unassigned learners / Roster health** (KPI `unassigned` & Panel `roster-health` donut / Target card) | School | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:264-298`, `school-builders.ts:125-142,292-321`) | count (`unassigned`) & ratio (`complete / total`) | Live SQL | Snapshot | **No** (mutable classroom membership) | No | **Yes** (`rostering.total`) | **Bad** (unassigned) / **Good** (in classes) | Campus-scoped aggregate |
| **Class health** (Panel `class-health` & Queue) | School | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:286-328`, `school-builders.ts:261-291`) | count of classes by `on_track`, `at_risk`, `needs_support`, `no_data` | Live SQL (`admin_classrooms` + `gradebook_entries`) | Snapshot | **No** (mutable current status) | No | **Yes** (`classes.length`) | Good (`on_track`) / Bad (`at_risk`, `needs_support`) | `masteryScore` withheld for `SPED_LEAD` tokens |
| **IEP reviews due / overdue** (KPI `iep-reviews`, SPED KPIs `active-ieps`, `overdue-reviews`, `due-7`, `due-30`, Panel `review-distribution`) | School & SPED | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:333-456`, `school-builders.ts:145-165`, `sped-builders.ts:47-88,195-231`) | count (finalised IEPs by review window) | Live SQL unbounded `COUNT(*)` | Snapshot (overdue ≤365d back, due 7d, 30d, 120d UTC) | **No** (mutable `review_date` / `lifecycle_state`) | No | **Yes** (`activeIeps`) | **Bad** (overdue, due soon) | **Privacy note:** `upcomingIepReviews` queue rows currently include `learnerName` (`school-builders.ts:340`, `sped-builders.ts:327`). Under BRIEF rule 9 ("No named learner on a home"), home queue rows for district/school/platform must not expose named learners on the home screen (flag for Codex/Phase B review). |
| **Active caseload & Caseload by therapist** (SPED KPI `caseload` & Panel `caseload-by-therapist`) | SPED | `admin-svc` `GET /admin/schools/:id/overview` (`school-overview.ts:486-520`, `sped-builders.ts:90-107,232-275`) | count (active assignments, therapist count) | Live SQL bounded scan + unbounded total | Snapshot | **No** | No | No | Neutral | Campus-scoped; therapist names only |
| **Consent gaps & active/revoked consent** (SPED KPI `consent-gaps`, School/SPED signals) | School & SPED | `admin-svc` `GET /admin/schools/:id/overview` (`school-builders.ts:413-421`, `sped-builders.ts:111-127,351-366`) | count (learners) | Live SQL unbounded `COUNT(*)` | Snapshot | **No** | No | **Yes** (`activeIeps`) | **Bad** (consent gaps, revoked) / **Good** (active) | Aggregate count only |
| **Interventions by tier** (SPED Panel `interventions-by-tier`, School/SPED signals) | School & SPED | `admin-svc` `GET /admin/schools/:id/overview` (`sped-builders.ts:276-303`) | count (active interventions by tier) | Live SQL (discloses `truncated`) | Snapshot | **No** | No | **Yes** (`activeTotal`) | Neutral | Aggregate count only |
| **Recent audited activity** (`auditActivity`, `spedActivity`) | School & SPED | `admin-svc` `GET /admin/schools/:id/overview` (`school-builders.ts:442-457`, `sped-builders.ts:396-411`) | event rows | Live SQL over `admin_audit_log` | Latest rows (UTC) | N/A (feed) | N/A | N/A | Neutral | SPED narrowed to own rows server-side |

### 2.3 Partner / Sponsor Console (`/admin/sponsor`)

Today: `SponsorDashboard.tsx` fetches two `billing-svc` endpoints directly from the browser (`:80`, `:83`) and does not fetch the third existing endpoint (`GET /vouchers`).
Routes: `services/billing-svc/src/routes/sponsor-vouchers.ts` (`:109`, `:151`, `:178`), implementation `services/billing-svc/src/lib/sponsor-vouchers.ts` (`:210`, `:632`, `:790`).

| Figure | Console | Source (service, route, `file:line`) | Unit | Freshness & "as of" | Period & TZ today | Earlier period (equal length)? | Daily/weekly series? | Real target total? | Rise is | Privacy limits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Seats assigned / bought** (KPI & Target card) | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/dashboard` (`sponsor-vouchers.ts:633-685`) | count (`assigned / bought`, plus `available`, `waitlisted`) | Live SQL; `asOf` = `now.toISOString()` | Snapshot (`enterprise_seat_assignments.status = 'active'`) | **No** (mutable assignment status, no historical pool snapshot) | No | **Yes** (`seats.bought`) | Good (assigned up to bought) | Aggregate counts only; never learner-level |
| **Learners active / dormant (30d)** (KPI) | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/dashboard` (`sponsor-vouchers.ts:660-680`) | count (`active`, `dormant = assigned - active`) | Live SQL over `learning_usage_sessions`; `asOf` = `now` | Trailing 30d rolling UTC (`now - 30d`) | **One more query** (`[now - 60d, now - 30d)` on `learning_usage_sessions`) | **One more query** (daily distinct active learners) | **Yes** (`seats.assigned`) | **Good** (active) / **Bad** (dormant) | **Privacy gap today:** `buildSponsorDashboard` does NOT apply `MIN_SPONSOR_CELL_SIZE = 5` suppression to `seats.active`/`dormant`! Must enforce `n >= 5` on active/dormant and their delta in Phase B if `assigned > 0 && assigned < 5`. |
| **Cost per active learner** (KPI) | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/dashboard` (`sponsor-vouchers.ts:686-693`) | USD cents (`totalContractCents / active`, `null` when `active === 0`) | Live SQL; `asOf` = `now` | Trailing 30d rolling UTC (denominator = 30d active) | **One more query** (using prior-30d active count, only if contract started before prior window) | No | No | **Bad** (higher cost per active learner is worse) | Must be withheld (`null`) if `active` is suppressed (`< 5`), otherwise `totalContractCents / costPerActive` reveals exact `active`! |
| **Days left in the term** (KPI) | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/dashboard` (`sponsor-vouchers.ts:695-700`) | days (`ceil((endsAt - now) / 1d)`, `null` = ongoing) | Live SQL; `asOf` = `now` | Snapshot (`enterprise_contracts.ends_at`, UTC) | **No** (countdown metric; prior period meaningless) | No | **Yes** (term length `endsAt - startsAt` when both present) | Neutral (warn when `<= 30d`) | Contract metadata only |
| **Pending renewal requests** (Needs attention) | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/dashboard` (`sponsor-vouchers.ts:701-705`) | count (`seat_requests` where `status = 'pending'`) | Live SQL; `asOf` = `now` | Snapshot | **No** | No | No | **Bad** (needs action) | Tenant-scoped count |
| **Overall impact: learners, learning minutes, attendance rate** | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/impact-report?windowDays=` (`sponsor-vouchers.ts:790-943`) | count, minutes, percent | Live SQL; `generatedAt` = `now` | Rolling `windowDays` (7–365, default 30d), UTC | **One more query** (`[since - windowDays, since)` on `learning_usage_sessions`) | **One more query** (daily/weekly `learning_minutes` & `attendance_rate_pct` — **not returned today**) | **Yes** (`overall.learnerCount` / 100%) | Good | **CRITICAL AD-12 GAP:** Today `suppressCell` suppresses any single row with `0 < n < 5`, but does NOT perform **complementary suppression**. If 1 cohort is suppressed (`n = 3`) and 1 cohort is shown (`n = 10`) with `overall` (`n = 13`), subtraction (`13 - 10 = 3`) leaks the suppressed cohort's exact count and minutes! Phase B must suppress `overall` (or secondary cohort) whenever subtraction could recover any suppressed group. |
| **Impact by cohort, ranked** (Breakdown) | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/impact-report` (`sponsor-vouchers.ts:879-924`) | per-cohort `learnerCount`, `learningMinutes`, `avgMinutesPerLearner`, `attendanceRatePct`, `suppressed` | Live SQL; `generatedAt` = `now` | Rolling `windowDays` (default 30d), UTC | **One more query** (only for unsuppressed cohorts in BOTH windows) | **One more query** (suppressed cohorts get no series) | No | Good | Small-cell suppression (`minCellSize = 5`): suppressed cohorts carry `null` for all metrics, no delta, no series, and cannot be reconstructed from `overall` |
| **Mastery growth (%)** (`masteryGrowthPct`) | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/impact-report` (`sponsor-vouchers.ts:868`) | percent | **NO SOURCE** (hardcoded `null`) | N/A | **No** | No | No | Good | N/A — omit from samples |
| **Vouchers by state** (Status mix) & **Vouchers issued** (Table) | Sponsor | `billing-svc` `GET /api/billing/sponsors/:tenantId/vouchers` (`sponsor-vouchers.ts:210-259`) | count by state (`redeemed`, `available`, `expired`, `inactive`) + table rows (newest 200) | Live SQL over `billing_coupons` + `seat_pools.metadata.waitlist`; no `asOf` yet | Snapshot (UTC timestamps) | **One more query** (vouchers issued/redeemed in current vs prior window via `created_at` / `billing_coupon_redemptions.redeemed_at`) | **One more query** (daily redemptions) | **Yes** (`seats.bought` / total issued) | Good (redeemed) | No learner PII; `assignedEmail` is sponsor-entered invite email (withhold on home table if not needed). Note: current query has `LIMIT 200`, so unbounded state counts need one `GROUP BY` query (Gate B additive field). |

### 2.4 Platform Admin Console (`/platform`)

Both homes (`PlatformOverviewPage` and `CommandHome`) share `apps/platform-admin/src/lib/dashboard/registry.ts` (9 roles: `super`, `devops`, `engineering`, `finance`, `sales`, `marketing`, `security`, `support`, `care`). `CommandHome` overrides 6 readers with strict Zod validation in `command-read.ts` and adjusts presentation in `command.ts`.

| Figure | Roles | Source (service, route, `file:line`) | Unit | Freshness & "as of" | Period & TZ today | Earlier period (equal length)? | Daily/weekly series? | Real target total? | Rise is | Privacy limits |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Learners total** (KPI `learners`) | `super`, `devops`, `engineering` | `admin-svc` `GET /api/admin-svc/platform/system-health` (`platform.ts:572-575`, `registry.ts:650`) | count (learners) | Live SQL; `readAt` only | Snapshot (`COUNT(*)`) | **One more query** (for new learners in window via `usage-trends`; total snapshot = **No**) | **Yes** (new learners/day via `usage-trends`) | No | Good | Aggregate count only |
| **Customer organizations** (KPI `customer-orgs`) | `super` | `admin-svc` `GET /api/admin-svc/platform/system-health` (`platform.ts:565-567,626-637`, `registry.ts:660`) | count (B2B tenants) | Live SQL; `readAt` only | Snapshot (`district + school + unknown`; note: `B2B_NONPROFIT` & `B2B_FOUNDATION` currently fall into `unknown` at `platform.ts:633`!) | **No** (snapshot) | **One more query** (`tenants.created_at`) | No | Good | Aggregate count only |
| **Services healthy / health checks** (KPI `services-healthy`) | `super`, `devops`, `engineering` | `admin-svc` `GET /api/admin-svc/platform/system-health` (`platform.ts:642-656`, `registry.ts:399`, `command.ts:49-52`) | ratio (`ok / total` checks) | Live SQL probe latencies; `readAt` only | Snapshot | **No** (live health probe) | No | **Yes** (total checks = 5) | Good | Internal ops only |
| **Seat utilization across tenants** (KPI `seat-utilization`, Panel `seat-util-by-tenant`, Target card) | `super`, `finance`, `sales` | `admin-svc` `GET /api/admin-svc/seats` (`platform.ts:2221-2330`, `command-read.ts:71-84`, `registry.ts:433,577`) | percent (`used / cap` across capped non-family tenants) | Live REPEATABLE READ SQL; `sourceAsOf` = query time | Snapshot | **No** (no historical seat snapshot) | No | **Yes** (`totals.allocated` / capped `seatLimit`) | Neutral (warn `>= 85%`) | Tenant-level aggregates only |
| **MRR** (KPI `mrr`) & **Billing / revenue mix** (Panel `revenue-mix`) | `super`, `finance` | `admin-svc` `GET /api/admin-svc/billing/accounts` (`platform.ts:2421-2510`, `command-read.ts:48-59`, `registry.ts:451,496`, `command.ts:9-23,43-48,81-88`) | currency (multi-currency in `command.ts`) & account count by status | Live SQL + `billing-svc` facts; `sourceAsOf` = query time | Snapshot | **No** (mutable `subscriptions` table, no MRR snapshot table) | No | **Yes** (`accounts.length` for status mix) | Good (MRR) / Bad (`past_due`, `canceled`) | Tenant-level billing only |
| **AI spend (24h)** (KPI `ai-spend`), **AI requests (24h)** (`ai-requests`), **AI avg latency (24h)** (`ai-latency`) | `super`, `devops`, `engineering` | `admin-svc` `GET /api/admin-svc/platform/system-health` (`platform.ts:584-595,665-668`, `registry.ts:683,759,774`, `command.ts:53`) | USD (estimated), count, ms | Live SQL over `ai_usage_log`; `estimated` state for spend | Trailing 24h rolling UTC (`now - 24h`) | **One more query** (`[now - 48h, now - 24h)` on `ai_usage_log`) | **One more query** (hourly/daily from `ai_usage_log.created_at`) | No | **Bad** (spend, latency) / Neutral (requests) | Aggregate ops telemetry |
| **AI cost by tenant** (Panel `ai-cost-by-tenant`) & **AI budget flags** (KPI `ai-flags`) | `super`, `devops`, `engineering`, `security` | `admin-svc` `GET /api/admin-svc/platform/ai-costs` (`platform.ts:749-900`, `command-read.ts:85-99`, `registry.ts:521,1295`, `command.ts:54-57,98-104`) | USD (24h, estimated) & count of warned/exceeded tenants | Live SQL; `sourceAsOf` returned; `estimated` state | Trailing 24h UTC (supports `days=1..90`) | **One more query** (prior equal window on `ai_usage_log`) | **One more query** (daily from `ai_usage_log`) | **Partial** (tenant budget cap when `budgetAvailable`) | **Bad** (cost, budget flags) | Tenant-level aggregates only |
| **Lesson completion** (KPI `lesson-completion` / signal) | `super` | `admin-svc` `GET /api/admin-svc/platform/system-health` (`platform.ts:576-583`, `registry.ts:693`, `command.ts:142-146`) | percent (`completed / total`) | Live SQL over `lesson_runs` | All-time cumulative snapshot | **One more query** (if scoped to period via `lesson_runs.created_at`; all-time = **No**) | **One more query** (daily from `lesson_runs`) | **Yes** (`lessonRunsTotal`) | Good | Aggregate count only |
| **New learners & new users per day** (Panel `growth`, KPI `new-orgs`) | `super`, `devops`, `engineering`, `sales` | `admin-svc` `GET /api/admin-svc/platform/usage-trends?days=` (`platform.ts:678-714`, `command-read.ts:60-70`, `registry.ts:472,1044`) | count/day (`newUsers`, `newLearners`) | Live SQL; `sourceAsOf` = `now.toISOString()`; every UTC day bucket filled | `24h` (1d), `7d`, `30d`, `90d` — UTC day buckets (`date_trunc('day', created_at)`) | **One more query** (extend query to `2 * days` and split current vs prior window of equal length!) | **Yes — already returned** (daily `points[]`) | No | Good | Aggregate counts only |
| **Failed / running jobs** (KPIs `jobs-failed`, `jobs-running`) | `super`, `devops`, `engineering` | `admin-svc` `GET /api/admin-svc/jobs` (`routes/jobs.ts:175`, `registry.ts:751,755`) | count (jobs) | Live SQL | Snapshot (latest run per job) | **No** (current job status; run-history rate = one more query) | No | **Yes** (total jobs) | **Bad** (failed) / Neutral (running) | Internal ops only |
| **Past-due accounts** (KPI `past-due`) | `finance` | `admin-svc` `GET /api/admin-svc/billing/accounts` (`registry.ts:876`) | count (accounts) | Live SQL; `sourceAsOf` | Snapshot | **No** | No | **Yes** (`accounts.length`) | **Bad** | Tenant-level billing |
| **Active pilots & pilots expiring** (KPIs `active-pilots`, `pilots-expiring`) | `super`, `sales` (since D18 T3). Finance's registry row asks for the source but Finance holds no `pilots` key, so its figure is dropped | `billing-svc` `GET /api/billing/admin/pilots` (`pilot-status.ts:163`, `registry.ts:881,1027,1034`) | count (pilots) | Live SQL | Snapshot (expiring within horizon) | **No** | No | **Yes** (total pilots) | Good (active) / Warn (expiring) | Tenant-level only |
| **Voucher / coupon redemptions (30d)** (KPI `redemptions-30d`, Panel `redemptions`) | `finance` | `billing-svc` `GET /api/billing/admin/coupons/analytics` (`coupons.ts:429`, `registry.ts:889,936`) | count (redemptions) | Live SQL | Trailing 30d UTC | **One more query** (prior 30d on `billing_coupon_redemptions.redeemed_at`) | **Yes — already returned** (`redemptions` trend panel) | No | Good (succeeded) / Bad (failed) | Aggregate counts only |
| **PAD deposits held** (KPI `pad-deposits`) | `finance`, `marketing` | `admin-svc` `GET /api/admin-svc/pad-waitlist` (`pad-waitlist.ts:184`, `registry.ts:900`) | USD / count | Live SQL | Snapshot | **One more query** (`created_at` on waitlist reservations) | **One more query** | No | Good | Aggregate totals only |
| **Active / trial tenants & tenant status mix** (KPIs `active-tenants`, `trials`, Panel `tenant-mix`) | `sales` | `admin-svc` `GET /api/admin-svc/tenants` (`platform.ts:2033`, `registry.ts:1020,1023,1088`) | count (tenants by status) | Live SQL; `asOf` | Snapshot | **No** (mutable `tenants.status`) | No | **Yes** (`tenants.length`) | Good (`active`) / Neutral (`trial`) / Bad (`suspended`) | Tenant-level only |
| **Email delivery rate, failed emails & email mix** (KPIs `email-delivery-rate`, `emails-failed`, Panel `email-mix`) | `super`, `devops`, `engineering`, `marketing` | `admin-svc` `GET /api/admin-svc/settings/emails?size=1` (`settings.ts:169`, `registry.ts:549,1143,1154`) | percent & count by status | Live SQL over outbox | Snapshot (all-time outbox counts; `/settings/emails/daily` exists at `settings.ts:234`!) | **One more query** (from `/settings/emails/daily` or `created_at` windowed counts) | **Yes — endpoint exists** (`GET /api/admin-svc/settings/emails/daily`) | **Yes** (`emails.total`) | Good (delivered) / **Bad** (failed) | Aggregate counts only |
| **Content in review & content pipeline** (KPI `content-review`, Panel `content-mix`) | `marketing` | `admin-svc` `GET /api/admin/content-cms/packs` (`content-cms.ts:144`, `registry.ts:1162,1197`) | count (packs by workflow state) | Live SQL | Snapshot | **No** (mutable workflow state) | No | **Yes** (total packs) | Neutral / Warn (in review) | Content metadata only |
| **Curriculum jurisdictions** (KPI `mapping-coverage`) | `super`, `marketing` | `admin-svc` `GET /api/admin-svc/curriculum/jurisdictions` (`curriculum-mappings.ts:109`, `registry.ts:1165`) | count (jurisdictions) | Live SQL | Snapshot | **No** | No | No | Good | Public curriculum metadata |
| **Open incidents & incidents by severity** (KPI `open-incidents`, Panel `incidents-by-severity`, Queue) | `super`, `security` | `admin-svc` `GET /api/admin-svc/security/incidents` (`security.ts:316`, `command-read.ts:106-112`, `registry.ts:1272,1343`) | count (open incidents by `critical`/`high`/`medium`/`low`) | Live SQL | Snapshot | **One more query** (incidents *detected* in current vs prior window via `detected_at`; open-at-point-in-time = **No**) | **One more query** (daily detected) | **Yes** (total incidents in read) | **Bad** | Security ops only (`security.read`) |
| **Active impersonations** (KPI `active-impersonations`) | `security`, `support` | `identity-svc` `GET /api/impersonation/history` (`server.ts:1519`, `registry.ts:1283`) | count (active sessions) | Live SQL | Snapshot / history | **One more query** (sessions started in window) | No | No | **Bad** (warn > 0) | Security/support ops only; `care` forbidden |
| **Failed audited actions & recent activity** (KPI `audit-failures`, `activity`) | `super`, `devops`, `engineering`, `security` | `admin-svc` `GET /api/admin-svc/audit-log` (`server.ts:1452`, `registry.ts:1290`) | count / rows | Live SQL; `asOf` | Latest audit page (UTC) | **No** (page-scoped, not time-windowed) | No | No | **Bad** (failures) | Operator audit metadata only |
| **Learners in review** (KPI `learners-review`) | `security`, `support`, `care` | `admin-svc` `GET /api/admin-svc/learners` (`server.ts:1434`, `registry.ts:1314,1443`) | count (learners in latest directory read) | Live SQL | Snapshot (directory read) | **No** | No | No | **Bad** | Minimised PII; withheld in `controlPlaneEnabled` without case binding (B4) |
| **Support cases: open, urgent, escalated, unassigned, case status, assignment** (KPIs `open-cases`, `urgent-cases`, `escalated-cases`, `unassigned-cases`, Panels `case-status`, `assignment`, Queue) | `support`, `care` | `admin-svc` `GET /api/admin-svc/support/tickets` (`support.ts:267`, `command-read.ts:100-105`, `registry.ts:1426-1441`, `command.ts:108-122`) | count (cases, capped at 50 in `command-read.ts:101`) | Live SQL; `asOf` | Snapshot (latest 50 tickets) | **One more query** (tickets opened in current vs prior window; open-at-T = **No**) | **One more query** (daily opened) | **Yes** (`cases.length`) | **Bad** | Support ops only (`support.read`) |
| **Queue pattern: Plan reviews / Safety reports / Leads** *(BRIEF §3 & Phase B item 4)* | District / School / Platform | Plan reviews: `iep-svc` / `school-overview.ts`; Safety reports: `admin-svc` `GET /api/admin-svc/moderation` (`moderation.ts:104`, `/stats:311`); Leads: `admin-svc` `GET /api/admin-svc/leads` (`leads.ts:360`, `/totals:397`) | count (rows matching filter) | Live SQL | Snapshot / filtered | N/A | N/A | N/A | **Bad** (open safety/overdue reviews) / Good (leads) | Role-gated; Phase B item 4 adds parity tests proving count tile === table row count under identical filter |

---

## 3. View-Model Proposal (Shared Single Definition)

### Where the single definition lives

**`packages/admin-contracts/src/dashboard.ts`** (already imported by both `apps/web/src/lib/admin-dashboard/types.ts` and `apps/platform-admin/src/lib/dashboard/types.ts` via `@aivo/admin-contracts`, with zero React or runtime dependencies). Because `packages/admin-contracts` is shared across both apps, the lead coordinates any export additions there when Phase B opens (per `SHARED-BRIEF.md` rule 7 / `D14 lanes`).

Both apps then import these shared types directly instead of duplicating `deltaPct?: number` and `TrendPanel | BarsPanel | DonutPanel` in two files (`apps/web/src/lib/admin-dashboard/types.ts:132-227` and `apps/platform-admin/src/lib/dashboard/types.ts:75-127`).

### Proposed shared types

```ts
/** Semantic polarity of a KPI: determines pill colour & screen-reader meaning. */
export type KpiDirection = "up_good" | "down_good" | "neutral";

/** Why a KPI has no period-over-period comparison (explicit, never silent). */
export type KpiComparisonNoneReason =
  | "no_historical_snapshot" // source is a point-in-time mutable snapshot
  | "missing_earlier_window" // no data stored for the prior window
  | "partial_earlier_window" // prior window is incomplete (e.g. new tenant/contract)
  | "definition_changed"     // metric definition changed across windows
  | "stale_current_value"    // current value is served from stale snapshot fallback
  | "suppressed_small_cell"  // privacy suppression (< minCellSize) withholds comparison
  | "countdown_metric"       // metric is a countdown (e.g. days remaining in term)
  | "source_unreadable";     // current read failed / permission_limited / not_configured

/**
 * Period-over-period comparison on a KPI.
 * Computed ONLY on the server from two real windows of equal length.
 * Replaces the ambiguous optional `deltaPct?: number`.
 */
export type KpiComparison =
  | {
      kind: "real";
      /** Real value from the immediately preceding window of equal length. */
      previousValue: number;
      /** Signed absolute difference (current - previous). */
      deltaAbsolute: number;
      /** Signed percentage change ((current - previous) / previous * 100); null when previousValue === 0. */
      deltaPct: number | null;
      /** Exact label or i18n key for the prior window (e.g. "vs previous 30 days"). */
      periodLabel: string;
      /** ISO UTC bounds of the prior window for audit/tooltips. */
      windowStart: string;
      windowEnd: string;
    }
  | {
      kind: "none";
      reason: KpiComparisonNoneReason;
    };

/** Optional mini time series for a KPI sparkline (only when a real daily/weekly series exists). */
export interface KpiSeries {
  granularity: "day" | "week";
  /** ISO date keys ("YYYY-MM-DD"), ascending, one per bucket. */
  labels: string[];
  /** Null marks an unobserved bucket (rendered as a gap, never zero). */
  values: Array<number | null>;
}

/** Shared KPI extension fields adopted by both apps' KpiView. */
export interface SharedKpiAdditions {
  direction: KpiDirection;
  comparison: KpiComparison;
  series?: KpiSeries;
}
```

### Proposed shared panel kinds (extending `trend | bars | donut`)

Both apps share a single discriminated union for panel data geometry (localized labels remain `IntlText` in `apps/web` and `string` in `apps/platform-admin` via a generic `<TLabel>`):

1. **`trend`** (existing, extended with `variant?: "line" | "area"`):
   - Supports area fill as a variant of `trend` without duplicating the chart contract.
   - Retains `labels: string[]`, `series: Array<{ label: TLabel; values: Array<number | null> }>`, `observations?: number[]`.
2. **`ring`** (new — target / gauge card with a real total):
   ```ts
   export interface RingPanelData<TLabel> {
     kind: "ring";
     /** Real numerator (null when unreadable or suppressed). */
     value: number | null;
     /** Real denominator / total (never an invented goal). */
     total: number | null;
     /** Derived percentage (0–100+, null when total <= 0 or unreadable). */
     pct: number | null;
     /** Optional caption / one-sentence summary under the ring. */
     summary: TLabel;
   }
   ```
3. **`ranked_rows`** (new — ranked breakdown with thin bars, e.g. schools, tenants, cohorts):
   ```ts
   export interface RankedRowsPanelData<TLabel> {
     kind: "ranked_rows";
     /** Optional real total used as bar denominator; when absent, bars scale to max row value. */
     total?: number | null;
     rows: Array<{
       id: string;
       label: TLabel;
       sublabel?: TLabel;
       /** Null when suppressed (e.g. sponsor cohort < 5). */
       value: number | null;
       /** Share of total (0–100), null when suppressed or no total. */
       sharePct?: number | null;
       suppressed?: boolean;
       suppressionReason?: string;
       tone?: PanelTone;
       href?: string;
     }>;
   }
   ```
4. **`stacked_bar`** (new — status mix / composition bar with total):
   ```ts
   export interface StackedBarPanelData<TLabel> {
     kind: "stacked_bar";
     total: number | null;
     segments: Array<{
       id: string;
       label: TLabel;
       value: number;
       tone: PanelTone;
     }>;
   }
   ```
5. **`bars`** and **`donut`** (existing, retained for backward compatibility while `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` is off).

### Separate Sponsor Scope & Builder (beside District, School, and Special Education)

Per owner decision (2026-12-13), the sponsor console gets its own home and read model alongside the three existing customer-admin consoles in `apps/web/src/lib/admin-dashboard/`:

- **Scope:** `SponsorAdminScope = { kind: "sponsor"; tenantId: string; orgKind: "foundation" | "nonprofit"; displayName: string | null }` (distinct from `organization` / `school` / `caseload` so `sourcesForRoleAndScope` never mixes district sources into a sponsor home or sponsor sources into a district home).
- **Sources (`sources/sponsor.ts`):** `SponsorSourceBag` with three server-side readers (`sponsorDashboard` → `GET /api/billing/sponsors/:tenantId/dashboard`, `sponsorImpact` → `GET /api/billing/sponsors/:tenantId/impact-report`, `sponsorVouchers` → `GET /api/billing/sponsors/:tenantId/vouchers`), each wrapped in the shared `AdminSourceEnvelope` so failed reads never render as zero and small-cell suppression propagates cleanly.
- **Builder (`sponsor-builders.ts`):** `buildSponsorDashboardViewModel(bag, scope, period, readAt)` emitting the same `AdminDashboardViewModel` shape (attention items, KPIs with `KpiDirection` + `KpiComparison`, `ring` target card for seats assigned/bought, `ranked_rows` for cohort impact with `suppressed: true` rows, `stacked_bar` for vouchers by state, and voucher table).

---

## 4. Hermetic Browser Fixture Mechanism Proposal (AD-22)

### Problem (AD-22)
- `apps/web` browser tests (`e2e/tests/ui/admin-dashboard-visual.ui.spec.ts`, `admin-a11y-matrix.ui.spec.ts`, and Antigravity's new `admin-input-*.ui.spec.ts`) run `apps/web` with **no backing services**, so `readService` returns `service_url_unset` → every card renders `not_configured`.
- `apps/platform-admin` already has `NEXT_PUBLIC_PLATFORM_FIXTURES=true` guarded by `process.env.NODE_ENV !== "production"` (`apps/platform-admin/src/lib/platform-api/client.ts:11-13` and `server.ts`), but it only has one populated fixture set (not `empty`, `partial`, `failed`, `suppressed`).
- Under `SHARED-BRIEF.md` rule 5, tests must never create their own prerequisites, and production builds must refuse fixtures.

### Proposed smallest mechanism (identical guard in both apps)

1. **Server-only env var + scenario selector (refused in production):**
   - In `apps/web`: `AIVO_WEB_DASHBOARD_FIXTURES=1` (server-only, never `NEXT_PUBLIC_*`), guarded by `process.env.NODE_ENV !== "production"` **and** `process.env.AIVO_ENV !== "production"` **and** `process.env.AIVO_ENV !== "staging"`. If `NODE_ENV === "production"` (including `next build && next start` in CI? — note: Playwright webServer in CI may run `next start`, so instead of `NODE_ENV !== "production"` alone, pair an explicit build-time/runtime guard: `process.env.AIVO_ALLOW_TEST_FIXTURES === "1"` which is **forbidden** in every k8s manifest and verified by a static CI check that no `infra/k8s/**` file sets it, AND rejected at startup if `AIVO_ENV === "production" || AIVO_ENV === "staging"` or `KUBERNETES_SERVICE_HOST` is set!).
   - Scenario selection via a deterministic fixture scenario key: env default `AIVO_DASHBOARD_FIXTURE_SCENARIO=populated` (or request header `x-aivo-fixture-scenario` / query param `?__fixture=populated|empty|partial|failed|suppressed`, honoured **only** when the server-only fixture flag is enabled and never in staging/production).
2. **Static, deterministic fixture modules inside the source layer:**
   - `apps/web/src/lib/admin-dashboard/sources/__fixtures__/scenarios.ts`: exports pure, fictional `DistrictSourceBag`, `SchoolSourceBag`, `SpedSourceBag`, and `SponsorSourceBag` for all 5 states (`populated`, `empty`, `partial`, `failed`, `suppressed`) with frozen ISO timestamps (`2026-12-13T12:00:00.000Z`) so visual goldens are 100% deterministic.
   - `apps/platform-admin/src/lib/dashboard/__fixtures__/scenarios.ts`: exports matching deterministic `SourceBag` scenarios (`populated`, `empty`, `partial`, `failed`) for all 9 operator roles, wired into `readDashboardSources` when the fixture flag is enabled.
3. **Why this satisfies all rules:**
   - Zero network calls, zero DB writes, zero test-created prerequisites (rule 5).
   - Cannot activate in staging or production (`KUBERNETES_SERVICE_HOST` + `AIVO_ENV` + k8s manifest guard).
   - Both visual baseline specs and Antigravity's `admin-input-*.ui.spec.ts` can render all 5 required states (`populated`, `empty`, `partial`, `failed`, `suppressed`) by passing the scenario key.

---

## 5. Control Plane Dependency & Per-Surface Check (`CONTROL_PLANE.md` & AD-19)

`controlPlaneEnabled()` (`apps/platform-admin/src/lib/control-plane.ts:4`) reads `process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 === "true"` in **27 non-test files** across `apps/platform-admin/src`.

### 5.1 Dependency table from `apps/platform-admin/CONTROL_PLANE.md`

| Dependency | What `CONTROL_PLANE.md` requires | Met today? | Evidence |
| --- | --- | --- | --- |
| **B10a, B8** | Filter notification events by source before pagination or counts | **No** | `apps/platform-admin/src/app/platform/notifications/page.tsx:20-30` hardcodes `data-state="not_configured"` ("B10a. Do not fall back to the legacy cross-source feed in v2"). `app/platform/layout.tsx:30-34` mounts `ControlPlaneShell` with no notification feed. |
| **B2, B4, B1** | Exact tenant projections (B2), case-bound learner context (B4), authorized record search (B1) | **No (partial)** | `lib/platform-api/control-records.ts:85-89,181-188`: `learners` pane returns hardcoded `not_configured` (`verified_case_link_required`, B4); tenant panes `overview`, `seats`, `billing`, `contracts` fall through to `default:` returning hardcoded `admin-svc.B2.<pane>` `not_configured` (`tenant_section_unconfigured`, B2). Only `audit`, `support`, `integrations`, `pilots` (empty), and `deployments` hit real endpoints. `/platform/learners` (`app/platform/learners/page.tsx:19`) replaces the learner directory with `<LearnerBoundary />`. |
| **B10d, B10e, B10f, B10g** | Verify subscription, notice, independent review, and support mandate requirements with each owner | **No** | Policy/owner sign-offs not recorded; operations remain gated. |
| **B3** | Persist private operator preferences and opt-in history | **No** | No persistence route in `admin-svc` for operator UI preferences (`CONTROL_PLANE.md:43`: "Density and visible columns are temporary"). |
| **B10b, B10i, B7** | Policy owner attestations, redacted evaluation evidence, independently scoped stage summaries (Intel) | **No (partial)** | `lib/platform-api/intel.ts:58-60,117-126`: adaptive policy returns `notServed` (`ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED`). `intel.ts:102` enforces strict `requiredLists` under `controlPlaneEnabled()`, which degrades endpoints missing those arrays to `adapter_error`. |
| **B5** | Reuse existing workforce reads within workforce boundary | **Yes (partial)** | `app/platform/layout.tsx:20-28` passes `controlRecords={enabled}` to `WorkforceConsole`; `/platform/access` reads `identity-svc /api/admin/staff` (`control-records.ts:120-123`). |
| **B6, B9, B10c, B10h** | Deferred or omitted from this build | **Deferred** | Explicitly omitted per `CONTROL_PLANE.md:55`. |

### 5.2 Per-surface readiness under `AIVO_PLATFORM_CONTROL_PLANE_V2`

| Surface | Files gated | Met today? | Detail |
| --- | --- | --- | --- |
| **Home (`CommandHome` + `commandReaders`)** | `app/platform/page.tsx:48`, `lib/dashboard/command.ts`, `command-read.ts` | **Yes** | All 6 `commandReaders` routes (`billing/accounts`, `platform/usage-trends`, `seats`, `platform/ai-costs`, `support/tickets`, `security/incidents`) and all remaining `build-dashboard.ts` routes exist in `admin-svc` / `billing-svc` / `identity-svc`. Fails closed on schema mismatch. |
| **Sign-in & MFA** | `app/login/page.tsx:22`, `app/login/mfa/page.tsx:28` | **Code ready; unverified E2E** | Uses existing identity routes, but `CONTROL_PLANE.md:43` notes live IdP + E2E auth journeys have not been verified. |
| **Root & console shell** | `app/layout.tsx:41`, `app/platform/layout.tsx:21` | **Partial** | `ControlPlaneShell` intentionally omits the notification bell feed waiting on B10a/B8 (`layout.tsx:30-34`). |
| **Tenants (`/platform/tenants`)** | `app/platform/tenants/page.tsx:19` | **Partial (B2 missing)** | Default view still works, but `?records=1` shows `not_configured` on `overview`, `seats`, `billing`, and `contracts` panes (`control-records.ts:182-188`). |
| **Access (`/platform/access`)** | `app/platform/access/page.tsx:20` | **Yes** | Reads `identity-svc /api/admin/staff` and `admin-svc /api/admin-svc/audit-log?actorId=`. |
| **Learners (`/platform/learners`)** | `app/platform/learners/page.tsx:19` | **No (B4 missing)** | Replaces the entire learner directory with `<LearnerBoundary />` (withholds all learner context until B4 case binding exists). |
| **Notifications (`/platform/notifications`)** | `app/platform/notifications/page.tsx:21` | **No (B10a/B8 missing)** | Replaces the working notification inbox with a static `not_configured` box. |
| **Intel (16 pages under `/platform/intel/**`)** | `app/platform/intel/**/page.tsx`, `lib/platform-api/intel.ts`, `intel-program-path.ts` | **Partial (B7/B10b/B10i missing)** | Curriculum sync & model-serving reads exist, but adaptive policy is unserved (`ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED`) and strict v2 list checks degrade unaligned responses. |

**Recommendation for Gate Choice 4:** Switch the rebuilt platform home on **under its own server-only variable** (e.g. `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` or `AIVO_PLATFORM_HOME_V3`, added by the lead), **not** `AIVO_PLATFORM_CONTROL_PLANE_V2`. Turning on `AIVO_PLATFORM_CONTROL_PLANE_V2` today disables `/platform/notifications` (B10a) and `/platform/learners` (B4) and leaves four tenant record panes `not_configured` (B2).

---

## 6. "Partner" in the Data (Choice 1 Input for Owner)

There is **no** `PARTNER_ADMIN` role or `B2B_PARTNER` tenant type anywhere in the schema (`packages/db/src/schema/enums.ts:3-62`). The word "partner" appears in the schema only as `assessment_mode = 'PARTNER_ASSISTED'` (an accessibility mode) and in UI copy (`partnerSites` terminology when `orgKind === "foundation"` at `apps/web/src/lib/admin-dashboard/district-builders.ts:77`).

### Roles and tenant types that correspond to "partner / sponsor admin"

| Entity | Exact enum / code value | Where defined & checked | Current dashboard landing |
| --- | --- | --- | --- |
| **Sponsor-org roles** | `FOUNDATION_ADMIN`, `NONPROFIT_ADMIN` | `packages/db/src/schema/enums.ts:29-30`, `apps/web/src/app/admin/sponsor/page.tsx:12-13`, `services/billing-svc/src/routes/sponsor-vouchers.ts:32-33`, `packages/db/src/school-scope.ts:60-61` | Allowed on `/admin/sponsor`. Note: `resolveCustomerAdmin` (`apps/web/src/lib/admin-dashboard/scope.ts:66`) checks `isCustomerAdminRole(session.role)` (`district_admin` / `school_admin` / `sped_lead`); verify whether `FOUNDATION_ADMIN` / `NONPROFIT_ADMIN` map to `district_admin` in session normalization or land directly on `/admin/sponsor`. |
| **Other roles allowed on `/admin/sponsor`** | `DISTRICT_ADMIN`, `PLATFORM_ADMIN` | `apps/web/src/app/admin/sponsor/page.tsx:14-15`, `services/billing-svc/src/routes/sponsor-vouchers.ts:31,34` | Can also view `/admin/sponsor` for their tenant (`PLATFORM_ADMIN` for any tenant). |
| **Cohort-scoped sponsor staff role** | `COMMUNITY_FACILITATOR` | `packages/db/src/schema/enums.ts:32`, `packages/db/src/schema/community-facilitator.ts:20` | Least-privilege cohort facilitator (uses `/admin/sponsor/facilitators` or facilitator flows, **not** admitted to `/admin/sponsor` admin dashboard). |
| **Sponsor tenant types** | `B2B_NONPROFIT`, `B2B_FOUNDATION` | `packages/db/src/schema/enums.ts:60-61`, `services/admin-svc/src/routes/district-overview.ts:263-267` | Map to `orgKind: "nonprofit"` (`programs`) and `orgKind: "foundation"` (`partnerSites`) in `district-overview.ts`. Note bug found: `services/admin-svc/src/routes/platform.ts:628-634` counts `B2B_NONPROFIT` and `B2B_FOUNDATION` in `tenantCounts.unknown` instead of a sponsor/partner bucket. |

**Recommendation for Gate Choice 1:** Confirm **"partner admin" = the sponsor console at `/admin/sponsor`** for `FOUNDATION_ADMIN` and `NONPROFIT_ADMIN` (on `B2B_FOUNDATION` and `B2B_NONPROFIT` tenants, with `DISTRICT_ADMIN` / `PLATFORM_ADMIN` retaining access), while keeping `COMMUNITY_FACILITATOR` out of the admin home.

---

## 7. Sponsor Console (Phase A Addendum — 2026-12-13)

Owner decision (2026-12-13): "Partner admin" is the sponsor console, and it gets a **separate console and home**, not the district console with different words.

### 7.1 How a sponsor administrator gets in today

1. **Identity mapping (`apps/web/src/lib/auth/identity.ts:25-26`):** `NONPROFIT_ADMIN` and `FOUNDATION_ADMIN` are both mapped to the lowercase web session role `"district_admin"` in `ROLE_MAP`. The raw uppercase role remains inside the signed `identity-svc` JWT (`session.accessToken`) and is only passed back transiently as `IdentityLoginOk.rawRole` during login (`identity.ts:57`).
2. **Post-sign-in landing:**
   - `roleHome("district_admin")` (`apps/web/src/lib/auth/roles.ts:45-48`) sends `FOUNDATION_ADMIN` and `NONPROFIT_ADMIN` to **`/admin`** (the district console home), **not** `/admin/sponsor`.
   - Note: `apps/web/src/lib/auth/actions.ts:626` checks `if (result.rawRole?.toUpperCase() === "DISTRICT_ADMIN") redirect("/admin/district/launch/da2")`, so `NONPROFIT_ADMIN` / `FOUNDATION_ADMIN` skip the district guided-launch redirect and land on `/admin`.
3. **What `session.role` is at `apps/web/src/app/admin/sponsor/page.tsx:10-15`:**
   - By the time `AdminSponsorPage` runs `const role = String(session.role ?? "").toUpperCase()`, `session.role` is `"district_admin"` → `role` is `"DISTRICT_ADMIN"`.
   - **Dead branches:** `role === "FOUNDATION_ADMIN"` (`:12`) and `role === "NONPROFIT_ADMIN"` (`:13`) can **never be true** for any real web session.
   - **Only reachable branches:** `role === "DISTRICT_ADMIN"` (`:14`, which admits `DISTRICT_ADMIN`, `FOUNDATION_ADMIN`, and `NONPROFIT_ADMIN` alike) and `role === "PLATFORM_ADMIN"` (`:15`).
4. **Can an ordinary school district administrator open `/admin/sponsor` today?**
   - **Yes.** Because `admin/sponsor/page.tsx:14` admits `role === "DISTRICT_ADMIN"` with no tenant-type check, AND `services/billing-svc/src/routes/sponsor-vouchers.ts:34` (`SPONSOR_MANAGEMENT_ROLES`) includes `DISTRICT_ADMIN` with no tenant-type check, any `B2B_DISTRICT` administrator can navigate to `/admin/sponsor` and query `GET /api/billing/sponsors/:tenantId/dashboard` and `/impact-report` for their district tenant.

### 7.2 Map of the district console (`v2/sections.ts`) for `B2B_FOUNDATION` / `B2B_NONPROFIT` tenants

Every `district` destination in `apps/web/src/components/admin/v2/sections.ts:24-61`:

| Group | Label | Path | Status for `B2B_FOUNDATION` / `B2B_NONPROFIT` | Primary read / service | Recommendation |
| --- | --- | --- | --- | --- | --- |
| `setup` | Guided launch | `/admin/district/launch/da2` | Does not apply (district school-rollout wizard) | `admin-svc` district launch | **Not for sponsors** |
| `setup` | Launch readiness | `/admin/district/readiness` | Empty / district-oriented milestones | `admin-svc` readiness | **Not for sponsors** |
| `setup` | Staff and student sign-in | `/admin/district/sso` | Works (if sponsor org uses SSO for staff) | `identity-svc` SSO config | **Stays shared** (or sponsor settings) |
| `setup` | Automatic account provisioning | `/admin/district/scim` | Does not apply (families own B2C accounts) | `identity-svc` SCIM | **Not for sponsors** |
| `setup` | School system integrations | `/admin/district/integrations` | Does not apply (Clever/ClassLink/OneRoster SIS) | `integration-svc` | **Not for sponsors** |
| `setup` | Provisioning | `/admin/district/provisioning` | Does not apply (bulk district seat/school provisioning) | `admin-svc` / `tenant-svc` | **Not for sponsors** (replaced by Sponsor Seats & Vouchers) |
| `setup` | School deployment | `/admin/district/deployment` | Does not apply (campus deployment milestones) | `admin-svc` deployments | **Not for sponsors** |
| `setup` | Devices | `/admin/district/devices` | Empty / does not apply (district MDM fleet) | `admin-svc` devices | **Not for sponsors** |
| `setup` | Migration | `/admin/district/migration` | Does not apply (district SIS/LMS migration) | `admin-svc` migration | **Not for sponsors** |
| `setup` | District settings | `/admin/district/settings` | Works (org name/profile/branding) | `admin-svc` / `tenant-svc` | **Moves to sponsor console** (`/admin/sponsor/settings`) |
| `setup` | School administrators | `/admin/district/admins` | Does not apply (campus `SCHOOL_ADMIN` assignments) | `identity-svc` school admins | **Not for sponsors** (replaced by Sponsor Facilitators) |
| `people` | Schools | `/admin/district/schools` | Empty / misfit (sponsors use cohorts & sites, not schools) | `admin-svc` schools | **Not for sponsors** (replaced by Cohorts & Sites) |
| `people` | Import schools | `/admin/district/schools/import` | Does not apply | `admin-svc` CSV import | **Not for sponsors** |
| `people` | Staff and teachers | `/admin/district/staff` | Empty / misfit (sponsors have facilitators, not teachers) | `admin-svc` staff | **Not for sponsors** (replaced by Facilitators) |
| `people` | Import teachers | `/admin/district/teachers/import` | Does not apply | `admin-svc` CSV import | **Not for sponsors** |
| `people` | Learners | `/admin/district/learners` | **Privacy conflict** — families keep data ownership (`aggregate_only`) | `admin-svc` learners | **Not for sponsors** |
| `people` | Add a learner | `/admin/district/learners/provision` | Does not apply (families redeem vouchers into `B2C_FAMILY`) | `identity-svc` / `admin-svc` | **Not for sponsors** (replaced by Issue Vouchers) |
| `people` | Families | `/admin/district/families` | **Privacy conflict** (named family list) | `family-svc` / `admin-svc` | **Not for sponsors** |
| `people` | Classrooms | `/admin/district/classrooms` | Empty / does not apply | `admin-svc` classrooms | **Not for sponsors** (replaced by Cohorts) |
| `people` | Invitations | `/admin/district/invitations` | Partial (staff invites only; learner invites are vouchers) | `identity-svc` invites | **Stays shared** (staff/facilitator invites) |
| `learning` | Learning overview | `/admin/district/analytics` | Empty (`district_mastery_daily` is district-scoped) | `admin-svc` analytics | **Not for sponsors** (replaced by Sponsor Impact) |
| `learning` | Usage and licences | `/admin/district/usage` | Partial (district seat view; misses vouchers & cost/active) | `billing-svc` / `admin-svc` | **Moves to sponsor console** (`/admin/sponsor` Seats & Vouchers) |
| `learning` | Curriculum | `/admin/district/curriculum` | Does not apply (district curriculum pacing) | `admin-svc` curriculum | **Not for sponsors** |
| `learning` | First-assessment policies | `/admin/district/baseline-policies` | Does not apply (district baseline policy) | `assessment-svc` / `admin-svc` | **Not for sponsors** |
| `learning` | Measurement protocols | `/admin/district/measurement` | Does not apply | `admin-svc` measurement | **Not for sponsors** |
| `learning` | Adaptive learning | `/admin/district/adaptive` | Does not apply (district policy) | `admin-svc` adaptive | **Not for sponsors** |
| `special-education` | District caseload | `/admin/district/sped` | Does not apply (IDEA district SPED) | `admin-svc` SPED | **Not for sponsors** |
| `special-education` | Plans and deadlines | `/admin/district/iep` | Does not apply (IEP compliance) | `iep-svc` | **Not for sponsors** |
| `special-education` | Interventions and tiers | `/admin/district/interventions` | Does not apply (MTSS/RTI) | `admin-svc` interventions | **Not for sponsors** |
| `special-education` | Compliance packs | `/admin/district/compliance-packs` | Does not apply (district IDEA audit packs) | `iep-svc` / `admin-svc` | **Not for sponsors** |
| `safety` | Safety concerns | `/admin/safety` | Empty / district-scoped moderation | `admin-svc` moderation | **Not for sponsors** |
| `safety` | Lesson corrections | `/admin/district/corrections` | Empty / teacher-submitted corrections | `admin-svc` corrections | **Not for sponsors** |
| `safety` | Activity and audit | `/admin/district/activity` | Works (tenant-scoped `admin_audit_log`) | `admin-svc` audit log | **Stays shared** (linked from sponsor settings) |
| `safety` | Data exports | `/admin/district/exports` | Does not apply (district FERPA exports; sponsors export aggregate CSV) | `admin-svc` exports | **Not for sponsors** (replaced by Impact CSV export) |
| `safety` | Compliance overview | `/admin/compliance` | Partial (org compliance controls) | `admin-svc` compliance | **Stays shared** |
| `safety` | Data residency | `/admin/compliance/residency` | Works (tenant residency posture) | `admin-svc` compliance | **Stays shared** |
| `safety` | Transition compliance | `/admin/compliance/transition` | Does not apply (IDEA transition) | `iep-svc` | **Not for sponsors** |
| `safety` | Learner continuity | `/admin/continuity` | Does not apply (district transfer continuity) | `admin-svc` continuity | **Not for sponsors** |

### 7.3 Telling district and sponsor administrators apart (Options, smallest first)

| Dimension | Option A (Smallest): Keep web role `"district_admin"`, branch on raw JWT role / verified tenant type | Option B (Recommended): Add a single web role `"sponsor_admin"` in `apps/web` | Option C: Add two web roles `"nonprofit_admin"` & `"foundation_admin"` |
| --- | --- | --- | --- |
| **How it works** | Keep `ROLE_MAP` unchanged; decode raw JWT role (`readJwtRoleClaim`) or read tenant `type` (`B2B_FOUNDATION`/`B2B_NONPROFIT`) at `/admin` and redirect to `/admin/sponsor`. | Map `NONPROFIT_ADMIN` & `FOUNDATION_ADMIN` → `"sponsor_admin"` in `apps/web/src/lib/auth/identity.ts:25-26`, and add `"sponsor_admin"` to `Role` union, `roleHome` (`/admin/sponsor`), `isAdminRole`, and `isCustomerAdminRole`. | Same as Option B, with two distinct `Role` literals. |
| **Files touched** | ~5 files (`apps/web/src/app/admin/page.tsx`, `admin/sponsor/page.tsx`, `admin/district/layout.tsx`, `v2/sections.ts`, `scope.ts`). | ~12–15 files (`contracts/types.ts`, `identity.ts`, `roles.ts`, `actions.ts`, `admin/access.ts`, `admin/sponsor/page.tsx`, `admin/sponsor/facilitators/page.tsx`, `admin/district/layout.tsx`, `v2/sections.ts`, `packages/admin-contracts/src/dashboard.ts`). | Same as Option B, with duplicate switch branches everywhere. |
| **Route guards** | Every `/admin/district/*` and `/admin/sponsor/*` guard must check BOTH `session.role` AND JWT raw role / tenant type (easy to miss one). | Clean, static role separation: `DISTRICT_CONSOLE_ROLES = ["district_admin"]`, `SPONSOR_CONSOLE_ROLES = ["sponsor_admin"]`. Impossible for a sponsor session to enter `/admin/district/*` or a district session to enter `/admin/sponsor/*`. | Same as Option B, more boilerplate. |
| **BFF `x-aivo-active-role` header (`bff/route.ts:90-91`)** | **Unchanged.** `readJwtRoleClaim(session.accessToken)` already reads the real JWT claim (`nonprofit_admin` / `foundation_admin`), never `session.role`. | **Unchanged.** `readJwtRoleClaim(session.accessToken)` still forwards `nonprofit_admin` / `foundation_admin` verbatim. | **Unchanged.** |
| **Backend service role checks** | **Zero backend changes.** Services already authorize on JWT `FOUNDATION_ADMIN` / `NONPROFIT_ADMIN`. | **Zero backend changes.** Services already authorize on JWT `FOUNDATION_ADMIN` / `NONPROFIT_ADMIN`. | **Zero backend changes.** |
| **Already-issued sessions** | Seamless (existing cookies already have `role: "district_admin"` + raw JWT with `FOUNDATION_ADMIN`/`NONPROFIT_ADMIN`). | Existing sponsor cookies with `role: "district_admin"` will hit `/admin` until refresh/re-login unless `getSession()` normalizes `role` from `readJwtRoleClaim(accessToken)` on read (1-line backward-compat shim!). | Same as Option B. |
| **Migrations needed?** | **None.** | **None.** | **None.** |
| **Tests needed** | Route-redirect tests for `/admin`, `/admin/district/*`, `/admin/sponsor/*` with both tenant types. | `identity.ts` role-mapping tests, `route-guard.test.ts` for `"sponsor_admin"`, `SponsorFacilitatorsPage` role test, and cookie backward-compat test. | Same as Option B × 2. |

**Recommendation:** **Option B** (single `"sponsor_admin"` web role + 1-line `getSession()` JWT-claim normalization for already-issued cookies). Zero migrations, zero backend changes, and clean compile-time separation between district and sponsor route guards.

### 7.4 Who is admitted to `/admin/sponsor` (Proposal only — no code changed)

- **Today in web (`apps/web/src/app/admin/sponsor/page.tsx:10-16`):** Checks `role ∈ {FOUNDATION_ADMIN, NONPROFIT_ADMIN, DISTRICT_ADMIN, PLATFORM_ADMIN}` and `Boolean(session.tenantId)`. Passes `session.tenantId` to `<SponsorDashboard tenantId={session.tenantId} />`. (`SponsorFacilitatorsPage` at `apps/web/src/app/admin/sponsor/facilitators/page.tsx:10` checks `requireRole(["district_admin"])`.)
- **Today in `billing-svc` (`services/billing-svc/src/routes/sponsor-vouchers.ts:30-45`):**
  - `SPONSOR_MANAGEMENT_ROLES = new Set(["PLATFORM_ADMIN", "FOUNDATION_ADMIN", "NONPROFIT_ADMIN", "DISTRICT_ADMIN"])`.
  - `ensureSponsorAdmin(user, tenantId, reply)`: if `role === "PLATFORM_ADMIN"`, returns `true` for **any** `:tenantId`; otherwise requires `SPONSOR_MANAGEMENT_ROLES.has(role) && user.tenantId === tenantId`. Does **not** verify `tenants.type IN ('B2B_FOUNDATION', 'B2B_NONPROFIT')`.
- **Comparison with district console (`apps/web/src/app/admin/district/layout.tsx:30-36`):** District console explicitly excludes `platform_admin` so AIVO operators enter customer consoles **only via audited, time-boxed, case-referenced impersonation** (holding the customer role).
- **Proposal:** Follow the exact same rule as `district/layout.tsx`:
  1. **Web `/admin/sponsor/*`:** Admit **only** `sponsor_admin` (`FOUNDATION_ADMIN` / `NONPROFIT_ADMIN`, including audited impersonation sessions acting as those roles) on their own tenant. Remove direct `PLATFORM_ADMIN` and `DISTRICT_ADMIN` entry on `/admin/sponsor`.
  2. **Service `billing-svc`:** Require `role ∈ {FOUNDATION_ADMIN, NONPROFIT_ADMIN}` AND `user.tenantId === tenantId` AND `tenant.type ∈ {'B2B_FOUNDATION', 'B2B_NONPROFIT'}` for `/api/billing/sponsors/:tenantId/*` (while keeping `PLATFORM_ADMIN` only on platform-plane `/api/billing/admin/*` routes, or via impersonation token).
- **What would break if tightened:**
  - Any `PLATFORM_ADMIN` directly visiting `/admin/sponsor` in `apps/web` or calling `/api/billing/sponsors/:tenantId/*` without impersonation (must use audited impersonation instead, matching `district/layout.tsx:30-36`).
  - Any `B2B_DISTRICT` (`DISTRICT_ADMIN`) currently using sponsor vouchers (verify in production DB whether any `B2B_DISTRICT` tenant has active `billing_coupons` with `campaign = 'sponsor:' || tenantId` before removing `DISTRICT_ADMIN` from `SPONSOR_MANAGEMENT_ROLES`).
  - Existing tests in `services/billing-svc/tests/` or E2E specs that authenticate as `PLATFORM_ADMIN` or `DISTRICT_ADMIN` against `/api/billing/sponsors/:tenantId/*` (would need to use `FOUNDATION_ADMIN` / `NONPROFIT_ADMIN`).

### 7.5 Sponsor read model & figures for the other sponsor pages

| Sponsor Page | Figures / Data Needed | Existing Source (service + route) or "No source" |
| --- | --- | --- |
| **Home (`/admin/sponsor`)** | Seats bought/assigned/available/waitlisted, active/dormant (30d, pair-suppressed), cost/active learner, term countdown, pending renewals, cohort impact (complementary-suppressed), vouchers by state | `billing-svc`: `GET /api/billing/sponsors/:tenantId/dashboard`, `GET /api/billing/sponsors/:tenantId/impact-report`, `GET /api/billing/sponsors/:tenantId/vouchers` |
| **Seats & Vouchers (`/admin/sponsor/vouchers`)** | Seat pool (`bought`, `assigned`, `available`, `waitlisted`), voucher list (`code`, `status`, `expiresAt`, `redeemedAt`), voucher state counts, issue new vouchers, waitlist count | `billing-svc`: `GET /api/billing/sponsors/:tenantId/dashboard`, `GET /api/billing/sponsors/:tenantId/vouchers`, `POST /api/billing/sponsors/:tenantId/vouchers` *(unbounded `statusCounts` proposed in Gate B Option 1)* |
| **Cohorts & Sites (`/admin/sponsor/cohorts`)** | Active cohorts (`id`, `name`, `siteLabel`, `status`), per-cohort suppressed impact (`learnerCount`, `learningMinutes`, `attendanceRatePct`), create/archive cohort, manage cohort learners | `family-svc`: `GET /api/family/sponsor/facilitators` (returns `cohorts[]`), `POST /api/family/sponsor/cohorts/:cohortId/learners`, `DELETE /api/family/sponsor/cohorts/:cohortId/learners/:learnerId`; `billing-svc`: `GET /api/billing/sponsors/:tenantId/impact-report` *(no dedicated archive-cohort endpoint found — **No source** for cohort archive mutation)* |
| **Facilitators (`/admin/sponsor/facilitators`)** | Active & revoked facilitator assignments (`facilitatorName`, `facilitatorEmail`, `cohortName`, `siteLabel`, `status`, `createdAt`, `revokedAt`), invite/assign/revoke facilitator | `family-svc`: `GET /api/family/sponsor/facilitators` (`apps/web/src/components/admin/SponsorFacilitatorsConsole.tsx:49`) + invite/revoke routes in `services/family-svc/src/routes/community-facilitator.ts` |
| **Impact (`/admin/sponsor/impact`)** | Overall & per-cohort learning minutes, attendance rate, window selector (7–365d), CSV export, daily/weekly trend | `billing-svc`: `GET /api/billing/sponsors/:tenantId/impact-report?windowDays=&format=csv` *(daily/weekly trend series proposed in Gate B Option 1; `masteryGrowthPct` = **No source**)* |
| **Term & Renewal (`/admin/sponsor/term`)** | Contract `status`, `startsAt`, `endsAt`, `graceEndsAt`, `daysRemaining`, `perSeatCents`, `totalContractCents`, `pendingRenewalRequests`, submit renewal request | `billing-svc`: `GET /api/billing/sponsors/:tenantId/dashboard`, `POST /api/billing/sponsors/:tenantId/renewal-request` *(list of past renewal requests with dates/notes = **No source** today — `dashboard` only returns `pendingRenewalRequests` count)* |
| **Settings (`/admin/sponsor/settings`)** | Organization name, privacy posture (`aggregate_only`, `minCellSize = 5`), SSO config, recent audit activity, data residency | `billing-svc` dashboard (`organizationName`, `privacyMode`, `minCellSize`), `admin-svc` audit log & compliance residency, `identity-svc` SSO config *(sponsor-specific notification preferences = **No source**)* |

### 7.6 Platform tenant counts (`B2B_NONPROFIT` / `B2B_FOUNDATION`)

`services/admin-svc/src/routes/platform.ts:627-634` currently buckets `B2B_NONPROFIT` and `B2B_FOUNDATION` into `tenantCounts.unknown`. Added to Gate B Option 1 (`../proposal-d14-dashboard-data.md` §1.6) as additive optional fields (`tenantCounts.nonprofit`, `tenantCounts.foundation`, `tenantCounts.sponsor`).

