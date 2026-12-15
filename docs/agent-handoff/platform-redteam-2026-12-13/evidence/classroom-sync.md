# Classroom sync: the parent, teacher, therapist and paraprofessional journeys (D16)

Review of 2026-12-14, on the integration branch at `f0d3a7ffc`. The owner asked for a check of the journeys around the feature that lets teachers or parents give Aivo the class syllabus, so that Aivo teaches what the classroom teaches each week (for example, fractions this week) and the learner can follow both. Four reviews read the code without building or running it. The lead checked at least one P0 from each review against the code; the ones checked are marked "verified" below.

| Review | File | Findings | P0 | P1 | P2 | Journey steps |
| --- | --- | --- | --- | --- | --- | --- |
| The pipeline, from upload to lesson to adult | `classroom-sync/pipeline.md` | CS-1 to CS-23 | 4 | 13 | 6 | 17 |
| Teacher (web and mobile; what a paraprofessional reaches) | `classroom-sync/teacher.md` | TJ-1 to TJ-24 | 1 | 18 | 5 | 22 |
| Parent and caregiver (web and mobile) | `classroom-sync/parent.md` | PJ-1 to PJ-22 | 4 | 12 | 6 | 14 |
| Therapist, case manager, counselor, paraprofessional | `classroom-sync/therapy-para.md` | TH-1 to TH-16 | 2 | 8 | 6 | 23 |
| **Total** | | **85** | **11** | **51** | **23** | **76** |

Some steps and findings appear in two reviews, because the pipeline review crosses every role. Each pair is one piece of work: CS-7 and TJ-5 (the skill-match panel), CS-9 and TJ-3 (the weekly page has no entry), CS-6 and TJ-9 (no class calendar or pacing change), CS-13 and TJ-15 (mobile teacher gaps).

## Journey steps by status

Counted per review, so a step shared by two reviews is counted twice.

| Journey | Built | Partial | Missing | Off in production | Dead code |
| --- | --- | --- | --- | --- | --- |
| Pipeline | 4 | 7 | 1 | 5 | 0 |
| Teacher | 4 | 8 | 3 | 6 | 1 |
| Parent and caregiver | 2 | 3 | 5 | 3 | 1 |
| Therapist, case manager, counselor, paraprofessional | 4 | 6 | 13 | 0 | 0 |
| **All** | **14** | **24** | **22** | **14** | **2** |

**Approved samples.** Four of the teacher's 22 steps have one, and the built screens differ from all four. No parent, caregiver, case manager, counselor or paraprofessional step has a sample. Therapists have a home sample with no class topic in it.

## The picture in short

1. **The loop from upload to lesson to adult is open in production.** Teachers can upload, review and publish a syllabus at `/teacher/syllabus`, with no flag, and the published plan does reach the lesson planner. But a class objective steers a lesson only when its skill match is confirmed. Confirmation needs a validated standard code or a model that is held in production, and no screen lets a teacher choose a skill, decline a match or confirm a weekly-plan objective (CS-1, verified). So most class topics become practice only.
2. **Units are guessed, not dated.** Production has no way to give a class a calendar (CS-6), so the resolver falls back to the first unit, and within a unit the lesson stays on the first objective (CS-5).
3. **Adults and learners are told it worked when it did not.**
   - **Learners:** the chip says "From your class this week" when the unit was the fallback guess (CS-2, verified).
   - **Teachers:** the screen says "Pacing updated" when no learner was updated (CS-3, verified).
   - **Parents:** a notice says the subject "now follows the teacher's published plan", in English, whether or not anything steers (CS-4, verified).
4. **Parents cannot give Aivo the school syllabus for a child in school.**
   - **The rule:** weekly plans and document uploads are teacher-only (PJ-1, verified). This was the owner's accepted default O16 of 2026-11-15, and it is at odds with what the owner said on 2026-12-14.
   - **Homeschool upload:** it refuses any child in school or with a teacher link, and its flag is off in every environment.
   - **The screens:** the web catalogue still promises "No school account needed". Mobile offers parents "Add this week's plan", and every save fails with "Try again" (PJ-2, verified). Parents are told teacher-made plans are theirs (PJ-3), and that connecting a school makes lessons follow the class (PJ-4).
5. **Teachers reach one screen in production.**
   - **Navigation:** only `/teacher/syllabus` is reachable. The weekly page has no web entry while classroom sync is off, yet Classroom Sync stays in the menu (TJ-2, TJ-3).
   - **Google Classroom:** teachers cannot connect it, yet "Link the connected course" is always offered (TJ-4).
   - **Missing tools:** there is no pacing change for a snow day (TJ-9) and no way to exclude a learner whose IEP does not fit the topic (TJ-8).
   - **Will-teach preview:** it silently keeps 40 students (TJ-1, verified; off in production today).
6. **Support roles have nothing.**
   - **Mobile:** paraprofessionals, case managers and counselors were told to use the web, which refuses them (TH-1, verified at `f0d3a7ffc`). D15 item S1 fixed this on the integration branch in `2d8ad4ae8`: they now see "This role is not set up on mobile yet", with Help and Sign out. They still have no workspace.
   - **Paraprofessionals:** they have no screen for any class-day job. The server's aide seat never opens for the PARAPROFESSIONAL identity (TH-2, verified).
   - **Therapists:** they cannot see the class week (TH-3), and their mobile Curriculum tab always fails (TH-4).
