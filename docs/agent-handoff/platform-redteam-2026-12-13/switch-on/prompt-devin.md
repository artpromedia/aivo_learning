# D23: Devin's part in turning the new design on

From the lead. Read `SHARED-BRIEF.md` first; every rule there holds. Push to `integration/platform-redteam-2026-12-13` only. Never skip, loosen or delete a test to make a check pass. Report in `report-devin-wave2.md` under a heading "D23".

## Why

The owner wants every new-design switch on and the old design removed (D21). `evidence/switch-blockers.md` shows what stands in the way. Your part is the release blocker, the defects on switched surfaces, and the data and rules the new screens are built on. Work in the order below. An item marked "when the lead opens it" waits for the lead's line naming that area; until then, build nothing for it.

## 1. Lesson supply for `ccss-math.4.MD.B.4` (release blocker, first)

This item is in `cutover/pr-604-devin.md`, "No lesson for `4.MD.B.4` passes the gates on staging". Staging runs 1300 and 1301 failed on it; run 1302 on `main` was expected to fail the same way. Until it is fixed, staging cannot certify `main`, and no switch can reach production.

- For each stage that refused a draft, find out whether the drafts are wrong or the check misreads them. The math check refused with `arithmetic-statement-false`; ask whether a measurement in fractions of a unit, or a mixed number, is read as a false claim, as in the `4.NF` case you fixed.
- Fix the cause. A reviewed lesson must reach the floor through the real generate and review path.
- Do not lower the floor, skip or loosen the math check or the red-team review, or approve a lesson by hand.
- Add a test that fails on today's code with a real refused draft, and passes after the fix.

## 2. S9 before the next production deploy

Migration `0513` backfills every support ticket. One ticket whose user is under an erasure fence makes the fence trigger refuse the write, and every pending migration rolls back. The production commit carries migrations up to `0511`, so the next production deploy of `main` applies `0513`. Fix the backfill so a fenced row is skipped or handled as the fence intends. Add a migration test with such a ticket that fails on today's file. Changing a migration that staging has already applied needs the lead's agreement first: say which approach you take (edit `0513`, or a new migration) and why.

## 3. Defects on the learner and IEP surfaces

These come before the learner switches are turned on. Each is described in `cutover/pr-604-devin.md`:

1. **R2:** confirmed supports for a learner with no plan on file (`services/tutor-svc/src/lib/teaching-contract.ts`, near line 458).
2. **R5:** the retry after an unreadable maths answer (`services/tutor-svc/src/routes/surfaceSubmit.ts`, near line 377).
3. **S1:** the count of independent completions beside an IEP goal (`services/learning-svc/src/routes/lesson-context-internal.ts`).

Check each against the code first; the lead did not trace R2 or read R5. Then the rest of `cutover/pr-604-devin.md`, in its order: the checkout items S3 to S6, the support items, and the D22 rules.

## 4. D14: the console homes' data

The owner opened D14 Phase B on 2026-12-13. What is left for you, per `lead-status.md` "D14":

1. **Step 2.** Answer the seven notes on routes 1.2, 1.3 and 1.6. Build item 1.1 (the district fields your revert took out) again to the conditions of finding 11. Build item 1.4: each new sponsor figure only after its rule is in the proposal file and the reader test covers it.
2. **Step 3, the view-model builders.** District, school, special education and sponsor homes, as the step 3 row describes:
   - comparison, series and direction on every figure that has them, and an explicit "none" with its reason on the rest;
   - the sponsor home's scope from the verified tenant and the role in the token;
   - no learner's name in the school and special education view models;
   - fixtures for every state.

   Codex's homes (step 6) wait on these, so land them one home at a time.
3. **The platform home's builder.** Its data must not depend on anything that exists only when `AIVO_PLATFORM_CONTROL_PLANE_V2` is on (D14 choice 4). If today's `buildDashboard` in `apps/platform-admin` already gives what the rebuilt home needs, say so and build nothing new.
4. **Your half of step 6:** the read for the plan reviews queue page, and a test that each tile's count equals the rows under the same filter.

Change no role map, route guard or service role check for sponsors until the owner answers the admission question (`admin-dashboards/data-inventory.md` sections 7.3 and 7.4). No index or migration is approved for D14.

## 5. D15 Phase B: data and rules, area by area (when the lead opens it)

The lead opens each area once the owner's answers for it are recorded in `DECISIONS.md` D15. The order is BRIEF section 6: access, family, educator and the learner record, IEP and assessments, public site, documents. For each area you build ahead of Codex:

- the read hooks and their failure states;
- the role map and role homes, but only after the owner answers choice 7;
- contracts, with a Gate B proposal for anything new;
- fixtures for the adult browser lanes.

Choices 18 to 27 are answered "Keep as is" (DECISIONS D15, 14 Dec; the lead's reading is in `lead-status.md`, "Legal and clinical questions"). The IEP area keeps today's behaviour on all ten and builds nothing that each question held back.

## 6. Proposals that need the owner (write, do not build)

- **DV2-7, for D7.** `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` stays off until the owner answers D7, which needs server changes first (DECISIONS D7). Make sure your DV2-7 proposal on the branch is complete and current, and tell the lead what is missing from it.
- **The badge revocation store** (Note 1 on #603). It needs a migration, so write it as a Gate B proposal with its cost and what happens without it.
- **How the phone app learns a server switch**, with Antigravity. The access screens on mobile read a build-time setting (`apps/mobile/src/accountEntry.ts:3`). The learner stage already comes from identity-svc at run time (`/api/users/me/flags`, `services/identity-svc/src/routes/feature-flags.ts`). If Antigravity proposes that the access switch come the same way, say whether it needs a change to that route's answer; a change is written as a Gate B proposal.

## Report

For each item, say:

- the commit;
- the test that fails before the fix and passes after, with the command you ran;
- what you did not run.

For the lesson supply, add the refused drafts you used and which stage refused them.
