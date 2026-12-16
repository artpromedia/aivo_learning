# D23: Antigravity's part in turning the new design on

From the lead. Read `SHARED-BRIEF.md` first; every rule there holds. Push to `integration/platform-redteam-2026-12-13` only. Never skip, loosen or delete a test to make a check pass. Report in `report-antigravity-wave2.md` under a heading "D23".

## Why

The owner wants every new-design switch on and the old design removed (D21). No check has run with any switch on, on any head (`evidence/switch-blockers.md`). Your part is the learner defects in your lane, the tests that prove each switched surface works, and the phone app.

An item marked "when the lead opens it" waits for the lead's line naming that area.

## 1. Learner defects first

These come before the learner switches are turned on. Both are in `cutover/pr-604-antigravity.md`:

1. **S10:** the math keypad puts a numerator's second digit in the denominator. The model is `packages/learner-ui/src/mathKeypadModel.ts`, and the same rule is in `packages/stage-engine/src/scene-engine.ts`. Also fix M7 from the same commit: an unfinished fraction can be submitted.
2. **F6:** the first-then strip and the visual timer render for no learner. Say which producer was meant to set them. If it is a service, it is Devin's, and you agree the field with Devin.

Then the rest of `cutover/pr-604-antigravity.md` in its order.

## 2. Tests with the switches on

The lead adds a CI job that runs with every new-design switch on. You write the UI specs it runs. Each spec runs in both states, and it names the switch it covers.

1. **The learner lesson.** UI specs for `AIVO_FEATURE_LEARNER_STAGE_V1` and `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, covering:
   - the bounded frame and its kill switch back to the legacy frame;
   - math input by keyboard, touch and pointer, including the S10 cases;
   - the D11 behaviour that the switch changes.

   Use the lesson fixtures that exist; ask Devin for a fixture you lack.

   **The Mobile E2E flows come first for the stage switch.** The default flows assume the old frame. `apps/mobile/.maestro/flows/deeplink-stage-homework-mode.yaml` waits for `lesson-exit`, which `TutorStage.tsx` hides when the stage is on (the lead's table, `lead-status.md`, "The owner asked for the new design to be turned on"). The phone app reads the stage switch from identity-svc at run time, so a staging line turns it on for every phone that signs in to staging, except in a tenant whose own `featureOverrides` sets it false: the tenant value wins over the environment default (`packages/feature-flags/src/tenant-flags.ts`, identity-svc `routes/feature-flags.ts`). Before a flow counts as stage-on evidence, check the resolved `learnerStageV1` for its test tenant. Find every flow that waits for an id the stage frame hides or moves. Rewrite each so it passes with the stage on, and keep it passing with the stage off. List the flows you changed. Do not delete a flow or weaken an assertion.
2. **The consoles: D14 step 7.**
   - Shell behaviour, chart and board input;
   - `e2e/tests/ui/admin-input-*.ui.spec.ts`, with condition 14;
   - each home as Codex lands it;
   - a learner's name in a home's visible text or accessible names fails the spec;
   - the sponsor console is a fourth shell with the same behaviour;
   - the platform home is tested in today's shell.
3. **The D15 areas, when the lead opens each one.** State, focus, keyboard and touch in the access frame and the two workspace shells; form and dialog behaviour; tables at 390 px. The specs are `e2e/tests/ui/adult-input-*.ui.spec.ts`. Add them after Codex lands an area's structure.

Put each new spec in "Requests for the lead" so that it is added to `e2e.yml` and to the switch-on job. You do not edit workflows.

## 3. The phone app

- **Parity per D15 area,** when the lead opens it: the sign-in, family, educator, IEP and assessment screens in `apps/mobile`, as in `one-product/mobile-parity.md`.
- **How the phone app learns a switch.** Two ways exist today:
  - the learner stage comes from identity-svc at run time, through the hook the phone app shares with the web app (`apps/web/src/hooks/useLearnerStageFlag.ts`);
  - the access screens read a build-time setting (`apps/mobile/src/accountEntry.ts:3`), and the Studio follows `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`, which is off in the store build profile (`apps/mobile/eas.json`). These change on a phone only with a store release (D19).

  Write a short proposal for the D15 areas: build-time settings per store release, or a run-time setting read the way the stage is. Give the cost of each. If the run-time option changes identity-svc's flags answer, Devin writes it as a Gate B proposal. You build nothing for it until the owner answers.
- **Native changes need a new build.** Say which of your commits change native configuration, as you did for the fonts commit.

## 4. What a device must check

D14 asks the owner for a device lane: iOS Safari with VoiceOver, Android Chrome with TalkBack, and a tablet with a hardware keyboard. Until there is one, each report says exactly what was not checked on a device. Never write a simulator result as a device result.

## Opened on 2026-12-15

**Lead, 2026-12-15: opened by the owner's answers.** The owner answered the gates on 15 Dec: "all approved" and "follow all your recommendations" (`DECISIONS.md`, D14, D15, D20, D21, D22, D23; every id in `switch-on/owner-gates.md`, "Answered by the owner, 2026-12-15").

- **D15 Phase B, areas 1, 3, 4 and 5 are open** for your tests and phone work as Codex and Devin deliver each. Areas 2, 6 and 7 wait for choice 13, the name.
- **R5 on the phone:** Devin's contract is in `report-devin-wave2.md`, "R5": when a surface submit or its recovery answers 200 with `outcome === "unreadable"` and `receiptId === null`, drop the stored operation so the next answer goes out under a new id.
- **The cutover (D21):** a minimum-version gate for the phones is to be built, and turned on only once the D19 store release is live, on the owner's line. Write its proposal first if it needs a route or a contract change.
- **Review of #607, 15 Dec 22:35 UTC: two findings on your commits `7b24f6c8` and `e72e80e4`. Check each against the code and fix with a failing test first.**
  1. `LessonShellClient.tsx:1571` and `TutorStage.tsx:1314` receive the ordinary render profile, whose producers send neither regulation flags nor the `first_then` and `visual_timer` tokens, so both widgets stay hidden in a served session. Cover the path from session to renderer. If it needs a field in a contract another service writes, that is Devin's and a Gate B line: stop and tell the lead.
  2. `StageScene.tsx:327` and `StageSceneNative.tsx:730`: the client projection omits `numericGrammar`, so a range scene offers fraction keys while the grader refuses fractions unless enabled. A correct fraction can be marked wrong.
- **No checks run on a push:** #607 is closed until the owner says all fixes are in. Your own test commands are the evidence; the lead has not yet reviewed your four commits of 15 Dec.

## Report

For each item, give:

- the commit;
- the spec or test, its result in both switch states, and the command you ran;
- what ran on a simulator, an emulator or a device;
- what you did not check.

**Lead, 2026-12-16: the close-out list for this lane is `closeout/prompt-antigravity.md`.** It was written against the branch at `bd2f8999`, item by item against the code. Where it and this file disagree, the close-out list governs; the detail of each item here still stands.
