# Classroom sync: shared brief (D16)

For Codex, Devin, Antigravity and the lead. Read this, then your own prompt in this folder. `../SHARED-BRIEF.md` still applies in full, and so do `../one-product/BRIEF.md` (D15) and the D15 lanes in `../SHARED-BRIEF.md`: this work sits inside the D15 family and educator workspaces and follows D15's rules unless this file says otherwise.

## 1. What the owner asked

On 2026-12-14 the owner described the feature this way. Teachers or parents give Aivo the class syllabus or curriculum, which says what is taught each week. It becomes part of the lesson generation pipeline. If fractions are taught in school this week, Aivo teaches fractions too, so the classroom and Aivo are synchronised and the learner can follow both.

The owner asked for three things:

- check the journeys of parents, teachers, therapists and paraprofessionals;
- make sure every screen each journey needs exists, is coded and matches the current product design;
- write prompts for the agents, with Claude Code as the lead, implemented on the integration branch.

"The current product design" is the one D15 names: D1, the official logo rule in D11, the approved samples in `design/samples/2026-12-clean/`, the D14 admin parts and, once approved, the D15 samples.

The review behind this brief is `../evidence/classroom-sync.md`, with four detailed reviews in `../evidence/classroom-sync/`. It has 85 findings, 11 of them P0, in four sets:

- CS: the pipeline, from upload to lesson to adult;
- TJ: the teacher;
- PJ: the parent and caregiver;
- TH: therapists, case managers, counselors and paraprofessionals.

## 2. What is wrong today

1. **The loop is open.** A teacher can upload, review and publish a syllabus, and it reaches the lesson planner. But a class objective steers a lesson only when its skill match is confirmed, and no screen lets a teacher choose a skill, decline a match or confirm a weekly objective (CS-1). Units are not dated, so the resolver guesses the first unit and stays on its first objective (CS-5, CS-6).
2. **People are told it worked when it did not.**
   - **Learners:** "From your class this week" is shown for a guessed unit (CS-2).
   - **Teachers:** "Pacing updated" is shown when no learner was updated (CS-3).
   - **Parents:** a notice says a subject "now follows the teacher's published plan", whatever happened (CS-4).
3. **Parents cannot give Aivo the syllabus for a child in school.** Only teachers can create weekly plans or upload documents (PJ-1). Mobile still offers parents "Add this week's plan", and every save fails (PJ-2). Parents are told teacher-made plans are theirs (PJ-3).
4. **Teachers reach one screen in production.** Only the syllabus workspace is reachable. Classroom Sync shows in the menu while it is off (TJ-2, TJ-3). There is no Google Classroom connection, no pacing change and no way to exclude a learner (TJ-4, TJ-8, TJ-9).
5. **Support roles have nothing.** Paraprofessionals, case managers and counselors have no workspace on mobile; since D15 item S1 the app at least says so, instead of sending them to a web page that refuses them (TH-1). Paraprofessionals have no screen at all (TH-2), and therapists cannot see the class week (TH-3).
6. **The IEP is invisible in the choice.** The class topic picks the lesson, and IEP goals only add hidden support. Nobody can see or adjust this (TH-5). Two accommodations, reduced items and AAC access, are never applied (TH-8).
7. **Most screens have no approved design.** No sample exists for any parent, caregiver, case manager, counselor or paraprofessional step, and only 4 of the teacher's 22 steps have one, all diverging (TJ-16, PJ-14, TH-10).

## 3. The target

### 3.1 The loop

A curriculum enters Aivo in one of three ways: a teacher's syllabus or weekly plan, a parent's weekly topics (owner choice 1), or a school LMS. A named adult reads what Aivo extracted and decides each skill match. The plan is dated by a class calendar. Each week the learner's lessons teach that week's objective, at the learner's level and with every accommodation in force. Every adult sees honestly what was applied and how the learner did.

Every status on every screen is true:

- **"This week":** said only when the unit was picked by date.
- **"Applied":** said only when a learner was updated.
- **"Aligned":** said only when the objective steers.

### 3.2 Where it lives in the D15 workspaces

- **Teacher.**
  - **Classwork:** a Curriculum tab with Draft, Published, This week and Coverage.
  - **Review:** AI proposals (skill matches, parsed units, planning assistant) and corrections.
  - **Today:** attention items (drafts to review, matches to decide, parent requests, sync exceptions).
  - **My class:** what Aivo will teach each learner this week and why.
- **Parent.**
  - **Home:** a "This week in class" card per subject, with source, unit and "as of".
  - **Plan:** a "School plan" section beside the IEP, holding sources, requests to the teacher, weekly plans with their authors, the home curriculum and the alignment switch.
  - **Progress:** how the child did on the class topic, by support level.
  - **Messages:** request updates and published-plan notices.
