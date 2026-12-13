# Report: Antigravity — Handwritten Math Phase 1

## 1. Commit range

- **Branch**: `integration/handwritten-math-2026-12-13`
- **Starting SHA**: `bebea5906` (baseline recorded on untouched branch head; includes merged platform Wave 1 commits and platform follow-ups `3d3e709b1` and `0e93457ac`)
- **Final work commit SHA (before this report)**: `1bb703dd9`
- **Commits in this phase (`Lane: antigravity`)**:
  - `4fe7d0ff4` — `feat(ink): unify scratch-pad point capture across web and native pads` (`HW-AG1-1`)
  - `3b4c17b7a` — `feat(ink): add session pen/palm arbitration, eraser end, adaptations, and i18n` (`HW-AG1-2`)
  - `5f176395c` — `feat(scratch-pad): wire show_work turn-in, confirm receipt, and offline resilience` (`HW-AG1-3`)
  - `359e46407` — `fix(privacy): block client stroke coordinates in analytics and crash reports` (`HW-AG1-4`)
  - `e9be971a6` — `test(handwriting): add CDP draw/turn-in Playwright spec and show_work walk sim` (`HW-AG1-5`)
  - `1bb703dd9` — `fix(handwriting): resolve Phase 1 web type errors and align mobile settle test` (returned Phase 1 web typecheck fix + `lesson-chrome.test.ts` sync)

---

## 2. Per work item

### HW-AG1-1 · One capture shape on every pad that can turn in — **Closed**

- **What changed**:
  - `packages/learner-ui/src/CanvasInk.tsx`: extended `InkPoint` with `t`, `pressure`, `tiltX`, `tiltY`, `pointerType`; read `getCoalescedEvents()` when offered; added 1.5-unit point thinning and 4,000 points/stroke + 2,000 strokes/page caps; exposed `canvasTestId`, `data-stroke-count`, and `data-last-pointer-type` while preserving AG1-5 coordinate mapping.
  - `packages/learner-ui/src/CanvasInk.test.tsx`: updated point assertions from strict `{x, y}` equality to `toMatchObject` (preserving exact `x`/`y` checks alongside the new fields).
  - `packages/learner-ui/src/CanvasInk.capture.test.tsx`: added synthetic pen/touch/mouse capture test verifying `t`, `pointerType`, `pressure`, `tiltX`/`tiltY`, coalescing, thinning, and stroke caps.
  - `apps/mobile/modules/stage-pointer/src/StagePointer.tsx`: added `TypedStagePointer` mounting the native `StagePointer` view manager when available, with a direct `View` responder fallback.
  - `apps/mobile/src/components/learner-stage/pointerInputNative.ts`: added optional `tiltX`/`tiltY` on native pointer samples.
  - `apps/mobile/src/components/ScratchPadCanvasNative.tsx`: mounted `TypedStagePointer` and recorded canonical `ScratchPadPoint` strokes (`t`, `pointerType`, `pressure`, `tiltX`, `tiltY`) with thinning and caps.
  - `apps/mobile/src/components/homeworkJourney.tsx`: mounted `TypedStagePointer` in `HomeworkScratchpadSheet` and persisted canonical `ScratchPadPoint` strokes.
  - `apps/mobile/src/__tests__/components/ScratchPadCanvasNative.capture.test.tsx`: added native pen/touch capture test proving native `StagePointer` pen events record `pointerType: "pen"`, `t`, and `pressure`.
- **Proving tests & base failure confirmation**:
  - `packages/learner-ui/src/CanvasInk.capture.test.tsx` (failed on base: points lacked `t`, `pointerType`, and `pressure`).
  - `apps/mobile/src/__tests__/components/ScratchPadCanvasNative.capture.test.tsx` (failed on base: native pad recorded every contact as `pointerType: "touch"` and did not mount `StagePointer`).
- **Could not verify**: physical Apple Pencil / S Pen hardware events on real iOS/Android devices (verified via Jest mocks of the native `StagePointer` view manager and Chromium CDP pen input).

### HW-AG1-2 · A pen behaves like a pen — **Closed**

