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

**Lead, 2026-12-15, on `c7b35ed0`: reviewed, it holds** (`lead-status.md`, "Lesson supply: the lead's review"). Two follow-ups, each with a failing test first, neither by loosening the check:

1. A fraction divided by a fraction is read left to right: `1 1/2 ÷ 1/2 = 3/4` passes and the true `= 3` is refused. This was so before your change, for every fraction.
2. A statement that follows a bare number and a space is not read from its start: `Step 2 1 1/4 - 2 = 0.5` is not checked as written.

Also for the record: your test draft is a reconstruction, not a refused draft from staging. Say so in the report. The proof that the reserve reaches the floor is a staging run, which the lead starts only when the owner says so (#607 is closed and no run starts until all fixes are in).

## 2. S9 before the next production deploy

Migration `0513` backfills every support ticket. One ticket whose user is under an erasure fence makes the fence trigger refuse the write, and every pending migration rolls back. The production commit carries migrations up to `0511`, so the next production deploy of `main` applies `0513`. Fix the backfill so a fenced row is skipped or handled as the fence intends. Add a migration test with such a ticket that fails on today's file. Changing a migration that staging has already applied needs the lead's agreement first: say which approach you take (edit `0513`, or a new migration) and why.

**Lead, 2026-12-15, on your proposal: agreed, edit `0513` in place. Do not commit yet: a migration change is the owner's Gate B line (B6.1), and the lead has put it to the owner with a recommendation to approve.** The lead ran today's file and your guard through the real migrator on a database with a fenced user's tickets (`lead-status.md`, "S9: the lead's review"). When the owner approves, commit with these four things:

1. The guard as you wrote it, with the inner select of `numbered` aliased `t` and the `to_regclass` check.
2. A real-Postgres migration test that fails on today's file, with these tickets: a fenced user's ticket in the fence's tenant; the same user's ticket with no tenant; the same user id in a tenant with no fence (numbered); a ticket with no user (numbered); another user's ticket (numbered); and a ticket inserted after the migration (takes the default).
3. A header comment in `0513`: edited after staging applied it, why, and that staging's migration gate prints a "hash differs" note for it from then on.
4. No change to the down file or to the journal entry.

**Lead, 2026-12-15, later: the owner approved line B6.1 ("all approved"). Commit the edit and its test now, to the four conditions above.** Push to the integration branch. No checks run on a push: #607 is closed until the owner says all fixes are in, so put your failing-before and passing-after commands in the report.

## 3. Defects on the learner and IEP surfaces

These come before the learner switches are turned on. Each is described in `cutover/pr-604-devin.md`:

1. **R2:** confirmed supports for a learner with no plan on file (`services/tutor-svc/src/lib/teaching-contract.ts`, near line 458). **Lead, 2026-12-15:** the clinical lead answered D22 item 8: a support an adult has confirmed is required with no approved profile, and the session is refused, with a clear explanation for the adult, if it cannot be given. So this is a defect and the hold on the teaching contract ends for this fix. If the fix changes the shape of a contract another service or a client reads, write that as a Gate B line first.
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

**Lead, 2026-12-15: opened by the owner's answers.** The owner answered the gates on 15 Dec: "all approved" and "follow all your recommendations" (`DECISIONS.md`, D14, D15, D20, D21, D22, D23; every id in `switch-on/owner-gates.md`, "Answered by the owner, 2026-12-15").

- **Section 4, D14:** sponsor roles and admission are approved as you proposed, with three conditions: sessions already issued keep working and a test shows it; the web guard and the service check change in one release; the district role is removed only after the owner has approved and seen a read-only query showing that no district tenant holds sponsor vouchers. Do not remove the district role before the lead says that query has run. Reading twice: your first option. The names leave a home when its organisation is switched, as built.
- **Section 5, D15 Phase B: areas 1, 3, 4 and 5 are open.** Areas 2 (access), 6 (public site) and 7 (documents) wait for choice 13, the name. The two data changes are approved as written in `proposal-d15-iep-section-version.md` and `proposal-d15-learner-picture.md`; anything beyond those files is a new Gate B line. Choices 7 and 7b change who can open a page: build them only with a test that sessions issued today still work, and stop and tell the lead if one cannot.
- **D20:** omit guardian phone values and test that they stay absent.
- **R2 (B6.4) is approved.** ai-svc deploys before or with tutor-svc; say so in the report's deploy notes.
- **Staging run 1302 (on `main`, without your fix) failed on `lesson.servable` for `ccss-math.4.MD.B.4` again, and its last refusal was the red-team review, not the math check:** "can claim 0 reviewed lesson(s), below the floor of 2 ... last refusal: lesson_gate_failed redteam-review [requestId=fxc-prep-dcae030446bc]". Your fix covers the math check and the prompt. Find what the red-team review refuses in a 4.MD.B.4 draft and whether your prompt rules remove the cause; do not loosen that review. If you need the staging log for that request id, ask the lead.
- **Review of #607, 15 Dec 22:21 UTC: eight findings on your commits, checked by the lead. Fix each with a failing test first. They come before new Phase B work.**
  1. **R2, over-refusal.** With no approved plan `ctx.access.responseModes` is empty (`instructional-context.ts:341`), so a confirmed AAC or switch support is always `required_mode_unsupported`, even when the surface offers a compatible mode. Take the learner's modes from an authoritative source on this path, and add an accepting case for a compatible surface.
  2. **R2, lost contract.** A confirmed `visual_timer` or `first_then` has no catalogue entry, becomes `unmappedRequired`, fails both validators, and the turn runs without a contract. Either map them or carry a confirmed unmapped support without discarding the contract. If that needs another contract rule, stop and bring the lead the line: it is a new Gate B item.
  3. **R2, golden cases.** Add accepting cases for `iep` and for `parent` on `none_on_file`, and a mixed mapped and unmapped list.
  4. **Math check, new with your fix:** `1 1/2÷3 = 9` (no spaces round the operator) passes unchecked; `−1 1/2 = -3/2` (Unicode minus first) is refused although true.
  5. **Math check, there before:** `2 x -1 1/2 = -4`, `2 x -3 = -4`, `−1 1/2 = 3/2` and `3÷1 1/2 = 9` pass unchecked. Same rule as the two follow-ups in section 1: never by loosening.
  6. **The prompt pin.** The lesson-shell prompt text changed and `lesson-script-versions.ts:65` still says `lesson-shell/2.6.0`, the value scorecards are sealed against. Say with evidence whether the pin must move and what certification evidence moves with it.
  7. **S1.** Studio rung-1 evidence can be stored as `mastered_independent` after a hinted step (hints counted only inside `countsTowardMastery`). Check it; if true, fix the writer and say what existing rows need.
  8. Reply to nothing on GitHub; the lead answers the threads when your fixes are on the branch.
- **Section 6 is unchanged:** B6.2 (the badge revocation store) and DV2-7 are still yours to write. The fixture route proposal (B6.5) is the lead's.

**Lead, 2026-12-15, about 23:00 UTC: your order from here** (you asked which single item is next after S3 to S6):

1. **S9 now.** The owner approved line B6.1. Commit the `0513` edit and its migration test to the four conditions in section 2.
2. **Then the release path, before any builder:** the two R2 defects and the math-check forms in the review list above, and what the red-team review refuses in a 4.MD.B.4 draft (staging run 1302). R2 cannot merge as built, and the lesson reserve is what fails staging.
3. **Then the D14 step 2 and step 3 builders:** Codex's customer homes and the plan reviews queue wait on them.
4. **Then the PR 604 support items** (S7, S8, F4, L3, L4, the hand-off 409).

S3 to S6 (`84faa83b`) are received and not yet reviewed by the lead. One thing seen: `unappliedDiscount` is in the checkout response and nothing in `apps/` reads it yet, so the family is not told which code did not apply until Codex shows it.

**Lead, 2026-12-15, about 23:45 UTC, on your four points about run 1302:**

1. **The reason is `objective_teaching_quality`.** The lead cannot read staging's logs either; it is in the run's artifact (`staging-journey-report`, `journey-fixture-diagnostics.json`, `prepareTraces`): attempt 3, `fxc-prep-dcae030446bc`, `failedGates: ["redteam-review"]`, `verdictOutcome: "rejected"`, `verdictSource: "fresh_review"`, `reviewFailureReasons: ["objective_teaching_quality"]`, verdict `rtv_f15c89f9754c6bee13cdf1f6`, digest prefix `2f9f199a815a`. The artifact does not name the stage and holds no draft text. Attempts 1 and 2 ended `lesson_generation_unavailable`, reason `ai_unreachable`, after 48 and 41 seconds.
2. **Your reading of the mismatch is confirmed by the lead** (objective text against the topic map entry). **Write the proposal now, as `switch-on/proposal-4-md-b-4-objective-coverage.md`; build nothing in it yet.** It needs: the smallest change to the 4.MD.B.4 entry that covers both actions (make the plot with halves, quarters and eighths; add and subtract from it); whether that can be done with the scored templates the K to 5 band already has, and if not, exactly which template changes and who renders it (web, mobile); the prompt pin to `lesson-shell/2.7.0`, moved once with it, and every file and scorecard bound to the pin; a failing test first; and what one staging run would have to show. Say which other objectives' entries have the same gap if you can see it cheaply; do not fix them here.
3. **No staging run now.** One run is started when the fix is approved, on `main` and the owner says so.
4. **Also look at `ai_unreachable`:** what in learning-svc returns it, and whether a rollout of ai-svc just before the converge explains two attempts in a row. Report only; no change.

**Order, restated:** S9 first; then this proposal and the R2 defects; then the math-check forms; then the D14 builders.

## 6. Proposals that need the owner (write, do not build)

- **DV2-7, for D7.** `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` stays off until the owner answers D7, which needs server changes first (DECISIONS D7). Make sure your DV2-7 proposal on the branch is complete and current, and tell the lead what is missing from it.
- **The badge revocation store** (Note 1 on #603). It needs a migration, so write it as a Gate B proposal with its cost and what happens without it.
- **Lead, 2026-12-15, after counsel's answer on D20** (`DECISIONS.md` D20): the export and erase handlers for `roster_guardian_contacts` and `integration_family_notices`, and the purge's rule (revoke and stop at once; purge within 30 days; no provider student id left after a learner is erased). Write the proposal first where a schema change is needed. `INTEGRATION_DISCONNECT_PURGE_ENABLED` stays unset.
- **Lead, 2026-12-15, after the clinical lead's answer on D4:** DV2-5's per-locale gate and fallback path may be built with no number in it. No number and no fallback wording reaches a learner before the clinical lead has reviewed it.
- **How the phone app learns a server switch**, with Antigravity. The access screens on mobile read a build-time setting (`apps/mobile/src/accountEntry.ts:3`). The learner stage already comes from identity-svc at run time (`/api/users/me/flags`, `services/identity-svc/src/routes/feature-flags.ts`). If Antigravity proposes that the access switch come the same way, say whether it needs a change to that route's answer; a change is written as a Gate B proposal.

## Report

For each item, say:

- the commit;
- the test that fails before the fix and passes after, with the command you ran;
- what you did not run.

For the lesson supply, add the refused drafts you used and which stage refused them.

**Lead, 2026-12-16: the close-out list for this lane is `closeout/prompt-devin.md`.** It was written against the branch at `bd2f8999`, item by item against the code. Where it and this file disagree, the close-out list governs; the detail of each item here still stands.