- **Caregiver:** read-only, when the grant covers curriculum.
- **Therapist:** a read-only "This week in class" line on each caseload learner's record and in session planning, and "how this lesson was set" for recent lessons.
- **Case manager and counselor:** supports in force as classroom instructions, accommodations delivered in aligned lessons, and topic exclusions with a named adult and a reason.
- **Paraprofessional:** a Today with the class topic, the learners they support and the supports in force for each, the learner's current Aivo lesson (read-only), and a support-level record in D15 words.
- **Learner:** the "Why this lesson?" chip and panel say exactly where the topic came from:
  - "from your class plan";
  - "your class this week", only when dated;
  - "getting ready for your class topic";
  - or the grade standard.

  This follows D11 to D13 at every functioning level, on web and mobile.

### 3.3 Rules carried from D15

- **Honest states:** a failed read is never empty or zero, and every figure names its source and time.
- **AI content** is marked and decided by a named adult.
- **Plans in force:** no one-tap change to a plan in force. Withdraw, archive, replace, choosing between two plans and bulk confirmation all need a confirmation that says what changes for whom.
- **Support levels:** did it alone, with a prompt, shown how, not yet observed.
- **Language:** ten locales and right to left. Server-written sentences become keys and values rendered from the catalogues.
- **Targets:** 44 px for adults, 64 px for learners.
- **Mobile parity** where the role uses the phone.

## 4. Rules for this work

1. **Gates as in D15.** Phase 0 uses existing tokens and needs no gate. Visual changes wait for the owner's approval of the samples. A contract, schema or route change, or a change to who may do what, waits for Gate B or the owner's answer in section 8.
2. **What a learner is taught changes only behind a flag.** The lead adds one server-only flag, `classroomAlignmentV2`, off by default and on in staging first. It covers every change that alters lesson targeting: objective by date, the unit pick reason, the per-learner rule, parent topics, co-teacher precedence and the new accommodation mappings. Screens ship behind the D15 area flags `oneProductEducator` and `oneProductFamily`.
3. **Existing flags are the lead's.** `classroomSync` and its children, `classroomSyncFocus`, `whyLessonPanel`, `teacherWillTeachPreview`, `holidayPlans`, `districtReadinessCenter` and `parentHomeschoolCurriculum` change only by the lead's commit, and in production only with the owner's approval.
4. **Who may do what does not change silently.** Admitting parents to weekly plans, paraprofessionals to the aide seat, or therapists to curriculum reads needs the owner's answer (section 8) and its own tests.
5. **No legal change.** The owner kept D15 choices 18 to 27 as they are. Nothing here changes consent, notices or accommodations in the plan in force. Choice 17 below is a notice to families, not a consent change.
6. **Honesty first.** A rebuilt screen that drops an honest state is rejected. The same goes for a status that can be shown when it is not true.
7. **No new runtime dependency** (SHARED-BRIEF rule 9). If mobile file intake needs a document picker, the lead approves it first.

## 5. Who does what

The D15 lanes apply, with these additions for D16.

| Agent | Owns in this work |
| --- | --- |
| Codex | Samples in `design/samples/2026-12-classroom-sync/**` under the D15 sample rules (official logo embedded, logo gate). After the gate: structure, CSS and copy in `apps/web/src/components/teacher/{curriculum,classroom-sync,weekly,will-teach,objective-coverage}/**`, `components/planning-assistant/**`, `components/parent/{curriculum,holiday}/**`, `components/classroom-sync/**`, `components/curriculum-truth/**`, the learner `WhyLessonChip` and `WhyLessonPanel`, `components/oversight/**`, `components/brain-clone/TeamBrainSection.tsx`, `components/adult-workspace/SchoolStaffChooser.tsx`, and the new therapist, case manager and paraprofessional views. Catalogue copy for all of it, in both apps |
| Devin | `services/family-svc` (curriculum workspace, weekly plans, syllabus link, hub, effective sources, requests, application status, school support, notices), `services/brain-svc` (resolver, pacing, receipts), `services/learning-svc` (instructional target, weekly-plan target, planner summaries, oversight), `services/integration-svc` (classroom sync), `services/iep-svc` (projection, content exclusions), `services/ai-svc` (term parser, OCR), `packages/pedagogy` (support catalogue), the contracts, and the web API clients in `apps/web/src/lib/api/**` for these routes |
| Antigravity | Everything in `apps/mobile` for these journeys: teacher syllabus and weekly, parent curriculum and classwork, therapist learner detail, routing for support roles. Web behaviour (state, focus, keyboard, touch, tabs in the URL, confirmations, polling). Tests: `e2e/tests/ui/classroom-sync-*.ui.spec.ts`, the staging loop spec `e2e/tests/staging/classroom-sync-loop.spec.ts`, the Maestro flows these screens touch, and a sign-in journey per support role |
| Lead | `classroomAlignmentV2` and the other flags, the staging test tenant, the nav visibility rule, the journeys inventory, CI coverage of the new folders, the owner gate, integration, pull requests and release |