- **What changed**:
  - `packages/scratch-pad/src/adaptation.ts`, `packages/scratch-pad/src/index.ts`, and `packages/scratch-pad/dist/adaptation.*`: enabled `palmRejection: true` by default and exported `createPenPalmArbiter()` (once a pen pointer is seen, touch is ignored for the session; pen pre-empts and discards an active touch stroke).
  - `packages/learner-ui/src/CanvasInk.tsx`, `apps/web/src/components/learner/scratch-pad/ScratchPadCanvas.tsx`: wired `createPenPalmArbiter()` and pen eraser end (`(buttons & 32) !== 0`), plus `pointerMeta` fallback for synthetic pointer events.
  - `apps/mobile/src/components/ScratchPadCanvasNative.tsx`, `apps/mobile/src/components/homeworkJourney.tsx`: wired `createPenPalmArbiter()` for native pen/palm arbitration while retaining honest `"Finger input only"` copy where stylus support is unverified.
  - `apps/web/src/components/learner/stage/StageScene.tsx`: captured the first pen stroke on the same `pointerdown` event that auto-enters ink mode (tracked through `pointermove`/`pointerup` into `strokesRef.current` and `stage_ink_strokes`).
  - `apps/web/src/components/learner/scratch-pad/ScratchPadSurface.tsx`: resolved `ScratchPadLearnerProfile` (`ageTier: "3_5"`) from `useLearnerAccessibilityProfile(learnerId)` and `props.dominantHand`, passed it to `createScratchPadSession`, and merged resolved adaptations (`highContrast`, `reducedMotion`, `leftHandedLayout`, `touchTargetPx`, `palmRejection`) onto `ScratchPadCanvas`.
  - `apps/web/messages/*.json` (all 10 locales), `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx`, `apps/web/src/components/learner/lesson-shell/HomeworkScratchpadOverlay.tsx`: replaced hard-coded English `CanvasInk` labels with `learner.lesson.canvasInk.*` i18n keys across all 10 locales.
  - Tests added: `packages/learner-ui/src/CanvasInk.pen.test.tsx`, `apps/web/src/components/learner/scratch-pad/ScratchPadPenAndAdaptations.test.tsx`, `apps/web/src/components/learner/stage/StageScene.penAutoEnter.test.tsx`, `apps/mobile/src/__tests__/components/ScratchPadCanvasNative.pen.test.tsx`.
- **Proving tests & base failure confirmation**:
  - All 4 new test files failed on base (palm touch recorded strokes after/during pen, eraser end drew instead of erasing, first pen stroke was dropped on `StageScene` auto-enter, and `ScratchPadSurface` sent no accessibility profile).
- **Could not verify**: physical palm rejection ergonomics on iPad/Android tablets.

### HW-AG1-3 · Turn in on `show_work` steps — **Closed**

- **What changed**:
  - `packages/scratch-pad/src/turn-in.ts`, `packages/scratch-pad/src/index.ts`, and `packages/scratch-pad/dist/turn-in.*` + `dist/index.*`: added `canOfferScratchPadTurnIn`, `convertInkStrokesToScratchPadStrokes`, and `createScratchPadTurnInController` (create → autosave → submit → confirm gated on `workMode` + `turnInEnabled` server switch; `scratch` stays strictly local with 0 network calls; failed autosaves keep pending payload + `seq` for retry; upload failure never blocks learner answer submission).
  - `apps/web/src/lib/api/index.ts`: updated `confirmScratchPadRecognition` to send `{ resolutionMode, correctedValue, operationId }` and return the full server confirmation including `receipt`.
  - `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx` and `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` (mount lines only): wired `show_work`/`answer_by_ink` turn-in, LJ-D6 test IDs (`work-capture`, `data-work-mode`, `data-step-id`, `turnin-canvas`, `turnin-submit`, `turnin-answer`, `turnin-confirm`, `turnin-feedback`), and preserved AG5 keyboard/switch/AAC paths.
  - `apps/mobile/src/components/homeworkJourney.tsx` (`HomeworkScratchpadSheet`) and `apps/mobile/src/screens/TutorStage.tsx` (mount lines only): wired the same turn-in controller and LJ-D6 mobile test IDs (`work-capture`, `turnin-canvas`, `turnin-stroke-count`, `turnin-submit`, `turnin-answer`, `turnin-confirm`, `turnin-feedback`), preserving switch-scan and AAC paths.
  - Tests added: `packages/scratch-pad/src/__tests__/turn-in.test.ts`, `apps/web/src/lib/api/__tests__/confirmScratchPadRecognition.test.ts`, `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.turnIn.test.tsx`, `apps/mobile/src/__tests__/components/HomeworkScratchpadSheet.turnIn.test.tsx`.
- **Proving tests & base failure confirmation**:
  - All 4 new test files failed on base (`turn-in.ts` did not exist, `confirmScratchPadRecognition` dropped `resolutionMode`/`correctedValue`/`receipt`, and neither pad offered turn-in on `show_work` steps).
