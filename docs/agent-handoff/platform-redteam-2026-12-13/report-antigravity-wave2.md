# Wave 2 report: Antigravity lane

Date: 2026-12-13
Branch: `integration/platform-redteam-2026-12-13`

## 1. Commits

- **Starting SHA (untouched Wave 2 base before our first Wave 2 commit):** `5c66ba18d`
- **Last code commit before this report:** `285b99977`
- **Wave 2 commits (oldest to newest):**
  - `2a545e359` — `fix(mobile): render passage and chart stimulus on generated Studio steps` (D11-R11 G1)
  - `a4cb8ce78` — `fix(mobile): label header logo and add official logo to lesson chrome` (D11-R3)
  - `f8561ec91` — `feat(stage): mount CloudCoachStrip and reflow phone controls to 64px` (D11-R4)
  - `a88995013` — `feat(mobile): wire CloudCoachArt vector component across mobile screens` (CX2-4 mobile handover)
  - `a04852059` — `test(mobile): add D11-R5 native phone and tablet layout, target, contrast, and logo evidence` (D11-R5)
  - `285b99977` — `feat(mobile): add AG2-8 scanned equivalents, presentation adapter, and multi-presentation walk sim` (AG2-8)
  - This report commit (`docs(handoff): add Antigravity Wave 2 report`) is the final Wave 2 commit on `integration/platform-redteam-2026-12-13`.

## 2. Per work item

### D11-R11 G1 · Render passage and chart stimulus on mobile generated Studio steps
- **Status:** Closed (`2a545e359`).
- **Root cause confirmed:** `StepActivity` (`apps/mobile/src/components/lessonShell.tsx`) bypassed `StepVisualView` on generated steps, and native `StudioWorkSurface` (`packages/studio-slices/src/native/StudioWorkSurface.tsx`) never rendered `studio.stimulus`, so generated `find-the-evidence` passages and `read-the-results` charts showed only the prompt and options with zero stimulus.
- **What changed:**
  - `packages/studio-slices/src/native/StudioWorkSurface.tsx`: renders `studio.stimulus` lines inside `<View testID="studio-stimulus">` (18 pt, lineHeight 26, high-contrast ink) unless `hideStimulus` is set.
  - `packages/studio-slices/src/native/LessonWorkspaceScreen.tsx`: passes `hideStimulus` so its Material card does not duplicate `studio.stimulus`.
  - `apps/mobile/src/components/lessonShell.tsx`: passes `stepVisual={step.visual ? <StepVisualView step={step} /> : null}` into both `GeneratedStudioWorkspaceNative` and `GeneratedActivityWorkspaceNative`.
  - `apps/mobile/src/components/lessonShellGeneratedActivity.tsx`: renders `stepVisual` inside `<View testID="generated-step-stimulus">`, sets `hideStimulus={Boolean(props.stepVisual)}` on `StudioWorkSurface`, and falls back to `task.stimulus` on grouped boards without `stepVisual`.
  - `apps/mobile/src/__tests__/components/GeneratedStimulusNative.test.tsx`: new native Jest suite covering `find-the-evidence` passage, `read-the-results` bar chart, and standalone `StudioWorkSurface` stimulus.
- **Test that proves it:** `GeneratedStimulusNative.test.tsx` (confirmed 3/3 failed on untouched base with zero stimulus rendered; 3/3 passing after, alongside `lessonShellGeneratedWorkspace.test.tsx` 37/37 and `@aivo/studio-slices` tests).
- **What could not be verified:** Physical iOS/Android simulator visual screenshot (no GUI simulator daemon in sandbox).

### D11-R3 · Mobile header logo accessibility label and official logo in mobile lesson chrome
- **Status:** Closed (`a4cb8ce78`).
- **What changed:**
  - `apps/mobile/src/components/LearnerHeader.tsx`: added `resizeMode="contain"`, `accessibilityRole="image"`, `accessibilityLabel={tRoot("brand.logoAlt")}`, and `testID="learner-header-logo"` on the official `aivo-logo-purple.png` `<Image>`.
  - `apps/mobile/src/components/lessonShellW2.tsx`: rendered the official bundled `aivo-logo-purple.png` with translated `brand.logoAlt` label and `testID="lesson-chrome-logo"` in `LessonShellHeader` on both phone (`narrow: true`) and tablet (`narrow: false`), while keeping `LearnerAppLayout.tsx`'s `{lessonMode ? null : <LearnerHeader tablet={tablet} />}` invariant intact (`lesson-chrome.test.ts`).
  - `apps/mobile/src/screens/TutorStage.tsx`: rendered `<AivoWordmark testID="lesson-stage-chrome-logo" />` in the `LearnerStageHost` breadcrumb chrome slot.
  - `scripts/ci/check-official-logo.mjs`: removed the `open` marker on `apps/mobile/src/components/LearnerHeader.tsx` and registered `apps/mobile/src/components/lessonShellW2.tsx` in `LEARNER_HEADERS` so mobile lesson chrome remains checked by CI.
  - `apps/mobile/src/__tests__/components/MobileLogoChrome.test.tsx`: new native Jest test verifying `LearnerHeader` and `LessonShellHeader` (phone + tablet) official logo source, `accessibilityRole="image"`, and translated `"Aivo Learning"` label.
- **Test that proves it:** `MobileLogoChrome.test.tsx` (confirmed 3/3 failed on base: unlabelled `<Image />` in `LearnerHeader`, absent logo in `LessonShellHeader`; 3/3 passing after), plus `node scripts/ci/check-official-logo.mjs` and `scripts/ci/__tests__/check-official-logo.test.mjs` (14/14).
- **What could not be verified:** Live TalkBack / VoiceOver readout on physical hardware.

### D11-R4 · StageScene CloudCoachStrip mount, phone reflow, and >=64px learner targets
- **Status:** Closed (`f8561ec91`).
- **What changed:**
  - `apps/web/src/components/learner/stage/StageScene.tsx`:
    - Mounted `CloudCoachStrip` below the scaled artwork (`[data-stage-coach]`) and removed the duplicate floating `cloud-coach.png` guide and `TutorAvatar` badge.
    - Wired `subject={tutor.subject || tutor.shellName || tutor.shell}`, `message={state.coach}`, `size={REGISTER_PROFILES[reg.register].coachPx}`, `quiet={reducedMotion}`, `teen={reg.register === "g912"}`, and pose mapping (`reading` during read-aloud sweep, `pointing` while scaffolding, `hint` when help is active, `listening` during ordinary work, and `well-done` strictly after a verified `"correct"` server verdict — never on `"support"` solve-together reveal). Kept one `aria-live="polite"` message region.
    - Passed `help={{ label: t("a11yHelp"), controls }}` during `working`, surfacing a single initial hint (`ladderNudge`) with the remaining rungs (`ladderStrategy`, `ladderShowMe`) revealed on demand while keeping disabled conditions, `help(rung)` calls, and `>= 64px` targets.
    - Tracked `hostWidth` via `ResizeObserver` and reflowed phone (`hostWidth < 640`, e.g. `390×844`) instruction, awaiting, prompt (`stage-phone-prompt`), and response (`stage-phone-response` for choices, numeric pad, and placement Check) controls outside the scaled stage with `>= 64px` targets, preserving learner draft across help and orientation changes.
  - `apps/web/src/components/learner/stage/StageScene.choice.test.tsx`: migrated the PNG-specific coach assertion per Codex request 2 to assert `/assets/cloud-coach/teen.svg`, 58 px width, no `animate-floaty`, no duplicate PNG, and unchanged `k5` content band while preserving every behavioural assertion.
  - `apps/web/src/components/learner/stage/StageScene.cloudCoachPhone.test.tsx`: new jsdom test suite covering `CloudCoachStrip` placement, single live region, phone reflow and `>= 64px` target checks at `390px`, on-demand help rungs, orientation/help draft preservation, `reading` pose, and verified-only `well-done` pose.
