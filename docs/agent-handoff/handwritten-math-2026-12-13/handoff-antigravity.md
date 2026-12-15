# Handoff: Antigravity (handwriting capture, stylus support and submission)

Read `README.md` in this folder first (the decision, what exists, the privacy gaps, rules H1 to H7), then `lead-status.md`, then the hard rules in `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`. Do only the phase `lead-status.md` opens for you. Line numbers cite `integration/platform-redteam-2026-12-13` at `9c35559d`; your Wave 1 commits `fb56bd69` (honest ink copy) and `2b200afd` (ink under the pen) are already in that tree.

## Why this lane matters

A child who writes `3/4` with a pencil on an iPad today gets scratch work and nothing more: the lesson pad records x and y only, nothing turns the work in, and native records every pen contact as a finger. Under LJ-D6 the child should be able to write the working, turn it in, and give the answer with the step's normal input, so the work reaches their teacher and parent and the answer counts. Your lane is everything between the pen tip and the server: what is captured, how a pen behaves, how work is turned in, and that it never leaks on the way.

## Your file lane

Everything in your platform handoff lane (`docs/agent-handoff/platform-redteam-2026-12-13/handoff-antigravity.md`), plus for this workstream:

- `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx` and `HomeworkScratchpadSheet` in `apps/mobile/src/components/homeworkJourney.tsx`, the lesson pads' turn-in
- In `apps/web/src/lib/api/index.ts`, only the scratch-pad client functions (`createScratchPadSession` through `confirmScratchPadRecognition`, around lines 6834-6876)
- `LessonShellClient.tsx` (web) and `TutorStage.tsx` (mobile): only the lines that mount the pad and pass its turn-in result to the step answer
- `apps/mobile/modules/stage-pointer/**`
- New tests under `e2e/tests/handwriting/` and `apps/mobile/.maestro/` for these flows

Not yours: the feedback, correction and step-feedback components (Codex builds them in `apps/web/src/components/learner/handwriting/**` and `apps/mobile/src/components/handwriting/**`; you mount them), services and contracts (Devin), `apps/mobile/eas.json`, workflows and the BFF allowlist (lead).

## Phase 1: capture everything a turn-in needs, and turn work in

### HW-AG1-1 · One capture shape on every pad that can turn in

The server and the reader expect the scratch-pad point (`packages/scratch-pad/src/types.ts:130-148`: `x`, `y`, `t` in milliseconds since the stroke started, optional `pressure`, `tiltX`, `tiltY`, and `pointerType` of touch, pen or mouse). Only web `ScratchPadCanvas` records that today.

- **Web lesson pad.** `CanvasInk` emits `{x, y}` only (`packages/learner-ui/src/CanvasInk.tsx:323` onward). Record `t`, `pressure`, tilt and `pointerType`, and read coalesced events where the browser offers them. Keep your AG1-5 mapping.
- **Native.** `ScratchPadCanvasNative` records every contact as `touch` (`apps/mobile/src/components/ScratchPadCanvasNative.tsx:97`). The pen-aware native view in `apps/mobile/modules/stage-pointer` is written (`apps/mobile/modules/stage-pointer/ios/StagePointerView.swift:25-38`; Android `apps/mobile/modules/stage-pointer/android/src/main/java/com/aivo/stagepointer/StagePointerView.kt:30-41`) but not mounted; the shipped path is a PanResponder that reports `unknown` (`apps/mobile/modules/stage-pointer/src/StagePointer.tsx:18`). Mount the native view for the pads that can turn in. It is a module already in the repo, so no new dependency; it does need a native build, so tell the lead which EAS profile must rebuild.
- Respect the existing limits: 4,000 points per stroke, 2,000 strokes per page, thinning below 1.5 units, 512 KB per autosave (`packages/scratch-pad/src/stroke-model.ts`, `autosave.ts`).
- **Tests:** feed synthetic pointer streams (pen, touch, mouse) to each pad and assert the recorded points carry `t`, `pointerType` and, for pen, pressure. Native: a jest test that a pen event from the module becomes `pointerType: "pen"`. Each test fails on the base.

### HW-AG1-2 · A pen behaves like a pen (absorbs AG2-5 and the ink parts of AG2-6)

- Once a pen pointer is seen, ignore touch for the session, and let a pen pre-empt an active touch stroke. Reuse the arbiter in `packages/stage-runtime/src/learner/ink.ts:102-119`. Today palm rejection is on only when `preferredInput === "pen"` (`packages/scratch-pad/src/adaptation.ts:73`).
- Map the pen's eraser end (`buttons & 32`) to the eraser on web.
- The first pen stroke must not be lost when the stage enters ink mode on pen-down (`StageScene.tsx`, the auto-enter handler; check whether the first stroke starts on the same event).
- Apply the learner's adaptations (larger targets, left-handed layout, high contrast) from their accessibility settings instead of the missing profile (`ScratchPadSurface.tsx:119-130`), and replace the hard-coded English labels in `CanvasInk.tsx:87-105` with i18n keys.
- Keep "Finger input only" wherever pen support is unverified on a device.
- **Tests:** a resting palm (touch) followed by a pen stroke records the pen stroke and not the palm; a pen interrupting a touch stroke ends the touch stroke; eraser end erases.