- **Could not verify**: live staging round-trip against `learning-svc` with `HW-DV1-3` switch enabled (staging writes are forbidden; verified against mocked `learning-svc` in unit and Playwright CDP tests).

### HW-AG1-4 · Strokes never leave on the client side — **Closed**

- **What changed**:
  - `packages/scratch-pad/src/analytics.ts` and `packages/scratch-pad/dist/analytics.*`: expanded `FORBIDDEN_KEYS` to strip `inkStrokes`, `coordinates`, `x`, `y`, `pressure`, `tiltX`, `tiltY`, `dataUrl`, `path`, `d`, `canvas`, and redacted inline SVG path strings and `data:image/` URIs from string values.
  - `apps/mobile/src/crashReport.ts`: added linear-time `scrubHandwritingFromCrashText()` and applied it to error messages and stacks before `sanitizeClientErrorReport`.
  - Tests added: `packages/scratch-pad/src/__tests__/analytics-privacy.test.ts`, `apps/web/src/components/learner/lesson-shell/ScratchpadTurnInPrivacy.test.tsx`, `apps/mobile/src/__tests__/components/crash-report-handwriting-privacy.test.tsx`.
- **Proving tests & base failure confirmation**:
  - `analytics-privacy.test.ts` failed on base (old `sanitizeAnalyticsPayload` leaked `x`, `y`, `d`, `path`, `dataUrl`, inline SVG paths, and image data URIs).
  - `crash-report-handwriting-privacy.test.tsx` failed on base (`crashReport.ts` did not strip serialized stroke arrays, `{x, y}` points, SVG paths, or image data URIs).
  - `ScratchpadTurnInPrivacy.test.tsx` and `crash-report-handwriting-privacy.test.tsx` spy on all `console.*` calls during full turn-ins and verify zero sentinel coordinates or stroke arrays appear.
- **Could not verify**: live device Sentry/OS crash dumps outside the app's first-party reporter.

### HW-AG1-5 · Tests that draw — **Closed**

- **What changed**:
  - `e2e/tests/handwriting/harness.ts`: loopback HTTP server bundling the real `ScratchpadOverlay` + `CanvasInk` + `@aivo/scratch-pad` controller for hermetic browser testing.
  - `e2e/tests/handwriting/playwright.config.ts`: dedicated Playwright config at an iPad portrait viewport (`768×1024`, `hasTouch: true`).
  - `e2e/tests/handwriting/pad-draw-turnin.spec.ts`: 4 Chromium CDP pen/touch tests proving ≤ 2 px pen-tip alignment at iPad viewport, canonical `t`/`pointerType`/`pressure`/`tilt` capture, resting-palm and post-pen touch rejection, full LJ-D6 turn-in round-trip (`create` → `autosave` → `submit` → `confirm` → `answer` with receipt) with zero console coordinate leaks, and `scratch` / switch-off isolation.
  - `apps/mobile/src/components/homeworkJourney.tsx`: added `turnin-stroke-count` and `turnin-feedback` test IDs to complete the `lj-scratchpad-turnin-touch.yaml` contract.
  - `apps/mobile/.maestro/helpers/drive-show-work-turnin.yaml`, `apps/mobile/.maestro/helpers/settle-docked-lesson-control.yaml`, `apps/mobile/.maestro/helpers/walk-lesson-fast.yaml`, `apps/mobile/.maestro/flows/learner-lesson-complete.yaml`, `apps/mobile/src/__tests__/lesson-chrome.test.ts`: taught the lesson walk to draw, submit, state an answer, and confirm on `show_work` steps while settling `turnin-submit` and `turnin-confirm` clear of the docked Support bar on small iPhones.
  - `apps/mobile/src/__tests__/support/lesson-screen-model.ts`, `apps/mobile/src/__tests__/lesson-walk-sim.test.ts`: added `showWork` step model and simulation test across Android phone, iOS phone, and iOS tablet (`loop` and `fast+loop`).
  - `apps/mobile/.maestro/pending-fixture/lj-scratchpad-turnin-touch.yaml`: updated header comment noting that mobile test IDs are implemented and the flow awaits staging fixture provisioning before promotion out of `pending-fixture/`.