- **Test that proves it:** `StageScene.cloudCoachPhone.test.tsx` (confirmed 4/4 failed on base; 5/5 passing after), alongside all 6 other `StageScene` + `CloudCoachStrip` suites (48/48 passing) and `apps/web` `tsc --noEmit` (0 errors).
- **What could not be verified:** Live browser layout screenshot at `390×844` (jsdom verifies effective scale × declared height and DOM structure).

### CX2-4 mobile handover · Offline native CloudCoachArt vector component
- **Status:** Closed (`a88995013`).
- **What changed:**
  - `apps/mobile/src/components/CloudCoachArt.tsx`: generated byte-for-byte via `node packages/brand/scripts/cloud-coach-native.mjs` and verified with `cmp`.
  - Migrated all 8 `cloud-coach.png` placements across the 7 mobile screens (`Login.tsx`, `Onboarding.tsx` Review + Set PIN, `Homework.tsx`, `Tutors.tsx`, `WelcomeScreen.tsx`, `PreviewScreen.tsx`, `HandoffScreens.tsx`) with exact approved poses, sizes, `quiet` / `teen` flags where available, and decorative accessibility (`accessible={false}`, `aria-hidden`, `pointerEvents: "none"`). Removed unused `CLOUD` PNG imports.
  - `apps/mobile/src/__tests__/components/CloudCoachArt.test.tsx`: new native Jest test verifying generator byte parity, decorative/non-interactive accessibility, 24/32/48 dp icon mode, `quiet` over `teen` precedence with 80% reserved side, RTL single mirror, offline rendering across all 12 poses, and zero remaining `cloud-coach.png` references across the 7 migrated files.
- **Test that proves it:** `CloudCoachArt.test.tsx` (6/6 passing) + mobile ESLint (0 errors) + mobile `tsc --noEmit` (0 errors).
- **What could not be verified:** Physical device screenshots for phone/tablet orientations (no simulator framebuffer in sandbox).

### D11-R5 · Native phone and tablet evidence
- **Status:** Closed (`a04852059`).
- **What changed:**
  - `apps/mobile/src/components/lessonShellW2.tsx`: upgraded `StageRoadmap` (`variant="top"`) on phones (`390×844`) with a collapsible/expandable 6-step path toggle (`testID="lesson-roadmap-toggle"`, `minHeight: 64`, `accessibilityRole="button"`, `accessibilityState={{ expanded }}`, `ScanTarget`-wrapped) that reveals all 6 named stages (`lesson-roadmap-expanded`, `>= 18pt` stage labels) on demand while keeping the 6-step tablet side rail (`variant="side"`) visible in both tablet orientations (`834×1112` portrait and `1112×834` landscape).
  - `apps/mobile/src/__tests__/components/D11NativeEvidence.test.tsx`: reproducible native Jest evidence suite verifying:
    - Phone (`390×844`): collapsed & expanded 6-step path, `>= 64pt` toggle, `>= 18pt` step labels, state-bearing screen-reader labels.
    - Tablet portrait (`834×1112`) and landscape (`1112×834`): `isTabletSize` true in both orientations, all 6 named steps visible with screen-reader labels.
    - Learner target floor `>= 64pt` across all 4 registers (`prek2`, `g35`, `g68`, `g912`) and `>= 18pt` prompt text (`PromptCard`).
    - WCAG AA contrast `>= 4.5:1` computed directly from sRGB relative luminance across 11 learner access & lesson-shell foreground/background token pairs.
    - Official `aivo-logo-purple.png` SHA-256 byte identity with `apps/web/public/assets/aivo-logo-purple.png` plus screen-reader labels in `LearnerHeader` and `LessonShellHeader` (phone + tablet).
- **Test that proves it:** `D11NativeEvidence.test.tsx` (confirmed 3/5 failed on base before phone collapsible roadmap and side step IDs; 5/5 passing after, alongside `lesson-shell-w2.test.tsx` 61/61 and `lesson-chrome.test.ts` 20/20).
- **What could not be verified:** Rendered PNG screenshots on physical/simulated iOS and Android screens.

### AG2-8 · Scanned equivalents on mobile, `generated_actions` capability, presentation adapter, and multi-presentation walk sim
- **Status:** Closed for mobile now; presentation adapter ready for Devin's `DV2-9` (`285b99977`).
- **What changed:**
  - `apps/mobile/src/lib/learnerPresentationAdapter.ts`: single mobile presentation adapter (`resolveMobileLearnerPresentation`) normalizing `RenderProfile` + synced `LearnerProfile` + future `DV2-9` `serverPresentation` fields (`choiceLoad`, `readingLoad`, `minTargetPx`, `oneHanded`, `scanDelayMs`, `dwellMs`, `cviPresentation`, `stimulation`, `pacing`, `confirmBeforeSubmit`, `captionsRequired`, `audioRequired`, `register`) with D11/D13 `>= 64pt` / register target floor, plus `mobileLessonClientCapabilities` declaring `generated_actions: true`.
  - `apps/mobile/src/screens/TutorStage.tsx`: wired `clientCapabilities: lessonClientCapabilities` (`generated_actions: true`) into `useLessonSession` on prepare.
  - `apps/mobile/src/components/lessonShellGeneratedActivity.tsx`: lifted `GroupedBoardNative` option buttons to `minHeight: 64, minWidth: 64`.
  - `apps/mobile/src/__tests__/components/GeneratedScannedEquivalentsNative.test.tsx`: new native Jest suite verifying `generated_actions` declaration on mobile prepare, switch-scanned ordering (`Next`/`Select`), eye-gaze dwell grouped placement with `>= 64pt` targets, switch/AAC symbol composition and submission, and server alternate fallback with a switch-reachable control.
  - `apps/mobile/src/__tests__/components/learnerPresentationAdapter.test.tsx`: unit tests covering all 4 grade registers, `minTargetPx` enlargement, `RenderProfile` + `LearnerProfile` derivation, `DV2-9` override precedence, and capability declaration.
  - `apps/mobile/src/__tests__/lesson-walk-sim.test.ts`: extended with an AG2-8 test walking fixture lessons across all 7 key D13 presentations (`standard`, `two-choice-no-reading`, `switch-scanning`, `eye-gaze`, `aac`, `cvi`, `extended-pacing-confirm`) × all 4 grade registers (`prek2`, `g35`, `g68`, `g912`) × Android phone, iOS phone, and iOS tablet.
- **Test that proves it:** `GeneratedScannedEquivalentsNative.test.tsx` (confirmed failing on base: `TutorStage.tsx` omitted `generated_actions` and `GroupedBoardNative` buttons were `44pt < 64pt`; 5/5 passing after), `learnerPresentationAdapter.test.tsx` (4/4 passing), and `lesson-walk-sim.test.ts` (18/18 passing).
- **What could not be verified:** Live `DV2-9` server `PrepareLessonResponse.presentation` wire fields (proposal awaits lead/owner sign-off; adapter seam is ready for a one-file swap in `learnerPresentationAdapter.ts`).

