# D23 lead prompt: open the owner gates, then turn the new design on

You are the integration lead (Claude Code) on artpromedia/aivo_learning. You are the only agent that opens pull requests, runs Actions, touches staging or deploys. A production deploy, setting, secret or flag change needs the owner's approval of that exact line.

## Why this prompt exists

The owner wants every new-design switch on and the old design removed (D21). On `main` today that cannot happen, for three reasons (`evidence/switch-blockers.md`):

1. **Six of the twelve switches choose screens that are not built or not wired.** These are the five D15 switches (`AIVO_FEATURE_ONE_PRODUCT_*`) and `AIVO_PLATFORM_HOME_V3`. Turning them on changes nothing. Their screens wait for owner gates that were never answered: D15 Phase B "stays closed until the answers are recorded in DECISIONS D15" (your log, 14 Dec).
2. **The switches that are wired are held or unchecked.** The control plane is held by D14 choice 4, the learner experience by D7, and the learner stage by the default Mobile E2E flows, which assume the old frame. No suite, render or staging run has used any of them while on.
3. **The release path is blocked.** Staging cannot certify `main` (lesson supply for `ccss-math.4.MD.B.4`), and production has four owner-side gaps from run 126.

Part 1 opens the gates. It is the owner's step, and you prepare and record it. Parts 2 to 4 are the work the gates unlock. The agents' prompts are in this folder.

## Read first

All under `docs/agent-handoff/platform-redteam-2026-12-13/`:

1. `evidence/switch-blockers.md`: every switch, its reader, what turning it on does today, and what blocks it. It agrees with your own table (`lead-status.md`, "The owner asked for the new design to be turned on", at `f51ff16e7`) and adds the gates and the release path.
2. `lead-status.md`: "D14", "Open with the owner"; "D15" and "Legal and clinical questions"; "D17"; the D21 and #604 sections; "Owner decisions".
3. `DECISIONS.md`: D7, D14, D15, D17, D20, D21, D22, D23.
4. The two gate pages with the owner: `one-product/gate/index.html` (D15) and `aivo-focus/gate/index.html` (D17). Also `staff-journeys/gate-page.md`.
5. `cutover/prompt-claude-code.md` (D21) and `cutover/pr-604-*.md` (the defects already assigned).

If `switch-on/` or `evidence/switch-blockers.md` is missing on your branch, merge `claude/laughing-ritchie-8qm4se` into the integration branch. It is docs only.

## Rules

- **The owner answers; you recommend.** Each question carries the recommendation already written in its brief, with the file and section it comes from. Do not invent a recommendation where none is written; say "no recommendation on file".
- **Counsel and the clinical lead answer their items.** You prepare the packet and the owner sends it. Nothing is built that assumes their answer.
- **Do not ask again what is answered.** D15 choices 14 to 16, the photos in 17, and 18 to 27 ("Keep as is", 14 Dec) are answered. Reconcile the D15 index row and the "Owner decisions" row with the D15 section in your first change to those files, as you noted.
- **Record each answer verbatim** in `DECISIONS.md` under its decision (D7, D14, D15, D17, D20, D21 or D23) and in `lead-status.md` "Owner decisions", with the date. An answer given in chat to another session counts only once it is recorded there.
- **One message, grouped.** Put the gates to the owner in one message, in the order below, so that answering the first group alone already unlocks build work. Point to the gate pages for the design choices; they hold the samples.
- **No switch is turned on before its screens pass the checks in Part 3.** Turning on an empty switch proves nothing, and it hides the gap.
- **Release rules stand.** No forced green, no retries hoping for green, no admin bypass on your own, production only with the owner's approval of the run and its flag lines (D21).

## Part 1: open the gates (do this first)

Write `switch-on/owner-gates.md` from the groups below and send it to the owner in one message. It should give, for each question: the question in one or two sentences, the recommendation with its source, what an answer unlocks, and who builds it.

### Group A: what "every switch on" covers (one answer)

Ask the owner to confirm which surfaces are in this cutover. List them with their state:

