# Prompt for Devin: the pipeline and rules behind classroom sync (D16)

Hand this whole file to Devin.

---

You are Devin on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** Teachers or parents give Aivo the class syllabus, and Aivo teaches what the classroom teaches each week, so the learner can follow both. The owner wants every screen of the parent, teacher, therapist and paraprofessional journeys built, coded and matching the current design.

**Your part.** You own the pipeline those screens show:

- intake, parse and skill matching;
- the calendar and publishing;
- the resolver and the lesson target;
- pacing and receipts;
- who may do what;
- the reads each screen needs.

Codex designs the screens and Antigravity builds the mobile side and the behaviour. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `classroom-sync/BRIEF.md` in the same folder (the target, the rules, who owns what, Phase 0, the owner's choices)
3. `evidence/classroom-sync.md`, then in `evidence/classroom-sync/`:
   - `pipeline.md`, in full;
   - in `teacher.md`: TJ-1, TJ-4 to TJ-13, TJ-17 and TJ-20;
   - in `parent.md`: PJ-1, PJ-3, PJ-5 to PJ-7, PJ-9, PJ-16, PJ-18 and PJ-22;
   - in `therapy-para.md`: TH-2, TH-3, TH-5, TH-6, TH-8, TH-9, TH-11, TH-13 and TH-15.
4. `DECISIONS.md` D11 (adults confirm; exploration is never evidence), D15 and D16. Also O16 (`docs/handoff/2026-11-15/handoff/decision-sheet.md:61`, and the comment at `services/family-svc/src/routes/weekly-plans.ts:46-51`): parents may list, change, withdraw and resolve weekly plans, but not create them.
5. The code you will change:
   - **family-svc routes:** `curriculum-workspace.ts`, `weekly-plans.ts`, `curriculum-application-status.ts`, `curriculum-effective-sources.ts`, `curriculum-hub.ts`, `curriculum-requests.ts`, `syllabus-link.ts`, `holiday-plans.ts`, `planning-assistant.ts`;
   - **family-svc lib:** `objective-mapping.ts`, `school-support.ts`, `parent-home-curriculum-eligibility.ts`, `effective-sources.ts`, `syllabus-alignment.ts`;
   - **brain-svc:** `services/curriculum_resolver.py` and `services/pacing_receipts.py`;
   - **learning-svc:** `src/services/instructional-target.ts` and `weekly-plan-target.ts`, and the contract in `packages/aivo-intelligence-contracts/src/instructional-target.ts`;
   - **integration-svc:** classroom sync and `connectors/google_classroom`;
   - **web client:** `apps/web/src/lib/api/teacher-curriculum.ts`.

If the `classroom-sync` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Your order in `lead-status.md` comes first: anything that returns from the release, your open D0 items (DV2-1 and DV2-2), then your D15 Phase 0. Start D16 when the lead opens it.

## Why the screens depend on you

Three screens tell people something happened when it did not:

- the learner's "From your class this week" chip (CS-2);
- the teacher's "Pacing updated" (CS-3);
- the parent's "now follows the teacher's published plan" (CS-4).

Each one reads what your services return.

The loop also cannot close without you. A class objective steers a lesson only when its skill match is confirmed, and no route lets a teacher choose a skill, decline a match or confirm a weekly objective (CS-1). Units have no dates in production (CS-6). Within a unit the resolver stays on the first objective (CS-5, `instructional-target.ts:802`).

## Phase 0: stop the harm (no gate needed)

Each item needs a test that fails on the base.

- **C2 (CS-3).** `pacing_receipts.py:339-340` marks a receipt "applied" when nothing remained, even if every learner was skipped.
  - Make the application-status read (`curriculum-application-status.ts`) return the applied and skipped counts, and the skip reasons the table already holds, with no migration.
  - Add a test: a publish where every learner is skipped (for example, no class calendar) returns applied 0 and the reason.
  - Codex changes the screen.
- **C3 (CS-4).** The notice built at `curriculum-workspace.ts:2224` says `${subject} now follows the teacher's published plan`. Make it say that the teacher published a plan for the subject. Localising it moves to Phase B (CS-14, PJ-16).
- **C6, client half (TJ-5, CS-7).** Add the client calls in `apps/web/src/lib/api/teacher-curriculum.ts` for the existing PATCH on a mapping with `no_match` and `replace` (`curriculum-workspace.ts:2370`). Keep the server rule as it is. Codex wires Decline to it.
  - Return `mappingSource` and, where the row has one, who decided and when, so the panel can mark AI proposals.
  - Remove the allowlist entries for `mappings/run` and `skill-options` (`apps/web/src/lib/services/bff-allowlist.ts:520-534`) only once the lead agrees. They route to nothing today (CS-1).

## Phase A: maps and proposals (no product code)

1. **Pipeline map.** Write `classroom-sync/pipeline-map.md`. Cover each stage: intake, parse, review, skill decision, calendar, publish, resolve, lesson target, lesson, learner chip, receipt, coverage, parent view. For each, give:
   - the route or job, the table it writes and the contract (`file:line`);
   - the flag and the roles that pass, on web and mobile;
   - what happens on failure, and what the screen is told;
   - what is true in production today, and what is true on staging;
   - whether `classroomAlignmentV2` would gate it.

   Mark every place where the status a screen shows can be untrue. List every accommodation code in the contract with the support that delivers it, or "not delivered" (TH-8).
2. **Gate B proposals.** For anything that needs a migration, a new route, a changed contract or a change to who may do what, write `proposal-d16-<topic>.md`. Put the smallest option first, and say what the screen shows without it. Expected topics:
   - **Skill decisions (CS-1, TJ-5, TJ-11):** the skill-options and mapping-run routes, weekly-plan objective decisions, decided-by and time on every decision, and all matches listed for corrections.
   - **Dates (CS-5, CS-6, TJ-9):** the objective by date within a unit; a class calendar for the school admin and a teacher's pacing proposal (choice 7); and how holidays shift it.
   - **The unit pick reason in the lesson target (CS-2):** dated, first-unit fallback, getting ready, or grade standard, carried to the chip.
   - **Parent topics (PJ-1, choices 1 and 2):** a parent weekly plan at learner scope with the parent as author, and precedence against a class plan. Write it now, so the owner sees what admitting parents costs. Build nothing before the answer.
   - **Co-teachers (CS-11, choice 4):** refuse a second publish for the same learners and subject, with the other plan named.
   - **Class learners with no school record (CS-12, choice 11).**
   - **The per-learner rule (TJ-8, TH-5, TH-6, choices 8 and 10):** bridge by default, "IEP goals first", a topic exclusion with a named adult and a reason, and a read that shows which applies.
   - **Care-team reads (TH-2, TH-3, choices 14 and 15):** the therapist's class-week read, and the paraprofessional's scope. Today the aide seat admits only CAREGIVER and TEACHER (`school-support.ts:40`).
   - **Parent objective evidence (PJ-9, CS-15, choice 13),** by support level, with observer and time (TJ-17 uses the same shape).
   - **Server sentences as keys (CS-14, PJ-16, TH-9, TH-13):** notices, summaries and support names.
   - **Accommodation mappings (TH-8):** reduced items and AAC access.
   - **Will-teach (TJ-1):** paged by class, with a total and coded failures carrying the learner id. Today it keeps the first 40 silently (`curriculum-workspace.ts:2874`).
   - **Counters (CS-17):** bound, bridge and unbound share, and the unit pick reason, per tenant, with no learner identifiers.

   Nothing in them is built before the owner approves (SHARED-BRIEF rules 9 and 11).
3. **Fixture plan.** Say how deterministic, fictional data reaches the hermetic browser lanes for each step in BRIEF section 3.2, in each state:
   - draft, published, dated and undated;
   - all matches decided and some proposed;
   - applied, partly applied and none applied;
   - excluded learner;
   - failed read, off for this school, no permission.

   Then say what the lead must seed on the staging test tenant for Antigravity's loop spec. Use the smallest mechanism that a production build refuses and that needs no test to create its own data (SHARED-BRIEF rule 5).

Commit, write the Phase A section of `report-devin-classroom-sync.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build

Start only after `lead-status.md` says the gate passed. Every change to what a learner is taught goes behind `classroomAlignmentV2`.

Land your part of each BRIEF step before Codex starts it:

1. **Teacher Curriculum and Review.**
   - The approved skill decision routes, with decided-by.
   - Unit dates in the review read; objective by date; the calendar and the pacing proposal the owner chose.
   - Applied and skipped counts per learner, by name.
   - Will-teach paging and coded failures.
   - The planning assistant's change as a labelled diff (TJ-6).
   - The class roster in the class overview (TJ-12).
   - A fallback preview before replace or archive (TJ-10).
   - A coded LMS error and the class's mapping status (TJ-4).
   - The co-teacher rule, and the rule for class learners with no school record.
   - Failed reads returned as failures, never as empty lists (TJ-13).
   - Dates in the user's time zone (TJ-20).
2. **Parent Home, Plan and Progress.**
   - The author on every weekly plan (PJ-3).
   - A read of the effective alignment setting and its source (PJ-7).
   - The objective evidence read.
   - Notices as keys in ten locales (PJ-16).
   - Parent topics and precedence, if the owner admits parents.
   - The home-curriculum eligibility the owner chose (PJ-5, choice 20).
   - Remove the hub call that always fails for parents, or make it succeed (PJ-22).
3. **Learner chip and panel.** Carry the unit pick reason and bound, bridge or unbound state to the chip's read, and record the counters.
4. **Therapist, case manager and paraprofessional.**
   - The care-team class-week read; the aide rule; the per-topic exclusion; the alignment readback.
   - The accommodation mappings.
   - Observation role labels that are not "caregiver" (TH-11).
   - Summaries as keys, saying "Aivo" (TH-13).
   - The support floor on the general session path (TH-15).
5. **Clean-up, when the lead schedules it.** Remove the dead tutor-named alignment code (CS-22). Set the OCR languages from the tenant's locales, with the infra value through the lead (CS-23).

**Authorisation.** Every new or changed read enforces the tenant, school, class and role scope the route has today. Add tests that:

- a therapist cannot read a learner outside their caseload;
- a paraprofessional sees only the learners they support;
- a caregiver sees only what the grant covers;
- a parent cannot write to a class plan.

Every item needs a hermetic test that fails on the base and passes with your commits. Run the checks under "Verification" in `handoff-devin.md`, add the Phase B section to your report with exact pass and fail counts, push and stop.

## Not yours in this work

- **Codex:** components, CSS, page composition and catalogue copy for screens.
- **Antigravity:** mobile screens, web behaviour and the browser and Maestro tests.
- **Lead:** flags (including `classroomAlignmentV2` itself), the staging tenant, manifests, workflows and baselines.

You add a message key only for a string your code owns, in all ten locale files, without reordering the file.

## You are done when

- A teacher can decide every skill match and date every unit.
- The learner's lesson then teaches that week's objective, at the learner's level, with every accommodation either delivered or reported as undeliverable.
- Every status the screens show ("this week", "applied", "aligned") comes from a field that is true when it says so, and a test pins each one.