## 3. Verification commands (baseline vs final)

| Command | Baseline (`5c66ba18d`) | Final (`285b99977`) |
| --- | --- | --- |
| `cd apps/mobile && npm run lint` | 0 errors, 31 warnings (exit 0) | 0 errors, 31 warnings (exit 0) |
| `cd apps/mobile && NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | 0 errors (exit 0) | 0 errors (exit 0) |
| `cd apps/mobile && npm test` | 1605 passed, 0 failed | 1606 passed, 0 failed |
| `cd apps/mobile && npx jest --config jest.config.cjs <8 Wave 2 + regression suites>` | 3/3 fail (G1), 3/3 fail (R3), 3/5 fail (R5), 2/5 fail (AG2-8) before fixes | 8 suites, 124 passed, 0 failed |
| `cd apps/mobile && npm run audit:e2e` | exit 0 | exit 0 (322 strings matched, tags OK) |
| `node apps/mobile/scripts/e2e-plan.mjs` | exit 0 (`plan_digest=7d857906…`) | exit 0 (`plan_digest=7d857906…`) |
| `pnpm --filter @aivo/studio-slices test` | exit 0 (no package test script; covered by mobile Jest & web typecheck) | exit 0 (covered by mobile Jest & web typecheck) |
| `pnpm --filter @aivo/web exec vitest run <7 StageScene + CloudCoachStrip suites>` | 4/4 fail on new D11-R4 test before fix | 7 files, 48 passed, 0 failed |
| `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit` | 0 errors (exit 0) | 0 errors (exit 0) |
| `node scripts/ci/check-official-logo.mjs` | 1 of 3 headers (R2 + R3 open) | 4 of 4 headers, 0 open (exit 0) |
| `node --test scripts/ci/__tests__/check-official-logo.test.mjs` | 14 passed, 0 failed | 14 passed, 0 failed |

## 4. Requests for the lead

1. **DV2-9 follow-up wiring:** Once Devin's `DV2-9` `PrepareLessonResponse.presentation` contract (proposed in `report-devin-wave2.md`) is approved and lands in `packages/lesson-shell/src/types.ts`, mobile can map `presentation` + `presentation.access.*` directly into `resolveMobileLearnerPresentation` in `apps/mobile/src/lib/learnerPresentationAdapter.ts` in one file.
2. **D11-R6 native coverage check:** Devin is owning the `d11-coverage.md` contract check; mobile now declares `generated_actions: true`, renders `studio.stimulus` + `StepVisualView` on generated steps, and provides switch/dwell-reachable ordering, grouped placement, symbol response, and alternate fallbacks. Please let us know if `d11-coverage.md` needs any additional native renderer manifest hook.
3. **Physical simulator / device screenshots for D11-R5 & CX2-4:** This remote sandbox has no iOS Simulator or Android Emulator GUI; all layout, target-size, text-size, contrast, logo SHA-256, and accessibility-tree invariants are proven by hermetic Jest tests (`D11NativeEvidence.test.tsx`, `CloudCoachArt.test.tsx`, `MobileLogoChrome.test.tsx`), and device screenshots can be captured in the next EAS/simulator run.

## 5. Predicted behaviour on next CI / staging / Mobile E2E run

- **D11-R11 G1 (mobile generated stimulus):**
  - *Expected:* Generated `find-the-evidence` and `read-the-results` steps on mobile display their passage (`StepVisualView` / `studio-stimulus`) and bar chart above the interactive options instead of a blank card.
  - *If diagnosis were wrong:* A step whose passage/chart arrives in a field other than `step.visual` or `task.stimulus` would still show no `generated-step-stimulus` / `studio-stimulus` container in the hierarchy.
- **D11-R3 (`check-official-logo.mjs` + mobile headers):**
  - *Expected:* `check-official-logo.mjs` passes with `LearnerHeader.tsx` and `lessonShellW2.tsx` permanently enforced (no longer marked open). VoiceOver and TalkBack announce `"Aivo Learning"` (localized) on both the learner shell header and mobile lesson chrome.
  - *If diagnosis were wrong:* Any future edit replacing `<Image source={...aivo-logo-purple.png}>` or dropping `accessibilityLabel` in either file will immediately fail `check-official-logo.mjs` in CI.
- **D11-R4 (`StageScene.tsx`):**
  - *Expected:* Web stage scenes render `CloudCoachStrip` below the scaled artwork with no floating PNG, single live message, single initial hint with additional rungs on demand, and unscaled `>= 64px` prompt/response controls on `390×844` phones while preserving drafts across orientation changes.
  - *If diagnosis were wrong:* A narrow viewport where `hostRef.clientWidth` is reported as `0` until late layout would briefly render in-stage controls before `ResizeObserver` fires (draft state still stays intact because `state` is not remounted).
- **AG2-8 (mobile `generated_actions` + scanned equivalents):**
  - *Expected:* Mobile prepare requests now include `clientCapabilities.generated_actions = true`, allowing learning-svc to serve accessible ordering, grouped placement, and symbol equivalents directly to native clients. Switch-scan and eye-gaze learners can complete ordering, grouped placement (`>= 64pt`), and symbol steps or reach the alternate fallback without dead ends.
  - *If diagnosis were wrong:* If learning-svc serves a new `accessibleEquivalent.form` outside `same_controls`, `choose_per_item`, `describe`, and `complete_frame`, `GeneratedStudioWorkspaceNative` will fall back cleanly to the switch-reachable `studio-exit` fallback rather than trapping the learner.

## 6. New gaps found and not fixed

1. **Legacy W2 lesson chrome button heights pinned by `lesson-chrome.test.ts`:** Existing W2 styles in `apps/mobile/src/components/lessonShellW2.tsx` (`exitBtn: minHeight 48`, `readAloudBtn: 44×44`, `supportLauncher: minHeight 56`) are asserted verbatim by regex in `apps/mobile/src/__tests__/lesson-chrome.test.ts:84-87`. Left untouched in Wave 2 so existing gates stay intact; these should lift to `64pt` in Wave 3 (`AG3-2`) alongside updating `lesson-chrome.test.ts`.
2. **`StudioUI.tsx` generic `ui.action` default height (`44pt`) and `ui.body` (`17pt`):** `packages/studio-slices/src/native/StudioUI.tsx:143,157` still sets `minHeight: 44` and `fontSize: 17` for general Studio buttons/body outside `studio-stimulus` (`18pt`) and `GroupedBoardNative` (`64pt`). Recommend raising `ui.action` to `64pt` and `ui.body` to `18pt` in Wave 3 once Codex's D11 token migration lands.
3. **`StudioSymbolField.tsx` / `GeneratedSymbolAnswer` AAC symbols remain text-only until D3:** Per owner decision D3 (AAC symbol licence open), no third-party symbol artwork was added.

## 7. Follow-up: Wave 2 integration blockers (Findings 1 and 5)

- **Follow-up starting SHA:** `a36f44f59` (after Codex's Finding 2/3/4/8 and `native.illustration` / generator commits)
- **Follow-up code commits:**
  - `bdbd0cdf8` — `fix(i18n): remove em-dash from stage inkBox learner copy across all locales` (Finding 1)
  - `22fb0f2f3` — `fix(mobile): regenerate CloudCoachArt from illustration tokens` (Finding 5)

### Finding 1 · Em-dash in `learner.lesson.stage.inkBox` (PR-blocking)
- **Status:** Closed (`bdbd0cdf8`).
- **What changed:**
  - `apps/web/messages/{en,es,fr,de,pt,ar,hi,ja,ko,zh}.json`: replaced the em-dash (`—`) in `learner.lesson.stage.inkBox` across all 10 locales without reordering or reformatting.
  - `apps/web/src/components/learner/stage/StageScene.inkHonesty.test.tsx`: added an assertion (`expect(stage.inkBox).not.toContain("—")`) across all 10 locales so the em-dash cannot regress.
- **Test that proves it:** Confirmed `pnpm learner:safety` exited 1 on untouched base `a36f44f59` (`[P2] apps/web/messages/en.json:7788 em-dash in learner copy "learner.lesson.stage.inkBox"`), and passed after (`PASS: total=0 P0=0 P1=0 P2=0 P3=0`) alongside `scripts/__tests__/auditor-mutation.test.mjs` (16/16), `i18n:check -- --namespaces learner` (0 issues across 9 locales), and `StageScene.inkHonesty.test.tsx` (2/2).

### Finding 5 · Regenerate mobile `CloudCoachArt.tsx` from `native.illustration` tokens (PR-blocking)
- **Status:** Closed (`22fb0f2f3`).
- **What changed:**
  - `apps/mobile/src/components/CloudCoachArt.tsx`: regenerated via `node packages/brand/scripts/cloud-coach-native.mjs` after Codex moved the Cloud Coach palette into `native.illustration` (`ART.cloudCoach*`); verified byte-for-byte identical with `cmp` and zero raw hex literals (`HEX_EXEMPT_FILES` untouched).
  - `apps/mobile/src/__tests__/components/CloudCoachArt.test.tsx`: added a hermetic Jest check asserting zero raw hex colour literals and `ART.cloudCoachBody` usage (7/7 passing).
- **Test that proves it:** Confirmed `cd apps/mobile && npm run audit:design` failed on untouched base `a36f44f59` with 340 raw hex literals in `src/components/CloudCoachArt.tsx`, and passed with 0 raw colour literals after regeneration.

### Follow-up verification commands (baseline vs final)

| Command | Baseline (`a36f44f59`) | Final (`22fb0f2f3`) |
| --- | --- | --- |
| `pnpm learner:safety` | FAIL (exit 1; 1 P2 em-dash in `learner.lesson.stage.inkBox`) | PASS (`total=0 P0=0 P1=0 P2=0 P3=0`) |
| `node --test scripts/__tests__/auditor-mutation.test.mjs` | 5 failed (Finding 1) | 16 passed, 0 failed |
| `pnpm --filter @aivo/web i18n:check -- --namespaces learner` | — | 0 issues across 9 locales |
| `pnpm --filter @aivo/web exec vitest run src/components/learner/stage/StageScene.inkHonesty.test.tsx` | fails on new no-em-dash assertion before edit | 1 file, 2 passed, 0 failed |
| `node packages/brand/scripts/cloud-coach-native.mjs \| cmp - apps/mobile/src/components/CloudCoachArt.tsx` | mismatch (old raw-hex file vs new generator) | exit 0 (byte-identical) |
| `cd apps/mobile && npm run audit:design` | FAIL (exit 1; 340 raw colours in `CloudCoachArt.tsx`) | PASS (0 raw colours; adult typeface and 44pt target checks pass) |
| `cd apps/mobile && npm run audit:copy` | — | PASS (exit 0) |
| `cd apps/mobile && npm run audit:e2e` | — | PASS (322 strings matched, tags OK) |
| `cd apps/mobile && npm run lint:store-copy` | — | PASS (84 checks) |
| `cd apps/mobile && npx jest --config jest.config.cjs src/__tests__/components/CloudCoachArt.test.tsx` | fails on generator parity & zero-hex assertion before regen | 1 suite, 7 passed, 0 failed |
| `cd apps/mobile && npx jest --config jest.config.cjs` (7 Wave 2 + Finding 4/5 suites incl. `mobile-parent/components.test.tsx`) | — | 7 suites, 35 passed, 0 failed |
| `cd apps/mobile && npm run lint` | — | 0 errors (exit 0) |
| `cd apps/mobile && NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | — | 0 errors (exit 0) |
| `cd apps/mobile && npm test` | — | 1,606 passed, 0 failed |
| `node scripts/ci/check-official-logo.mjs` | — | PASS (6 files + 1 bundled copy, 9 samples, 4 of 4 learner headers) |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` | — | PASS (48 paths clean) |
| `node apps/mobile/scripts/e2e-plan.mjs` | — | PASS (`plan_digest=7d857906…`) |

Note: Full `cd apps/mobile && npm run test:components` (410 suites) hit the 10-minute sandbox command timeout after 40 suites passed with 0 failures; all 7 targeted Wave 2, Cloud Coach, and Finding 4 (`mobile-parent/components.test.tsx`) Jest suites ran to completion (35/35 passed).

## 8. Completion item 1 (2026-12-14): D13-R2 eye-gaze dwell area on Studio choices

- **Starting SHA:** `b2d9a2a0c` (rebased onto `829b201c7` on push)
- **Code commit:** `18679869a` — `fix(learner): register full Studio choice label as eye-gaze dwell target`

### D13-R2 · Full Studio choice label as eye-gaze dwell target
- **Status:** Closed (`18679869a`); `scripts/ci/render-matrix/open-cells.json` left untouched for the lead to re-measure and retire.
- **Root cause:** `Mark` in `packages/studio-slices/src/web/StudioWorkSurface.tsx` rendered `<label className="aivo-choice"><Choice ... />{option.label}</label>`, so `GeneratedChoice` in `apps/web/src/components/learner/lesson-shell/GeneratedAccessControls.tsx` could only attach `useLearnerAccessTarget` and `data-aac-highlighted` to the 20.7 px `<input type="checkbox">`, excluding the surrounding choice label from `GazeTargetMapper` hit-testing and dwell highlighting.
- **What changed:**
  - `packages/studio-slices/src/web/CommunicationBoard.tsx`: exported `StudioChoiceProps` (`React.ComponentPropsWithoutRef<'input'> & { children?: React.ReactNode }`) and typed `Access.Choice` with it.
  - `packages/studio-slices/src/web/StudioWorkSurface.tsx`: added `DefaultChoice` wrapping `<label className="aivo-choice"><input ... />{children}</label>` and updated `Mark` to render `<Choice ...>{option.label}</Choice>`.
  - `apps/web/src/components/learner/access/LearnerAccessInputProvider.tsx`: exposed `focusRef` (for switch-scan focus via `useAACTarget`) and `pointerRef` (for eye-gaze / head-pointer dwell hit-testing via `attachPointerElement`) on `useLearnerAccessTarget`, keeping `ref` backwards-compatible.
  - `apps/web/src/components/learner/lesson-shell/GeneratedAccessControls.tsx`: updated `GeneratedChoice` to render `<label className="aivo-choice ..." ref={target.pointerRef} data-aac-highlighted={target.isHighlighted || undefined}>` around `<input ... ref={node => { ref.current = node; target.focusRef(node); }} />{children}`.
  - `apps/web/src/components/learner/lesson-shell/GeneratedStudioChoiceDwell.test.tsx`: new jsdom test suite realizing all six choice templates (`choose-answer@1`, `work-it-together@1`, `find-the-evidence@1`, `predict-first@1`, `read-the-results@1`, `look-back@1`) directly from `packages/lesson-shell/fixtures/generated-activity-contract.json` at `prek2` (72 px floor) and `g35` (64 px floor), asserting eye-gaze dwell start and completion from the label text away from the checkbox, full-label dwell area on the checkbox center, and switch-scan focus on `<input>` with full-label highlight.
- **What was seen on a device vs component tree:** Verified in jsdom component tree (all 6 fixture templates realized through `realizeGeneratedLesson` + `lessonSchema` + `projectLessonForClient`, `LearnerAccessInputProvider`, and `GeneratedAccessControls.css`); not yet measured in live Chromium or on a physical device.

### Verification commands (baseline vs final)

| Command | Baseline (`b2d9a2a0c`) | Final (`18679869a`) |
| --- | --- | --- |
| `pnpm --filter @aivo/web exec vitest run src/components/learner/lesson-shell/GeneratedStudioChoiceDwell.test.tsx` | 13 failed, 1 passed (all 12 eye-gaze cells + switch label highlight failed) | 1 file, 14 passed, 0 failed |
| `pnpm --filter @aivo/web exec vitest run` (5 suites: `GeneratedStudioChoiceDwell`, `GeneratedActions.access`, `GeneratedWorkspace`, `ag5-assistive-input`, `CommunicationBoard.aac`) | 3 baseline suites: 50 passed, 0 failed | 5 files, 66 passed, 0 failed |
| `pnpm --filter @aivo/web exec vitest run src/components/learner/lesson-shell/StepActivity.studioOwner.test.tsx` | — | 1 file, 5 passed, 0 failed |
| `pnpm --filter @aivo/web exec eslint` (3 touched web files) | — | 0 errors, 0 warnings |
| `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit` | — | 0 errors in any touched file (6 pre-existing errors in Codex's new `DashboardGallery.tsx` / `catalog.ts` because `@aivo/admin-ui` was not yet linked via `pnpm install`) |
| `pnpm learner:safety` | PASS (`total=0`) | PASS (`total=0 P0=0 P1=0 P2=0 P3=0`) |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` | — | PASS (48 paths clean) |
| `node scripts/ci/check-official-logo.mjs` | — | PASS (6 files + 1 copy, 9 samples, 4 of 4 learner headers) |
| `cd apps/mobile && npm run audit:design && npm run audit:copy && npm run audit:e2e` | — | All PASS (0 raw colours, 322 Maestro strings matched, tags OK) |

