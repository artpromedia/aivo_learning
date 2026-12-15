# Wave 1 report: Antigravity lane

Date: 2026-12-13
Branch: `integration/platform-redteam-2026-12-13`

## 1. Commits

- **Starting SHA (untouched baseline):** `679df32bd2d6e3b35b87dfe7cadf20152fe3d5ab`
- **Last code commit before this report:** `32343a7d8`
- **Wave 1 commits (oldest to newest):**
  - `00ad7d589` — `feat(mobile-e2e): drive every generated studio task kind in lesson walk` (AG1-1)
  - `054f281e5` — `fix(mobile-e2e): keep lesson taps clear of support bar and dump welcome state` (AG1-2)
  - `58e5c9f92` — `fix(mobile-e2e): classify stuck walks as product failure and record per-attempt failure logs` (AG1-3)
  - `fb56bd69a` — `fix(learner-input): make stage ink scratch work and stop claiming handwriting is read` (AG1-4)
  - `2b200afdf` — `fix(learner-input): map SVG ink pointers through CTM and measured viewBox` (AG1-5)
  - `b34a11c98` — `fix(learner-input): keep stage pad keys >=44px at 390px and label math_expression input` (AG1-6)
  - `ebd675ef5` — `fix(learner-input): label scratchpad turn-in Send to chat when it only prefills chat` (AG1-7)
  - `32343a7d8` — `test(mobile-e2e): sync lesson-chrome static contract assertions with AG1-1 and AG1-2` (AG1-1/AG1-2 static contract sync)
  - This report commit (`docs(handoff): add Antigravity Wave 1 report`) is the final Wave 1 commit on `integration/platform-redteam-2026-12-13`.

## 2. Per work item

### AG1-1 · Drive every generated Studio task kind
- **Status:** Closed (`00ad7d589`, `32343a7d8`).
- **What changed:**
  - `packages/studio-slices/src/native/StudioWorkSurface.tsx`: added stable `studio-*` `testID`s across all 7 `STUDIO_ACTIONS` (`studio-sketch-description`, `studio-compose-field-<index>`, `studio-free-board`, `studio-board-piece-<index>`, ``cell-${id}``, `studio-model-dec/input/inc-<index>`, `studio-model-record`, `studio-model-reset`, `studio-observe-report`, `studio-observe-option-<index>`, `studio-observe-support-<level>`, `studio-observe-note`) via a module-level `StudioResponseField` component.
  - `packages/studio-slices/src/native/StudioSymbolField.tsx`: forwarded optional `testID` prop onto the underlying `TextInput`.
  - `apps/mobile/.maestro/helpers/drive-generated-studio.yaml`: added learner-like drivers for `sketch` (swipe on `ink-pad` + type learner description), `compose`, `model`, `observe`, and free 6×4 `board` alongside `mark`, `order`, and grouped `board`, plus retry-revision paths after `studio-revise`.
  - `apps/mobile/src/__tests__/support/maestro-sim.ts`: added simulator support for `swipe.from`, `inputText`, `eraseText`, `hideKeyboard`, and `centerElement` tracking.
  - `apps/mobile/src/__tests__/support/lesson-screen-model.ts`: modelled all 7 `STUDIO_ACTIONS` including `studioResponseFacts` blank-sketch / unchanged-compose clarification holds.
  - `apps/mobile/src/__tests__/lesson-walk-sim.test.ts`: enumerated `STUDIO_ACTIONS` directly from `packages/lesson-shell/src/generated-activity-contract.ts` and required every action kind to complete on Android, iOS phone, and tablet with `heldSends === 0`.
  - `apps/mobile/src/__tests__/lesson-chrome.test.ts`: updated the `drive-generated-studio.yaml` static check to allow fixed learner-written `inputText` strings (while still forbidding `text:`, `correct`, and dynamic `${...}` expressions).
- **Test that proves it:** `apps/mobile/src/__tests__/lesson-walk-sim.test.ts` (`every Studio action kind in the registry has a working driver in drive-generated-studio.yaml`). Confirmed failing on the base (14 pass, 1 fail: `sketch`/`compose`/`model`/`observe`/`free-board` did not complete before the fix), passing after (`15/15`, then `17/17` with AG1-2).
- **What could not be verified:** Live Maestro execution against staging emulators/simulators (outside sandbox per shared rule 3).

