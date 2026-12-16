# Devin Lane Report — D14 Admin Dashboards (Phase A)

## 1. Integration Branch SHAs

- **Branch:** `integration/platform-redteam-2026-12-13`
- **Starting SHA (after lead merge):** `ac94ee1976bbc4da3ca16133683fac4d9848067a`
- **Inventory commit SHA:** `3b46f3903` (`docs(d14): add admin dashboards Phase A data inventory and view-model proposal`)
- **Final Phase A commit:** this commit (contains `proposal-d14-dashboard-data.md` and `report-devin-admin-dashboards.md`; zero product code modified)

---

## 2. Per-Work-Item Status & Changed Files

| Work Item | Phase | Status | Changed Files |
| --- | --- | --- | --- |
| **D14** — Admin dashboards data inventory, view-model proposal, Gate B proposal, control-plane audit, partner-role analysis | Phase A | **Complete (awaiting Gate A & Gate B sign-off in `lead-status.md`)** | `docs/agent-handoff/platform-redteam-2026-12-13/admin-dashboards/data-inventory.md`<br>`docs/agent-handoff/platform-redteam-2026-12-13/proposal-d14-dashboard-data.md`<br>`docs/agent-handoff/platform-redteam-2026-12-13/report-devin-admin-dashboards.md` |

Product code touched in Phase A: **none** (per `BRIEF.md` section 6 & `prompt-devin.md`).

---

## 3. Verification & Commands

Phase A is strictly documentation and proposals (3 Markdown files under `docs/agent-handoff/platform-redteam-2026-12-13/`). No TypeScript, Python, SQL, or config files were changed, so product test/lint/typecheck suites (`pnpm typecheck`, `pnpm lint`, service vitest/pytest suites) were **not run** during Phase A. Baseline and final product verification will be run when Phase B opens.

Git & file-lane checks run:
- `git pull --ff-only origin integration/platform-redteam-2026-12-13` → fast-forwarded `7cff691131..ac94ee197` (pass)
- `git status --short` → confirmed only the 3 Phase A handoff docs in `docs/agent-handoff/platform-redteam-2026-12-13/` were created (pass)

---

## 4. Requests for Lead / Owner Gate Decisions

1. **Gate B (`proposal-d14-dashboard-data.md`):** Approve **Option 1** (additive optional fields on 7 existing read endpoints in `admin-svc` and `billing-svc`, zero schema migrations, zero new dependencies) so Phase B can ship real equal-length earlier-period comparisons, `activeInPeriod` for District & School, Sponsor daily learning-minutes/attendance series, and unbounded Sponsor voucher state counts.
2. **Shared contracts (`packages/admin-contracts/src/dashboard.ts`):** Coordinate adding the shared types from `data-inventory.md` §3 (`KpiDirection`, `KpiComparison`, `KpiComparisonNoneReason`, `KpiSeries`, `RingPanelData`, `RankedRowsPanelData`, `StackedBarPanelData`, `trend.variant`) once Phase B opens.
3. **Choice 1 ("Partner admin"):** Confirm "partner admin" = the sponsor console at `/admin/sponsor` for `FOUNDATION_ADMIN` and `NONPROFIT_ADMIN` (`B2B_FOUNDATION` / `B2B_NONPROFIT`, with `DISTRICT_ADMIN` and `PLATFORM_ADMIN` retaining access; `COMMUNITY_FACILITATOR` excluded from the admin home).
4. **Choice 4 (Platform home flag):** Switch the rebuilt platform home on under its own server-only flag (not `AIVO_PLATFORM_CONTROL_PLANE_V2`). `CONTROL_PLANE.md` dependencies B10a/B8, B2, B4, B3, and B10b/B10i/B7 are **not met** today — enabling `AIVO_PLATFORM_CONTROL_PLANE_V2` disables `/platform/notifications` and `/platform/learners` and leaves 4 tenant record panes `not_configured` (`data-inventory.md` §5).
5. **Hermetic browser fixtures (AD-22):** Approve the server-only fixture flag + deterministic 5-state scenario modules (`populated`, `empty`, `partial`, `failed`, `suppressed`) with the production/k8s refusal guard proposed in `data-inventory.md` §4.
6. **Home-screen privacy rule (`BRIEF.md` rule 9):** Confirm whether `upcomingIepReviews` queue rows on `/admin/school` and `/admin/school/sped` (`school-builders.ts:340`, `sped-builders.ts:327`) should strip `learnerName` on the home screen (linking to the IEP detail page by case/plan code instead) to satisfy "No named learner on a home."

---

## 5. Predicted Behavior

- **Runtime / production behavior:** Unchanged (Phase A adds handoff documentation only).
- **Cross-lane unblocking:** Codex can immediately reconcile Phase A samples against the 7 unsourced/relabeled `BRIEF.md` §3 figures listed in `data-inventory.md` §1; Lead/Owner have all inputs required to record Gate A & Gate B decisions in `DECISIONS.md` and `lead-status.md`.

---

## 6. New Gaps Discovered During Phase A Audit

1. **Sponsor complementary small-cell suppression leak (AD-12 privacy gap):** `buildSponsorImpactReport` (`services/billing-svc/src/lib/sponsor-vouchers.ts:879-924`) suppresses individual cohorts with `0 < n < 5` but still returns unsuppressed `overall` totals and other cohorts. When only one cohort is suppressed (or `sum(suppressed) < 5`), subtracting shown cohorts from `overall` recovers the suppressed cohort's exact learner count and learning minutes. **Planned fix in Phase B** (complementary suppression).
2. **Missing `< 5` suppression on `buildSponsorDashboard` active/dormant/cost metrics:** `services/billing-svc/src/lib/sponsor-vouchers.ts:660-693` returns raw `seats.active`, `seats.dormant`, and `economics.costPerActiveLearnerCents` without checking `MIN_SPONSOR_CELL_SIZE = 5`. If `0 < active < 5`, both `active` and `costPerActiveLearnerCents` (which reveals `active` via `totalContractCents / cost`) must be suppressed. **Planned fix in Phase B.**
3. **Sponsor tenant types misclassified as `unknown` on Platform `system-health`:** `services/admin-svc/src/routes/platform.ts:628-634` buckets `B2B_NONPROFIT` and `B2B_FOUNDATION` into `tenantCounts.unknown`. Worth adding an explicit `sponsor` bucket or documenting alongside `customer-orgs` in Phase B.
4. **Named learners in school/SPED home queue rows:** `apps/web/src/lib/admin-dashboard/school-builders.ts:340` and `sped-builders.ts:327` emit `learnerName` on home queue rows, which conflicts with `BRIEF.md` rule 9 ("No named learner on a home"). Flagged in §4 item 6 above.
5. **Sponsor voucher list 200-row cap:** `listSponsorVouchers` (`services/billing-svc/src/lib/sponsor-vouchers.ts:210-259`) returns `LIMIT 200` rows without an unbounded state-count summary, so `Vouchers by state` would undercount sponsors with >200 vouchers without the additive `statusCounts` field in Gate B Option 1.

