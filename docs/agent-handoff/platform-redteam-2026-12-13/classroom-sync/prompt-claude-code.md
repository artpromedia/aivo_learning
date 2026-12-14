# Prompt for Claude Code (lead): run classroom sync (D16)

Hand this whole file to the lead session.

---

You are the lead agent on `artpromedia/aivo_learning`, working on `integration/platform-redteam-2026-12-13`.

**What the owner wants.** Teachers or parents give Aivo the class syllabus, and Aivo teaches what the classroom teaches each week, so the learner can follow both. The owner asked for:

- a check of the parent, teacher, therapist and paraprofessional journeys around this feature;
- every screen built, coded and matching the current design;
- the work run with Codex, Devin and Antigravity on the integration branch.

**Your role.** You run it: order, gates, flags, checks, tests, integration and release. You are still the only agent that opens pull requests, runs Actions, touches staging or deploys. Production needs the owner's approval each time.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/classroom-sync/BRIEF.md`
2. `evidence/classroom-sync.md`, then the four reviews in `evidence/classroom-sync/`
3. `one-product/BRIEF.md` and `DECISIONS.md` D15, because this work sits inside the D15 workspaces and follows its rules
4. The three agent prompts in `classroom-sync/`
5. `lead-status.md`, for what is open now

The direction was written on `claude/laughing-ritchie-8qm4se`. If the integration branch lacks any commit of that branch (the `classroom-sync` folder, or later owner answers in D16), merge it first. The findings cite the integration branch at `f0d3a7ffc`, so re-read the code before acting on any of them (SHARED-BRIEF rule 8).

## What must not slip

Release blockers, anything that blocks a pull request to `main`, the D0 work and the D15 order in `lead-status.md` keep their priority. D16 Phase 0 goes after each agent's D15 Phase 0 items. D16 Phase A runs beside D15 Phase A, and its samples join the D15 gate page if they are ready in time. Do not take an agent off a release blocker without the owner's word.

## Your items

1. **Record and schedule.**
   - Add a "D16: classroom sync" section to `lead-status.md`, with each agent's place in its order.
   - Confirm the lanes in BRIEF section 5 under a "D16 lanes" heading in `SHARED-BRIEF.md`, or change them and say so.
   - Open Phase 0 and Phase A for the three agents.
2. **The flags.**
   - Add `classroomAlignmentV2` (server-only, off by default) for every change that alters lesson targeting (BRIEF rule 2).
   - Confirm that the D15 area flags `oneProductEducator` and `oneProductFamily` carry the rebuilt screens.
   - Write in `lead-status.md` how the existing flags (`classroomSync` and its children, `classroomSyncFocus`, `whyLessonPanel`, `teacherWillTeachPreview`, `holidayPlans`, `districtReadinessCenter`, `parentHomeschoolCurriculum`) sit with the new ones.
3. **A staging test tenant that can prove the loop (CS-16).** Turn the classroom-sync flags, the why-lesson panel, will-teach, holiday plans and calendar import on for one test tenant only, through `district_settings.feature_overrides` or the staging overlay, without changing other tenants. Record which you used and why.
4. **C8, the navigation rule (TJ-3, CS-9, TJ-14).**
   - Make a destination whose flag is off leave the navigation: `RoleAppShell` passes no `isVisible` today.
   - Link `/teacher/weekly` from the syllabus page.
   - Antigravity hides the mobile will-teach segment when its flag is off.
   - Add the routes to the journeys inventory (`pnpm journeys:inventory:write`).
5. **Extend the checks before anyone rebuilds.** Make sure the design ratchets and the copy count cover these folders:
   - `apps/web/src/components/teacher/{curriculum,classroom-sync,weekly,will-teach,objective-coverage}`;
   - `components/planning-assistant`;
   - `components/parent/{curriculum,holiday}`;
   - `components/classroom-sync` and `components/curriculum-truth`;
   - `components/oversight`;
   - `components/brain-clone`;
   - `components/adult-workspace`.

   Add any that are missing at today's counts. Each folder goes to the strict list when Codex converts it.
6. **Phase 0 review.** Check C1 to C9 as they land: each has a test that fails on the base. Run the tests of C2, C3, C4, C7 and C9 yourself.
7. **The Phase A review and the gate.**
   - Check Codex's samples against BRIEF section 3.2 (every role, every step, web and mobile, four widths, Arabic, every state).
   - Check Devin's pipeline map and Gate B proposals, and Antigravity's specification, parity map and test plan.
   - Put the samples and the 20 choices in BRIEF section 8 on the D15 gate page, or a page of their own, with the recommendation first. Choice 1 goes first: it reverses the owner's earlier default O16.
8. **Record the answers in `DECISIONS.md` D16, in the owner's words, with what each changes.** Answers to choices 1, 4, 8, 10 and 15 change who may do what. Each needs its own tests before Phase B builds on it.
9. **Phase B integration, in the order of BRIEF section 6.**
   - Integrate after each step, with the full checks and the adult browser lanes.
   - Keep `classroomAlignmentV2` off outside staging.
   - Refresh visual baselines from the approved build only.
10. **The loop on staging (Phase C).** Antigravity's `e2e/tests/staging/classroom-sync-loop.spec.ts` runs on the test tenant. Wire it into the journey-evidence job as its own lane, so a failure names its stage: intake, parse, decision, calendar, publish, lesson, chip, coverage or parent view. It must not depend on a live generated lesson passing every gate. Use a pinned, certified lesson for the lesson stage, as the Focus work learned.
11. **Release.**
    - Pull request to `main` under the usual rules, then production with the owner's approval at each step.
    - Turning `classroomAlignmentV2` on in production is its own owner decision, with the counters (CS-17) in place first.
    - Remove the duplicates after one release without rollback: the dead teaching preview (TJ-24), the dead tutor-named alignment code (CS-22) and the unused allowlist entries.

## What to tell the owner, and when

- **When Phase 0 lands:** what is now honest for learners, teachers and parents, and that choice 1 decides whether parents can add the school's topics.
- **When Phase A is in:** the gate page and the 20 choices.
- **When the loop passes on staging:** the run, and what turning `classroomAlignmentV2` on would change for real learners.

## Reports

Write your own section in `lead-status.md` after each phase: what you checked, the commands and their counts, and anything not checked.