### Requests for the lead
1. **Re-measure the web render matrix for D13-R2 (`18679869a`):** All 88 `dwell-area` cells across the six Studio choice templates (`choose-answer@1`, `work-it-together@1`, `find-the-evidence@1`, `predict-first@1`, `read-the-results@1`, `look-back@1`) should now measure the full `label.aivo-choice` rect (`>= 72 px` in `prek2`, `>= 64 px` elsewhere) with zero `dwell-area` failures, allowing the lead to remove the D13-R2 entry from `scripts/ci/render-matrix/open-cells.json`.
   - *If diagnosis were wrong:* A Studio choice template that renders its options outside `Mark` in `StudioWorkSurface.tsx` (or hides `label.aivo-choice` under an overlapping element) would still report a sub-floor `dwell-area` box.

## 9. Follow-up (2026-12-14): R4-1, lesson-lock `.gitignore`, and AG2-10

- **Starting SHA:** `1c55225a` (includes Devin's `DV2-12` read `17471398` + `9ca1f199` and Codex's web `CX2-7` `107f0c28` + `beaa4973`)
- **Commits:**
  - `af5559bc` — `test(mobile-e2e): bound generated studio walk time and restore helper comments (r4-1)`
  - `835a1f2f` — `chore(mobile): ignore gradle cache in lesson-lock module`
  - AG2-10 commit (this commit) — `feat(mobile): show lesson practice context card below iep goal progress (ag2-10)`