---

## 7. Sponsor Privacy Fix (`fix(billing)` — `810524821`)

Shipped ahead of Phase B under `SHARED-BRIEF.md` rule 10 (live privacy bug fix, zero migrations, zero new dependencies).

- **Commit SHA:** `810524821` (`fix(billing): enforce sponsor complementary suppression and unavailable states`)
- **Files changed:**
  - `services/billing-svc/src/lib/sponsor-vouchers.ts`
  - `services/billing-svc/tests/j1-enterprise-sponsor-entitlements.test.ts`
  - `services/billing-svc/tests/sponsor-privacy-suppression.test.ts` (new hermetic proof suite)
  - `apps/web/src/components/admin/SponsorDashboard.tsx` (extended lane for this item only)
- **Verification (exact counts):**
  - **Baseline (`ae0afb647`):** `node --test --import tsx tests/j1-enterprise-sponsor-entitlements.test.ts` → **3 pass, 0 fail** (and 4 of the 5 new tests in `sponsor-privacy-suppression.test.ts` fail against base).
  - **Final (`810524821`):** `node --test --import tsx tests/j1-enterprise-sponsor-entitlements.test.ts tests/sponsor-privacy-suppression.test.ts` → **8 pass, 0 fail**; `pnpm --filter @aivo/billing-svc exec tsc --noEmit` → **exit 0 (0 errors)**.
- **Rules implemented:**
  - **Active/dormant pair & cost:** Withholds `seats.active = null`, `seats.dormant = null`, and `economics.costPerActiveLearnerCents = null` (with `activityState: "suppressed"`, `activitySuppressed: true`, `costPerActiveLearnerState: "suppressed"`) whenever `assigned`, `active`, or `dormant` is in `1..4`.
  - **Zero & everyone rule:** `assigned === 0` returns `0 active / 0 dormant` (`activityState: "ok"`, `costPerActiveLearnerState: "empty"`). When `assigned >= 5`, `active === 0` (`dormant === assigned`) and `dormant === 0` (`active === assigned`) are allowed because no `1..4` subset is isolated.
  - **Impact report & CSV complementary suppression:** Confirmed `sponsor_cohort_learners` allows shared membership (`uniqueIndex` is on `(cohort_id, learner_id)`, `packages/db/src/schema/community-facilitator.ts:96-98`). Added a fixpoint complementary-suppression pass protecting: (1) single small cohorts, (2) multiple small cohorts summing `< 5`, (3) small unlisted remainders outside every cohort (`overall \ ⋃(visible cohorts)`), and (4) shared-membership overlaps/differences (`|A ∩ B|`, `|A \ B|`, `|B \ A|` in `1..4`). CSV mirrors JSON (`<5` for primary small-cell suppression, `suppressed` for complementary suppression, `unavailable` for failed reads).
  - **Failed reads are never zero:** Usage query failure in `buildSponsorDashboard` returns `active: null, dormant: null, activityState: "unavailable", costPerActiveLearnerCents: null, costPerActiveLearnerState: "unavailable"`. Usage or cohort query failure in `buildSponsorImpactReport` returns `usageState: "unavailable"` / `cohortsState: "unavailable"` with `null` metrics and `"unavailable"` in CSV.
  - **Additive contract:** No fields removed or renamed; numeric fields become `null` (never `0` or true values) so an un-updated client cannot display a false zero or leaked number.
- **What a sponsor with fewer than 5 assigned learners now sees in `SponsorDashboard.tsx`:**
  - **Seats bought / assigned:** `{assigned} / {bought}` (seat pool contract figures remain visible).
  - **Active / dormant (30d):** `Withheld (< 5 learners)` (never `0` or `"null"`).
  - **Cost per active learner:** `Withheld for privacy` (contract total remains shown below).
  - **Funder impact report:** `All sponsored learners` shows `< 5 (suppressed)` and `Suppressed` for minutes and attendance; complementary-suppressed rows show `Withheld for privacy`; failed reads show `Unavailable` / `Cohort breakdown is temporarily unavailable.`

---

## 8. Phase A Addendum (Separate Sponsor Console & Option 1 Answers)

- **Files updated:**
  - `docs/agent-handoff/platform-redteam-2026-12-13/admin-dashboards/data-inventory.md` (updated §3 with `SponsorAdminScope` / `SponsorSourceBag` / `sponsor-builders.ts`; added §7 "Sponsor console" covering §7.1–§7.6: sign-in mapping & dead branches, 38-row district-section map, role-separation options, admission proposal, sponsor page read model, and platform tenant counts).
  - `docs/agent-handoff/platform-redteam-2026-12-13/proposal-d14-dashboard-data.md` (added §1.6 explicit sponsor tenant counts in `system-health`, plus Option 1 design answers for trend-bucket cells/weekly default, two-window joiner/leaver protection, UTC time zone labeling, and Phase B `EXPLAIN ANALYZE` cost measurement with exact Drizzle index audit).
- **Product code touched in addendum:** none.

6. **Sponsor failed reads become zero (prompt rule "a failed read never becomes zero"):** `buildSponsorDashboard` sets `active = 0` when the `learning_usage_sessions` read throws (`services/billing-svc/src/lib/sponsor-vouchers.ts:674-676`), so a failed read reports every assigned seat as dormant and `costPerActiveLearnerCents` as `null`. `buildSponsorImpactReport` swallows the same read (`:847-849`), so learning minutes and attendance read as `0`, and swallows the cohort read (`:904-906`), so the cohort breakdown reads as empty. Neither response carries a state that tells the client the figure failed. **Phase B:** these reads must surface `failed`/`partial` through the sponsor source and builder, with a builder test per state; until then the samples must not treat a zero active count or an empty cohort list from this endpoint as a true zero.

## 9. Phase B (2026-12-14)

### Step 1: shared view-model types (`ac14fccaa`)

Accepted by the lead. `@aivo/admin-contracts`: 216 of 216 tests and a clean typecheck. The app typechecks were not run here.

