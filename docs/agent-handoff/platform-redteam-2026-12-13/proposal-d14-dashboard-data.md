# Gate B Proposal: D14 Admin Dashboard Data & Shared Contracts

- **Work item:** D14 (`admin-dashboards/BRIEF.md`)
- **Lane:** Devin (read endpoints, view-model contracts, fixtures)
- **Status:** Proposal only — **no Gate B item will be built before owner approval in `DECISIONS.md` / `lead-status.md`.**
- **Reference:** `admin-dashboards/data-inventory.md` (pushed at `3b46f3903`)

---

## Summary of Options (Smallest First)

| Option | Scope | Migrations / New Tables | New Dependencies | What the Dashboard Shows |
| --- | --- | --- | --- | --- |
| **Option 1 (Recommended — smallest)** | **Additive optional fields** on 7 existing read endpoints (using already-stored timestamped tables) + shared types in `@aivo/admin-contracts` + sponsor privacy fix (AD-12) | **None** | **None** | Real period-over-period comparisons on every time-windowed KPI (learners active, lesson completion, new learners/users, AI spend/requests/latency, sponsor active learners & cost/active); daily sponsor learning-minutes/attendance trend; exact voucher state counts; honest `comparison: none` on point-in-time snapshot KPIs. |
| **Option 2 (Zero contract changes)** | Web/platform view-model & sponsor server read-model refactor only, using existing endpoint payloads as-is (plus sponsor AD-12 privacy fix) | **None** | **None** | **Zero** KPI cards have period-over-period deltas; District & School omit *Learners active in the period*; Sponsor omits the learning-minutes/attendance trend chart; Sponsor *Vouchers by state* is capped at 200 rows. |
| **Option 3 (Not recommended for D14)** | Option 1 **plus** new nightly snapshot tables (`tenant_daily_snapshots`, `seat_pool_daily_snapshots`, `subscription_mrr_daily_snapshots`, `district_school_learning_daily`) | **4 new tables + migrations + cron jobs** | **None** | Adds historical deltas for mutable snapshot metrics (MRR, seat utilization, tenant counts, per-school learning). High cost, zero historical backfill before deploy date. |

---

## Option 1 (Recommended): Additive Read-Contract Fields Only

Every item below reads **already-stored Postgres tables** with **zero schema migrations** and **100% backward-compatible optional fields** (existing callers ignore them).

### 1.1 District Overview (`services/admin-svc/src/routes/district-overview.ts` + `lib/district-overview-read.ts`)
- **Change:** Add optional fields to `GET /admin/districts/:districtId/overview?period=`:
  - `learners.activeInPeriod` & `learners.previousActiveInPeriod`: `COUNT(DISTINCT learner_id)` from `lesson_sessions` for `[since, now)` and `[since - W, since)` (UTC).
  - `learners.newInPeriod` & `learners.previousNewInPeriod`: `COUNT(*)` from `learners.created_at` for current and prior equal windows.
  - `participationTrend.previousWindow`: average `on_track` / `mastery` over `[trendSince - W, trendSince)` from `district_mastery_daily`.
- **Cost:** 2 indexed aggregate queries inside the existing `Promise.all` (estimated +5–15 ms p95; no new indexes required on `lesson_sessions(tenant_id, started_at)` / `district_mastery_daily(tenant_id, day)`).
- **Without this change:** District home omits *Learners active in the period* (falls back to enrolled count / active schools) and shows no comparison pills on any KPI.

### 1.2 School Overview (`services/admin-svc/src/routes/school-overview.ts`)
- **Change:** Add optional fields to `GET /admin/schools/:schoolId/overview?period=`:
  - `lessonActivity.activeLearnersInPeriod` & `lessonActivity.previousActiveLearnersInPeriod` (computed from `lesson_sessions` — current window is already fetched in `sessionsRead` at `:299-320`!).
  - `lessonActivity.previousCompletionRate` & `lessonActivity.previousSessionsInWindow` (extend `sessionsRead` window from `[termSince, now)` to `[termSince - W, now)` and split in memory).
- **Cost:** Zero extra round trips (widens one existing indexed query on `lesson_sessions`).
- **Without this change:** School home omits *Learners active in the period* and shows no comparison pill on *Lesson completion rate*.

### 1.3 Platform Usage Trends, System Health & AI Costs (`services/admin-svc/src/routes/platform.ts`)
- **Change:** Add optional prior-window fields to 3 existing routes:
  - `GET /api/admin-svc/platform/usage-trends?days=`: add optional `previousTotals: { newUsers, newLearners, windowStart, windowEnd }` by extending the existing UTC `date_trunc('day', created_at)` query to `2 * days`.
  - `GET /api/admin-svc/platform/system-health`: add optional `aiPrevious24h: { requestCount, avgLatencyMs, estimatedCostUsd }` from `ai_usage_log` for `[now - 48h, now - 24h)`.
  - `GET /api/admin-svc/platform/ai-costs`: add optional `previousCostUsd` per tenant row (or `previousTotalCostUsd`) from `ai_usage_log` for the preceding equal window.