### AG1-2 · Lesson-walk taps clear of the support button; device-lane evidence
- **Status:** Closed (`054f281e5`, `32343a7d8`).
- **What changed:**
  - `apps/mobile/.maestro/helpers/wait-for-lesson-welcome.yaml`: new helper waiting on `lesson-root-(welcome|error-recoverable)` within the 120 s prepare budget, taking `lesson-welcome-missing` screenshot if welcome did not appear, then running explicit `assertNotVisible: lesson-root-error-recoverable` and `assertVisible: lesson-root-welcome` so failure hierarchies are always emitted.
  - `apps/mobile/.maestro/helpers/settle-docked-lesson-control.yaml`: expanded the docked-Support settle regex to include `lesson-speak-attest`, `lesson-scene-attest`, and `lesson-move`.
  - `apps/mobile/.maestro/helpers/walk-lesson-fast.yaml`: added `centerElement: true` before tapping `lesson-choice-1`.
  - `apps/mobile/.maestro/helpers/drive-generated-studio.yaml`: added `centerElement: true` before tapping `grouped-board-.*-group:0`, `grouped-board-.*-group:1`, and `studio-option-1..4`.
  - `apps/mobile/.maestro/flows/learner-lesson-complete.yaml`: delegated welcome wait to `wait-for-lesson-welcome.yaml`, added `settle-docked-lesson-control.yaml` before `lesson-next` (in addition to after it), and centred `lesson-choice-1` on retry.
  - `apps/mobile/.maestro/flows/learner-lesson-complete-recovery.yaml`: same welcome wait, pre-`lesson-next` settle guard, and choice centring.
  - `apps/mobile/src/__tests__/lesson-walk-sim.test.ts`: added two tests covering small-iPhone `dockedMidControl` overlap and `wait-for-lesson-welcome.yaml` delegation.
  - `apps/mobile/src/__tests__/lesson-chrome.test.ts`: synced the expanded `settle-docked-lesson-control.yaml` regex and the recovery flow's `notVisible: lesson-finish-armed` block regex.