- **Proving tests & base failure confirmation**:
  - `lesson-walk-sim.test.ts` `showWork` test failed on base (`showWork loop on android phone: completed: false !== true`) and now passes across all 3 device form factors and both walk modes (18/18 tests).
  - `e2e/tests/handwriting/pad-draw-turnin.spec.ts`: 4/4 pass on real Chromium CDP at `768×1024`.
  - Unmodified `e2e/tests/lj/scratchpad-turnin.spec.ts` executed locally with `AIVO_LJ_ACCEPTANCE=1` against the loopback `ScratchpadOverlay` + `CanvasInk` harness: **1/1 passed (3.7 s)** with zero assertions modified or loosened.
- **Could not verify**: running `lj-scratchpad-turnin-touch.yaml` on physical mobile devices against staging (awaits staging fixture + lead promotion).

### Returned Phase 1 web typecheck errors (`lead-status.md`) — **Closed**

- Fixed all 5 returned web TypeScript errors (`1bb703dd9`): `ScratchPadSurface.tsx` (`ageTier: "3_5"`), `StageScene.penAutoEnter.test.tsx` (fixture types + `step` prop, removed unused `onNext`), and `ScratchpadOverlay.turnIn.test.tsx` (`as const` receipt literals). Confirmed **0 Phase 1 errors** under `pnpm --filter @aivo/web exec tsc --noEmit` (only the 6 platform Wave 1 errors remain on this branch until the platform branch fix is merged).

---

## 3. Commands run (baseline vs final)