### Finding 7: the sponsor privacy rule, built (`b2d9a2a0c`, `aba839d6d`)

Section 1.4a of the proposal, second version (`caed7657e`, `d6f03030b`), built as one pure function, `decideSponsorDisclosure` in `services/billing-svc/src/lib/sponsor-disclosure.ts`. The dashboard, the report JSON and the CSV all go through it. The old fixpoint and pairwise checks are gone.

How the lead's four conditions are met:
1. **Reader test.** `tests/sponsor-disclosure-reader.test.ts` ports `leaks()` from `evidence/sponsor-disclosure-model.py` and calls the real shaping code as a black box. Coverage: all 1,295 two-cohort layouts, all 255 three-cohort layouts with regions of 0 or 5, the lead's two worked examples and findings 7a to 7g. Result: **0 leaks**. Runtime: 226 seconds inside the full suite.
2. **The reader sees the dashboard.** The dashboard's activity shaping is a pure helper, `shapeSponsorDashboardActivity`. Its whole output (active, dormant, cost per active learner, states, reasons) is part of the reader's grouping key for every world. Dormant now comes from the same seat set as active.
3. **A cohort whose count is withheld has no usage.** It is tested for both `small_cell` and `complementary_region`: four null figures in the JSON and `suppressed` in the CSV's minutes, average and attendance cells.
4. **One window, one read.** No new Option 1 sponsor field is built.

Also built:
- **Active means more than 0 seconds on both reads.** A real-Postgres test has 5 learners with seconds, 1 with only a 0-second row and 4 with no row. Both reads count 5 active, and the dashboard shows 5 dormant.
- **7b.** On real Postgres, 4 cohort members without seats do not count; only the 1 seat holder does.
- **Failed reads** (dashboard usage, report usage, report cohorts) give `unavailable` and no number. Each logs only `sponsorTenantId`, `read`, `errorName` and `errorCode`, and a test checks that the line holds no learner id.
- **Cohort query.** It now has `ORDER BY id`. There is no new query, so no plan was needed.

Tests updated:
- `sponsor-privacy-suppression.test.ts`: activity now needs more than 0 seconds; count and usage states are separate; failed reads. Case 7d now expects the cohort's count to be withheld, because the 3 learners outside it form a failing region.
- `j1-enterprise-sponsor-entitlements.test.ts`: the count stays visible while usage is withheld. A second case with 5 active and 5 dormant learners asserts the numbers.

| billing-svc suite, `AIVO_REQUIRE_REAL_DB=1` | Pass | Fail | Skip |
| --- | --- | --- | --- |
| Before (`4fbcef909` base) | 631 | 0 | 1 |
| After `b2d9a2a0c` | 652 | 0 | 0 |
| After `aba839d6d` | 654 | 0 | 0 |

Sponsor tests alone, before: 8 of 8. Typecheck passes. `node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs`: 168 of 168.

**Not done.** The sponsor page (`SponsorDashboard.tsx`) still draws `empty` and withheld usage as "Unavailable", and its retry test is not written: that file is not mine, and the lead says who does it. Reading twice and the window restriction are with the owner; nothing is built for them.

**For the lead.**
- billing-svc is not in `scripts/ci/db-certification-manifest.json`, so the new real-Postgres suite (`sponsor-disclosure.postgres.test.ts`, 2 cases) runs only under billing-svc's own runner with `AIVO_REQUIRE_REAL_DB=1`. Whether to certify it is your call; nothing needs pinning today.
- Finding 7 closes on your run of the reader test: in `services/billing-svc`, `node --test --import tsx tests/sponsor-disclosure-reader.test.ts` (about 4 minutes), or the whole suite with `pnpm --filter @aivo/billing-svc test`.

### Step 2: Option 1 items 1.1, 1.2, 1.3 and 1.6 (admin-svc)

There is one commit per route. Every new field is optional, each earlier window has the same length as the current one and ends where it starts, and all windows are UTC. Each earlier-window block carries `windowStart` (inclusive) and `windowEnd` (exclusive).

| Item | Commit | New fields |
| --- | --- | --- |
| 1.1 District overview | `5eb5c0146` | `learners.activeInPeriod`, `previousActiveInPeriod`, `newInPeriod`, `previousNewInPeriod`, `previousWindow`, `activityState`; `participationTrend.previousWindow` (`daysObserved`, `avgMastery`, `avgOnTrack`) and `previousWindowState` |
| 1.2 School overview | `829b201c7` | `activeLearnersInPeriod`, `previousActiveLearnersInPeriod`, `previousCompletionRate`, `previousSessionsInWindow`, `previousWindow`, `previousWindowState` |
| 1.3 Usage trends | `c0db1d4d5`, `a86efd574` (types only) | `previousTotals` (`newUsers`, `newLearners`), `previousTotalsState` |
| 1.3 System health, AI | `1e3284cb6` | `aiPrevious24h` (`requestCount`, `avgLatencyMs`, `estimatedCostUsd`), `aiPrevious24hState` |
| 1.3 AI costs | `8a6650397` | `previousCostUsd` on each 24-hour tenant row, `previousCostState` |
| 1.6 Tenant counts | `d9cab5b40` | `tenantCounts.nonprofit`, `foundation`, `sponsor` |
| Follow-up | `f89555c2c` | none: keeps the new reads out of the existing state fields |

How each route reads:
- **District.** One new bounded statement (R9) counts learners with a lesson session and new learners, current and earlier. Its windows roll by exact time: `[now − W days, now)` and the W days before. Learners released from the district are excluded, as in the other learner reads. The trend statement (R4) now reads twice the window and splits it in memory, and `trend` itself is unchanged.
- **School.** The existing sessions read is widened back one window and split in memory. Every existing figure uses only the current rows, and a test proves it. The read has no row cap.
- **Usage trends.** The existing two queries read twice the window and split it. `points` is unchanged. If the wider read fails, the route reads the current window alone, as it did before, and reports `previousTotalsState: "unavailable"`.
- **AI costs.** A tenant with no earlier usage gets `0`, because the read succeeded. A tenant that appears only in the earlier window is not added as a row.
- **Tenant counts.** `B2B_NONPROFIT` and `B2B_FOUNDATION` no longer fall into `unknown`. `sponsor` is their sum, and `tenantsTotal` is unchanged. platform-admin reads `unknown` (`apps/platform-admin/src/lib/platform-api/server.ts:306,335,352`), so its unknown count falls by the number of sponsor organisations. That change is what 1.6 asks for.