- **Test that proves it:** `apps/mobile/src/__tests__/lesson-walk-sim.test.ts` (`small-iPhone walk keeps every tap clear of lesson-support-fab-slot` and `both lesson flows wait for lesson-root-welcome through wait-for-lesson-welcome.yaml`). Confirmed both failed on the base (15 pass, 2 fail), passing after (`17/17`).
- **What could not be verified:** Physical iOS small-iPhone device run and `.github/workflows/mobile-e2e.yml` `ios-device-e2e` job-log printing (workflow is in the lead's lane; see Section 4).

### AG1-3 · Runner: stuck is a product failure, and print the failing attempt's log
- **Status:** Closed (`58e5c9f92`).
- **What changed:**
  - `apps/mobile/scripts/run-maestro-flows.mjs`: classified timed-out attempts with no JUnit verdict but with step hierarchy JSON files as final `classification: "product-failure"` (`failureMessage: "product-failure: stuck at <lastRoot>"`, never retried) while keeping the single retry for genuine infrastructure failures (no step hierarchy or `INFRA_SIGNATURES`/`LAUNCH_INFRA_SIGNATURES`); added `readAttemptDebugArtifacts`, `extractLastRootFromHierarchy`, `formatHierarchyDigest`, `sanitizeMaestroLogTail` (strips `Inputting text` and redacts PIN/password keys), and `captureAdbCrashLog` (fast `adb devices` guard before `adb logcat -b crash -d`), recording `debugDir`, `lastRoot`, `hierarchyDigest`, `maestroLogTail`, and `adbCrashLog` on every non-passing `attempt` and failed `flow-final` journal record.
  - `apps/mobile/src/__tests__/run-maestro-flows.test.ts`: added classifier matrix test and two end-to-end fake-Maestro runner tests for stuck walks and per-attempt failure log isolation.
- **Test that proves it:** `apps/mobile/src/__tests__/run-maestro-flows.test.ts` (3 new tests). Confirmed all 3 failed on the base (28 pass, 3 fail: stuck walk returned `"infrastructure"` and retried twice; failing attempt fields absent), passing after (`31/31`), alongside `scripts/ci/__tests__/e2e-lane-result.test.mjs` (`8/8`).
- **What could not be verified:** Live Android emulator crash-buffer capture via `adb logcat -b crash -d` (no emulator attached in sandbox; tested via injectable `captureCrashLog`).

### AG1-4 · Stop telling children the tutor reads their handwriting (MI-01, P0)
- **Status:** Closed (`fb56bd69a`).
- **What changed:**
  - `apps/web/src/components/learner/stage/StageScene.tsx`: removed `StubInkAssessor` import/instance and its `runCheck` branch, kept `checkDisabled` gated on `state.entry === ""` (so scratch ink alone never arms Check), and passed `answerBoxLabel={t("inkBox")}` without `{tutor}`.
  - `apps/web/messages/{en,es,fr,de,pt,ar,hi,ja,ko,zh}.json`: updated `learner.lesson.stage.inkBox` and `inkFallback` in place across all 10 locales to honest scratch-work copy; kept mobile's `"Finger input only"` intact.
  - `apps/web/src/components/learner/stage/StageScene.inkHonesty.test.tsx`: new jsdom test verifying Check never calls `StubInkAssessor`, remains disabled on ink-only strokes, renders no handwriting-reading claim, and all 10 locales + mobile honest copy pass.
- **Test that proves it:** `apps/web/src/components/learner/stage/StageScene.inkHonesty.test.tsx`. Confirmed both tests failed on the base (rendered `"Write your answer here, Nova reads it"` and `{tutor}` in `en.json`), passing after (`2/2`) with `i18n:check` at 0 issues.
- **What could not be verified:** Visual layout check in a live browser.

### AG1-5 · Ink lands under the pen (MI-02, MI-03, P1)
- **Status:** Closed (`2b200afdf`).
- **What changed:**
  - `packages/learner-ui/src/CanvasInk.tsx`: exported `mapSvgClientPoint` using `svg.getScreenCTM().inverse()` with exact `xMidYMid meet` fallback, observed SVG container width via `ResizeObserver` to size `viewBox`, and routed `pointFromEvent` through `mapSvgClientPoint`.
  - `packages/learner-ui/src/CanvasInk.test.tsx`: added pointer-to-viewBox test probing centre and all 4 edges at 3 container widths (`320`, `690`, `960`).
  - `apps/mobile/src/components/ScratchPadCanvasNative.tsx`: exported `mapNativePointToViewBox` (`xMidYMid meet` math), sized `<Svg viewBox>` and template guides to the measured container layout (`viewBoxW × viewBoxH`), and routed `toCanvas` through `mapNativePointToViewBox`.
  - `apps/mobile/src/__tests__/components/ScratchPadCanvasNative.mapping.test.tsx`: new Jest test verifying `viewBox` sizing and centre + 4 edge mappings at 3 container widths (`375`, `768`, `1024`).
  - `apps/web/src/components/learner/LearnerSurfaces.tsx`: exported `mapInkSvgClientPoint` (`getScreenCTM().inverse()` + `xMidYMid meet` fallback), observed SVG width via `ResizeObserver` in `InkSurface`, and wired `xy()` through `mapInkSvgClientPoint`.
  - `apps/web/src/components/learner/LearnerSurfaces.inkMapping.test.tsx`: new Vitest jsdom test verifying centre + 4 edge mappings at 3 container widths (`360`, `690`, `1024`).
- **Test that proves it:** All three tests confirmed failing on the base (`CanvasInk`: `x: 86` instead of `0` at width 690; `ScratchPadCanvasNative`: `viewBox` stuck at `0 0 800 500`; web `InkSurface`: `y: 60` instead of `0` at width 360), all passing after (`16/16`, `3/3`, `1/1`).
- **What could not be verified:** Physical iPad/tablet stylus hit accuracy on hardware.

### AG1-6 · Usable pad keys and a labelled math field (MI-09, MI-10, P2)
- **Status:** Closed (`b34a11c98`).
- **What changed:**
  - `apps/web/src/components/learner/stage/StageScene.tsx`: rendered the numeric answer pad unscaled (`minHeight: 48`, `minWidth: 44`) directly below the scaled stage when `scale * 46 < 44` (narrow viewports such as 390 px phones) and counter-scaled in-stage pad keys (`Math.max(46, Math.ceil(44 / scale))`) otherwise.
  - `apps/web/src/components/learner/TutorSurfaceRenderer.tsx` (note: actual path differs from handoff's `components/tutor-stage/TutorSurfaceRenderer.tsx`, rule 8): associated `<label htmlFor={inputId}>` and `aria-describedby={hintId}` on the `math_expression` `<input>` using i18n keys `mathExpressionLabel` and `mathExpressionHint` (input elements only).
  - `apps/web/messages/{en,es,fr,de,pt,ar,hi,ja,ko,zh}.json`: added `learner.lesson.stage.mathExpressionLabel` and `mathExpressionHint` (`"Fractions like 3/4 are OK"` in `en.json`) across all 10 locales.
  - `apps/web/src/components/learner/stage/StageScene.padSize.test.tsx`: new test verifying every pad key has effective rendered height `>= 44` px at `390` px host width and submits pad input.
  - `apps/web/src/components/learner/TutorSurfaceRenderer.mathInput.test.tsx`: new test verifying `id`, `<label htmlFor>`, `aria-describedby` format hint, and all 10 locale entries.
- **Test that proves it:** Both new test files confirmed failing on the base (`StageScene.padSize`: `14.015625 < 44`; `TutorSurfaceRenderer.mathInput`: empty `id` and missing locale keys), passing after (`1/1`, `2/2`) with `i18n:check` at 0 issues.
- **What could not be verified:** Rendered visual spacing in a real mobile browser viewport.

### AG1-7 · Say what turn-in does (MI-07 interim, P1)
- **Status:** Closed (`ebd675ef5`).
- **What changed:**
  - `apps/web/messages/{en,es,fr,de,pt,ar,hi,ja,ko,zh}.json`: added `learner.lesson.scratchpadTurnIn.sendToChat` (`"Send to chat"`) and `sentToChat` (`"Sent to chat."`) across all 10 locales.
  - `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.tsx`: added `submitsAnswer = true` prop; switched button label, switch-scan target label, and status notice to `sendToChat`/`sentToChat` when `false`.
  - `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx`: passed ONLY `submitsAnswer={step.kind === "ink" || step.kind === "speak" || step.kind === "intake"}` on `<ScratchpadOverlay>` (staying within the narrow AG1-7 exception).
  - `apps/mobile/src/components/homeworkJourney.tsx`: added `submitsAnswer = true` prop to `HomeworkScratchpadSheet` switching button label, `ScanTarget` label, and status notice when `false`.
  - `apps/mobile/src/screens/TutorStage.tsx`: passed `submitsAnswer={session.step?.kind === "ink" || session.step?.kind === "speak" || session.step?.kind === "intake"}` to `<HomeworkScratchpadSheet>`.
  - `apps/web/src/components/learner/lesson-shell/ScratchpadOverlay.turnInLabel.test.tsx` & `apps/mobile/src/__tests__/components/ag5-mobile-access.test.tsx`: added web and mobile tests verifying `"Send to chat"` vs `"Turn in work"`, callsite wiring, and all 10 locales.
- **Test that proves it:** Both web (`ScratchpadOverlay.turnInLabel.test.tsx`) and mobile (`ag5-mobile-access.test.tsx`) tests confirmed failing on the base (rendered `"Turn in work"` when `submitsAnswer={false}`), passing after (`2/2` web, `5/5` mobile) with `i18n:check` at 0 issues.
- **What could not be verified:** End-to-end live lesson session turn-in flow against staging.

## 3. Verification commands (baseline vs final)

| Command | Baseline (`679df32b`) | Final (`32343a7d8`) |
| --- | --- | --- |
| `cd apps/mobile && npm run lint` | 0 errors, 31 warnings (exit 0) | 0 errors, 31 warnings (exit 0) |
| `cd apps/mobile && NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | 0 errors (exit 0) | 0 errors (exit 0) |
| `cd apps/mobile && npm test` | 1598 passed, 0 failed | 1605 passed, 0 failed |
| `cd apps/mobile && npx jest --config jest.config.cjs src/__tests__/components/ag5-mobile-access.test.tsx src/__tests__/screens/learner-surfaces-submit.test.tsx src/__tests__/components/ScratchPadCanvasNative.mapping.test.tsx` | 2 suites, 5 passed, 0 failed (before new mapping test) | 3 suites, 9 passed, 0 failed |
| `node apps/mobile/scripts/e2e-plan.mjs` | exit 0 (`plan_digest=7d857906…`) | exit 0 (`plan_digest=7d857906…`) |
| `node apps/mobile/scripts/audit-maestro-flows.mjs` | exit 0 (322 strings matched) | exit 0 (322 strings matched) |
| `node apps/mobile/scripts/lint-maestro-tags.mjs` | exit 0 | exit 0 |
| `pnpm --filter @aivo/learner-ui test` | 22 files, 1839 passed, 0 failed | 22 files, 1840 passed, 0 failed |
| `pnpm --filter @aivo/stage-engine test` | 6 files, 47 passed, 0 failed | 6 files, 47 passed, 0 failed |
| `pnpm --filter @aivo/scratch-pad test` | 6 files, 93 passed, 0 failed | 6 files, 93 passed, 0 failed |
| `pnpm --filter @aivo/web exec vitest run <touched + new suites>` | 6 files, 41 passed, 0 failed | 11 files, 49 passed, 0 failed |
| `pnpm --filter @aivo/web i18n:check -- --namespaces learner` | 0 issues across 9 locales | 0 issues across 9 locales |
| `node --test scripts/ci/__tests__/e2e-lane-result.test.mjs` | — | 8 passed, 0 failed |

## 4. Requests for the lead

1. **`.github/workflows/mobile-e2e.yml` (`ios-device-e2e` job):** L1-1 (`bf4e4730`) already wired the AG1-3 journal fields (`lastRoot`, `debugDir`, `hierarchyDigest`, `maestroLogTail`, `adbCrashLog`) into both shard `Surface Maestro failure evidence` steps (`android-e2e` and `ios-e2e`). Please also add a matching `Surface Maestro failure evidence in the job log` step (calling `scripts/ci/print-failed-attempts.mjs`) to `ios-device-e2e` (around lines 5251–5259 on base), which currently has no failure-evidence printing step.
2. **Handoff path note (rule 8):** `TutorSurfaceRenderer.tsx` lives at `apps/web/src/components/learner/TutorSurfaceRenderer.tsx`, not `apps/web/src/components/tutor-stage/TutorSurfaceRenderer.tsx`. AG1-6 edited the actual file (input elements only).
3. **AG1-3 journal field contract (already consumed by L1-1):** Confirmed stable field names on failed `attempt` and `flow-final` entries in `journal.jsonl`: `debugDir`, `lastRoot`, `hierarchyDigest`, `maestroLogTail`, `adbCrashLog`, and `failureMessage` (`"product-failure: stuck at <lastRoot>"` for in-app stuck timeouts).

## 5. Predicted behaviour on next CI / staging / Mobile E2E run

- **AG1-1 (`drive-generated-studio.yaml` + `StudioWorkSurface.tsx`):**
  - *Expected:* When `learner-lesson-complete` or `learner-lesson-complete-recovery` lands on any generated Studio action (`mark`, `order`, `model`, `compose`, `sketch`, grouped or free `board`, `observe`), it completes the task with real learner work (nonzero ink strokes + description on `sketch`, non-seed text on `compose`, recorded quantities on `model`, selections/report on `observe`) and advances past the step rather than timing out.
  - *If diagnosis were wrong:* The flow would fail final at the stuck root (see AG1-3) with `hierarchyDigest` showing either a missing `studio-*` `testID` on a newly added task variant or a server clarification hold (`feedback-accepted` on `lesson-root-step`) if learning-svc rejects the short fixed learner response text.
- **AG1-2 (`settle-docked-lesson-control.yaml` + `wait-for-lesson-welcome.yaml`):**
  - *Expected:* On small-iPhone (`375×667`) lanes, taps on `lesson-next`, `lesson-choice-0/1`, `lesson-speak-attest`, `lesson-scene-attest`, `lesson-move`, and Studio options/board targets no longer hit `lesson-support-fab-slot`, so `lesson-support-sheet` never opens. If prepare fails or stalls before `lesson-root-welcome`, the flow captures `lesson-welcome-missing.png` and fails at an explicit `assertNotVisible` / `assertVisible` with a hierarchy JSON on disk.
  - *If diagnosis were wrong:* `lesson-support-sheet` would appear as `lastRoot` in the journal (naming the exact step that still had an unsettled tap), or `wait-for-lesson-welcome.yaml` would fail at `assertNotVisible: lesson-root-error-recoverable` (pointing to staging prepare failure / DV1-6 rather than a Maestro wait bug).
- **AG1-3 (`run-maestro-flows.mjs` + L1-1):**
  - *Expected:* A walk that reaches the app and stalls to its per-flow timeout ends on attempt 1 as `classification: "product-failure"` (`failureMessage: "product-failure: stuck at <lastRoot>"`), is NOT retried (saving 1,200 s+ so subsequent flows in the shard still execute), and prints its own `debugDir`, `lastRoot`, `hierarchyDigest`, `maestroLogTail`, and (on Android) `adbCrashLog` in the job log. Genuine infrastructure failures (driver crash, `adb: no devices`, FrontBoard launch error, or timeout with zero step hierarchies) still receive exactly 1 retry.
  - *If diagnosis were wrong:* If Maestro on an emulator writes hierarchy files under a non-`hierarchy` filename or only on command failure (not during a SIGTERM kill), `hasStepHierarchy` would be `false` and the stuck flow would still fall back to `"infrastructure"` with 1 retry — visible immediately in `journal.jsonl` because `lastRoot` would be `null` while `maestroLogTail` shows repeated in-app commands.
- **AG1-4 / AG1-5 / AG1-6 / AG1-7 (learner input):**
  - *Expected:* Web CI unit tests and `i18n:check` pass across all 10 locales; mobile CI lint/typecheck/unit/Jest suites pass with zero regressions.

## 6. New gaps found and not fixed

1. **`ios-device-e2e` job lacks a failure-evidence log printer** in `.github/workflows/mobile-e2e.yml` (lead's lane — requested in Section 4).
2. **`apps/mobile` `npm run typecheck` OOMs at Node's default 2 GB heap** (`tsc --noEmit` exits 134 at ~2080 MB because `tsconfig.json` resolves monorepo `@aivo/*` sources; requires `NODE_OPTIONS="--max-old-space-size=4096"`).
3. **`HomeworkScratchpadSheet` freehand drawing SVG (`apps/mobile/src/components/homeworkJourney.tsx`)** renders an unsized `<Svg>` over `<View>` using raw `locationX`/`locationY` without a `viewBox` (not affected by the `800×500` letterbox bug in `ScratchPadCanvasNative.tsx`, so untouched in AG1-5, but worth aligning if a `viewBox` is added in Wave 2).
4. **Native `apps/mobile` Jest test `ScratchPadCanvasNative.mapping.test.tsx`** requires `apps/mobile`'s `npm ci` (`jest-expo` preset); `npm test` in `apps/mobile` runs only `node --test` files, not Jest `.tsx` component suites (run separately via `npx jest --config jest.config.cjs`).

## 7. Follow-up: Wave 1 web typecheck fix (returned by lead 2026-12-13)

- Fixed all 6 TypeScript errors in `apps/web/src/components/learner/stage/StageScene.inkHonesty.test.tsx` (lines 22, 58, 99, 128) and `apps/web/src/components/learner/stage/StageScene.padSize.test.tsx` (lines 49, 132) without modifying any assertion: cast `stageStrings` via `unknown`, replaced `answer: { kind: "count", correct: 5 }` with `answer: { kind: "count", target: 5 }`, passed the required `step: ClientStep` prop to `<StageScene />`, and matched the `onSubmit` return type (`{ result, reveal, feedback, revealHint, revealAnotherWay }`).
- Verified clean:
  - `pnpm --filter @aivo/web exec vitest run src/components/learner/stage/StageScene.inkHonesty.test.tsx src/components/learner/stage/StageScene.padSize.test.tsx`: **2 files, 3 passed / 0 failed**.
  - `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit`: **0 errors (clean)**.