| Command | Baseline (`bebea5906`) | Final (`1bb703dd9`) |
| --- | --- | --- |
| `cd apps/mobile && npm run lint` | 0 errors (31 warnings) | 0 errors (31 warnings) |
| `cd apps/mobile && NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | 0 errors | 0 errors |
| `cd apps/mobile && npm test` | 1,605 passed / 0 failed | 1,606 passed / 0 failed |
| `cd apps/mobile && npx jest --config jest.config.cjs` (6 touched/added handwriting & scoring suites) | n/a (new suites) | 6 suites, 24 passed / 0 failed |
| `cd apps/mobile && npm run audit:e2e && node scripts/e2e-plan.mjs` | pass | pass (322 strings matched, tags OK, budgets OK) |
| `pnpm --filter @aivo/learner-ui test` | 22 files, 1,840 passed / 0 failed | 24 files, 1,845 passed / 0 failed |
| `pnpm --filter @aivo/scratch-pad test` | 6 files, 93 passed / 0 failed | 8 files, 99 passed / 0 failed |
| `pnpm --filter @aivo/stage-runtime test` | 18 files, 209 passed / 0 failed | 18 files, 209 passed / 0 failed |
| `pnpm --filter @aivo/web exec vitest run` (8 touched/added web suites) | n/a (new suites) | 8 files, 60 passed / 0 failed |
| `pnpm --filter @aivo/web i18n:check` | 0 issues across 9 locales | 0 issues across 9 locales |
| `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit` | 6 pre-existing platform Wave 1 errors | 0 Phase 1 errors (same 6 platform Wave 1 errors only) |
| `node scripts/ci/check-handwriting-privacy.mjs` | 0 findings | 0 findings (52 handwriting source files scanned) |
| `E2E_CHROMIUM_PATH=/usr/bin/google-chrome pnpm --dir e2e exec playwright test --config=tests/handwriting/playwright.config.ts` | n/a (new suite) | 4 passed / 0 failed (5.8 s) |
| `NODE_OPTIONS="--max-old-space-size=4096" pnpm --dir e2e run typecheck` | pass | 0 errors, `typecheck-guards: OK` |
| Unmodified `e2e/tests/lj/scratchpad-turnin.spec.ts` (`AIVO_LJ_ACCEPTANCE=1`, loopback harness) | n/a (no pad test IDs on base) | 1 passed / 0 failed (3.7 s) |

---

## 4. Requests for the lead

1. **`e2e/playwright.config.ts` (`api.testIgnore`) — required before CI runs `api-lanes`**:
   - Add `/tests[\\/]handwriting[\\/]/` to the `api` project's `testIgnore` array in `e2e/playwright.config.ts` (outside Antigravity's file lane). Without this exclusion, `api-lanes` (which installs no browser binaries) will collect `e2e/tests/handwriting/pad-draw-turnin.spec.ts` and fail at Chromium launch.
   - Optionally add `pnpm --dir e2e exec playwright test --config=tests/handwriting/playwright.config.ts` to a browser CI job.
2. **`apps/web/src/lib/lesson-shell/useLessonSession.ts` (outside Antigravity's lane)**:
   - Forward `scratchPad` (and `workTurnIn` from `HW-DV1-1` `eac2c469d`) as top-level fields on the `answerLessonShellStep` POST body (`packages/lesson-shell/src/types.ts` `answerRequestSchema`), since `services/learning-svc/src/routes/lesson-shell.ts` validates top-level `body.scratchPad` / `body.workTurnIn`. Today `LessonShellClient.tsx` passes `scratchPad: payload.scratchPadReceipt` inside `response`.
3. **Wire `HW-DV1-3` server switch once Devin lands it**:
   - `LessonShellClient.tsx` and `TutorStage.tsx` currently default `turnInEnabled={false}` (rule H7). Once `HW-DV1-3` exposes the server switch on the lesson projection, confirm its field name so we can read it on web and mobile, and optionally switch `createScratchPadTurnInController` from `typed_fallback` to `HW-DV1-1`'s `stated_answer` + `confirmedInputMode`.
4. **Staging fixture for `lj-scratchpad-turnin-touch.yaml`**:
   - `apps/mobile/.maestro/pending-fixture/lj-scratchpad-turnin-touch.yaml` remains in `pending-fixture/` awaiting `MAESTRO_LJ_TURNIN_*` staging fixtures and the server switch. Once provisioned, it is ready to move into `flows/` and `scripts/e2e-journey-groups.mjs`.
5. **Native build status (`stage-pointer`)**:
   - Noted lead's verification (`f1c071339`) that no EAS native rebuild is required because `apps/mobile/modules/stage-pointer` native Swift/Kotlin code has already been compiled into builds since #528 and `HW-AG1-1` modified only the TypeScript wrapper.

---

## 5. Predicted behaviour

- **CI (`verify-static`, unit tests, web/mobile/e2e typechecks)**:
  - `check-handwriting-privacy.mjs` stays green (0 findings).
  - `@aivo/learner-ui`, `@aivo/scratch-pad`, `@aivo/stage-runtime`, `apps/mobile`, `e2e` typecheck, and `apps/web` Phase 1 files all pass cleanly.
  - Once the platform Wave 1 test-type fix merges into this branch, `pnpm --filter @aivo/web exec tsc --noEmit` goes to 0 errors total.
  - **If diagnosis is wrong**: if `e2e/playwright.config.ts` does not ignore `/tests[\\/]handwriting[\\/]/` before `api-lanes` runs, `api-lanes` will fail trying to launch Chromium for `pad-draw-turnin.spec.ts`.
- **Staging & Mobile E2E**:
  - With the `HW-DV1-3` switch off (default), learner lesson behavior is unchanged on web and mobile (`scratch` steps make zero scratch-pad network requests).
  - When a `show_work` step is served with the switch on, a learner on web or mobile can draw with pen/finger (with palm rejection on pen sessions and ≤ 2 px pen-tip alignment on iPad), turn in work, confirm their stated answer, and submit even if offline. The Maestro lesson walk (`walk-lesson-fast.yaml` + `learner-lesson-complete.yaml`) will drive `work-capture` steps without hitting docked Support.
  - **If diagnosis is wrong**: if `useLessonSession.ts` does not yet forward top-level `scratchPad` / `workTurnIn`, the learner's normal answer will still submit and score, but `learning-svc` will record `workEvidence.status = "missing"` instead of `"attached"`.

---

## 6. New gaps found and not fixed

1. **`InkLayer.tsx` internal undo stack on `StageScene` pen auto-enter**: `StageScene.tsx` captures the first pen stroke on pen-down auto-enter into `strokesRef.current` and emits `stage_ink_strokes`, so no work is lost, but `InkLayer.tsx` (not modified) keeps its own visual canvas stroke array; unifying the initial auto-entered stroke into `InkLayer`'s visual undo stack can be done in a small follow-up if desired.
2. **`turn-in.ts` confirmation mode alignment with `HW-DV1-1`**: Devin's `eac2c469d` landed `"stated_answer"` and `confirmedInputMode` alongside `"typed_fallback"` / `"switch_fallback"` while Phase 1 was concluding. Both `"typed_fallback"` and `"switch_fallback"` remain accepted by `ALLOWED_RECOURSE_MODES`, and `turn-in.ts` can adopt `"stated_answer"` + `confirmedInputMode` when wiring `HW-DV1-3`.
3. **Physical tablet stylus verification**: Apple Pencil and Android S Pen hardware pressure/tilt curves and palm rejection require verification on physical tablets once a staging build with `HW-DV1-3` enabled is available.