### R4-1 · Restore helper comments and add base-failing duration/missed-lookup bound (`af5559bc`)
- Restored all 17 explanatory comment lines dropped from `apps/mobile/.maestro/helpers/drive-generated-studio.yaml` vs `55de1fa9` (`MISSING_COMMENTS=0`).
- Adjusted below-the-fold Android retry scrolling inside the fast `mark` branch (`scrollUntilVisible: studio-send` before checking `visible: studio-revise`), lowering simulated `#1635` walk time on iOS phone (`1306 s → 1104 s`), small iPhone (`1315 s → 1113 s`), and iPad (`867 s → 665 s`).
- Added per-device duration and missed-lookup bounds to `apps/mobile/src/__tests__/lesson-walk-sim.test.ts` (`<= 1200 s` / `<= 500_000 ms` on iOS phone & small iPhone; `<= 750 s` / `<= 400_000 ms` on iPad). Confirmed failing against `55de1fa9:apps/mobile/.maestro/helpers/drive-generated-studio.yaml` (39 passed, 1 failed at `1306 s > 1200 s`) and passing 40/40 on the new helper.
- Updated `staging-1298/report-antigravity-ios-lesson-complete-1635.md` with the R4-1 addendum.

### Lesson-lock `.gitignore` (`835a1f2f`)
- Added `apps/mobile/modules/lesson-lock/.gitignore` ignoring `android/.gradle/` and `android/build/` so Gradle caches untracked in `a3e1a7c6` cannot be re-committed. Verified via `git check-ignore -v`.

### AG2-10 · Lesson practice card on the mobile IEP screens
- **What changed:**
  - `apps/mobile/src/components/iep/LessonPracticeCard.tsx`: new component calling `getGoalLessonContext(goalId)` independently of the measured goal series, reusing Codex's `goalLessonPractice` keys across all 10 locales via `useTranslations("goalLessonPractice")` and `useLocale()`. Renders the same four states as web `CX2-7`: `ready` (skill title, `estimate` formatted as locale percent keeping `0%` distinct from `null` → `noEstimate`, `independentCompletions30d` locale integer, `lastPracticedAt` locale medium date or `noDate`), `no_lesson_data` (empty line only), `unavailable` (generic status line + one `>= 44pt` `Try again` button retrying only the lesson read without ever surfacing `reason` or error text), and nothing drawn for `not_applicable` (`no_serving_skill_ref`, `already_measured_in_mastery_probability`, `consent_or_hold`) or while loading. Ignores stale responses when `goalId` changes and guards `typeof getGoalLessonContext === "function"` so legacy partial test mocks remain safe.
  - `apps/mobile/src/screens/IepLivingCanonical.tsx` (staff): mounted `<LessonPracticeCard goalId={g.id} />` as a sibling directly under `<GoalRow>` (`testID="goal-measured-progress-${id}"`) when online, never inside the measured card and never altering progress status.
  - `apps/mobile/src/screens/ParentIepReviewCanonical.tsx` (parent): mounted `<LessonPracticeCard goalId={g.id} />` as a sibling directly under `<View testID="parent-goal-measured-${g.id}">` when `planStatus === "in_force"` and online (skipping lapsed/scheduled/no-plan views that cannot read lesson context).
  - `apps/mobile/src/__tests__/components/LessonPracticeCard.test.tsx`: 22 component tests covering all four states, locale formatting (`en` + `de`), `0%` vs `null`, all 3 `not_applicable` reasons, `unavailable` retry + non-disclosure of `reason`/error messages, stale-response cancellation on `goalId` change, all 10 locales populated, non-blocking measured progress + strict under-not-inside placement on both `IepLivingCanonical` and `ParentIepReviewCanonical`, and lapsed-plan suppression.
