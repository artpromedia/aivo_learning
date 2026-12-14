# Prompt for Codex: the screens of classroom sync (D16)

Hand this whole file to Codex.

---

You are Codex, design lead on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** Teachers or parents give Aivo the class syllabus, and Aivo teaches what the classroom teaches each week, so the learner can follow both. The owner wants every screen of the parent, teacher, therapist and paraprofessional journeys built, coded and matching the current design.

**Your part.** You own the design and the visual layer. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`, including the D15 lanes and, once the lead adds them, the D16 lanes
2. `classroom-sync/BRIEF.md` in the same folder
3. `evidence/classroom-sync.md`, then in `evidence/classroom-sync/` the journey maps (section 1) and your findings in `teacher.md`, `parent.md`, `therapy-para.md` and `pipeline.md`
4. `one-product/BRIEF.md` sections 3 and 4, and your D15 prompt, because the D16 screens live in the D15 workspaces
5. The approved samples in `design/samples/2026-12-clean/`: `ADULTS.md`, `teacher.html`, `teacher-progress.html`, `parent*.html`, `therapist*.html` and `lesson.html`
6. `lead-status.md`, for your order

## What you will find

- **Teacher, at `/teacher/syllabus`.** The intake and review screens are careful about honesty, but no sample covers them. They use raw palette classes, 12 px text and 40 px links. The skill-match panel does not mark AI proposals and has no Decline.
- **Teacher, other pages.** The weekly page, the class page, will-teach and coverage have no sample. The planning assistant has 23 raw hex values and a violet Apply.
- **Parents.** The class plan sits in tab 6 of 13, with amber and blue notices and violet in several places.
- **Support roles.** Therapists, case managers, counselors and paraprofessionals have no class-week screen and no sample.
- **The learner chip.** It says "From your class this week" for a guessed unit.

## Phase 0: stop the harm (existing tokens, no gate)

Each item needs a test that fails on the base.

- **C1 (CS-2).** The learner chip and panel stop saying "this week". Use "From your class plan: {unit}" and the matching bridge sentence in the web and mobile catalogues, in ten locales. Copy only. Antigravity checks the mobile render.
- **C2, screen half (CS-3).** When Devin's status read returns counts, show "Pacing updated" only when at least one learner was updated. Otherwise show "No learners updated" with the reason. Replace raw receipt and scope ids with the class or learner name if the read provides it (CS-18).
- **C5 (PJ-1, PJ-3, PJ-4).** Three copy changes, in ten locales, on web and in the mobile catalogue:
  - remove "No school account needed" and the parent add-plan promise until owner choice 1 is built;
  - use "Weekly plan" without "your" for plans the parent did not make;
  - make the empty state say what connecting a school does.
- **C6, screen half (TJ-5, CS-7).** In `ObjectiveMappingsPanel.tsx`:
  - mark model proposals as "AI proposal" (`mappingSource === "model"`), with the confidence as a plain label;
  - add Decline per item, calling the client Devin adds;
  - put a confirmation on "Confirm all" and on any change to a published version, saying what changes;
  - make targets at least 44 px;
  - show skill titles, not raw ids.

## Phase A: samples (no product code)

Put them in `design/samples/2026-12-classroom-sync/**`, following the D15 sample rules: embed the official logo, and run `node scripts/ci/check-official-logo.mjs` before pushing. Draw each at 390, 834, 1112 and 1440 px and in Arabic, with mobile frames where the role uses the phone, and with every state (loading, empty, failed, partial or stale, no permission, off for this school).

| Folder | What it holds |
| --- | --- |
| `teacher/` | **Classwork > Curriculum:** Draft, Published, This week and Coverage.<br>**Intake:** file, photo, paste, and LMS status with who connects it.<br>**Parse progress:** "Read by Aivo, check every unit", with the parse mode.<br>**Review editor:** unit dates.<br>**Review:** the skill decision list, with AI proposal, Confirm, Decline, Choose another skill, No match and a bulk confirmation.<br>**Publish sheet:** "replaces {version} for {class}, {n} learners, from {date}".<br>**Published detail:** applied and skipped counts.<br>**Weekly plans:** add, list, the withdraw confirmation, and choosing between two plans.<br>**My class:** what Aivo will teach each learner and why, with one learner excluded.<br>**Will-teach:** paged by class, "showing N of M".<br>**Pacing shift:** a proposal the teacher confirms.<br>**Coverage:** in the D15 support levels.<br>**Corrections.**<br>**Today:** the attention items.<br>**Phone frames:** camera intake, weekly, and read-only coverage |
| `parent/` | **Home:** the "This week in class" card per subject.<br>**Plan:** the "School plan" section beside the IEP, with sources, requests, weekly plans with authors, the home curriculum and the alignment switch.<br>**Add the school's topics:** draw it, but mark it pending owner choice 1.<br>**Progress:** the class-topic result by support level, with a table.<br>**Notice:** which school system feeds Aivo.<br>**Caregiver:** the read-only view.<br>**Phone frames:** for each |
| `therapist/` | The learner record with "This week in class"; session planning with the class topic; "how this lesson was set" for recent lessons. Phone frames |
| `case-manager/` | Supports in force as classroom instructions; accommodations delivered in aligned lessons; a topic exclusion with a named adult and a reason |
| `para/` | Today: the class topic, the learners supported with the supports in force for each, the learner's current Aivo lesson (read-only), and recording a support level in D15 words. Phone frames |
| `learner/` | The chip and panel for each source: class plan, class this week (dated), getting ready for a class topic, grade standard. Show them at three functioning levels, for teen and young registers, in low-stimulation mode and on the phone |
| `notices/` | The published-plan notice and request updates, in the D15 document layout |
| `index.html` and `README.md` | Every page, which finding and BRIEF section each answers, and which owner choice it waits for |

**Design rules.**

- **Visual system:** D1 as in D15. Ink adult actions; violet only in the learner Start and at most one other place; the blue focus ring; Inter.
- **Honesty:** every status is true. "This week", "applied", "aligned" and "follows" appear only in the states where they are true, and the sample shows the other states beside them.
- **AI content** is labelled with its source and decided by a named adult. Nothing in force changes in one tap.
- **Support levels:** did it alone, with a prompt, shown how, not yet observed (align `therapist.html` too, TH-12).
- **Naming:** one noun per object (TJ-21). Pick "Curriculum" or "Syllabus" and use it everywhere.
- **Not in the samples:** a figure Aivo has no source for, a learner's name in a URL, a streak, a tutor as a character (D12), template assets.

## Phase B: build (after the gate, behind the D15 area flags)

In the order BRIEF section 6 gives. Build new files beside the current ones. With a flag off, nothing changes.

1. **Teacher Curriculum and Review.** Rebuild the intake, review, decisions, publish, published detail, weekly, class page, will-teach and coverage on the new components. Convert the raw palette classes in the teacher folders and the planning assistant (TJ-16, TJ-6). Remove flag names and raw codes from copy (TJ-14).
2. **Parent Home, Plan and Progress.** The class-week card, the School plan section and the class-topic result (PJ-9, PJ-10, PJ-14). The alignment switch (PJ-7) and the LMS notice (PJ-8) come once the owner answers.
3. **Learner chip and panel.** Use the unit pick reason Devin carries, so "this week" returns only for dated picks.
4. **Therapist, case manager and paraprofessional views,** after the owner's answers to choices 9, 10, 14 and 15. Also: the hard-coded English in `TeamBrainSection.tsx` and `SchoolStaffChooser.tsx` (TH-9), and Teach Live's violet buttons (TH-14).
5. **Notices,** in the document layout.

Lower the ratchet counts in the same commit as each conversion, with the tool. A folder you finish goes to the strict list by the lead.

## Reports

Append to `report-codex-classroom-sync.md` at the end of each phase, with the SHARED-BRIEF headings. Include screenshots of every sample state, and the commands with their counts.
