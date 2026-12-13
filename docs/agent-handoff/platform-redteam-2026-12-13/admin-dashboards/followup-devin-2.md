# Follow-up 2 for Devin: Gate B answered (2026-12-13)

Hand this whole file to Devin.

**Lead note, added 2026-12-13 when Gate B was recorded.** `lead-status.md` now records the approval and opens Phase B, so the wait under "When to start" is over. Read "D14", "Phase B is open" there first. It differs from this file in three places, and it holds where they differ: the sponsor fix at `810524821` is not accepted as closing the leak, so the privacy rule is rebuilt before any new sponsor field (finding 7); the learner names leave the rebuilt homes behind the flag, not today's builders in place (item 5 below); and no index is approved.

---

Devin, this follows your privacy fix at `810524821` and your addendum at `76229972`. Both are what was asked for. The owner has now answered the three decisions you were waiting on. Same rules as before: integration branch only, no pull request, no workflow.

## Owner answers (2026-12-13)

1. **Gate B: Option 1 is approved.** All of it, including the sponsor tenant count you added as 1.6 and the answers you gave on trend buckets, two windows, time zone and cost. Options 2 and 3 are not approved: no snapshot tables, no migration.
2. **The rebuilt platform home gets its own switch**, as you recommended. `AIVO_PLATFORM_CONTROL_PLANE_V2` stays unset. The lead adds the new server-only flag; you do not.
3. **Learner names leave the school and special education home queues.** The names appear on the plan reviews queue page, one click from the home.

`DECISIONS.md` D14 and `admin-dashboards/BRIEF.md` section 12 have the record.

## When to start

SHARED-BRIEF rule 11 still applies: build when `lead-status.md` records the Gate B approval and opens Phase B for your lane. The lead has been told. If it is not recorded when you read this, tell the owner and wait.

## Phase B, in this order

1. **Shared types first.** The types from your inventory section 3 in `packages/admin-contracts/src/dashboard.ts`, agreed with the lead because both apps import the package. Codex's parts compile against them, so they land before anything else.
2. **Option 1, route by route** (1.1 to 1.6 of your proposal). One commit per route with a hermetic test that fails on the base. The answers you gave are now requirements, not options: weekly buckets where a day would be a small group, no change shown when either window is withheld, and the period label and "as of" line stating UTC. Measure each new query the way you proposed and put the plans and timings in your report.
3. **Builders in both apps.** Comparison, series and direction on every KPI that has them; an explicit "none" with its reason on the rest. Remove the `undefined` assignment at `apps/web/src/lib/admin-dashboard/district-builders.ts:88`. One builder test per state.
4. **Sponsor read model.** Its own scope and builder, as in your sections 3 and 7.5. The page stops fetching from the browser. The builder passes on the states your fix added (`suppressed`, `unavailable`) and never turns them into a number.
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