- **What was seen in component tree vs on a device:** Verified in React Native Testing Library / Jest component trees and Node unit suites; not rendered on a physical phone or iOS/Android simulator (no simulator daemon in this remote sandbox).

### Verification commands (baseline vs final)

| Command | Baseline (before AG2-10 screen wiring) | Final |
| --- | --- | --- |
| `apps/mobile`: `npm run test:components -- src/__tests__/components/LessonPracticeCard.test.tsx` | 20 passed, 2 failed (both staff & parent screen placement tests failed on untouched screens) | 1 suite, 22 passed, 0 failed |
| `apps/mobile`: `npm run test:components` (all 13 IEP & parity suites referencing `IepLivingCanonical` / `ParentIepReviewCanonical`) | — | 13 suites, 111 passed, 0 failed |
| `apps/mobile`: `npm test` | 1,623 passed, 0 failed | 1,623 passed, 0 failed |
| `apps/mobile`: `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | — | 0 errors (exit 0) |
| `apps/mobile`: `npm run lint` | — | 0 errors, 0 warnings in touched files (exit 0) |
| `apps/mobile`: `npm run audit:design && npm run audit:copy && npm run audit:e2e` | — | All PASS (exit 0) |
| `pnpm learner:safety` | — | PASS (`total=0 P0=0 P1=0 P2=0 P3=0`) |
| `node scripts/i18n-audit.mjs --quiet` | — | PASS (0 findings across 10 locales) |

Note: Full `cd apps/mobile && npm run test:components` (410+ suites) exceeds the 10-minute sandbox timeout as recorded in section 7; all 13 Jest suites covering `LessonPracticeCard`, `IepLivingCanonical`, `ParentIepReviewCanonical`, consent flows, and D15 mobile parity ran to completion (111/111 passed).

### Requests for the lead
- None blocking. Because mobile `LessonPracticeCard` reads Codex's `goalLessonPractice.*` keys directly from `apps/web/messages/*.json`, any copy adjustment Codex makes for `CX2-7-1` (such as English title casing in `en.json`) will apply to mobile automatically with no extra mobile change.

## 10. Follow-up (2026-12-14): Findings 55–58 and D13-R3 mobile render-matrix runner

- **Starting SHA:** `edce57e7`
- **Commits:**
  - `f3adfbb8` — `fix(e2e): revert staging retry resume hunk so retries always start fresh` (Finding 55, PR-blocking)
  - `c62d2221` — `test(mobile): assert git ls-files instead of working tree in focus-f11-truth` (Finding 58)
  - `4820f066` — `fix(mobile): guard unavailable reEngage, render-test lock pills, and update comments` (Finding 57)
  - `ea3cd230` — `fix(focus): isolate EmergencyAssist switch ids and verify switch presses` (Finding 56)
  - D13-R3 commit (this commit) — `feat(mobile): add d13-r3 mobile render-matrix runner over contract fixtures`

### Finding 55 · Revert staging retry resume hunk (`f3adfbb8`, PR-blocking)
- Reverted the FC-10 retry-reuse hunk in `e2e/tests/staging/focus-browser-strict-lock.spec.ts` and removed `resumeChoiceTestId` from `e2e/utils/focus-staging-prerequisites.ts` so `openFreshLesson` always presses `lesson-resume-start-fresh` and never resumes an unverified saved lesson from a prior run.
- Added regression assertion in `e2e/utils/focus-strict-lock-spec.test.ts` (confirmed failing on base `b4650122`: 3 passed, 1 failed; 8/8 passed across `focus-strict-lock-spec.test.ts` and `focus-staging-prerequisites.test.ts` after revert).

### Finding 58 · Assert git-tracked files instead of working tree in `focus-f11-truth.test.ts` (`c62d2221`)
- Replaced `fs.existsSync` on `apps/mobile/modules/lesson-lock/android/.gradle` with `git ls-files` (zero tracked files) and `git check-ignore` (confirming the ignore rule landed in `835a1f2f`). Verified 2/2 pass even when a local untracked `android/.gradle/` directory exists.

### Finding 57 · F14 `reEngage` unavailable guard, 4-phase pill render tests, and stale comments (`4820f066`)
- **(a)** Guarded `LessonLockController.reEngage()` in `apps/mobile/src/lessonLock/lessonLockController.ts` to return early when `phase === "unavailable" && !sessionId` so foregrounding never locks/pins without a server session (preserving reboot recovery via `adoptServerSession` when `sessionId` is present). Added regression test in `apps/mobile/src/__tests__/lesson-lock.test.ts` (confirmed failing on base: 13 passed, 1 failed; 14/14 passed after).
- **(b)** Added four rendered `<LessonLockProvider>` pill/modal tests (`idle`, `locked`, `pinned`, `unavailable`) to `apps/mobile/src/__tests__/components/lessonLockTruth.test.tsx` (12/12 passed across `lessonLockTruth` + `lessonLockPlayBuild`).
- **(c)** Updated the three stale comments (`lessonLockController.ts:8`, `LessonLockProvider.tsx:13`, `:31`).

### Finding 56 · F12 switch-scanning emergency/calm presses, `useId` target isolation, header & spec pins (`ea3cd230`)
- **(a)** Added switch scan-and-activate of `emergency-assist-button` (expecting `notifyMyAdult({ learnerId: "liam", reason: "get_my_adult" })`) alongside `focus-calm-corner` in `apps/web/src/components/learner/focus/GuardInterceptCard.test.tsx`, and added both switch presses (verifying `POST /api/bff/family/api/family/notify` and `/learner/calm` navigation, scoped to the guard card) to journey 9 of `e2e/tests/ui/focus-strict-lock.ui.spec.ts`.
- **(b)** Documented the switch-enabled fixture prerequisite and open post-v1 lane status in `apps/mobile/.maestro/flows/learner-focus-switch-guard.yaml` (F12's Maestro half stays open until a Focus-enabled mobile lane exists).
- **(c)** Suffixed `EmergencyAssist.tsx` `useLearnerAccessTarget` ids with `React.useId()` so mounting/unmounting a second instance never unregisters the first's targets; added regression test in `GuardInterceptCard.test.tsx` (confirmed failing on base: 12 passed, 1 failed; 49/49 passed across `apps/web/src/components/learner/focus/` after).
- **(d)** Corrected the header of `e2e/tests/ui/focus-strict-lock.ui.spec.ts` so it accurately notes journey 9's `accessibility-preferences` route stub.
- **(e)** Pinned journey 9, all six switch-scanned controls, and header truthfulness in `e2e/utils/focus-strict-lock-spec.test.ts` (confirmed failing on base: 4 passed, 1 failed; 5/5 passed after).

### D13-R3 · Mobile runner for the render matrix
- **What changed (matrix definition and ledger untouched — lead's files):**
  - `apps/mobile/scripts/render-matrix/realize-fixtures.mjs`: realizes all cases in `packages/lesson-shell/fixtures/generated-activity-contract.json` through `realizeGeneratedLesson → lessonSchema.safeParse → projectLessonForClient` (all 27 `(template, accessClass)` pairs, 0 problems).
  - `apps/mobile/scripts/render-matrix/measure.ts`: pure RN tree measurement helper checking `renders`, `reachable-control` (standard, `switch`, `eye-gaze`), `target-size` (including `dwell-area`), and `no-horizontal-scroll` from flattened RN styles (`StyleSheet.flatten`), emitting the exact record schema `scripts/ci/render-matrix.mjs judgeResults` expects.
  - `apps/mobile/scripts/render-matrix/mobile-render-matrix.runner.test.tsx`: Jest runner walking all **1,472 mobile cells** (`2 surfaces × 7 presentations × matching (template, accessClass) pairs × 4 registers × 2 viewports`), applying viewport (`useWindowDimensions` / `Dimensions.get`), presentation (`useLearnerProfile`, `renderProfile`, `responseMethod`, `confirmBeforeSubmit`, `dwellMs`, `reducedMotion`), and register (`learnerAgeBand`) to `<SwitchScanProvider><StepActivity ... /></SwitchScanProvider>`, and writing `{ schemaVersion: 1, tier: "mobile", cells }`.
  - `apps/mobile/scripts/run-render-matrix.mjs`: single CLI entrypoint (`node apps/mobile/scripts/run-render-matrix.mjs [--out <path>] [--judge]`) that realizes fixtures, runs the 1,472-cell Jest runner, prints `judgeResults(..., { tier: "mobile" })` + `renderSummary`, and writes `results.json`.
  - `apps/mobile/src/__tests__/components/render-matrix-runner.test.tsx`: 3 unit/component tests proving 27-pair fixture realization parity, mutation detection across all rules, and live mobile `<StepActivity>` measurement.
- **Measured mobile baseline (1,472 of 1,472 cells measured, 0 missing, 0 unexpected, 0 crashes):**
  - `renders`: **0 failures**
  - `reachable-control` (standard, `switch`, `eye-gaze`): **0 failures**
  - `no-horizontal-scroll`: **0 failures**
  - `target-size`: **1,472 failing cells** (real pre-existing mobile sub-floor targets under 64/72 px such as `44 pt` `Get a hint` / `Tap` / `Type` / symbol chips, unfloored `Highlight words`, and `64 pt` grouped buttons under `72 pt` in `prek2`).
- **What was seen in component tree vs on a device:** Verified in RNTL/Jest component trees, Vitest/jsdom, and Node unit tests. Not visually inspected on a physical phone, iOS/Android simulator, or live Chromium Playwright run for journey 9 (no simulator daemon in sandbox; live Playwright lane runs in CI).

### Verification commands (baseline vs final)

| Command | Baseline (before fix) | Final |
| --- | --- | --- |
| `node --test e2e/utils/focus-strict-lock-spec.test.ts e2e/utils/focus-staging-prerequisites.test.ts` | Finding 55: 3 pass, 1 fail; Finding 56(e): 4 pass, 1 fail | 9 passed, 0 failed |
| `pnpm --filter @aivo/web exec vitest run src/components/learner/focus/` | Finding 56(c): 12 pass, 1 fail | 4 files, 49 passed, 0 failed |
| `apps/mobile`: `node --test src/__tests__/lesson-lock.test.ts` | Finding 57(a): 13 pass, 1 fail | 14 passed, 0 failed |
| `apps/mobile`: `node --test src/__tests__/focus-f11-truth.test.ts` | failed if local `.gradle/` present | 2 passed, 0 failed (passes with local untracked `.gradle/`) |
| `apps/mobile`: `npm run test:components` (`render-matrix-runner`, `lessonLockTruth`, `lessonLockPlayBuild`) | — | 3 suites, 15 passed, 0 failed |
| `node apps/mobile/scripts/run-render-matrix.mjs` | no mobile runner | 1,472/1,472 cells measured, 0 missing, 0 unexpected (1,472 `target-size` findings; 0 `renders`, `reachable-control`, `no-horizontal-scroll`) |
| `apps/mobile`: `npm test` | — | 1,624 passed, 0 failed |
| `apps/mobile`: `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | — | 0 errors (exit 0) |
| `apps/mobile`: `npm run lint` | — | 0 errors (exit 0) |
| `apps/mobile`: `npm run audit:design && npm run audit:copy && npm run audit:e2e` | — | All PASS (exit 0) |
| `pnpm learner:safety && node scripts/ci/render-matrix.mjs validate --structure-only` | — | All PASS (exit 0) |

### Requests for the lead
1. **D13-R3 matrix & ledger wiring:** Name `apps/mobile/scripts/run-render-matrix.mjs` as the `mobile` tier's runner in `scripts/ci/render-matrix/matrix.json`, update `scripts/ci/render-matrix.mjs:424` to pass `tier: results.tier ?? "web"` into `judgeResults`, and replace the `tier: "mobile"` entry in `scripts/ci/render-matrix/open-cells.json` with a dated `target-size` open-cell entry (or open a mobile D13 target-size fix item analogous to D13-R1) for the 1,472 measured mobile `target-size` failures.
2. **Finding 56(b) Maestro lane:** `apps/mobile/.maestro/flows/learner-focus-switch-guard.yaml` remains tagged `post-v1` and open until a Focus-enabled mobile lane and switch-enabled fixture exist.

---

## 11. 2026-12-14 — D13-R3-1, AG2-2, AG2-3, and AG2-4

- **Commits (one per item, `Lane: antigravity`):**
  - `f89e2620` — `fix(mobile): report unmeasured style widths as not measured in render matrix` (`D13-R3-1`)
  - `3accddae` — `feat(learner-ui,stage,mobile): add shared math keypad and widen scene answers (ag2-2)` (`AG2-2`)
  - `c496233c` — `feat(learner-ui,lesson-shell,mobile): add first-then strip and non-pressuring visual timer (ag2-3)` (`AG2-3`)
  - `45228387` — `feat(mobile): wire shorterSteps, breakReminders, and keyboardOptimized pacing parity (ag2-4)` (`AG2-4`)

### D13-R3-1 · Mobile render-matrix unmeasured widths and separate declared-height report (`f89e2620`)
- Updated `apps/mobile/scripts/render-matrix/measure.ts` so widths/heights not explicitly declared on style props are recorded as `"not measured"` (`DimensionReading = number | "not measured"`), never fabricated as `0` and never counted as a `target-size` or `dwell-area` failure.
- Recorded `declaredHeightUnderFloor`, `declaredWidthUnderFloor`, and `unmeasuredControls` separately on every cell result, and surfaced `declaredHeightUnderFloorSummary` and `unmeasuredSummary` in `apps/mobile/scripts/run-render-matrix.mjs`.
- Left `scripts/ci/render-matrix/matrix.json`, `open-cells.json`, and `render-matrix.mjs` untouched.
- Added a base-failing test in `apps/mobile/src/__tests__/components/render-matrix-runner.test.tsx`: failed on base (`1 of 1 controls are under 72 px; the smallest is 0 by 72 ("First")`), passes **4 of 4** after fix.
- Full 1,472-cell run (`node apps/mobile/scripts/run-render-matrix.mjs`): **1,472/1,472** measured, **0 cells** report `0 wide`, `cellsWithUnmeasuredWidth: 1472/1472`, `cellsWithUnmeasuredHeight: 200/1472`, and all declared 44 pt controls (`activity-exit`, `activity-mode-*`, `studio-hint`, `activity-skip`, `studio-symbol-*`, `studio-option-*`, `activity-choice-*`) are listed separately.

### AG2-2 · Shared MathKeypad and widened scene answers (`3accddae`)
- Added a zero-dependency shared model (`packages/learner-ui/src/mathKeypadModel.ts`, exported as `@aivo/learner-ui/math-keypad`), web component (`packages/learner-ui/src/MathKeypad.tsx`), and native component (`apps/mobile/src/components/MathKeypadNative.tsx`) following Codex's approved math desk layout (`design/samples/2026-12-clean/math.html` + `math.css`): `0-9`, `/`, `.`, `−`, `(`, `)`, fraction template (`□/□`), and backspace; `>= 64 px` learner targets (`72 px` in `prek2`) and `>= 44 px` adult targets (counter-scaled on scaled stages); LTR mathematical key order preserved in RTL locales; deterministic row-major switch-scan order (`useScanTarget` / `ScanTarget`); translated labels across all 10 locales (`learner.lesson.stage.mathKeypad`, zero em-dashes, 0 English-identical regressions).
- Wired into all four surfaces on web and mobile: `TutorSurfaceRenderer.tsx` (web + mobile), `MathWorkbench.tsx` / `MathWorkbenchNative.tsx` (B12), `StageScene.tsx` / `StageSceneNative.tsx`, and `SpatialWorkspace.tsx` / `SpatialWorkspaceNative.tsx`.
- Widened `packages/stage-engine/src/scene-engine.ts` (`padInput`, `buildResponse`, `snapshotAnswer`) to accept fractions (`3/4`), decimals (`-0.75`), negatives, and parentheses (`(-3)/4`) while preserving integer number snapshots for count scenes and rejecting unfilled `□` fraction slots. Base-failing tests in `packages/stage-engine/src/__tests__/scene-engine.test.ts` failed on base (47 passed, 2 failed) and pass **49 of 49** across 6 test files after fix.

### AG2-3 · First-then strip and non-pressuring visual timer (`c496233c`)
- Added a zero-dependency regulation-supports model (`packages/learner-ui/src/regulationSupportsModel.ts`, exported as `@aivo/learner-ui/regulation-supports`), web components (`FirstThenStrip`, `VisualTimer`, `LessonRegulationSupports` in `packages/learner-ui/src/RegulationSupports.tsx`), and native components (`apps/mobile/src/components/RegulationSupportsNative.tsx`, using RTL-safe `<DirArrow dir="forward" />`), with 10-locale keys under `learner.lesson.regulation` (zero em-dashes).
- Mounted strictly opt-in in `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` and `apps/mobile/src/screens/TutorStage.tsx`: renders nothing by default, activates only when the learner's profile or Devin's `DV2-4` shell projection requests `first_then` and/or `visual_timer`, and the visual timer shows elapsed or optional remaining time without ever failing or locking a step at `0:00`.

### AG2-4 · Mobile pacing parity (`45228387`)
- Hydrated `shorterSteps`, `breakReminders`, and `keyboardOptimized` from `accessibility-preferences` in `apps/mobile/src/learnerProfile.tsx` with synced setters and safe `false` defaults outside the provider.
- Wired all three through `apps/mobile/src/lib/learnerPresentationAdapter.ts` and `apps/mobile/src/screens/TutorStage.tsx` to match web pacing parity (`shorterSteps` enables untimed/chunked pacing, `breakReminders` triggers the calm 4-step break nudge even on cached/offline payloads, and `keyboardOptimized` defaults response method to `"type"` when no assistive switch/AAC method takes priority).
- Added base-failing tests in `apps/mobile/src/__tests__/components/learnerProfilePacing.test.tsx`: failed **3 of 3** on base, pass **7 of 7** across `learnerProfilePacing` + `learnerPresentationAdapter` after fix.

### What was NOT verified on a device or simulator
- All UI and interaction checks were verified in RNTL/Jest component trees, Vitest/jsdom, TypeScript, ESLint, and static audits. None of `D13-R3-1`, `AG2-2`, `AG2-3`, or `AG2-4` were visually inspected on a physical iOS/Android device or simulator (no simulator daemon in this sandbox).
- Full `apps/mobile` `npm run test:components` (410+ suites) exceeds the 10-minute sandbox command budget; targeted component suites covering all touched files were run instead.

### Verification commands (baseline vs final)

| Command | Baseline (before fix) | Final |
| --- | --- | --- |
| `apps/mobile`: `npx jest src/__tests__/components/render-matrix-runner.test.tsx --runInBand` | 3 passed, 1 failed (`0 by 72`) | 4 passed, 0 failed |
| `node apps/mobile/scripts/run-render-matrix.mjs` | 960/1,472 cells reported `0 wide` | 1,472/1,472 measured, 0 cells `0 wide`; unmeasured widths & 44 pt declared heights listed separately |
| `pnpm --filter @aivo/stage-engine test` | 47 passed, 2 failed | 6 files, 49 passed, 0 failed |
| `pnpm --filter @aivo/learner-ui test` | — | 24 files, 1,849 passed, 0 failed (`MathKeypad` 4/4, `RegulationSupports` 5/5) |
| Web Vitest (`StageScene.*`, `SpatialWorkspace`, `MathWorkbench`, `TutorSurfaceRenderer.*`, `AttemptSyncStates`) | — | 12 files, 74 passed, 0 failed |
| Mobile Jest (`MathKeypadNative`, `SpatialWorkspace`, `StageSceneNative.*`, `RegulationSupportsNative`, `learnerProfilePacing`, `learnerPresentationAdapter`) | `learnerProfilePacing`: 0 passed, 3 failed | 7 suites, 23 passed, 0 failed |
| `apps/mobile`: `npm test` | — | 1,624 passed, 0 failed |
| `apps/mobile`: `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | — | 0 errors (exit 0) |
| `apps/web`: `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit` | — | 0 errors (exit 0) |
| `apps/mobile`: `npm run lint && npm run audit:design && npm run audit:copy && npm run audit:e2e` | — | All PASS (0 errors) |
| `pnpm learner:safety && node scripts/i18n-audit.mjs --quiet` | — | Both PASS (0 findings, 0 EN-identical) |

### Requests for the lead
1. **Re-measure web render matrix after AG2-2:** `StageScene.tsx` and `SpatialWorkspace.tsx` now render the shared `MathKeypad` (`>= 64 px` learner keys, `72 px` in `prek2`). Please re-measure the web render matrix on this tip.
2. **Wire mobile render-matrix runner after D13-R3-1:** `apps/mobile/scripts/run-render-matrix.mjs` now reports undeclared style widths as `"not measured"` (never as `0` or a failure) and separates declared-height-under-floor controls; ready for lead wiring into `scripts/ci/render-matrix/matrix.json`, `render-matrix.mjs`, and `open-cells.json`.
3. **DV2-4 shell projection:** `AG2-3` mounts strictly opt-in behind `resolveRegulationSupports(renderProfile)` and stays hidden until Devin's `DV2-4` projects `regulationSupports` (e.g., `["first_then", "visual_timer"]`) onto `renderProfile`.