**A failed new read changes nothing that exists.** It nulls only its own figures and sets its own state field. It never writes a zero, and its log line carries only `errorName` and `errorCode`. Two places broke this rule and are fixed in `f89555c2c`:
- system health had added the earlier AI read to `sources`, `services`, `issues` and `degraded`;
- the district route had added R9 to `sources`, which the web section-state list reads.

The district's new figures now come from the snapshot-aware bundles, so a stale snapshot is served with state `stale`. Tests compare the whole response with and without the failure.

**No `contractVersion` was bumped.** The district contract and its response schema gained the optional fields; the other three routes' response schemas pass fields through.

**Tests.** Every new route test failed on the base before its change.

| admin-svc suite (real database) | Pass | Fail | Skip |
| --- | --- | --- | --- |
| Before (`9d40c2dcf`) | 517 | 0 | 2 |
| After `f89555c2c` | 528 | 0 | 2 |

The typecheck passes. `@aivo/admin-contracts` passes 216 of 216, with a clean typecheck.

**Query plans and timings** (answer D). These were measured on a local database seeded for 20 tenants and 90 days: 10,000 and 100,000 rows in `lesson_sessions` and in `ai_usage_log`, matching learners and users, and 365 mastery rows per tenant. Each query ran 20 times. No index was added.

| Query | 10k p50 / p95 ms | 100k p50 / p95 ms | Plan at 100k |
| --- | --- | --- | --- |
| District R4, both windows | 0.053 / 0.116 | 0.062 / 0.076 | Index scan, `idx_district_mastery_daily_unique` |
| District R9, learner activity | 1.611 / 1.924 | 14.038 / 15.037 | Parallel seq scan on `lesson_sessions`; bitmap scans on learners (`idx_learners_tenant_unreleased`) |
| School sessions, widened | 0.490 / 1.239 | 2.471 / 2.781 | Index scan, `lesson_sessions_learner_started_idx` |
| Usage trends, users | 0.937 / 0.998 | 6.306 / 6.687 | Seq scan on `users` |
| Usage trends, learners | 2.569 / 3.095 | 5.708 / 7.883 | Index-only scan, `idx_learners_tenant_school_created` |
| System health, earlier AI | 0.167 / 0.343 | 1.244 / 1.664 | Bitmap scan, `idx_ai_usage_created` |
| AI costs, earlier tenant | 1.177 / 1.443 | 5.103 / 6.442 | Bitmap scan on the AI log; seq scan on learners |

**For the lead: the index question.**
- R9's `lesson_sessions` scan is the one query answer D flagged that runs as a sequential scan. It stays under the 25 ms threshold at 100,000 rows: the whole plan took 17.8 ms, with 9.2 ms per worker.
- It grows with the table, though. A tenant whose `lesson_sessions` table is much larger than 100,000 rows would cross the threshold.
- The `learners.created_at` part uses an existing index, `idx_learners_tenant_unreleased`; there is no seq scan.
- I propose no index now. Before the district switch is turned on, R9 should be measured at production row counts. If it crosses 25 ms, a `(tenant_id, started_at)` index on `lesson_sessions` comes back as its own Gate B item.

## D14 Phase B — Step 2 Rebuild (Finding 11 + 7 Notes) and Step 3 View-Model Builders

