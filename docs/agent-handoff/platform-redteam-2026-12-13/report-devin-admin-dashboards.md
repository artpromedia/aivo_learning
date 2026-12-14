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
