# Handoff: Antigravity (mobile app, learner input, Maestro flows and runner)

Read `SHARED-BRIEF.md` first, then `README.md` sections 3, 5 and 6, the evidence in `evidence/math-input.md` and `evidence/mobile-e2e.md`, and `DECISIONS.md` D10 to D13 with `evidence/d13-alignment.md`. Work only on the wave the lead has opened in `lead-status.md`. Base and finding line numbers are `main` at `8771b9f1`, plus commit `dcebc06f` from `claude/busy-goldberg-upcblj` (PR #598) for the Maestro files it changed.

## Why this lane matters

A learner cannot solve math by handwriting today: ink is captured but never read, the scene ink box tells the child "Nova reads it" and then "I couldn't quite read your writing", the on-screen pad takes two digits and no fraction bar, and pen strokes land away from the pen tip on tablets. On the release side, Mobile E2E has not passed a full run since 24 October; the single flow that fails in every lane walks a generated lesson the Maestro helper cannot fully drive. This lane makes math input honest and usable, and makes the device suite able to go green without loosening anything.

## Your file lane

- `apps/mobile/**` except `apps/mobile/eas.json` and app-store metadata (lead)
- `apps/mobile/.maestro/**`, `apps/mobile/scripts/run-maestro-flows.mjs`, `apps/mobile/scripts/e2e-*.mjs` and their tests
- `packages/studio-slices/src/native/**`, `packages/scratch-pad/**`, `packages/learner-ui/src/CanvasInk.tsx`, `packages/stage-engine/**`
- Web learner input surfaces: `apps/web/src/components/learner/stage/StageScene.tsx`, `apps/web/src/components/learner/stage/SpatialWorkspace.tsx`, `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx`, `apps/web/src/components/learner/lesson-shell/HomeworkScratchpadOverlay.tsx`, `apps/web/src/components/learner/LearnerSurfaces.tsx`, `apps/web/src/components/learner/scratch-pad/**`, `apps/web/src/components/tutor-stage/TutorSurfaceRenderer.tsx` (input elements only)
- `e2e/tests/lj/scratchpad-turnin.spec.ts` and new input tests under `e2e/tests/`

`.github/workflows/mobile-e2e.yml` is the lead's; put workflow changes under "Requests for the lead".

## Wave 1: honest input, and a lesson walk that cannot meet an undrivable task

### AG1-1 · Drive every generated Studio task kind (Mobile E2E, P0 for the suite)

`learner-lesson-complete` and `-recovery` failed in every lane of every run that reached devices. `dcebc06f` fixes order tiles, grouped boards and the feedback-root guard. Still undriven, by the helper's own comment: sketch, compose, observe and free-board tasks (#1627 died on a sketch task, "Draw a square with 100 small boxes", with 0 ink marks). `packages/studio-slices/src/native/StudioWorkSurface.tsx` exposes only `ink-pad`, `cell-*`, `studio-option-N` and `studio-tile-N`; the sketch description input, compose fields and observe controls have no `testID`.

- Add stable `testID`s for every interactive element of every Studio action kind (follow the existing `studio-*` naming).
- Teach `apps/mobile/.maestro/helpers/drive-generated-studio.yaml` every kind, answering as a learner would: draw a stroke on `ink-pad`, type the learner's own short text (never resend the seed, which learning-svc holds as a clarification request), operate observe controls and free boards.
- Make `apps/mobile/src/__tests__/lesson-walk-sim.test.ts` enumerate every Studio action kind from the registry and fail when one has no driver. This is the test that fails on the base.
- Keep every assertion. Do not add retries.

### AG1-2 · Lesson-walk taps clear of the support button; device-lane evidence

In run 1629 the small-iPhone walk ended with `lesson-support-sheet` open because a tap hit the docked Support button. Centre targets before tapping and keep taps out of `lesson-support-fab-slot`. On iOS device lanes the job log prints no hierarchy when `lesson-root-welcome` never appears; add the hierarchy dump to the failure path in the helper or flow so the next failure names its state.

### AG1-3 · Runner: stuck is a product failure, and print the failing attempt's log

`apps/mobile/scripts/run-maestro-flows.mjs:132-156` classifies an attempt with no JUnit as "infrastructure" and retries it, so a walk stuck for 1,200 s costs another 1,200 s (android shard 2 lost three flows this way in run 1629). Change the classification: a timed-out attempt that produced step hierarchies reached the app and got stuck, so record it final as `product-failure: stuck at <last root>`. Keep the single retry for genuine infrastructure (no app reached, adb lost). Print the failing attempt's own `maestro.log` tail and `adb logcat -b crash` into the journal; the job log today prints only the last test directory's log, so the roughly three-minute no-verdict failures never get a name. Unit-test the classifier with recorded journals for each case.

### AG1-4 · Stop telling children the tutor reads their handwriting (MI-01, P0)

No handwriting recognition exists: `packages/stage-engine/src/ink.ts:77-81` (`StubInkAssessor` always "not assessed"), `services/math-recognizer-svc` has a rule-based provider that cannot read ink, and production sets `AIVO_HANDWRITING_PROVIDER: "none"`. Yet `apps/web/messages/en.json:7788-7789` says "Write your answer here, {tutor} reads it" and then "I couldn't quite read your writing, tap the number pad too, so I'm sure." `StageScene.tsx:567-575` routes Check through the stub, so every ink attempt fails and implies the child's writing is at fault.

- Make the ink box scratch work: "Work it out here" style copy, and do not send Check through the ink assessor. The answer comes from the pad or a typed field.
- Update the keys in all ten locales (`apps/web/messages/*.json` and the mobile catalogue); keep honest copy such as the mobile "Finger input only".
- Test: Check never calls the ink assessor, and no rendered string claims the tutor reads handwriting.

### AG1-5 · Ink lands under the pen (MI-02, MI-03, P1)

`packages/learner-ui/src/CanvasInk.tsx:158,248-252,439-442` draws into a `320 × H` viewBox at `width="100%"` with the default `preserveAspectRatio`, but maps pointer positions by the full rect width. On iPad portrait the stroke lands at about 46% of the pen's distance from the centre (computed, unverified on device). The same letterbox bug is in `apps/mobile/src/components/ScratchPadCanvasNative.tsx:25-26,68-78,331` and web `InkSurface` in `apps/web/src/components/learner/LearnerSurfaces.tsx:138-139,157-158`. Map through `getScreenCTM().inverse()` (web) or size the viewBox to the measured container (both). Unit tests: a pointer at the rect centre and at each edge maps to the matching viewBox point at three container widths.

### AG1-6 · Usable pad keys and a labelled math field (MI-09, MI-10, P2)

Scene pad keys are `h-[46px]` inside a stage scaled by width/1280 (`StageScene.tsx:265,979`), so about 14 px on a 390 px phone. Counter-scale them as the choice chips already do, or render the pad outside the scaled stage; test that keys are at least 44 px at 390 px. The tutor `math_expression` input (`TutorSurfaceRenderer.tsx:185-196`) has no associated label; give it an i18n accessible name and a format hint ("Fractions like 3/4 are OK") via `aria-describedby`.

### AG1-7 · Say what turn-in does (MI-07 interim, P1)

On math steps the scratchpad "turn in" only prefills chat (`apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:2083-2104`, mobile `apps/mobile/src/screens/TutorStage.tsx:1743-1775`). Until AG2-1 lands, label it "Send to chat" where it does not submit an answer. `LessonShellClient.tsx` is outside your lane for anything but this label; if more is needed, request it.

## Wave 2: real math input and supports (look follows Gate A)

### AG2-1 · Work mode and confirm-reading (MI-07, MI-06, P1)

Implement `packages/lesson-shell/src/work-mode.ts` in web and mobile: `show_work` and `answer_by_ink`, with the confirmed input typed, number pad, choice or spoken. On a typed-answer math step the scratchpad's typed answer becomes the step answer. Wire the confirm prompt (`ScratchPadSurface.tsx:407-466`; `confirmScratchPadRecognition` in `apps/web/src/lib/api/index.ts:6861-6865` has no caller) to show the reading or "Couldn't read it" with an editable, labelled math field that calls `/confirm`, and send the scratch-pad receipt with the lesson answer (server check at `services/learning-svc/src/routes/lesson-shell.ts:8329-8374`). The reading will say "Couldn't read it" until a recogniser exists; that is honest and still lets typed work count.

### AG2-2 · A shared math keypad (MI-08, P1)

Build one `MathKeypad` for web (`packages/learner-ui`) and native: 0-9, `/`, `.`, `−`, `( )`, a fraction template, backspace; keys of at least 44 px for adults and 64 px for learner registers per V2; i18n labels; switch-scan order. Use it in the tutor, B12, scene and SpatialWorkspace surfaces, and widen the scene answer kinds (`packages/stage-engine/src/scene-engine.ts:305-310`) to accept fractions, decimals and negatives. Follow Codex's approved keypad sample for the look; before Gate A, use existing tokens.

### AG2-3 · First-then strip and visual timer (SE-17, P2)

After Devin's DV2-4 exposes regulation supports in the shell projection, render a first-then strip and an optional visual timer in the lesson shell on web and mobile, only for learners whose profile asks for them. No countdown pressure: the timer shows elapsed or remaining time without failing the step.

### AG2-4 · Mobile pacing parity (SE-18, P2)

`shorterSteps`, `breakReminders` and `keyboardOptimized` have no mobile reader. Wire them through `apps/mobile/src/learnerProfile.tsx` so mobile behaves as web does.

### AG2-5 · Pen and palm (MI-11, MI-16, P2)

Native records every contact as `pointerType: "touch"` (`ScratchPadCanvasNative.tsx:76`); the pen-aware module in `apps/mobile/modules/stage-pointer` is not mounted. Mount it, or detect stylus through gesture-handler or Skia. On web and native, once a pen pointer is seen, ignore touch for the session and let a pen pre-empt an active touch stroke (today palm rejection is on only when `preferredInput === "pen"`, `packages/scratch-pad/src/adaptation.ts:73`). Keep the "Finger input only" copy wherever pen support is unverified on a device.

### AG2-6 · Adaptations and screen readers (MI-12, MI-13, P2)

Scratch-pad adaptations (larger targets, left-handed layout, high contrast) never apply because clients send no profile (`ScratchPadSurface.tsx:119-130`). Resolve them from the learner's accessibility settings. Replace the hard-coded English labels in `CanvasInk.tsx:87-105` with i18n keys, and announce the confirmed expression in a live region after confirm.

### AG2-7 · Tests that draw and type (MI-15, P2)

`e2e/tests/lj/scratchpad-turnin.spec.ts` is skipped unless `AIVO_LJ_ACCEPTANCE=1` and uses test ids no app renders; the Maestro flow is under `pending-fixture/`. Add Playwright tests that drive pen and touch through CDP on `CanvasInk` and `ScratchPadCanvas` (offset assertion), typed equivalence on the tutor and B12 surfaces (using Devin's DV1-4 function), and a 390 px keypad size check. Move the Maestro scratchpad flow out of `pending-fixture/` with real test ids once the fixture exists (ask the lead).

### AG2-8 · Input that adapts to every level and grade (D13, P1)

The owner's direction D13 asks that a learner at any functioning level or grade can use every lesson the models generate (`evidence/d13-alignment.md`, gaps A2, A5 and A6). Today the apps cannot apply most of the learner's presentation. Order, manipulate, draw and speak are not scan-reachable in the v1 table (`ACTIVITY_CARRIER_CAPABILITIES`); scanned equivalents exist when a client declares the `generated_actions` renderer capability (`packages/lesson-shell/src/support-wire.ts:44-48`). Web declares it (`apps/web/src/lib/lesson-shell/clientCapabilities.ts:34`); no file under `apps/mobile/src` mentions it.

- **Read the presentation.** Once Devin's DV2-9 projects it, apply it on mobile and in your web input surfaces: target size as the larger of the register floor and `minTargetPx`; one-handed layouts with controls in reach; scan delay and dwell time from the access settings rather than constants; reading load `none` and `symbols` with audio and pictures first and the read-aloud on by default; CVI presentation (plain ground, one item in focus, no clutter); and layouts that hold 2, 3, 4 or 6 choices without scrolling on a 390 px phone. Before DV2-9 lands, use the existing `RenderProfile` switches and leave the new fields behind a single adapter, so the swap is one change.
- **Scanned equivalents on mobile.** Mobile already renders `accessibleEquivalent` (`apps/mobile/src/components/lessonShellGeneratedActivity.tsx`). Confirm whether it declares `generated_actions` on prepare; if not, declare it once every equivalent (ordering, grouped placement, symbol response) is reachable by switch scanning and dwell on native, with a test per equivalent. Where a v1 plan has no equivalent, test that the server's alternate appears for switch, eye-gaze and AAC fixture learners. The web lesson-shell files (`GeneratedAccessControls.tsx`, `OrderList.tsx`) are outside your lane; ask the lead if a web change is needed.
- **Apply the registers** (`--register-*` tokens, today only in the web stage kit and band activities) to the lesson shell on web and to mobile, following Codex's approved matrix (CX1-4); until the owner approves that matrix, use the existing token values. D11's gate holds meanwhile: learner targets stay at least 64 px even where a register's floor is lower.
- **Test across presentations.** Extend `lesson-walk-sim` to walk each fixture lesson once per key presentation (standard, two choices with no reading, switch scanning, eye gaze, AAC, CVI, extended pacing with confirm) and each register, failing when a step has no reachable control. Add Playwright checks for the web input surfaces at 390 px and 1280 px.

### AG2-9 · Behaviour and input on the admin dashboards (D14, P1)

The owner wants the platform admin, district and school admin, and partner (sponsor) admin dashboards rebuilt. You own how they behave on phones and tablets, by touch, by keyboard and with a screen reader. Your full prompt is `admin-dashboards/prompt-antigravity.md`; read `admin-dashboards/BRIEF.md` first. It extends your lane, for this work only, to the admin shell behaviour, a chart interaction layer and `e2e/tests/ui/admin-input-*.ui.spec.ts`. Phase A is an interaction specification, the gaps today, a test plan and a review of Codex's samples. No product code before the gate. The mobile app gets no admin dashboard.

### AG2-10 · The lesson practice card on the phone's IEP screen (SE-03, P2)

Added by the lead on 2026-12-14, on the owner's decision of that day: option A of Devin's `proposal-lesson-evidence-on-goals.md`, which names the phone app (`lead-status.md`, "Owner decisions"). **Devin's read is on the branch (`17471398`), so start:** `GET /api/iep/goals/:goalId/lesson-context`, with the types beside `getGoalLessonContext` in `apps/web/src/lib/api/iepCanonical.ts`. `estimate` is a probability from 0 to 1; never show `reason`. It does not block the pull request.

Where the phone draws a goal's measured progress (`apps/mobile/src/screens/IepLivingCanonical.tsx`), draw the same card as the web (CX2-7 in `handoff-codex.md`), under the measured figure and never inside it: the same heading and line, the same four figures per matched skill, the same four states (`ready`, `no_lesson_data`, `unavailable` with one "try again", and nothing drawn for `not_applicable`), for staff and for the parent. The card never delays the measured figure and adds nothing to a progress status or a report. Existing tokens and components; every string in the ten locales; a component test per state. Use the meanings of Codex's catalogue keys so that the two apps say the same thing.

## D11: adaptive exploratory learner experience (owner, 2026-12-13)

Read `DECISIONS.md` D11 and the "D11" section of `lead-status.md`. Your D11 lane: native mobile and tablet parity, responsive layouts, input mechanisms, handwriting integration and accessibility.

- **D11-R11 G1 first.** `d11-coverage.md` gap G1: on mobile, generated `find-the-evidence` and `read-the-results` steps carry their passage or bars as the task's `stimulus`, but native `StudioWorkSurface` (`packages/studio-slices/src/native/StudioWorkSurface.tsx`) never renders it, and `StepVisualView` is mounted only inside ChoiceList (`apps/mobile/src/components/lessonShell.tsx:905`). Confirm it in the simulator, then show the passage or chart on the generated path, with a native test that fails today. Gaps G2 to G4 in the same file are also yours on native.
- **D11-R4 (web input surface).** Codex's `report-codex-wave2.md` requests 1 to 3 in `apps/web/src/components/learner/stage/StageScene.tsx`: mount `CloudCoachStrip` below the scaled artwork and remove the duplicate floating guide; reflow the phone prompt and response outside the scaled scene; make every learner action at least 64 px at 390 × 844 (the help controls are 34 px today). Keep every existing behavioural assertion, including the PNG-path assertion in `StageScene.choice.test.tsx`, migrated as Codex describes.
- **D11-R3.** `apps/mobile/src/components/LearnerHeader.tsx:59` shows the official logo with no accessibility label. Give it the translated label, or mark it decorative only where the same header already names Aivo, with a component test.
- **Official logo on mobile (mandatory for the mobile side of CX2-1 to CX2-3 and CX3-1).** Use the bundled `apps/mobile/assets/aivo-logo-purple.png` (and the web lane's white and dark files when a surface needs them, copied byte for byte). Never type, trace, redraw or generate it. It sits in the learner header on phone and tablet without competing with the activity.
- **The mobile Cloud Coach (CX2-4 handover).** Wire the output of `packages/brand/scripts/cloud-coach-native.mjs` into `apps/mobile/**` as Codex's handover section describes; no new dependency.
- **D11-R5, native evidence.** For each D11 screen: a phone with the path collapsed and expanded (six steps), a tablet in both orientations with all six visible, learner targets of at least 64 points, learner text of at least 18 points, contrast of at least 4.5:1, the official logo in the header and screen-reader labels. Put the commands and counts in your report, as Codex's checklist does for web.
- **Input.** Switch scanning, keyboard, AAC-style choice, voice where consent allows, and handwriting as LJ-D6 allows (turn-in plus a confirmed answer). Device runs are the lead's; prove logic with unit tests and `lesson-walk-sim`.
- **AG3** follows the D11 direction instead of the button-heavy sequential treatment wherever educational requirements permit, on Codex's components, and mounts only from the eligibility decision (AG3-3).

## Wave 3: V2 on mobile (only after Gate A, and Gate B for anything server-side)

Follow `design_handoff_aivo_studio_v15/Integration/Implementation.md` slices 2, 3, 7 and 10 on native, using the tokens and components Codex lands in Wave 2:

- **AG3-1** The four learner destinations decided in D12 (Today, Subjects, Homework help, My work, with the Calm corner always reachable; this replaces V2's Plan and Tutors tabs) in `apps/mobile/src/screens/LearnerHome.tsx` and the shared navigation registry (`packages/nav-registry`, read by `apps/mobile/src/nav.ts`), bound to real Today data. Empty, preparing, retry and offline states; no invented lessons, estimates or badges. Mobile also lacks V2's Exit and Back to my adult states (`evidence/v2-ux.md` section 2.1); add them.
- **AG3-2** The Studio frame in `TutorStage.tsx` (tutor stage) and `StudioSequence.tsx` (assigned sequence via `apps/mobile/src/lib/studioSlices/api.ts`), keeping objective, focus and completion rules. The activity must be visible above the fold on a 390 × 844 phone (the V2 prototype pushes it below; use Codex's approved fix).
- **AG3-3** Mount V2 only from the server eligibility decision (DV3-1). No client flag or query parameter authorises it.
- **AG3-5** Handwriting practice on web and native from Codex's approved sample and Devin's DV3-6 check (D12): writing lines, start dot, direction arrows, stroke capture with pressure and tilt where the stylus reports them, one named fix per attempt, and the grip model with the adult's check. Needs AG1-5 and AG2-5 first (AG2-5 is now HW-AG1-2 in the handwritten-math handoff). Unit-test stroke capture with recorded pen and touch traces.
- **AG3-6** In lessons, the Cloud Coach and the five help actions replace the tutor chat in `TutorStage.tsx` (D12); homework help keeps the conversational helper, presented by the Cloud Coach. The mobile screens that already show the coach (`Homework.tsx`, `Tutors.tsx`, onboarding and activation) move to the approved poses; that part is already yours in Wave 2 as the CX2-4 handover in the D11 section above.
- **AG3-4** Update every Maestro flow that touches a changed screen in the same commit, with new stable test ids, and extend `lesson-walk-sim` for the new templates Devin lands.

## Verification

- `cd apps/mobile && npm run lint && npm run typecheck && npm test` (baseline first)
- `pnpm --filter @aivo/learner-ui test`, `pnpm --filter @aivo/stage-engine test`, `pnpm --filter @aivo/scratch-pad test`, web unit tests for the files you touch
- `node apps/mobile/scripts/e2e-plan.mjs` for the plan and budgets after flow changes
- Maestro flows cannot be run against staging by you. Prove flow logic with `lesson-walk-sim` and the runner's unit tests.

## What a correct Wave 1 predicts

- In the next run that reaches devices, `learner-lesson-complete` either completes or fails final as `product-failure: stuck at <root>` with that root's hierarchy in the log, never as a 1,200 s timeout retried as infrastructure.
- No device lane loses later flows to a retried stuck walk.
- With Devin's pinned lesson in place, the walk meets the same task kinds in every lane.
