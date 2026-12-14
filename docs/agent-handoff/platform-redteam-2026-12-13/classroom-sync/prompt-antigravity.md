# Prompt for Antigravity: mobile, behaviour and tests for classroom sync (D16)

Hand this whole file to Antigravity.

---

You are Antigravity on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`.

**What the owner wants.** Teachers or parents give Aivo the class syllabus, and Aivo teaches what the classroom teaches each week, so the learner can follow both. The owner wants every screen of the parent, teacher, therapist and paraprofessional journeys built, coded and matching the current design.

**Your part.** Codex designs the screens and Devin supplies the pipeline and the rules. You own:

- the mobile app's side of these journeys;
- how the web screens behave, by touch, keyboard and screen reader, on a phone and on a tablet;
- the tests that prove the loop works from upload to lesson to parent.

Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `classroom-sync/BRIEF.md` in the same folder (the target, the rules, who owns what, Phase 0, the owner's choices)
3. `evidence/classroom-sync.md`, then in `evidence/classroom-sync/` the findings that name you:
   - `pipeline.md`: CS-2, CS-7, CS-9, CS-13, CS-19 and CS-21;
   - `teacher.md`: TJ-3, TJ-5 to TJ-7, TJ-11, TJ-12, TJ-14, TJ-15 and TJ-18 to TJ-20;
   - `parent.md`: PJ-2, PJ-3, PJ-7, PJ-10 to PJ-13, PJ-15, PJ-18, PJ-19, PJ-21 and PJ-22;
   - `therapy-para.md`: TH-1 (fixed by your D15 S1), TH-4 and TH-16.
4. `DECISIONS.md` D1, D11 to D13, D15 and D16, and your D15 prompt `one-product/prompt-antigravity.md`
5. The code:
   - **Mobile:** `apps/mobile/App.tsx` (role routing near `:1125`), `screens/WorkspaceHandoff.tsx`, `TeacherSyllabus.tsx`, `TeacherWeekly.tsx`, `ParentClasswork.tsx`, `Classwork.tsx`, `LearnerDetail.tsx`, `TherapistHome.tsx`;
   - **Mobile components:** `CurriculumTab.tsx`, `CurriculumEffectiveSources.tsx`, `CurriculumWeeklyPlans.tsx`, `WillTeachSection.tsx` and `teacher-syllabus/**`;
   - **Web:** `apps/web/src/components/teacher/{curriculum,weekly,will-teach}/**`, `components/parent/curriculum/**` and `components/shell/RoleAppShell.tsx`;
   - **Maestro:** the flows in `apps/mobile/.maestro/flows/` named `teacher-curriculum-*`, `parent-curriculum-*`, `deeplink-parent-curriculum-tab`, `login-therapist` and `therapist-journey`.

If the `classroom-sync` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Anything `lead-status.md` lists as blocking a pull request comes first, then your open D0 items, then your D15 Phase 0. Start D16 when the lead opens it.

## Why this lane matters here

- **Learners and the chip.** The chip a learner reads after the lesson opens is the last step of the loop. On mobile it says "From your class this week" for a guessed unit, as on web (CS-2).
- **Parents on the phone.** Mobile offers parents "Add this week's plan", and every save is refused by the server (PJ-2).
- **Support roles.** Paraprofessionals, case managers and counselors have no workspace in the app. Your D15 S1 fix (`2d8ad4ae8`) now tells them so, instead of sending them to a web page that refuses them (TH-1). Therapists get a Curriculum tab that always fails and offers Retry (TH-4).
- **Teachers on the phone.** They cannot upload a file, decide matches or see what applied (CS-13, TJ-15).
- **No test covers the whole loop.** None runs from a teacher's upload to the learner's lesson to the parent's view. No test signs in as a paraprofessional, case manager or counselor (TH-16).

## Phase 0: stop the harm (no gate needed)

Each item needs a test that fails on the base.

- **C4 (PJ-2).** Hide the parent add-plan path on mobile (`CurriculumEffectiveSources.tsx:200-217` and the weekly-plan capture), as web does, until the server admits parents (owner choice 1). The test saves as a parent against the real role rule, not a mock that accepts it, and fails on the base.
- **C7 (TJ-7, PJ-11).** Withdrawing a weekly plan, and choosing between two plans, need a confirmation. It names the week and says what lessons will follow afterwards.
  - Send the revision with the change.
  - Show a failure; never leave the old state looking current.
  - Cover the teacher and parent on web, and the parent on mobile.
- **C9 (TH-4, and a test for TH-1).**
  - Hide the mobile Curriculum tab for roles the hub refuses (`curriculum-hub.ts:273-279`; therapists today), and render a 403 as "no permission" without Retry.
  - Your D15 S1 commit `2d8ad4ae8` already routes every role outside parent, caregiver, teacher and therapist to the not-set-up message. Add a test that signs in as a paraprofessional, a case manager and a counselor and gets it, with Help and Sign out, and no "open on the web".
- **C1 and C5, mobile half.** Make Codex's copy changes render on mobile: the chip and panel say "From your class plan", the parent add-plan promise goes, and plans the parent did not make are called "Weekly plan". Check every screen that shows them.
- **C8, mobile half (TJ-14).** Hide the will-teach segment when its flag is off, and remove copy that names a flag.

## Phase A: specification and plan (no product code)

1. **Interaction specification.** Write `classroom-sync/interaction-spec.md`. For each flow, state:
   - the keyboard model, including focus order and where focus returns;
   - the touch model;
   - what a screen reader announces, and when;
   - the layout at 390, 834, 1112 and 1440 px, at 200% zoom and at 320 CSS px wide;
   - right-to-left behaviour, reduced motion and forced colours.

   The flows:
   - intake, with polling that lasts as long as the parse can (CS-21);
   - the skill decision list, with bulk confirmation;
   - the publish sheet;
   - weekly add, withdraw and choosing between plans;
   - will-teach paging;
   - corrections;
   - the class page;
   - the parent Home card and School plan;
   - the alignment switch;
   - the learner chip and panel;
   - the support-role Today.

   Use the D14 and D15 interaction specifications where the parts are the same. Tabs keep their state in the URL (TJ-18).
2. **Mobile parity map.** Write `classroom-sync/mobile-parity.md`. List every step in BRIEF section 3.2 by role, with:
   - the web route;
   - the mobile screen, or "none";
   - its state: built, partial, web handoff, refused or missing;
   - what is needed.

   Include the camera and file intake for teachers (owner choice 18). Mobile file intake needs a document picker. Name the package and its licence, and wait for the lead's approval before adding it (BRIEF rule 7).
3. **Test plan.** Write `classroom-sync/test-plan.md`, covering:
   - the hermetic UI specs per Phase B step (`e2e/tests/ui/classroom-sync-*.ui.spec.ts`), each with the Devin fixture state it needs;
   - the Maestro flows to add or change;
   - a sign-in journey per support role on web and mobile (TH-16);
   - the staging loop spec, `e2e/tests/staging/classroom-sync-loop.spec.ts`. One stage per step of the loop: intake, parse, decision, calendar, publish, lesson, chip, coverage, parent view. Each stage fails with its own name. For the lesson stage, use a pinned, certified lesson rather than one generated live, so a generation failure does not hide the loop result.
4. **Review of Codex's samples.** Read Codex's samples for interaction gaps (missing states, targets under 44 px for adults or 64 px for learners, focus traps), and add your notes to the specification.

Commit, write the Phase A section of `report-antigravity-classroom-sync.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build

Start only after `lead-status.md` says the gate passed. Work behind the area flags, after Codex lands each step's structure and Devin lands its data.

1. **Teacher Curriculum and Review.**
   - Keyboard flow for skill decisions (TJ-5); landmarks in the planning assistant (TJ-6).
   - The corrections flow (TJ-11) and the class page (TJ-12).
   - The link flow: no dead end on a failed parse, and the class kept at publish (TJ-19).
   - File pickers that accept only what the server takes (CS-19).
   - Dates and weeks in the user's locale and time zone (TJ-20).
   - On mobile: what the owner approved for choice 18 (CS-13, TJ-15).
2. **Parent Home, Plan and Progress, on mobile.**
   - The Home card, the School plan section and the class-topic result.
   - The alignment switch (PJ-7) and a week picker instead of free text (PJ-21).
   - Tab and chip semantics (PJ-19); failed reads shown as failures (PJ-15, under D15 S3).
   - The caregiver's read-only view (PJ-13).
   - The hub call that always fails for parents (PJ-22, with Devin).
   - If the owner admits parents (choice 1), the parent add-topics flow on web and mobile.
3. **Learner chip and panel,** on web and mobile.
   - It uses the unit pick reason from Devin, so "this week" appears only for a dated pick.
   - 64 px targets, low-stimulation mode, the teen and young registers, and a screen reader reading the source.
4. **Support roles.**
   - Route paraprofessionals, case managers and counselors to the shell the owner chose (D15 choice 7, D16 choice 15).
   - The therapist's "This week in class" on `LearnerDetail` and in session planning.
   - The paraprofessional's Today on the phone.
5. **Tests.** Write the hermetic specs, the Maestro flows, the support-role sign-in journeys and the staging loop spec from your plan.
   - Every hermetic spec runs in the adult browser lanes without staging.
   - The loop spec is yours to write. The lead runs it on the staging test tenant.

Every item needs a test that fails on the base and passes with your commits. Run the checks under "Verification" in `handoff-antigravity.md`, add the Phase B section to your report with exact pass and fail counts, push and stop.

## Phase C: device pass and the loop

The lead runs your loop spec on staging and gives you the result. Fix what fails in your lane, and say which stage failed and why.

On the device lane the lead provides, test these flows:

- the teacher's photo intake and coverage;
- the parent's Home card, School plan and alignment switch;
- the therapist's class week;
- the paraprofessional's Today;
- the learner chip.

Test them with:

- iOS with VoiceOver;
- Android with TalkBack;
- a tablet with a hardware keyboard.

If you have no device lane, say so and list exactly what was not checked. Do not run anything against staging yourself (SHARED-BRIEF rule 3).

## Not yours in this work

- **Codex:** components, CSS, page composition and catalogue copy, apart from mobile behaviour and routing.
- **Devin:** service routes, contracts, the resolver and the web API clients.
- **Lead:** flags, the staging tenant, workflows, baselines and the journeys inventory.

## You are done when

- A teacher can photograph a syllabus on the phone and see on the web what Aivo will teach each learner.
- A parent with only a phone sees what the class does this week and how the child did.
- Every support role signs in on web and mobile and lands somewhere it may work.
- One spec proves the whole loop on staging, and names the stage that broke when it fails.