### HW-AG1-3 · Turn in on `show_work` steps (absorbs AG2-1 without the reading)

Under LJ-D6, the learner turns in the ink and gives the answer through the step's normal input. Build that on the web lesson pad (`ScratchpadOverlay`) and the mobile lesson sheet:

1. Read the step's work mode (`inferDefaultWorkModeForStep`, `packages/lesson-shell/src/compose.ts:144`; contract `work-mode.ts:20-73`). Offer **Turn in** only on `show_work` and `answer_by_ink` steps, and only when Devin's server switch (HW-DV1-3) says turn-in is on for this learner. On `scratch` steps the pad stays on the device as today (`ScratchpadOverlay.tsx:26`, rule H6).
2. On Turn in: create a scratch-pad session, autosave, submit (`services/learning-svc/src/routes/scratch-pad.ts:258,526,532`) through the BFF.
3. The learner gives the answer with the step's own input (number pad, typed field, choice or speech). Then confirm with the mode Devin specifies for "answer stated, no reading" (HW-DV1-1), and send the scratch-pad receipt with the lesson answer (`lesson-shell.ts:7889`; the route verifies it at `:8358`). Fix `confirmScratchPadRecognition` (`apps/web/src/lib/api/index.ts:6861`), which sends only the recognition id and drops the receipt.
4. If the upload fails or the device is offline, keep the work locally, retry with the same autosave sequence, and **still let the answer submit**. The work is evidence; it must never block the child.
5. Switch, eye-gaze and AAC learners never have to write (rule H4). Keep the AG5 turn-in paths working.
6. Before Gate H1, use existing tokens and the current pad layout; follow Codex's approved samples after it.

**Tests:** on a `show_work` step, Turn in calls create, autosave and submit, then the answer route receives the receipt; on a `scratch` step no network call carries strokes; with the switch off, no Turn in is offered; an upload failure still submits the answer.

### HW-AG1-4 · Strokes never leave on the client side

- No stroke, point or rendering in client logs, analytics events, Sentry breadcrumbs or crash reports, on web or mobile. Turn-in analytics carry counts only (the server already sanitises its audit details, `scratch-pad.ts:251`).
- **Test:** capture every analytics and logging call during a turn-in and assert none contains coordinates or the strokes array.

### HW-AG1-5 · Tests that draw (absorbs the ink parts of AG2-7)

- Playwright with CDP pointer input, pen and touch, on the lesson pad at an iPad viewport: the stroke lands under the pointer, Turn in round-trips against a mocked learning-svc.
- `e2e/tests/lj/scratchpad-turnin.spec.ts` expects test ids no app renders (`work-capture`, `turnin-*`, `data-work-mode`). Render them on the real pad and make the spec pass with its acceptance flag; do not loosen it.
- Move `apps/mobile/.maestro/pending-fixture/lj-scratchpad-turnin-touch.yaml` out of `pending-fixture/` with real test ids once the lead provides the fixture, and extend `lesson-walk-sim` so the walk can turn in on a `show_work` step.

## Phase 2: show the reader's proposal (after Gate H2)

### HW-AG2-1 · Ask for a reading and confirm the learner's choice

After submit, call recognize through the BFF. Mount Codex's feedback and correction component with the result. Confirm with the mode the learner chooses (`confirm_interpreted`, `correct_text`, `typed_fallback`, `switch_fallback`, `rewrite_ink`; `scratch-pad.ts:143-149`). Show "Reading…" for at most the wait Codex's design sets, then fall back to the normal input with honest copy. `not_available` from the reader is not an error: the step goes on with the normal input.

### HW-AG2-2 · Native and web mounting, flows

Mount Codex's native and web components with stable test ids, and add the Maestro and Playwright flows for read, correct and rewrite.

## Phase 3

Render the step feedback Codex designs from Devin's analysis, only where Gate H3 allows it.

## Verification

- `cd apps/mobile && npm run lint && npm run typecheck && npm test` (baseline first)
- `pnpm --filter @aivo/learner-ui test`, `pnpm --filter @aivo/scratch-pad test`, `pnpm --filter @aivo/stage-runtime test`, web unit tests for the files you touch, `pnpm --filter @aivo/web i18n:check`
- The new Playwright specs locally against a mocked backend. You cannot run Maestro against staging; prove flow logic with `lesson-walk-sim`.

## What a correct Phase 1 predicts

- A pen on a tablet browser records strokes with `pointerType: "pen"`, times and pressure; a resting palm leaves no mark.
- On a `show_work` step with the switch on, a turned-in pad shows up on the teacher's and parent's work pages with the step and the confirmed answer; with the switch off, nothing changes for learners.
- No log line, analytics event or error report from a client contains point coordinates.
