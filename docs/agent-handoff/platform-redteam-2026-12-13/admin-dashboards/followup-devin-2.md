# Follow-up 2 for Devin: Gate B answered (2026-12-13)

Hand this whole file to Devin. Corrected the same day after the lead's review of the sponsor privacy fix: an earlier version of this file called that fix "what was asked for". It is not accepted as closing the item.

**Lead note, added 2026-12-13 when Gate B was recorded.** `lead-status.md` now records the approval and opens Phase B, so the wait under "When to start" is over. Read "D14", "Phase B is open" there first. It differs from this file in two places, and it holds where they differ: the learner names leave the rebuilt homes behind the flag, and today's builders keep the view model they give with the flag off (item 5 below edits them in place); and no index is approved under Option 1. It also fixes the order inside Option 1: the rebuilt privacy rule (item 4) is accepted by the lead before any new sponsor field of 1.4 is added.

---

Devin, this follows your privacy fix at `810524821` and your addendum at `76229972`. The addendum is what was asked for. The fix is not accepted as closing the sponsor privacy item: the lead ran the committed code against layouts and found seven ways a small group's usage can still be worked out (`evidence/wave2-followup-2026-12-13.md`, finding 7). It stays on the branch and the rule is rebuilt in item 4 below. The owner has now answered the three decisions you were waiting on. Same rules as before: integration branch only, no pull request, no workflow.

## Owner answers (2026-12-13)

1. **Gate B: Option 1 is approved.** All of it, including the sponsor tenant count you added as 1.6 and the answers you gave on trend buckets, two windows, time zone and cost. Options 2 and 3 are not approved: no snapshot tables, no migration.
2. **The rebuilt platform home gets its own switch**, as you recommended. `AIVO_PLATFORM_CONTROL_PLANE_V2` stays unset. The lead adds the new server-only flag; you do not.
3. **Learner names leave the school and special education home queues.** The names appear on the plan reviews queue page, one click from the home.

`DECISIONS.md` D14 and `admin-dashboards/BRIEF.md` section 12 have the record.

## When to start

SHARED-BRIEF rule 11 still applies: build when `lead-status.md` records the Gate B approval and opens Phase B for your lane. The lead has been told. If it is not recorded when you read this, tell the owner and wait.

## What comes first

The order table in `lead-status.md` decides, not this note. Today it puts anything returning from the release pull request first, then your two findings that block the Wave pull request (findings 6 and 7 in `evidence/wave2-followup-2026-12-13.md`). Finding 6 is the D11-R7 database test. Finding 7 is item 4 below.

## Phase B, in this order

1. **Shared types first.** The types from your inventory section 3 in `packages/admin-contracts/src/dashboard.ts`, agreed with the lead because both apps import the package. Codex's parts compile against them, so they land before anything else.
2. **Option 1, route by route** (1.1 to 1.6 of your proposal). One commit per route with a hermetic test that fails on the base. The answers you gave are now requirements, not options: weekly buckets where a day would be a small group, no change shown when either window is withheld, and the period label and "as of" line stating UTC. Measure each new query the way you proposed and put the plans and timings in your report.
3. **Builders in both apps.** Comparison, series and direction on every KPI that has them; an explicit "none" with its reason on the rest. Remove the `undefined` assignment at `apps/web/src/lib/admin-dashboard/district-builders.ts:88`. One builder test per state.
4. **Sponsor read model, with the privacy rule rebuilt.** Its own scope and builder, as in your sections 3 and 7.5. The page stops fetching from the browser. The builder passes on `suppressed` and `unavailable` and never turns them into a number. The suppression rule is rebuilt to the lead's conditions in finding 7, which are the acceptance test. Where this note and that file differ, that file wins. In short:
   - One pure function that both the dashboard and the report call.
   - Cells are regions, not rows: the rows to be published cut the seat-holding learners into regions, and a set of rows is published only if every region holding any counted learner holds at least five. Rows are withheld in an order fixed by cohort id. The total is never the row withheld.
   - The size of a cell is the number of learners whose usage is in it, not the number of membership rows.
   - A rate or an average follows the same pair rule as active and dormant.
   - A failed read withholds what could not be checked, and the three `catch` blocks log the error without learner identifiers.
   - Tests that try to break it: every layout of up to three cohorts, nested and overlapping, plus a case that asserts the published numbers when nothing is withheld, and a route test for each failed read.
   - Reading twice (a sponsor enrols one learner and reads again) cannot be stopped by a rule on one request. Propose an answer in `proposal-d14-dashboard-data.md`; it goes to the owner and is not built before that.
   - Write the response shape the rebuilt rule returns into the proposal file before you build it. A change to a response or to the CSV is a contract change, and your first fix made one without a proposal. Do not edit `apps/web/src/components/admin/SponsorDashboard.tsx` again: the lane extension in follow-up 1 was for that one item, and the lead says who changes the current page.
5. **Names off the home queues.**
   - `school-builders.ts:337-340` and `sped-builders.ts:325-327`: no learner name in the row's text, and none in the action label (`admin.dashboard.queue.action.open` takes `name` today, so the name is also read out by a screen reader).
   - The home's read does not carry a name it does not show. Say whether the overview payload serves only the home; if it does, stop returning the name there.
   - Each home row links to the plan reviews queue page. That page shows names to the roles already authorised for the learner's record, and every read stays re-authorised on the server as it is now.
   - Ship this with the queue page, not before it. Codex builds the page; you supply its read and the test that the count on each tile equals the rows under the same filter. Staff must never lose sight of whose review is due.
   - Proof: build both homes from a fixture with named learners and assert that no fixture name appears anywhere in the view model.
6. **The rest of Phase B** from your original prompt: queue counts, authorisation tests, fixtures through the mechanism the lead approves, and load.

Your builders and reads for the platform home must not depend on anything that exists only when the control plane flag is on.

## Not yet: with the owner

Your sections 7.3 (one web role for both sponsor roles) and 7.4 (who is admitted to the sponsor console) change who can open what. The owner has them now. Until they are answered:

- Change no role map, route guard or service role check.
- Build the sponsor read model so it does not depend on the answer: take the scope from the verified tenant and the role in the token, not from the web role.
- For 7.4, write the read-only query that answers your own question (does any district tenant hold sponsor vouchers) and give it to the lead to run. Do not run anything against production or staging yourself.

## When you are done

Add a Phase B section to `report-devin-admin-dashboards.md` with exact pass and fail counts, baseline and final, for each item. Push and stop. Tell the owner the SHA of your last commit.
