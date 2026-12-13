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
6. **Sponsor failed reads become zero (prompt rule "a failed read never becomes zero"):** `buildSponsorDashboard` sets `active = 0` when the `learning_usage_sessions` read throws (`services/billing-svc/src/lib/sponsor-vouchers.ts:674-676`), so a failed read reports every assigned seat as dormant and `costPerActiveLearnerCents` as `null`. `buildSponsorImpactReport` swallows the same read (`:847-849`), so learning minutes and attendance read as `0`, and swallows the cohort read (`:904-906`), so the cohort breakdown reads as empty. Neither response carries a state that tells the client the figure failed. **Phase B:** these reads must surface `failed`/`partial` through the sponsor source and builder, with a builder test per state; until then the samples must not treat a zero active count or an empty cohort list from this endpoint as a true zero.