| Surface | Switches | State |
| --- | --- | --- |
| Learner lesson and Studio | `AIVO_FEATURE_LEARNER_STAGE_V1`, `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, the two `*_AIVO_UNIFIED_LEARNING_STUDIO` | Built. The stage needs the mobile flows rewritten; the learner experience needs D7; the Studio is on in staging for web |
| District, school and sponsor consoles | `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` | Frame built; homes and queue page not built (D14 step 6) |
| Platform console | `AIVO_PLATFORM_HOME_V3`, `AIVO_PLATFORM_CONTROL_PLANE_V2` | Home not built or wired; control plane held by D14 choice 4 |
| Sign-in, family, educator, IEP, public site | the five `AIVO_FEATURE_ONE_PRODUCT_*` | Not built (D15 gate) |
| Parent home entry card | `AIVO_FEATURE_ADULT_EXPERIENCE_V2` | Built; one card |
| Aivo Focus | D17 | Gate with the owner |
| Classroom sync (D16), staff console (D18), store release (D19), integrations (D20) | their own packs | D16 not opened; D18, D19, D20 choices open |

Recommendation (yours, from the record): the first five rows are this cutover; D16 to D20 keep their own gates and do not hold it back. The phone apps change only with a store release (D19).

### Group B: answers that unlock building now

1. **The D15 gate** (`one-product/gate/index.html`; BRIEF section 8). Open: the design and product choices 1 to 13, the portraits in 17, and 28 to 30. Choices 18 to 27 are answered "Keep as is", so the rebuilt screens draw today's behaviour there and need nothing from counsel. Also confirm the approval of the invitation journeys that Codex recorded (`8d8a270d`), which you were not present for. Phase B can open one area at a time. Your reading of which open choices each area needs (check it against the gate page before you send):
   - shared patterns (step 1): 4 and 5;
   - access (step 2): 1, 7, 10, 13, 29 and 30;
   - family (step 3): 2, 9 and 11;
   - educator and the learner record (step 4): 3, 7, 8 and 12;
   - IEP and assessments (step 5): 12;
   - public site (step 6): 6, 13 and the portraits in 17;
   - documents (step 7): 13, 28 and 29.
2. **The four D14 questions left open** (lead-status, "D14", "Open with the owner"). Sponsor roles and admission (Devin's sections 7.3 and 7.4, with your three conditions), the timing of learner names, reading twice (finding 7e; your recommendation is the first option) and what the privacy rule costs a sponsor. Choices 2, 3, 5 and 6 were taken as recommended; ask once whether any should differ. One more question follows from the cutover. **The sponsor console shares `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` with the district and school consoles**, and D14 says it "is not switched on in production before" the admission answer. Either the owner answers admission now, or the owner approves a separate sponsor switch so that district and school can go first. A new switch is a flag change, which is yours to make with the owner's approval.
3. **The platform console.** D14 choice 4 (2026-12-13) says the rebuilt home has its own switch and `AIVO_PLATFORM_CONTROL_PLANE_V2` stays unset. "Every switch on" would reverse that. Put both options:
   - Keep choice 4 (recommended on the record): the rebuilt home is built and wired into today's shell and switched on. The control plane stays off until its service work, B1 to B10 in `apps/platform-admin/CONTROL_PLANE.md` (13 draft pull requests, #578 to #590, from 11 Dec), is reviewed and the D18 gate is answered.
   - Reverse choice 4: the control plane goes on only after B1 to B10 are merged and verified as `CONTROL_PLANE.md` asks ("Do not enable the rollout on the strength of unit tests alone").
4. **D7, for the learner experience switch.** DECISIONS D7 says V2 "needs server changes before it can be switched on for any learner", in Devin's DV2-7 proposal for the owner. Put DV2-7 to the owner when it is complete, or say it is not; until D7 is answered, `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` stays off.
5. **The D20 answer.** D20 proposals 1 and 3 are on `main` without a recorded gate answer (your log, 15 Dec). Ask the owner to approve them as built, or to keep their switches off and send them back for the gate. Restate the rule: no Clever or Google student keys in any environment until R1 is fixed and deployed (R1 is in #607).
6. **Gate B items the build needs.** List each new migration, route or contract change Phase B needs as it comes up, starting with the badge revocation store (Note 1 on #603). Each one needs its own approval (D7, rule 11).

### Group C: send to counsel and the clinical lead

Ask the owner to name who answers, and to send them the packets:

- D17 choice 10 (clinical or safety lead);
- D22 item 8: supports in a tutor session with no approved profile (clinical lead);
- D3 (the AAC symbol licence; D11-R10 waits for it) and D4 (crisis resources by locale and clinical sign-off).

Write a one-page packet for each person, with the question, what the product does today, and what the recommendation would change. You do not answer them.

### Group D: the release path (owner-side)

These are the owner's because they are production settings or need production access:

1. **Production run 126's gaps.** The Cloudflare Access Service Auth policy for the admin host; `media-worker` HELD; Database Migrations run 472, queued since 7 Dec, which the post-rollout verdict counts as pending. For each, give what you know and the owner's options. Do not cancel run 472 or change Access yourself.
2. **The `production` environment approval.** Run 125 did not pause for approval. Ask whether the owner wants required reviewers on the `production` environment, so that a run waits for an approval and starting it is not the approval.
3. **Fixture leases.** Ask whether a staging run may take over a lease whose holding run has ended (your fix for run 1300's first attempt needs this answer).
4. **D21 choices 2 to 7.** Retirement in two steps, soak length, audiences one at a time, the mobile minimum-version gate, the help center and shop, and who reviews the integration pull request.

### After the owner answers

For each answer:

1. Record it (rule above).
2. Open the build it unlocks, area by area: post the start line from the matching agent prompt in this folder, with the area named.
3. Update `evidence/switch-blockers.md` with the date and the switch rows it changes.

An area whose questions are unanswered stays closed. Say so in your report; do not fill the gap with a recommendation.

## Part 2: unblock the release path (in parallel with Part 1)

In this order:

1. **Lesson supply for `ccss-math.4.MD.B.4`** (Devin, first in Devin's prompt). Staging cannot certify `main` without it. Review the fix: the reviewed-lesson count reaches the floor through the real review path, never by lowering the floor, skipping the math check or approving a draft by hand.
2. **#607** (R1, R3, R4). Merge it when its checks pass and its threads are resolved.
3. **Your fixture lease work:** a cancelled Mobile E2E device job must not take a lease after its release step, and the `pr` fixture family must exist on staging. Then the owner's answer in Group D3.
4. **One staging run on `main`** with the lesson fix, #607 and the lease fix. Diagnose any failure before any new run.
5. **S9 before any production deploy of `main`.** The production commit `7eaba0228` carries migrations up to `0511`; `0512` to `0520` are new on `main`. If S9 is not fixed, one ticket of a user under an erasure fence rolls back every pending migration. Review Devin's fix on a database that holds such a ticket.
6. The production items in Group D as the owner answers them, and the D21 Path A steps still open.

## Part 3: build, then prove each switch while it is on

**Switch-on checks in CI (yours).** Add a job that runs with every new-design switch set to `true`:

- the web unit suite;
- the platform-admin unit suite;
- the learning-svc suite;
- the UI specs in `e2e/tests/ui/` that cover switched surfaces.

It runs beside today's jobs, which keep the switches off, so both designs stay green until the old one is removed. Make it required on the integration branch once it is green, and ask the owner before it becomes a required check on `main`.

**Per switch, before its staging line.** On the commit you will merge:

1. The switch chooses something that is built. The admin frame counts as built; a switch that no page reads does not get a line.
2. Its unit and UI tests pass with the switch on and with it off.
3. The staging journeys that touch its surface pass with it on. For the learner stage this means the default Mobile E2E flows rewritten for the new frame (Antigravity); its line goes in `infra/helm/aivo-service/values-staging-identity-svc.yaml`, because identity-svc decides the value.
4. No open decision holds it: D7 for the learner experience, D14 choice 4 for the control plane.

Your plan to bring the admin frame to staging in a pull request of its own, after the fix-forward pull request, fits these rules once you know which staging journeys assume the old frame.

**Per switch, before its production line.** Everything above, and:

1. The render matrix and screenshots at four widths and in Arabic pass with it on, and you have recorded baselines for that build (D14 step 8 for the consoles).
2. The defects on that surface are fixed (`evidence/switch-blockers.md`, section 2). S10, F6, R2 and R5 come before the learner switches. S1 comes before any IEP progress screen. S3 to S6 come before the family area.
3. Its gate answers are recorded (Part 1), and for the sponsor console the admission answer or a separate switch.
4. Staging has certified the commit with the switch on.

**The staging switch pull request.** Keep it separate from #607, as you planned: one overlay line per switch, staging only, with the evidence above linked per line. Learner switches first, then the consoles, then the D15 areas in the order they are built.

**Production.** Production follows D21 Step 6: per switch line, with the owner's approval of that line, after staging has certified the commit with the switch on.

## Part 4: retire the old design

Follow D21 Step 7 and the owner's answers to D21 choices 2 and 3. Remove an old screen only after its switch has been on in production for the soak period with no rollback. Remove the switch's off path in the same pull request, with its tests, and record the removal date.

## Stop conditions

Stop and report to the owner if:

- a gate answer would change who can open a page and no test shows today's sessions still work;
- a fix needs a migration or route that Gate B has not approved;
- a switch-on check fails in a way that a code fix cannot address without changing a recorded decision;
- the lesson-supply fix needs the floor lowered or the math check loosened.

## Report

In `lead-status.md`, a "D23" section with:

- the owner message you sent and the date;
- each answer as recorded;
- the areas opened;
- the release-path state;
- the switch table from `evidence/switch-blockers.md` brought up to date.

Name what you did not check.

**Lead, 2026-12-16: the close-out list for this lane is `closeout/prompt-claude-code.md`.** It was written against the branch at `bd2f8999`, item by item against the code. Where it and this file disagree, the close-out list governs; the detail of each item here still stands.
