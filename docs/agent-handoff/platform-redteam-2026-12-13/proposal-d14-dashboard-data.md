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

### 1.4a Sponsor privacy rule, rebuilt (finding 7; written before the build, as lead note 1 asks)

**Second version** (after the lead's check of `e6d6fa53`, `evidence/wave2-followup-2026-12-13.md`, last section). Changed: a row's minutes, average and rate are one decision (lead item 1); cohort usage is every cohort's or none, the rule the lead's model found leak-free (item 2); the test is the lead's reader test (item 3); reading twice now covers the total and a newly seated learner (item 4). Who is counted, the count rule, failed reads and the log line are unchanged.

This replaces the "Complementary suppression" bullet above and the rule in `81052482`. One pure function decides what every sponsor read may publish; the dashboard and the impact report (JSON and CSV) both call it, and every 1.4 field is later added through it.

**Who is counted.** The population `U` is the learners holding an active seat on the contract the usage is read for (the latest contract, as today). A cohort's counted learners are its active members who are in `U` (7b). A member without a seat is not counted and adds no zero. Usage "active" means more than 0 active seconds in the window on both reads. The report filters this way today; the dashboard today counts any usage row, and the usage ledger writes rows with 0 seconds (`packages/entitlement-runtime/src/usage-ledger.ts:117-131`), so the dashboard changes to the report's filter.

**Function** (`services/billing-svc/src/lib/sponsor-disclosure.ts`, no I/O):

```ts
decideSponsorDisclosure({
  seatHolderIds: readonly string[],                                     // U
  activeIds: ReadonlySet<string> | null,                                // null: usage read failed
  cohorts: ReadonlyArray<{ id: string; memberIds: readonly string[] }> | null, // null: cohort read failed
  minCellSize: number,                                                  // 5
}) => {
  total: RowDisclosure;
  cohorts: ReadonlyArray<{ id: string } & RowDisclosure> | null;        // sorted by id; null when the read failed
}
RowDisclosure = {
  countedIds: readonly string[];                       // server-side only, never serialised
  row: "ok" | "empty" | "suppressed" | "unavailable";   // learnerCount
  rowReason: "small_cell" | "complementary_region" | "cohort_read_failed" | null;
  usage: "ok" | "empty" | "suppressed" | "unavailable"; // minutes, average, attendance; for the total also active, dormant, cost per active learner
  usageReason: "small_cell" | "pair_lt_min" | "cohort_usage_withheld" | "usage_read_failed" | null;
}
```

**Rule for rows (learner count only).**
1. A cohort with 0 counted learners is `empty`: count 0, no usage. A cohort with 1 to 4 counted learners is withheld (`small_cell`). If `U` itself has 1 to 4 learners, the total's usage is withheld (`small_cell`); its count is the seat count the sponsor already has.
2. The published rows (the total and every cohort not yet withheld) cut `U` into regions: learners in exactly the same published rows share a region. The set is publishable only if every non-empty region has at least 5 learners.
3. While it is not, withhold one cohort (`complementary_region`): of the published cohorts that contain a learner of a failing region, the one with the greatest id; if none contains one (the failing region is outside every cohort), the published cohort with the greatest id. Then check again. The total is never the row withheld (7f); in the worst case every cohort is withheld and the total stands alone, which is one region.
4. The order depends on ids only, never on row order (7g); the cohort query also gets `ORDER BY id`.

Any sum or difference of published rows is constant on each region, so it covers whole regions of 5 or more. This holds for any number of rows (7a).

**Rule for usage (minutes, average and attendance rate; for the total also active, dormant and cost per active learner).** A row's usage is published whole or withheld whole; nothing in it is decided apart. A region passes the pair test when it has 0 or at least 5 active learners and 0 or at least 5 inactive learners (7d).
1. **Total.** Its usage is published when `U` passes the pair test, and withheld (`pair_lt_min`) when it does not. With no cohorts this is today's dashboard rule, so the dashboard (30 days) and the report's total at 30 days always agree.
2. **Cohorts: every cohort's usage or none.** Take the cohorts the count rule left published and the regions they cut `U` into, including the region outside every cohort. If every non-empty region passes the pair test, every one of those cohorts publishes its usage. If any region fails, none does, and every cohort carries the same reason (`cohort_usage_withheld`), so the reasons do not say which region failed.
3. A sum of numbers that are each 0 or at least 5 is 0 or at least 5, so when the cohorts publish usage the total passes too: cohort usage is never shown without the total's.

This is the variant "all" of the lead's model (`evidence/sponsor-disclosure-model.py`): 0 leaks in 1,295 two-cohort layouts, 218 three-cohort layouts and both worked examples. Withholding a row's minutes only together with its rate was not enough there (5 two-cohort layouts leaked), which is why the rows are not decided one at a time.

**Failed reads** (7c). Usage failed: every row's usage is `unavailable`; counts still follow the row rule. Cohort read failed: `cohorts: null`, the report says `cohortsState: "unavailable"`, and the total is shown, because the rule never depends on withholding it. The three `catch` blocks log `{ sponsorTenantId, read, errorName, errorCode }` at warn level and nothing else: a database error message can quote a bound value, which here is a learner id.

**Response shape.** Additive; no field is removed or renamed.

| Where | Today | After |
| --- | --- | --- |
| Report `overall` and each cohort | `state: ok \| suppressed \| unavailable`, `suppressed`, `suppressionReason` | Same fields, now for the count only. `state` gains `empty` (cohorts only). `suppressionReason` becomes `small_cell_n_lt_5`, `complementary_region_lt_5` or null |
| Report `overall` and each cohort | `learningMinutes`, `avgMinutesPerLearner` (cohorts), `attendanceRatePct`, `masteryGrowthPct` share the row's state | New `usageState: ok \| empty \| suppressed \| unavailable` and `usageSuppressionReason: small_cell_n_lt_5 \| pair_lt_5 \| cohort_usage_withheld \| null`. When `usageState` is not `ok`, all four are `null`. `masteryGrowthPct` stays `null` as today |
| Report `cohorts` | `[]` on a failed read | Unchanged (`[]` plus `cohortsState: "unavailable"`), so today's page keeps working |
| Dashboard `seats` | `activityState`, `activitySuppressionReason` | Same fields, decided by the total's `usage`. Reason `small_cell_pair_lt_5` stays for the pair case |
| CSV | numeric cells may hold `suppressed`, `unavailable`, `<5` | Same columns. An `empty` cohort writes `0` and `empty`. Withheld usage writes `suppressed` in the minutes, average and attendance cells |

**What today's page cannot draw.** `SponsorDashboard.tsx` does not know `empty` or `usageState`. Against the new service it draws an `empty` cohort and withheld usage as "Unavailable" (`SponsorDashboard.tsx:338-349`, `:370-381`), which is incomplete but shows no number it should not. Drawing them properly, and the component test (a failed impact request shows "Unavailable" and a retry), need a change to that page. Devin does not edit it again; the lead says who does. The rebuilt sponsor home draws both from the start.

**Tests** (the lead's acceptance list, item 3):
- **The reader test.** The oracle is a port of `leaks()` in `evidence/sponsor-disclosure-model.py`, with no code shared with the function. For each layout the test enumerates every number of active learners in every region, from 0 to the region's size, and calls the function as a black box through the code that builds the JSON response and the CSV. It groups the worlds by everything those show, states and reasons included, with each minutes figure reduced to zero or above zero, as in the model. It fails when, in a group, a known set of learners has 1 to 4 active or 1 to 4 inactive in every world of the group. Coverage:
  - the 1,295 two-cohort layouts (regions of 0, 1, 4, 5, 6 or 10 learners);
  - every three-cohort layout with regions of 0 or 5 learners (255 layouts, about 5.8 million calls);
  - the lead's two worked examples, by name;
  - the seven examples in finding 7, by name.
- The count rule on its own: no sum or difference of published counts selects 1 to 4 learners, and the total's count stands whenever `U` has 5 or more.
- With nothing withheld, the published numbers are asserted exactly.
- The same input with cohorts in shuffled order gives the same output.
- The J1 case gets a second run with at least 5 active and 5 dormant learners, asserting the numbers through the real filters. A real-Postgres case covers 7b: a cohort with 1 seat holder and 4 members without seats is withheld.
- A route test for each failed read (dashboard usage, report usage, report cohorts) asserts `unavailable`, no number, and that the log line carries no learner id.

**Not answered by this rule** (for the owner; nothing is built):
- **Reading twice (7e), for cohorts and for the total.** A read before and a read after one change of membership or seats differ by one learner. A newly seated learner who already has usage in the window adds all of it to the total (lead item 4). Options, with the recommendation first:
  - **(R) Figures since the last change.** A cohort's figures cover only the time since its membership last changed. The total's figures cover only the time since the last seat change on the contract (the latest `assigned_at` or `revoked_at` in `enterprise_seat_assignments`). So a newly seated learner's usage counts from their seat's `assigned_at`, and the reads before and after a change cover different windows. No migration is needed: `sponsor_cohort_learners` already has `created_at`, `updated_at` and `status`, if removal is a status change. `updated_at` also moves when the support cue is edited, which only shortens the window. Cost: a sponsor that seats learners every day sees short windows, and the card says so (`partial_earlier_window`).
  - **(2) A daily snapshot.** Cohort figures are fixed once a day, and a membership change shows from the next full day. This needs a stored table, which is a migration.
  - **(3) Whole closed periods only.** Cohort figures cover whole closed periods, with membership as at the start of each period. This needs membership history, which is also a migration.
- **Reading two windows.** `windowDays` takes any whole number from 7 to 365. Reading 31 and then 30 days gives one day's minutes for the whole population, and that day may hold one active learner. This is answer A's bucket problem by another road. Recommendation: allow only 7, 30, 90 and 365 days, and apply the rate rule to the difference between each window and the next smaller one, not only to each window. It is a change to the request contract, so it is decided with reading twice.

### 1.5 Shared View-Model Types (`packages/admin-contracts/src/dashboard.ts`)
- **Change:** Add the shared types proposed in `admin-dashboards/data-inventory.md` §3 (`KpiDirection`, `KpiComparison`, `KpiComparisonNoneReason`, `KpiSeries`, `RingPanelData`, `RankedRowsPanelData`, `StackedBarPanelData`, and `trend.variant?: "line" | "area"`).
- **Cost:** Pure TypeScript types (zero runtime code, zero dependencies). Coordinated with lead since `packages/admin-contracts` is shared across `apps/web` and `apps/platform-admin`.
- **Without this change:** `apps/web` and `apps/platform-admin` would have to duplicate the new comparison, direction, and panel types in two separate files, violating `BRIEF.md` rule 11 ("one type in two places").

### 1.6 Platform Tenant Counts (`services/admin-svc/src/routes/platform.ts:627-634`)
- **Change:** Add optional additive fields `tenantCounts.nonprofit`, `tenantCounts.foundation`, and `tenantCounts.sponsor` (`nonprofit + foundation`) to `GET /api/admin-svc/platform/system-health` so `B2B_NONPROFIT` and `B2B_FOUNDATION` tenants are counted explicitly instead of falling into `tenantCounts.unknown`. Keep `tenantsTotal` equal to the sum of all tenant types.
- **Cost:** Zero extra queries (the `GROUP BY tenants.type` query already returns those rows at `platform.ts:566`).
- **Without this change:** Sponsor organizations remain lumped into `tenantCounts.unknown` on `/platform`.

---

## Option 1 Design Answers (Privacy, Time Zone & Cost Measurement)

### A. Trend buckets are cells (Sponsor daily/weekly series)
- **Minimum contributing learners per bucket:** A bucket (day or week) is shown **only** when the number of distinct learners contributing usage in that bucket is `0` (empty) or `>= 5` (`MIN_SPONSOR_CELL_SIZE`). Any bucket with `1..4` distinct contributing learners returns `learningMinutes: null, attendanceRatePct: null, suppressed: true` (rendered as a gap, never zero).
- **Complementary protection against the period total:** If the period total (`overall.learningMinutes`) is shown alongside the series and the union of learners across suppressed buckets is `1..4` (e.g., exactly one suppressed day in the window), suppress the series or withhold the period total so `overall.learningMinutes - sum(shown buckets)` cannot recover the suppressed bucket's minutes.
- **Weekly buckets as the honest default for small sponsors:** Yes. When `overall.learnerCount < 25` (or when `> 30%` of daily buckets in the requested window would be suppressed for `< 5` active learners), default the sponsor trend to **ISO-week (UTC Monday–Sunday) buckets** (`granularity: "week"`) so small sponsors see an honest, readable series instead of a sparse row of suppressed gaps. Daily buckets (`granularity: "day"`) are used only when the sponsor is large enough to populate them without frequent `< 5` suppression.

### B. Two windows (Preventing joiner/leaver isolation)
- **Rule 1 (Either window suppressed):** If a figure is suppressed in **either** the current window `W_cur` or the prior window `W_prev`, return `comparison: { kind: "none", reason: "suppressed_small_cell" }`.
- **Rule 2 (Joiner / leaver isolation across two windows):** Suppose `W_prev` had learner set `L_prev` (`|L_prev| = 10`) and `W_cur` has `L_cur` (`|L_cur| = 12`, with 2 learners joining and 0 leaving). Showing both exact counts (`10` and `12`) or showing a delta (`+2`) isolates the 2 joiners (and if `L_prev` and `L_cur` are stable except for 1–4 joiners/leavers, `minutes(W_cur) - minutes(W_prev)` can bound or isolate their activity).
  - **Mitigation for Sponsor endpoints:** Compute `joined = |L_cur \ L_prev|` and `left = |L_prev \ L_cur|` on the server. Whenever `(joined > 0 && joined < 5)` OR `(left > 0 && left < 5)` **and** the metric is a learner count (`active`, `learnerCount`), suppress the comparison (`comparison: { kind: "none", reason: "suppressed_small_cell" }`) and withhold `previousValue` so a reader cannot isolate the `1..4` learners who joined or left between windows.

### C. Time zone
- **Schema reality:** `tenants` (`packages/db/src/schema/tenants.ts:4-35`) has **no** `timezone` column (only `settings: jsonb`). `users` (`packages/db/src/schema/users.ts:46`) has `timezone: varchar(64)` for per-user display formatting. All backend window boundaries (`district_mastery_daily.day`, `usage-trends`, `lesson_sessions`, `ai_usage_log`, `learning_usage_sessions`) are computed in **UTC**.
- **Honest labeling (no migration required):**
  1. Every period label in the view model explicitly names UTC when day boundaries are UTC (e.g., `"Last 30 days (UTC)"`, `"vs previous 30 days (UTC)"`, `"2026-11-13 – 2026-12-12 UTC"`).
  2. Every `"As of"` line renders the exact ISO timestamp in **UTC** (or in the signed-in user's `users.timezone` with the explicit zone abbreviation, e.g., `"As of Dec 13, 14:23 CST · daily buckets in UTC"`), so an administrator in America/Chicago or Asia/Tokyo is never misled into thinking a UTC midnight bucket is their local day.
  3. **Optional future enhancement (no migration):** Store an optional IANA zone in `tenants.settings.timezone` if districts later request local-midnight day rollups (would require re-bucketing `district_mastery_daily` and is out of scope for D14).

### D. Cost measurement plan & exact Postgres indexes
The "+5 to 15 ms" note in §1.1 is an unmeasured estimate. In Phase B, before marking any endpoint done, we will run `EXPLAIN (ANALYZE, BUFFERS)` against a seeded local Postgres instance at realistic scale (**10,000 and 100,000 rows** in `lesson_sessions`, `learning_usage_sessions`, and `ai_usage_log`; **365 rows/tenant** in `district_mastery_daily`; **5,000 rows** in `billing_coupons`) and record exact p50/p95 query times in `report-devin-admin-dashboards.md`.

Exact index audit from `packages/db/src/schema/`:

| Query (Option 1) | Table | Existing Drizzle Index (`packages/db/src/schema/`) | Index Fit & Phase B Action |
| --- | --- | --- | --- |
| District `participationTrend.previousWindow` | `district_mastery_daily` | `idx_district_mastery_daily_unique (tenant_id, day)` (`pilots.ts:73`) | **Exact composite index scan.** |
| School `lessonActivity` current + prior window | `lesson_sessions` | `lesson_sessions_learner_started_idx (learner_id, started_at DESC)` (`learning.ts:117`) | **Exact composite index scan** (`inArray(learnerId, campusIds) AND gte(startedAt, prevSince)`). |
| District `learners.activeInPeriod` + prior window | `lesson_sessions` | **No `(tenant_id, started_at)` index** in `learning.ts` (only `(learner_id, started_at DESC)`) | **Flagged:** Either filter via `inArray(learnerId, tenantLearnerIds)` for small tenants or measure with `EXPLAIN ANALYZE` at 100k rows; if seq-scan exceeds 25 ms, propose a `CREATE INDEX CONCURRENTLY` migration at Gate B. |
| District `learners.newInPeriod` + prior window | `learners` | **No `(tenant_id, created_at)` index** declared in `learners.ts` | Verify live DB indexes (`\d+ learners`) + `EXPLAIN ANALYZE` in Phase B. |
| Platform `aiPrevious24h` & `ai-costs` prior window | `ai_usage_log` | `idx_ai_usage_created (created_at)` & `idx_ai_usage_created_id (created_at, id)` (`admin.ts:167,170`) | **Exact range index scan.** |
| Sponsor `previous30d` & `impact-report` daily/weekly series | `learning_usage_sessions` | `learning_usage_sessions_learner_week_idx (learner_id, usage_week)` (`learner-billing.ts:166`) | **Composite index scan when filtered with `gte(usageWeek, weekKey(prevSince))` + `gte(createdAt, prevSince)`.** |
| Sponsor `vouchers` unbounded `statusCounts` | `billing_coupons` | Primary key `(code)` only (`billing.ts:410`); **no `campaign` index** | Verify `EXPLAIN ANALYZE` at 5k rows; if seq-scan exceeds 15 ms, propose `CREATE INDEX CONCURRENTLY` on `billing_coupons(campaign)` at Gate B. |


---

## Explicitly Out of Scope for Gate B (Deferred / Omitted)

1. **Sponsor `masteryGrowthPct`:** Hardcoded `null` in `sponsor-vouchers.ts:868` because `billing-svc` has no baseline/mastery snapshot read. Not proposed for D14; omitted from sponsor UI.
2. **District per-school learning/mastery rollup (`Learning by school`):** `district_mastery_daily` is tenant-level only. Rather than adding a new per-school rollup table (Option 3), District uses the existing `learnersBySchool` (*Enrolled learners by school*) and `districtSped.bySchool` (*Plan reviews by school*).
3. **Historical snapshots for mutable point-in-time tables** (MRR, seat utilization, active tenants, compliance score, IEP overdue counts): No snapshot tables exist; these KPIs honestly report `comparison: { kind: "none", reason: "no_historical_snapshot" }`.
4. **School-scoped licence target card:** Seat limits are organization-level; School uses *Roster completeness* (`rosterHealth`) as its target ring.
