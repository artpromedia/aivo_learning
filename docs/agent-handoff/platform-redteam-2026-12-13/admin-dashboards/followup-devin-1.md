# Follow-up for Devin: after D14 Phase A (2026-12-13)

Hand this whole file to Devin.

---

Devin, this follows your D14 Phase A report at `4b8f47559`. The inventory, the proposal and the control plane check are what was asked for, and the three privacy findings were checked against the code and hold. Phase B stays closed. Two pieces of work start now, and neither is Phase B. Same rules as before: integration branch only, no pull request, no workflow.

## Owner answers (2026-12-13)

1. **"Partner admin" is the sponsor console, and it gets a separate dashboard.** Sponsor administrators get their own console and home, not the district console with different words. `admin-dashboards/BRIEF.md` section 11 and `DECISIONS.md` D14 have the text.
2. **Learner screens show subject names only.** D12 stands as written. Your DV2-8 proposal puts no tutor's name in any learner projection outside homework help.

## Still with the owner: do not start

- Gate B, Option 1 of `proposal-d14-dashboard-data.md`.
- How the rebuilt platform home is switched on (choice 4). Your recommendation, its own server-only flag, has been passed on.
- Whether the school and special education home queues keep the learner's name (`school-builders.ts:340`, `sped-builders.ts:327`). Leave them as they are until the owner answers.
- The fixture mechanism for the browser lanes and the shared types in `packages/admin-contracts` are the lead's to approve.

## Work item 1: fix the sponsor privacy gaps now

These are live today and do not depend on the design, so they do not wait for Phase B. No migration, no new dependency. SHARED-BRIEF rule 10 allows a behaviour fix before Gate A, and nothing here is on the Gate B list in rule 11.

**Scope.** `services/billing-svc/src/lib/sponsor-vouchers.ts` (`buildSponsorDashboard`, `buildSponsorImpactReport`, `formatSponsorImpactCsv`), its route file and tests. Your lane is extended, for this item only, to the smallest change in `apps/web/src/components/admin/SponsorDashboard.tsx` that renders a withheld or unavailable figure in words. Today it prints `{dashboard.seats.active} active · {dashboard.seats.dormant} dormant` (`:224`), so a withheld value must never appear as 0 or as "null".

**Rules.**

1. **Active and dormant are a pair.** Dormant is assigned minus active, so withholding one alone gives the other away. If assigned is 1 to 4, or either active or dormant is 1 to 4, return neither exact number. Withhold cost per active learner whenever active is withheld, because the contract total divided by it gives active back.
2. **Impact report.** No combination of figures in the response lets a reader work out a withheld group. That includes the group nobody lists: learners in no cohort, which is the overall figure minus every cohort. Say whether a learner can belong to two cohorts (`sponsor_cohort_learners`) and handle whichever is true.
3. **The CSV export follows the same rules** as the JSON it is built from.
4. **Zero and everyone.** State your rule for a cell of 0 and for a cell that equals the whole group (nobody active, everybody active), and why. Keep the service's current rule unless you find it leaks.
5. **A failed read is not zero.** `buildSponsorDashboard` sets `active = 0` when the usage query throws (`:674-676`), which tells a sponsor that nobody is learning and every seat is dormant. `buildSponsorImpactReport` turns a failed cohort read into "no cohorts" (`:904-907`). Return an explicit unavailable state for those figures instead.
6. **Additive contract.** Add markers and allow null; do not remove or rename a field. A client that has not been updated must not be able to show a wrong number: say how you made sure.

**Proof.** Hermetic tests that fail on the base. For generated layouts (one small cohort; two small cohorts that together are under five; a small remainder outside every cohort; shared membership if it can happen; assigned under five; dormant under five), collect every number the JSON and the CSV expose, try the sums and differences a reader could try, and assert that none equals a withheld true value. One test per failed read asserts the unavailable state.

**Delivery.** Commits of type `fix(billing)`, separate from any D14 commit. Add a "Sponsor privacy fix" section to `report-devin-admin-dashboards.md` with the exact pass and fail counts, baseline and final, and what a sponsor with fewer than five assigned learners now sees. Tell the lead the SHA so it can decide whether the fix goes out with the next release.

## Work item 2: Phase A addendum for the separate sponsor console (no product code)

Add a section 7, "Sponsor console", to `admin-dashboards/data-inventory.md`.

1. **How a sponsor administrator gets in today.** Both sponsor roles are mapped to the district web role (`apps/web/src/lib/auth/identity.ts:25-26`), and you left this open in your section 6. Close it: where they land after sign-in, what the session role is by the time `apps/web/src/app/admin/sponsor/page.tsx:10-15` checks it, which of that check's branches can ever be true, and whether the administrator of an ordinary school district can open `/admin/sponsor`.
2. **A map of the district console for sponsor tenants.** One row for each destination in `apps/web/src/components/admin/v2/sections.ts`: for a `B2B_FOUNDATION` or `B2B_NONPROFIT` tenant, does it work, is it empty, or does it not apply; the read it uses; and your recommendation: moves to the sponsor console, stays shared, or is not for sponsors.
3. **Telling the two kinds of administrator apart.** Options, smallest first: for example routing on the tenant type with the role unchanged, or a separate web role. For each: files touched, the effect on route guards, on the active-role header the BFF sends (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts:90-91`) and on the services' role checks, what happens to sessions already issued, and the tests it needs. If an option needs a migration, it goes into `proposal-d14-dashboard-data.md` for Gate B.
4. **Who is admitted: a proposal, not a change.** State today's rule in the web app and in the service (`SPONSOR_MANAGEMENT_ROLES` in `services/billing-svc/src/routes/sponsor-vouchers.ts:30-35` includes `DISTRICT_ADMIN` and `PLATFORM_ADMIN`), and how the tenant in the path is checked against the caller's tenant. The district console already sends operators through audited impersonation instead of direct access (`apps/web/src/app/admin/district/layout.tsx:30-36`). Say whether the sponsor console should follow the same rule and admit only sponsor roles on their own sponsor tenant, and what would break if it did. Change no access in code.
5. **The sponsor read model.** Update your section 3 so the sponsor home has its own scope and builder beside district, school and special education. List the figures the other sponsor pages need (seats and vouchers, cohorts and sites, facilitators, impact, term and renewal, settings), each with its source or "no source".
6. **Platform tenant counts.** Sponsor tenant types fall into `unknown` (`services/admin-svc/src/routes/platform.ts:627-634`). Add an explicit sponsor count to Option 1 as an additive field.

Also answer these about Option 1, in the proposal file:

- **Trend buckets are cells.** A day with one to four contributing learners is that small group's minutes. Say how many learners must contribute before a bucket is shown, and whether weekly buckets are the honest default for a small sponsor.
- **Two windows.** A figure withheld in either window has no change. Say how you stop a reader isolating the learners who joined or left between two windows.
- **Time zone.** The reads are UTC. Say what the period label and the "as of" line will state so an administrator in another time zone is not misled, or propose the tenant's time zone if one is stored.
- **Cost.** The "+5 to 15 ms" is an estimate. Say how you will measure it in Phase B, on what row counts, and cite the indexes each new query relies on.

## When you are done

Commit the fix and the addendum separately, update your report, push, and stop. Tell the owner the two SHAs. Do not start Phase B until `lead-status.md` records the gate.