## 6. Phases and gates

| Phase | Codex | Devin | Antigravity | Lead |
| --- | --- | --- | --- | --- |
| **0 · Stop the harm** (now) | C1, C5; the screens of C2 and C6 | C2, C3; the client of C6 | C4, C7, C9; the mobile half of C1 and C5 | C8; schedule Phase 0 after each agent's D15 Phase 0 items |
| **A · Design, maps, specification** (no product code) | Samples for every step in section 3.2, web and mobile, four widths and Arabic | Pipeline map; Gate B proposals; fixture plan | Interaction specification; mobile parity map; test plan; review of Codex's samples | Record D16; flags plan; staging test tenant; put the D16 samples and choices on the D15 gate page |
| **Gate (owner)** | | | | The samples and the choices in section 8, with a recommendation for each. Gate B for each contract change |
| **B · Build** (in this order) | 1 teacher Curriculum and Review, 2 parent Home, Plan and Progress, 3 learner chip and panel, 4 therapist, case manager and paraprofessional views, 5 notices | Data and contracts for each step, ahead of Codex | Mobile parity and web behaviour for each step; the tests | Flags, baselines, integration after each step |
| **C · Verify and release** | Fixes | Fixes | Fixes from the staging loop run; device and assistive technology pass | Runs the loop spec on staging; staging evidence, pull request, production with the owner's approval |

### Phase 0 items

| Item | Finding | Owner | What |
| --- | --- | --- | --- |
| C1 | CS-2 | Codex, Antigravity on mobile | The learner chip and panel stop saying "this week". Use "From your class plan: {unit}" and the matching bridge sentence, in ten locales, on web and mobile, until Phase B carries the unit pick reason. Copy only |
| C2 | CS-3 | Devin, then Codex | The application-status read returns the applied and skipped counts and reasons the table already holds, with no migration. "Pacing updated" shows only when at least one learner was updated. Otherwise the screen says "No learners updated" with the reason (for example, no class calendar) |
| C3 | CS-4 | Devin | The publish notice to parents says what happened, that the teacher published a plan for the subject, not that lessons now follow it. Localising it moves to Phase B with CS-14 and PJ-16 |
| C4 | PJ-2 | Antigravity | Mobile hides the parent add-plan path, as web does, until the server admits parents (choice 1). A test saves against the real role rule and fails on the base |
| C5 | PJ-1, PJ-3, PJ-4 | Codex, Antigravity on mobile | Remove "No school account needed" and the add-plan promise for parents until choice 1 is built. Say "Weekly plan" without "your" for plans the parent did not make. The empty state says what connecting a school does: Aivo can use the school's plan once the school or teacher publishes one, and until then lessons follow grade-level standards. Ten locales, web and mobile |
| C6 | TJ-5, CS-7 | Codex, with Devin for the client | The skill-match panel marks model proposals as "AI proposal" (`mappingSource` is already in the data). It adds Decline per item, using the existing PATCH `no_match` route through a new client call. "Confirm all" gets a confirmation step, and so does any change to a published version. Targets reach 44 px |
| C7 | TJ-7, PJ-11 | Antigravity | Withdrawing a weekly plan, and choosing between two plans, need a confirmation that names the week and what lessons will follow. A failure is shown, and the revision is sent. Teacher and parent on web; parent on mobile |
| C8 | TJ-3, CS-9, TJ-14 | Lead, with Antigravity | A destination whose flag is off leaves the navigation (Classroom Sync today). The syllabus page links to `/teacher/weekly`. The mobile will-teach segment is hidden when its flag is off. No copy names a flag |
| C9 | TH-4 | Antigravity | The mobile Curriculum tab is hidden for roles the hub refuses (therapists today), and a 403 renders as no permission, without Retry. TH-1 itself was fixed by D15 S1 (`2d8ad4ae8`); C9 adds a test that a paraprofessional, case manager and counselor each get the not-set-up message on mobile |

D15 item S3 (failed reads shown as empty) also covers PJ-15 and TJ-13: the requests read on the parent Curriculum tab, the link flow's published list, the curriculum page banners, the corrections unit list and the weekly list.

## 7. Done means