- **Cost:** 1 widened query + 2 indexed `ai_usage_log` aggregate queries (no schema changes).
- **Without this change:** Platform home shows no period-over-period comparison on *New learners/users*, *AI spend (24h)*, *AI requests (24h)*, or *AI latency (24h)*.

### 1.4 Sponsor Dashboard, Impact Report & Vouchers (`services/billing-svc/src/lib/sponsor-vouchers.ts`)
- **Change:** Add optional fields to 3 existing routes + enforce privacy suppression:
  - `GET /api/billing/sponsors/:tenantId/dashboard`: add optional `previous30d: { active, dormant, costPerActiveLearnerCents }` from `learning_usage_sessions` `[now - 60d, now - 30d)`. Enforce `MIN_SPONSOR_CELL_SIZE = 5` suppression on `active`, `dormant`, `costPerActiveLearnerCents`, and `previous30d` whenever `0 < assigned < 5` or `0 < active < 5` (withholding `costPerActiveLearnerCents` so division cannot recover `active`).
  - `GET /api/billing/sponsors/:tenantId/impact-report?windowDays=`:
    - Add optional `dailySeries: Array<{ day: string; learningMinutes: number | null; attendanceRatePct: number | null; suppressed: boolean }>` grouped by UTC day from `learning_usage_sessions` (suppressed when `overall.learnerCount < 5`).
    - Add optional `previousOverall: { learnerCount, learningMinutes, attendanceRatePct, suppressed }` over `[since - windowDays, since)`.
    - **Complementary suppression (AD-12 privacy fix):** when at least one cohort is suppressed (`0 < n < 5`) and the sum of suppressed cohorts is `< 5` (e.g., exactly one suppressed cohort), suppress `overall` totals (or apply secondary suppression to the next smallest cohort) so `overall - shown_cohorts` can never recover a suppressed cohort's exact count or minutes.
  - `GET /api/billing/sponsors/:tenantId/vouchers`: add optional `statusCounts: { redeemed, available, expired, inactive, total }` from one unbounded `GROUP BY` query alongside the existing `LIMIT 200` voucher list.
- **Cost:** 3 indexed aggregate queries on `learning_usage_sessions` / `billing_coupons` (no schema changes).
- **Without this change:** Sponsor home has no main trend chart, no 30d active/cost deltas, `Vouchers by state` is truncated at 200 rows, and `impact-report` retains the AD-12 complementary-suppression subtraction leak. *(Note: the AD-12 complementary suppression fix is a privacy bug fix and should land in Phase B regardless of whether the optional series/delta fields are approved.)*

### 1.5 Shared View-Model Types (`packages/admin-contracts/src/dashboard.ts`)
- **Change:** Add the shared types proposed in `admin-dashboards/data-inventory.md` §3 (`KpiDirection`, `KpiComparison`, `KpiComparisonNoneReason`, `KpiSeries`, `RingPanelData`, `RankedRowsPanelData`, `StackedBarPanelData`, and `trend.variant?: "line" | "area"`).
- **Cost:** Pure TypeScript types (zero runtime code, zero dependencies). Coordinated with lead since `packages/admin-contracts` is shared across `apps/web` and `apps/platform-admin`.
- **Without this change:** `apps/web` and `apps/platform-admin` would have to duplicate the new comparison, direction, and panel types in two separate files, violating `BRIEF.md` rule 11 ("one type in two places").

---

## Explicitly Out of Scope for Gate B (Deferred / Omitted)

1. **Sponsor `masteryGrowthPct`:** Hardcoded `null` in `sponsor-vouchers.ts:868` because `billing-svc` has no baseline/mastery snapshot read. Not proposed for D14; omitted from sponsor UI.
2. **District per-school learning/mastery rollup (`Learning by school`):** `district_mastery_daily` is tenant-level only. Rather than adding a new per-school rollup table (Option 3), District uses the existing `learnersBySchool` (*Enrolled learners by school*) and `districtSped.bySchool` (*Plan reviews by school*).
3. **Historical snapshots for mutable point-in-time tables** (MRR, seat utilization, active tenants, compliance score, IEP overdue counts): No snapshot tables exist; these KPIs honestly report `comparison: { kind: "none", reason: "no_historical_snapshot" }`.
4. **School-scoped licence target card:** Seat limits are organization-level; School uses *Roster completeness* (`rosterHealth`) as its target ring.