### Step 2a: Seven lead notes on routes 1.2, 1.3, and 1.6 (`993971264`)
- **Parallel earlier-window reads (note a):** Moved earlier AI-usage read in `GET /admin/platform/system-health` and earlier AI-cost read in `GET /admin/platform/ai-costs` into the main parallel `Promise.all` batches in `services/admin-svc/src/routes/platform.ts`.
- **Equal elapsed windows (note b):** Aligned `usage-trends` previous window to equal elapsed duration of the current window rather than a mismatched day-count offset.
- **Explicit earlier-window bounds on AI costs (note d):** `GET /admin/platform/ai-costs` now emits `previousCostWindow: { windowStart, windowEnd }` alongside `previousCostUsd`.
- **School overview current-window fallback (note e):** `services/admin-svc/src/routes/school-overview.ts` tries the widened `[previousWindowStart, now)` query first and falls back to `[termSince, now)` on error, preserving current metrics while setting `previousWindowState: "unavailable"`.
- **Test cleanup & boundary coverage (note g):** `services/admin-svc/tests/usage-trends.test.ts` cleans up inserted tenant/user/learner fixtures and covers previous-window boundaries; `services/admin-svc/tests/d14-step2-notes.test.ts` covers AI-costs `previousCostWindow` and school-overview widened-read fallback (9/9 focused route tests + 2/2 new note tests PASS against local Postgres 16 `aivo_d14_test`).
- **Stale snapshot labels & report evidence (notes c & f):** Stale-snapshot comparison suppression is enforced in the rebuilt home builders (`comparison: { kind: "none", reason: "stale_current_value" }` whenever `figure.state === "stale"`, with `snapshotAt` carried directly from the snapshot's stored timestamp rather than `now`); local query plan/timing table above remains from the 10k/100k seeded benchmark.

### Step 2b: District overview Item 1.1 rebuilt under Finding 11 conditions (`b87a3ddbd`)
- **Default 8-statement budget preserved:** `GET /admin/districts/:id/overview` executes at most 8 core read statements by default and never queries `lesson_sessions` unless `?includeActivity=1` (or `true`) is explicitly requested.
- **Folded + isolated reads:** `newInPeriod`, `previousNewInPeriod`, and `previousWindow` are folded into the existing learner aggregate, and `participationTrend.previousWindow` / `previousWindowState` into the existing trend read (`services/admin-svc/src/lib/district-overview-read.ts`). Opt-in `readLearnerActivity()` casts bounds to `::timestamp`, runs outside the shared semaphore, circuit breaker, and reuse cache, and degrades only its own fields on failure (`activityState: "unavailable"`).
- **Contract & API client:** Updated `packages/admin-contracts/src/district-overview-contract.ts`, `services/admin-svc/src/routes/district-overview-schema.ts`, and regenerated `packages/api-client/openapi/admin-svc.json` + `packages/api-client/src/admin-svc.ts` (note: full multi-service `api:generate` requires built `services/iep-svc/dist/index.js`, so only `admin-svc` artifacts were regenerated).
- **Verification:** `@aivo/admin-contracts` 216/216 PASS; `district-overview` contract/scale tests 8/8 PASS; `services/admin-svc/tests/district-overview-item11.test.ts` 1/1 PASS (verifying ≤8 default statements, 0 default `lesson_sessions` queries, opt-in active counts, and isolated failure containment).

### Step 3: Rebuilt home view-model builders (`a4d49f9e6`)
- Removed the dead `deltaPct: undefined` assignment at `apps/web/src/lib/admin-dashboard/district-builders.ts:88` while leaving all flag-off view models (`district-builders.ts`, `school-builders.ts`, `sped-builders.ts`) untouched.
- Added pure D14 rebuilt home builders on `@aivo/admin-contracts` (`SharedKpiFields`, `DashboardValue`, `KpiComparison`, `TrendPanelData`, `RingPanelData`, `RankedRowsPanelData`, `StackedBarPanelData`):
  - `apps/web/src/lib/admin-dashboard/rebuilt-homes/shared.ts` (value/comparison mapping, UTC `asOf`, attention cap at 3 with overflow link, host label bundle with all 9 `change.omitted` sentences and privacy-safe `small_group` copy)
  - `apps/web/src/lib/admin-dashboard/rebuilt-homes/district-home.ts`
  - `apps/web/src/lib/admin-dashboard/rebuilt-homes/school-home.ts` (Condition 8: zero learner names anywhere in view model; queue links to `/admin/school/sped/reviews`)
  - `apps/web/src/lib/admin-dashboard/rebuilt-homes/sped-home.ts` (Condition 8: zero learner names anywhere in view model; queue links to `/admin/school/sped/reviews`)
  - `apps/web/src/lib/admin-dashboard/rebuilt-homes/sponsor-home.ts` (`resolveSponsorScope` reads verified `tenantId` + raw token role `NONPROFIT_ADMIN`/`FOUNDATION_ADMIN`, preserves `suppressed`/`unavailable` without zeroing, maps pair suppression to `small_group`/`protects_other_group`, and declares `basis: { kind: "latest_rows", limit: 200 }` when capped per Condition 9)
  - `apps/platform-admin/src/lib/dashboard/rebuilt-home.ts` (zero dependency on `AIVO_PLATFORM_CONTROL_PLANE_V2`-only code; explicit `sponsor` tenant count; real 24h and usage-trend comparisons)
- **Verification:** `apps/web/src/lib/admin-dashboard/` 149/149 PASS (including Condition 8 zero-learner-name proof and sponsor/district/school/SPED state tests); `apps/platform-admin/src/lib/dashboard/__tests__/rebuilt-home.test.ts` 2/2 PASS; `apps/platform-admin` `tsc --noEmit` 0 errors; `apps/web` `tsc --noEmit` 0 errors in `src/lib/admin-dashboard/`.

### Close-out B1.4 & B1.5 — Platform `buildDashboard` check and plan-reviews queue read
- **B1.4 (`buildDashboard` vs. Codex's rebuilt platform home `b66157d2`):** Today's `buildDashboard` gives `PlatformHome` role-scoped KPI display strings, attention items, panels, queue, and provenance, but does **not** expose the Option 1 prior-window comparisons (`delta`, `direction`, `omitted`) or daily series from routes 1.2/1.3/1.6 — `buildRebuiltPlatformHomeViewModel` (`apps/platform-admin/src/lib/dashboard/rebuilt-home.ts`) supplies those once `PlatformHome` switches over.
- **B1.5 (Plan reviews queue read + tile-count-equals-rows invariant):** Added `apps/web/src/lib/admin-dashboard/rebuilt-homes/plan-reviews-queue.ts` (`readPlanReviewsQueue` calling `readSchoolSources(session, schoolId, ["schoolIep"], ...)` for per-request server authorization, plus `buildPlanReviewsQueueViewModel` and shared `matchesPlanReviewFilter` predicate) and `apps/web/src/lib/admin-dashboard/rebuilt-homes/__tests__/plan-reviews-queue.test.ts`.
- **Verification:** `plan-reviews-queue.test.ts` + `rebuilt-homes.test.ts` **10/10 PASS** (proves every tile `all` / `overdue` / `due7` / `due30` count equals `rows.length` under the same filter with and without search, learner names appear on the authorized queue page while staying absent from School/SPED homes, and unavailable/denied states never fabricate `0`); `tsc --noEmit` 0 errors in `plan-reviews-queue.ts` and `plan-reviews-queue.test.ts`.

### Close-out B2 — Sponsor roles and admission (B2.1, all three conditions)
- **Web role & legacy-session compatibility (Condition 1):** Added `"sponsor_admin"` to `Role` (`apps/web/src/lib/contracts/types.ts`), mapped `NONPROFIT_ADMIN` and `FOUNDATION_ADMIN` → `"sponsor_admin"` (`apps/web/src/lib/auth/identity.ts:25-26`, `roleHome("sponsor_admin") = "/admin/sponsor"` in `apps/web/src/lib/auth/roles.ts`), and added `normalizeLegacySponsorSession()` in `apps/web/src/lib/auth/session.ts` so already-issued cookies (`role: "district_admin"` with a JWT claiming `NONPROFIT_ADMIN` or `FOUNDATION_ADMIN`) seamlessly resolve as `"sponsor_admin"` without forcing re-login.
- **Paired web guard + service check in one release (Condition 2):**
  - `apps/web/src/lib/admin/access.ts` + `apps/web/src/app/admin/sponsor/page.tsx`: admits `SPONSOR_CONSOLE_ROLES` (`sponsor_admin`, plus `district_admin` temporarily until D4.3 runs) and removes direct `platform_admin` entry (operators use audited impersonation).
  - `services/billing-svc/src/routes/sponsor-vouchers.ts`: removes direct `PLATFORM_ADMIN` cross-tenant bypass from `SPONSOR_MANAGEMENT_ROLES` and `ensureSponsorAdmin`, requiring `SPONSOR_MANAGEMENT_ROLES.has(role) && user.tenantId === tenantId` (`DISTRICT_ADMIN` kept until D4.3 runs).
- **Exact read-only production query (D4.3, Condition 3 — NOT RUN; `DISTRICT_ADMIN` NOT removed):**
  ```sql
  SELECT
    COUNT(DISTINCT t.id)::int AS district_tenants_with_sponsor_vouchers,
    COUNT(c.code)::int AS sponsor_voucher_rows_on_district_tenants
  FROM tenants t
  JOIN billing_coupons c
    ON c.campaign = t.id::text
   AND c.coupon_type = 'SPONSOR_VOUCHER'
  WHERE t.type = 'B2B_DISTRICT';
  ```
  *(In `services/billing-svc/src/lib/sponsor-vouchers.ts:271,277`, sponsor vouchers store `coupon_type = 'SPONSOR_VOUCHER'` and `campaign = tenant.id`.)* Once the owner sees `0` from D4.3, remove `"district_admin"` from `SPONSOR_CONSOLE_ROLES` / `page.tsx` and `"DISTRICT_ADMIN"` from `SPONSOR_MANAGEMENT_ROLES` in one paired commit.
- **Verification:**
  - `apps/web`: `b2-sponsor-admission.test.ts` + `ws-data-a.test.ts` + `dashboard-shell.test.tsx` + `s1-provisionable-roles.test.ts` + `route-guard.test.ts` **71/71 PASS**; `tsc --noEmit` 0 errors in `lib/auth/`, `lib/admin/`, `app/admin/sponsor/`.
  - `services/billing-svc`: `b2-sponsor-admission.test.ts` **3/3 PASS** (proves direct `PLATFORM_ADMIN` 403, cross-tenant sponsor 403, own-tenant `FOUNDATION_ADMIN`/`NONPROFIT_ADMIN`/`DISTRICT_ADMIN` admitted); `tsc --noEmit` 0 errors.

### Close-out E1 — Three `admin-svc` tests updated to the built rules + whole-suite Postgres run
- `services/admin-svc/tests/overview-honesty.test.ts`: updated `"widened session read isolates current and previous windows"` to assert that `previousWindow` duration equals elapsed `now - termSince` (matching Note b equal-duration windows) instead of a fixed `7 * 86_400_000` ms.
- `services/admin-svc/tests/ws2-ai-costs.test.ts`: updated `aiCostsStub` to key on the query (`hasLtBound` from Drizzle's `where` SQL tree + `select(fields)`) instead of `.then` call order, keeping both cases intact including 200 with `previousCostState: "unavailable"` when the earlier read fails.
- **Whole-suite verification (`services/admin-svc`, fresh migrated Postgres 16):** `pnpm --filter @aivo/admin-svc test` → **551 passed, 0 failed, 2 skipped (553 total)** (`exit 0`).

### Close-out E2 — `rebuilt-homes.test.ts` scope fix + full `apps/web` typecheck
- Fixed `DISTRICT_SCOPE` and `SCHOOL_SCOPE` in `apps/web/src/lib/admin-dashboard/rebuilt-homes/__tests__/rebuilt-homes.test.ts` to use `CustomerAdminScope`'s `kind` (`"organization"` / `"school"`) and `schoolId` instead of `schoolSelection`.
- `rebuilt-homes.test.ts`: **5/5 PASS**.
- Full `NODE_OPTIONS="--max-old-space-size=8192" pnpm --filter ./apps/web run typecheck`: `exit 2` with **0 errors** in `rebuilt-homes.test.ts` (only `src/server/core/rbac.ts:79` — tracked under **E6** — and `StageScene.tsx:326` from unbuilt stage package remain).

### Close-out E6 — Sponsor sessions, navigation, RBAC, operator impersonation, and `"district_admin"` audit
- **Fixes applied:**
  1. `apps/web/src/server/core/rbac.ts`: added `sponsor_admin: [P.BillingManage, P.AuditRead, P.AuditWrite]` to `ROLE_PERMS` and included `"sponsor_admin"` in `isAdmin()` (clears the `rbac.ts:79` web typecheck error).
  2. `apps/web/src/app/admin/sponsor/facilitators/page.tsx`: switched `requireRole(["district_admin"])` → `requireRole([...SPONSOR_CONSOLE_ROLES])` so `sponsor_admin` keeps facilitators access.
  3. `apps/web/src/components/shell/nav-config.tsx`: added `"sponsor_admin"` to `/admin/sponsor` and `/admin/sponsor/facilitators`, added `ADMIN_GROUP_DEFS.sponsor_admin` and `ADMIN_PHONE_TABS.sponsor_admin` (`/admin/sponsor`, `/admin/sponsor/facilitators`, `/admin/settings`), and scoped `/admin` overview nav to `["district_admin", "school_admin", "sped_lead"]`.
  4. `apps/web/src/app/admin/page.tsx`: redirects `session.role === "sponsor_admin"` to `"/admin/sponsor"` instead of falling through to `/signin`.
  5. `apps/web/src/app/api/auth/impersonate/route.ts` and `apps/web/src/app/api/auth/switch-workspace/route.ts`: mapped JWT role claims through `mapIdentityRoleStrict` first and added `"sponsor_admin"` (and support roles) to `ROLES`, so impersonating or switching to `NONPROFIT_ADMIN` / `FOUNDATION_ADMIN` writes `session.role = "sponsor_admin"` instead of `"parent"`.
  6. `apps/web/src/lib/auth/actions.ts`: added `"sponsor_admin"` to `ADMIN_SURFACE_ROLES` and `loginSurfaceForRole` (`"district"`), so sponsors keep signing in via `/signin/district`.
- **Audit of all 56 non-test production files matching `"district_admin"` in `apps/web/src`:**
  - **Sponsors had access and MUST keep it (updated in B2/E6):**
    - `app/admin/sponsor/page.tsx` (B2), `app/admin/sponsor/facilitators/page.tsx` (E6), `app/admin/page.tsx` (redirects to `/admin/sponsor`, E6), `components/shell/nav-config.tsx` (E6), `app/api/auth/impersonate/route.ts` (E6), `app/api/auth/switch-workspace/route.ts` (E6), `lib/auth/actions.ts` (E6), `lib/auth/identity.ts` (B2), `lib/auth/roles.ts` (B2), `lib/auth/session.ts` (B2), `lib/admin/access.ts` (B2), `lib/contracts/types.ts` (B2), `server/core/rbac.ts` (E6), `app/(auth)/signin/district/page.tsx` + `components/auth/DistrictSigninForm.tsx` (hidden `role=district_admin` routes to `/api/auth/district-login`, which returns the real sponsor role).
  - **Sponsors do NOT belong here (district-only consoles/APIs/helpers — kept `"district_admin"` only):**
    - District pages & launch/measurement/devices/exports/compliance/safety/continuity: `app/admin/compliance/{page,residency/page,transition/page}.tsx`, `app/admin/continuity/{page,[transitionId]/page}.tsx`, `app/admin/district/{devices,exports,measurement,measurement/[protocolId],overview}/page.tsx`, `app/admin/safety/page.tsx`, `app/admin/workspace/[section]/page.tsx`, `app/api/brain/[learnerId]/district-review/route.ts`, `app/api/district-launch/board-exports/route.ts`, `app/facilitator/page.tsx` (community facilitator surface), `app/profile-review/[learnerId]/ProfileReviewClient.tsx`, `components/admin/{AdminSettingsClient,DistrictDeviceConsole,SupportCaseDetail}.tsx`, `components/admin/v2/{SectionSnapshot,Workspace,sections,home/Home,home/Measures,home/model,learning/LearningPanel,learning/readMastery,people/PeoplePanel,people/read-directory}.ts(x)`, `components/admin/v3/shell/ConsoleFrame.tsx` (already detects `segment === "sponsor"` for sponsor nav and keeps the district switch link `district_admin`-only), `components/district-launch/{InsightsBridge,LaunchPage}.ts(x)`, `components/shell/AdminJumpPalette.tsx` (district learner/staff search only), `lib/admin-dashboard/{build-dashboard,registry,scope,sources/school-learner}.ts`, `lib/admin/org-admin-v2.ts` (district enterprise workspace), `lib/api/support-reason.ts`, `server/db/seed.ts`, `server/services/compliance/consent.ts`, `server/services/focus/release.ts`.
- **Verification:**
  - `e6-sponsor-sessions-and-impersonation.test.ts` + `b2-sponsor-admission.test.ts` + `ws-data-a.test.ts` + `dashboard-shell.test.tsx`: **48/48 PASS** (loads `/admin/sponsor` and `/admin/sponsor/facilitators` as a legacy sponsor cookie AND as an impersonated operator, verifies flat/grouped/phone sponsor nav, `ROLE_PERMS.sponsor_admin`, and `switch-workspace`).
  - Full `NODE_OPTIONS="--max-old-space-size=8192" pnpm --filter ./apps/web run typecheck`: `rbac.ts:79` error is **0** (only Antigravity's unrelated `StageScene.tsx:326` remains).
  - **Item 6 (`7d951afd2`):** `identityRoleClaim` in `apps/web/src/lib/services/auth.ts` now normalizes via `normalizeLegacySponsorSession(session)`, so `mintServiceToken` preserves `NONPROFIT_ADMIN`/`FOUNDATION_ADMIN` on both legacy `district_admin` cookies and new `sponsor_admin` sessions (`src/lib/services/__tests__/auth.test.ts` **5/5 PASS**).

### Close-out E3 — District item 1.1 opt-in activity isolation + seeded `EXPLAIN ANALYZE`
- **Dedicated pool, 1-permit gate, and own timeout:**
  - `services/admin-svc/src/index.ts`: created a dedicated 1-connection `activityDb` pool (`max: 1`, `statement_timeout: DISTRICT_OVERVIEW_ACTIVITY_TIMEOUT_MS || 1500ms`) separate from the 4-connection `overviewDb` pool and passed `{ overviewDb, activityDb }` to `registerDistrictOverviewRoutes`.
  - `services/admin-svc/src/lib/district-overview-read.ts`: gave `readLearnerActivity` its own non-blocking 1-permit gate (`activityInFlight`, failing fast with `state: "unavailable"` on concurrent calls rather than queuing behind or ahead of the 8 core reads) and its own `Promise.race` timeout (`activityTimeoutMs`, default `1500ms`), running on `activityDb` without touching the shared 4-permit semaphore or shared circuit breaker.
- **Slow-read isolation test (`services/admin-svc/tests/district-overview-item11.test.ts`):**
  - Seeds a real district + learner + `lesson_sessions` row, injects a 600ms slow `activityDb` with `activityTimeoutMs: 120`, fires 2 concurrent `?includeActivity=1` requests, and verifies: both return HTTP 200 in `< 450ms` (actual `425ms` total suite) with valid core figures (`learners.total === 1`, `sources.learners.state === "ok"`), `slowActivityCalls === 1` (1-permit fail-fast), `learners.activityState === "unavailable"`, and `slowReader.breaker.state() === "closed"` (`1/1 PASS`, `exit 0`).
- **Seeded `lesson_sessions` `EXPLAIN (ANALYZE, BUFFERS)` (50 learners × 20 sessions = 1,000 rows on migrated Postgres 16):**
  - `Execution Time: 1.132 ms`, `Planning Time: 0.381 ms`, `Buffers: shared hit=36`.
  - Plan: `Aggregate` → `Sort (quicksort, 71kB)` → `Hash Join (ls.learner_id = l.id)` joining `Bitmap Index Scan on idx_learners_tenant_unreleased` (50 rows, 10 buffers) with `Seq Scan on lesson_sessions` (1,000 rows matched, 14 filtered, 26 buffers) — confirming no `(tenant_id, started_at)` index exists on `lesson_sessions`, which is why the opt-in read stays off by default (`<= 8` core statements) and isolated on its own 1-connection pool + 1-permit gate + 1500ms timeout.

### Close-out E4 — Rebuilt-home builder defects & 5 dead links
- **SPED (`sped-home.ts`):** `Due in 8–30 days` now computes `reviewsDue30 - reviewsDue7` so `overdue + due7 + due8to30 + dueLater === totalObligations` under `basis: { kind: "complete" }`; removed all `0` and `upcomingReviews` preview-list fallbacks when `windows` is absent (emits `not_configured`); removed the 2 dead `/admin/school/sped/consent` links.

### Section 3 Follow-up — Rebuilt Homes Acceptance, Sponsor Shape, Cumulative Windows, & 260k E3 Measurement
1. **Platform home sponsor count double-add fixed (`apps/platform-admin/src/lib/dashboard/rebuilt-home.ts:275`):** `services/admin-svc/src/routes/platform.ts:687` already sets `tenantCounts.sponsor = nonprofit + foundation`. Updated `sponsorTotal = tc ? tc.sponsor : 0` (removing `+ tc.nonprofit + tc.foundation`) and updated `rebuilt-home.test.ts` to expect `5` (`tenantsTotal = 42`, `barSum = 42`).
2. **Agreed Sponsor shape for Codex (`apps/web/src/lib/admin-dashboard/rebuilt-homes/sponsor-home.ts:105,292-300`):**
   - **Always present when `dashboard !== null`:** `seats.{bought, assigned, active, dormant, activityState}` (plus optional `available`, `waitlisted`, `activitySuppressed`, `activitySuppressionReason`), `cohortsState`, `cohorts[]`.
   - **Optional (may be absent/null):** `economics?: { currency?, perSeatCents?, totalContractCents?, costPerActiveLearnerCents?: number | null, costPerActiveLearnerState?: SponsorDisclosureState } | null`, `term?: { status?, startsAt?, endsAt?, graceEndsAt?, daysRemaining: number | null } | null`, `vouchers?: { redeemed, issued, expired, revoked, truncatedToLatest?: number | null } | null`.
   - **What absent means:** when `dashboard.economics` is absent/null (current sponsor adapter does not supply it yet), `sponsor_cost_per_active` emits `{ state: "not_configured" }` ("not read") — never crashes and never fabricates `$0`.
3. **30-day review window is CUMULATIVE (`services/admin-svc/src/routes/school-overview.ts:435-451`):**
   - `reviewsDue7` (`[now, now+7d)`), `reviewsDue30` (`[now, now+30d)`), and `reviewsDue120` (`[now, now+120d)`) all use `gte(iepProfiles.reviewDate, now)` and `lt(iepProfiles.reviewDate, dueIn(N))`, so `reviewsDue7 <= reviewsDue30 <= reviewsDue120` on consistent service output.
   - `sped-home.ts:137-171` now rejects inconsistent windows (`reviewsDue30 < reviewsDue7 || reviewsDue120 < reviewsDue30`) as `{ state: "unavailable" }` instead of clamping negative bands to `0`. Tested with both a real cumulative distribution (`due7=3, due30=8, due120=14` → bands `3, 5, 6`) and an inconsistent window (`due7=9, due30=4` → all `unavailable`) in `rebuilt-homes.test.ts`.
4. **Remaining fallbacks removed:**
   - `sped-home.ts:59-62`: `activeIepsVal` returns `{ state: "not_configured" }` when `windows` is absent (no longer falls back to `activeIepGoals`).
   - `school-home.ts:262-267`: `totalObligations` returns `{ state: "not_configured" }` when `windows` is absent (no longer falls back to `upcomingReviews.length`).
5. **E3 measurement at 260,000 learners & 260,000 `lesson_sessions` (local Postgres 16, rolled back):**
   - **30-day window (`[now-60d, now)`):** `86,996` rows matched; `Parallel Seq Scan on lesson_sessions` + `Parallel Seq Scan on learners` → `Parallel Hash Join` → `Sort (quicksort 2.1MB/worker)` → `Gather Merge` → `Aggregate`; `Buffers: shared hit=11284 read=50`; **Execution Time: `125.066 ms`** (threshold `1,500 ms` unchanged).
   - **90-day window (`[now-180d, now)`):** `259,274` rows matched; same join plan with `Sort (external merge Disk ~8.6MB)`; `Buffers: shared hit=11334, temp read=1082 written=1085`; **Execution Time: `252.040 ms`**.
   - **Gate B index note:** `lesson_sessions` has no `(tenant_id, started_at)` index, so Postgres uses a Parallel Seq Scan. Single-tenant 260k rows fits easily inside `1,500 ms`, but multi-tenant growth may warrant a Gate B `CREATE INDEX CONCURRENTLY idx_lesson_sessions_tenant_started ON lesson_sessions (tenant_id, started_at)`. No index or migration added.
6. **Ready for acceptance (all 5 rebuilt home builders):**
   - **District home (`district-home.ts`):** ready for acceptance — covered by `rebuilt-homes.test.ts` (**8/8 PASS**).
   - **School home (`school-home.ts`):** ready for acceptance — covered by `rebuilt-homes.test.ts` (**8/8 PASS**) + `plan-reviews-queue.test.ts` (**5/5 PASS**).
   - **SPED home (`sped-home.ts`):** ready for acceptance — covered by `rebuilt-homes.test.ts` (**8/8 PASS**) + `plan-reviews-queue.test.ts` (**5/5 PASS**).
   - **Sponsor home (`sponsor-home.ts`):** ready for acceptance — covered by `rebuilt-homes.test.ts` (**8/8 PASS**).
   - **Platform home (`apps/platform-admin/src/lib/dashboard/rebuilt-home.ts`):** ready for acceptance — covered by `rebuilt-home.test.ts` (**2/2 PASS**).

- **Sponsor (`sponsor-home.ts`):** Aligned `SponsorDashboardPayload` to the real `billing-svc` `buildSponsorDashboard` + `SponsorImpactReport` responses (`seats.bought`, `seats.activitySuppressionReason`, `economics.costPerActiveLearnerCents`, `term.daysRemaining`, `SponsorCohortImpactRow`); mapped all 4 service suppression reasons (`small_cell_n_lt_5`, `complementary_region_lt_5`, `pair_lt_5`, `cohort_usage_withheld`) with distinct sentences in `SPONSOR_SUPPRESSION_REASON_COPY` (unknown reasons never default to `"small_group"`); fixed cohort `sharePct` to compute share of total assigned learners instead of active rate.
- **District (`district-home.ts`):** Removed the mastery sparkline from `Active learners`; distinguished not-read (`not_configured`) from failed (`unavailable`); prevented `New learners` from falling back to `delta30d` on non-30d windows; replaced the 3 dead `/admin/district/billing` and `/admin/district/compliance` links with `/admin/compliance` or omitted `href`.
- **School (`sources/school.ts` + `school-home.ts`):** Forwarded `activeLearnersInPeriod`, `previousActiveLearnersInPeriod`, `previousCompletionRate`, `previousSessionsInWindow`, `previousWindow`, and `previousWindowState` in `sources/school.ts`; stopped falling back `Active learners` to `sessionsInWindow` and `overdueReviewsVal` to `upcomingReviews`; labeled `term`/`year` accurately (`This term (...)` / `This school year (...)`) instead of `Last 90 days`; gated `completionSeries` sparkline on `comparison.kind === "real"`.
- **Platform (`apps/platform-admin/src/lib/dashboard/rebuilt-home.ts`):** Consumes the real flat `system-health` fields (`aiRequests24h`, `aiEstimatedCostUsd24h`, `aiAvgLatencyMs24h`); gated sparklines on `comparison.kind === "real"`; included `nonprofit` + `foundation` + `unknown` in `tenantMix` so `basis: { kind: "complete" }` segments sum to `tenantsTotal`.
- **Verification:** `rebuilt-homes.test.ts` **7/7 PASS**, `scripts/internal-navigation.test.ts` **1/1 PASS** (0 dead links), `apps/platform-admin` `rebuilt-home.test.ts` **2/2 PASS**.