- [ ] Every Phase 0 item has a test that fails on the base and passes after the fix.
- [ ] On the staging test tenant, one spec runs the whole loop:
  1. a teacher uploads a syllabus, reviews it, decides the matches, sets the dates and publishes;
  2. the learner's next lesson teaches the week's objective, bound to its skill, with the accommodations in force, and the chip tells the truth;
  3. the teacher sees the applied count and the coverage;
  4. the parent sees the week and the result.
- [ ] No screen says "this week", "applied", "aligned", "follows" or "your plan" unless it is true for that learner, and a test pins each rule.
- [ ] Every step in section 3.2 has a screen that is reachable from its role's navigation, with every state, matching an approved sample, in ten locales, on web and, where the role uses it, on mobile.
- [ ] Every provisionable support role signs in on web and mobile and lands on a page it may use.
- [ ] Every accommodation code in the contract maps to a delivered support or is reported as undeliverable, and a test fails on an unmapped code.
- [ ] Counters show the bound, bridge and unbound share of lessons and the unit pick reason per tenant.
- [ ] No gate was weakened.

## 8. Open choices for the owner

The lead asks these at the gate, recommendation first, and records each answer in `../DECISIONS.md` D16.

**Who gives Aivo the plan**

1. **Parents and the school syllabus.** The owner's accepted default O16 (2026-11-15) kept weekly-plan creation teacher-only. On 2026-12-14 the owner said parents can give Aivo the syllabus. Recommended: a parent may enter or upload the school's weekly topics for their own child, at learner scope, named as the author, when no teacher plan covers that subject and week.
2. **When a parent's topics and a teacher's published plan cover the same week.** Recommended: the teacher's plan wins, the parent is told, and the teacher sees the parent's topics as a note. Today a learner-scope plan outranks a class plan.
3. **Who decides a skill match.** Recommended: only a named adult's decision steers a lesson, and the unused tenant key `teacherObjectiveProposedMappingsSteer` is removed. A school curriculum lead may decide for a shared curriculum.
4. **Co-teachers.** Recommended: a second teacher's publish for the same learners and subject is refused, with a message naming the other plan, until shared curricula exist. Today it silently ends the first plan (CS-11).
5. **Who connects Google Classroom.** Recommended: the school admin. The teacher sees whether the class is connected and whom to ask.
6. **What `classroomSync` gates.** Recommended: only the LMS part. Direct upload, weekly plans and the class page do not depend on it.
7. **Who owns the class calendar where the district readiness centre is not in use.** Recommended: the school admin sets it, and a teacher may shift pacing for their own class as a proposal they confirm.

**Who is taught what**

8. **A learner whose IEP or level does not fit the class topic.** Recommended: by default, follow the class at the learner's level (a bridge). The teacher or case manager can set "IEP goals first" or exclude a topic for one learner, with a reason, shown on the learner record and in the preview.
9. **Therapy goals in class-aligned lessons.** `ADULTS.md` says no action links a clinical goal to an education plan. Recommended: keep therapy goals out of lesson selection, and let therapists see the class week so they can plan sessions around it.
10. **Who may exclude a learner from a topic.** Recommended: the case manager or IEP team, for sensitive topics (the route exists) and for single class topics. The parent keeps the whole-alignment pause.
11. **Learners in a teacher's class with no school record.** Recommended: they follow the class plan for that subject (CS-12).

**Who sees what**

12. **Where curriculum lives in the D15 destinations.** Recommended: as section 3.2 says.
13. **Parents and class-topic progress.** Recommended: yes, by support level, with who observed and when.
14. **Therapists and the class week.** Recommended: yes, read-only, for each caseload learner.
15. **Paraprofessional scope.** Recommended: a read-only Today for the learners they support. Their support-level records count as goal data only after the teacher confirms them. This depends on D15 choice 7 (where support roles belong).
16. **Caregivers.** Recommended: the school plan and classwork read-only, when the grant covers curriculum.
17. **Families and the school LMS.** Recommended: show parents which school system feeds Aivo, since when, and how to ask the school to stop. This is a notice, not a consent change.

**Tools**

18. **Teachers on the phone.** Recommended: camera and file intake and a read-only coverage view on mobile. Skill decisions and corrections stay on the web.
19. **Coverage vocabulary.** Recommended: the D15 support levels instead of secure, developing and insufficient evidence.
20. **Homeschool home curriculum.** Recommended: allow hybrid-home subjects, and do not let a tutor link block it. Turn it on for family tenants after Phase C, with the owner's approval.

## 9. Reports

Each agent appends to its own report at the end of each phase: `report-codex-classroom-sync.md`, `report-devin-classroom-sync.md`, `report-antigravity-classroom-sync.md` in the handoff folder. Use the headings in `../SHARED-BRIEF.md`. State what was checked and what was not, with the command or screenshot that shows it.