7. **The class topic picks the lesson; the IEP only adds hidden support.**
   - **The target:** it has no IEP leg. Goals join afterwards as hidden context, and therapy goals never reach daily lessons. Nobody can see or adjust this (TH-5).
   - **Accommodations:** they apply whatever chose the lesson, but "reduced items" and "AAC access" map to nothing (TH-8).
8. **Copy and design lag.**
   - **Language:** journey strings are complete in ten locales, but server-written sentences reach parents and staff in English (CS-14, PJ-16, TH-9, TH-13).
   - **Visual layer:** it uses raw palette classes in every folder of the journey. The planning assistant has 23 raw hex values, and mobile uses violet controls (TJ-16, PJ-14).
9. **Nothing proves the loop.**
   - **Flags:** the honest surfaces are off on staging too (CS-16).
   - **Signals:** no counter shows whether class objectives steer lessons (CS-17).
   - **Tests:** the Maestro flow for the parent add path never saves (PJ-2), and no test signs in as a paraprofessional, case manager or counselor (TH-16).

## Every P0

| ID | Finding | Status |
| --- | --- | --- |
| CS-1 | A class objective steers only when its skill match is confirmed. `mappings/run` and `skill-options` are allowed by the web proxy (`apps/web/src/lib/services/bff-allowlist.ts:524,532`) but family-svc registers only GET and PATCH `/mappings` and `/mappings/confirm-batch` (`services/family-svc/src/routes/curriculum-workspace.ts:2326,2370,2577`) | Verified (routes); the client and panel from the review |
| CS-2 | "From your class this week: {unit}" (`apps/web/messages/en.json:9534`) while the main resolver accepts `first_unit_fallback` (`services/brain-svc/src/brain_svc/services/curriculum_resolver.py:2399-2401,3180`); only the holiday path refuses it (`:1620`) | Verified |
| CS-3 | A receipt becomes `applied` when no learner remains, including when all were skipped (`services/brain-svc/src/brain_svc/services/pacing_receipts.py:339-340`) | Verified |
| CS-4 | Publish notice title `${version.subject} now follows the teacher's published plan`, English, on every publish (`curriculum-workspace.ts:2224`) | Verified |
| TJ-1 | Will-teach keeps the first 40 learners with no notice (`curriculum-workspace.ts:2874`). P0 once a district turns the flag on; off everywhere today | Verified |
| PJ-1 | Weekly-plan creation calls `requireTeacher` (`services/family-svc/src/routes/weekly-plans.ts:557`); parent home curriculum refuses school-enrolled learners (`services/family-svc/src/lib/parent-home-curriculum-eligibility.ts:15,59-88`) and its flag is `"false"` in base with no overlay (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:248`); the catalogue promises "No school account needed" (`apps/web/messages/en.json:5020`) | Verified |
| PJ-2 | Mobile shows "Add this week's plan" to parents (`apps/mobile/src/components/CurriculumEffectiveSources.tsx:210-216`) and the server answers 403 | Verified (offer and refusal); the "Try again" copy from the review |
| PJ-3 | "From your weekly plan upload" (`en.json:5008`) for plans only teachers can create | Verified (copy); the missing author from the review |
| PJ-4 | "Connect {name}'s school so lessons follow what their class is working on" (`en.json:4994-4995`) | From the review |
| TH-1 | Mobile production sends any role other than parent, caregiver, teacher or therapist to `WorkspaceHandoff` (`apps/mobile/App.tsx:1125`), which says "You can open it securely on the web instead" (`en.json:26079`); the web refuses them (ED-1) | Verified at `f0d3a7ffc`; fixed by D15 S1 in `2d8ad4ae8` (any role outside the four now gets a not-set-up message with Help, whatever the flag) |
| TH-2 | The aide seat needs identity role CAREGIVER or TEACHER (`services/family-svc/src/lib/school-support.ts:40`), so a PARAPROFESSIONAL never gets one, and no other para screen exists | Verified |

## What must stay

Each review lists what must survive a rebuild. In short:

- **Safe intake.**
  - File safety checks and the virus scan before parsing.
  - Parse jobs with lease, retry and dead letter.
  - A draft is always reviewed, and only a teacher publishes.
- **Honest data.**
  - Revision compare-and-set, and the conflict panel.
  - Atomic publication.
  - Mapping honesty: nothing invented, and unvalidated codes only propose.
  - The bound, bridge and unbound binding, with the "PRACTICE ONLY" prompt.
- **The class plan in lessons.**
  - The fail-closed IEP gate.
  - Goals add support and never lower demand.
  - Required supports applied whatever chose the target.
  - Learner-scope precedence over the class plan.
- **Honest screens.**
  - The parent hub's ten-state truth model, and the one effective-source answer per subject and week.
  - The request composer's honest delivery states.
  - Objective coverage with class counts only.
  - Full ten-locale parity of every namespace these journeys use.

## Where each area is assigned

The target, rules, lanes, phases and open choices are in `../classroom-sync/BRIEF.md`. Each agent's prompt in that folder names the findings it owns.
