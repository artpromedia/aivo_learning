# Prompt for Devin: the data behind the admin dashboards (D14)

Hand this whole file to Devin.

---

You are Devin on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. The owner wants the platform admin, district admin and partner (sponsor) admin dashboards rebuilt. Codex designs them. You own the data they show. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `admin-dashboards/BRIEF.md` in the same folder (the target, the rules, who owns what)
3. `evidence/admin-dashboards.md` (AD-1 to AD-18; yours are AD-3, AD-8, AD-10, AD-12, AD-14, AD-15, AD-17)
4. `reference/admin-dashboards/README.md` (what the owner liked: figures with a direction, sparklines, a target)
5. The code you will change: `apps/web/src/lib/admin-dashboard/` (types, registry, builders, `sources/`), `apps/platform-admin/src/lib/dashboard/`, `apps/platform-admin/src/lib/platform-api/`, `services/billing-svc/src/routes/sponsor-vouchers.ts`, `apps/platform-admin/CONTROL_PLANE.md`

If the `admin-dashboards` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## Why the design depends on you

The cards the owner likes show a number, how it changed and a small trend. Today no dashboard figure in either app carries an earlier period: the card can draw a change, but no builder supplies one, and the one place that could sets it to `undefined` (`apps/web/src/lib/admin-dashboard/district-builders.ts:88`). The panel types stop at `trend`, `bars` and `donut`. The sponsor page fetches from the browser, outside the source and builder pattern every other admin home uses.

If the data is not real, the design is decoration. The rule is fixed: a change, a sparkline or a target appears only when a source returned what it needs. Otherwise the card says so.

## Phase A: inventory and proposal (no product code)

1. **Data inventory.** Write `admin-dashboards/data-inventory.md`. One row for every figure in the content table of BRIEF section 3, every KPI and panel in the two registries, and every sponsor figure. Columns: figure; console; source (service, route, `file:line`); unit; how fresh, and what "as of" means for it; the period definition and time zone the read uses today; whether an earlier period of equal length can be read from data already stored (already returned, one more query, or no); whether a daily or weekly series exists; whether a real total exists for a target card; whether a rise is good, bad or neutral; privacy limits. Mark every figure in BRIEF section 3 that has no source: Codex removes it from the samples.
2. **View-model proposal.** In the same file, propose the type changes, identical in both apps and defined once: a comparison on a KPI that is either a real earlier value with its period label or an explicit "none" with a reason; an optional series with its labels; the direction that counts as good; and the new panel kinds the design needs (ring with value and total, ranked rows, stacked bar, area as a variant of trend). Say where the single definition lives.
3. **Gate B proposal.** If any figure needs a new table, a migration, a new event or a changed service contract, write `proposal-d14-dashboard-data.md`: the smallest option first, what it costs, and what the dashboard shows without it. Nothing in it is built before the owner approves (SHARED-BRIEF rules 9 and 11).
4. **Control plane check.** For each dependency listed in `apps/platform-admin/CONTROL_PLANE.md`, state whether it is met today, with the evidence. The owner uses this to decide whether the newer platform home is switched on (BRIEF section 8, choice 4).
5. **"Partner" in the data.** List the roles and tenant types that could be meant by "partner admin" (the sponsor roles checked in `apps/web/src/app/admin/sponsor/page.tsx`, and any other you find), so the owner's answer to choice 1 is informed.

Commit, write the Phase A section of `report-devin-admin-dashboards.md` (sections as in SHARED-BRIEF), push, and stop. Tell the owner the SHA.

## Phase B: build (only after `lead-status.md` says the gate passed)

1. **Earlier periods and series.** Return them from the read endpoints where the inventory says the data exists. Compute a change on the server from two real windows of equal length. Return "none" with a reason when the earlier window is missing, partial or measured under a different definition, and when the current value is stale. Remove the `undefined` assignment at `district-builders.ts:88`.
2. **Types and builders** in both apps, from the approved proposal. Each state (ready, loading, empty, partial, stale, failed, no earlier period) has a builder test. A failed read never becomes zero.
3. **Sponsor read model.** Move the two browser fetches in `SponsorDashboard.tsx` behind a server-side source and builder in `apps/web/src/lib/admin-dashboard/`, with the same honest states as the other homes. Keep suppression end to end: a suppressed group has no value, no change and no series, and no total on the page lets a reader subtract their way to it. Prove that with a test that tries.
4. **Queue counts.** For the first three queues (plan reviews, safety reports, leads), the count on each tile equals the number of rows the table returns under the same filter. Add a test that compares them.
5. **Authorisation.** Every new or changed read enforces the tenant and role scope the route has today. Add tests: an administrator of one tenant cannot read another tenant's figures; a sponsor cannot read a learner-level row.
6. **Fixtures.** Deterministic, fictional dashboard fixtures for each console covering populated, empty, partial, failed and suppressed, so the visual and input tests have something stable to render. They are loaded by the fixture controller, never created by a test (SHARED-BRIEF rule 5).
7. **Load.** A home reads its sources in parallel, and one slow or failed source does not hold the page. State the number of upstream calls per home load before and after your change.

Every item needs a hermetic test that fails on the base and passes with your commits. Run the checks under "Verification" in `handoff-devin.md`, add the Phase B section to your report with exact pass and fail counts, push, and stop.

## Not yours in this work

Components, CSS and page composition (Codex); shell behaviour and input tests (Antigravity); flags, manifests, workflows and baselines (lead). You add a message key only for a label your builder owns, in all ten locale files, without reordering the file.

## You are done when

Every figure the three homes show can be traced from the card to a source in your inventory, every change and sparkline rests on a real earlier period, and the tests for suppression and tenant scope pass.
