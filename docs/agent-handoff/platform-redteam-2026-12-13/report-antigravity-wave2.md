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

---

## Pull request 604

Date: 2026-12-15  
Branch: `integration/platform-redteam-2026-12-13`  
Starting SHA: `f57d95d5`  
Last PR 604 code commit: `a17b7be1` (plus Devin's F7 follow-up `6c4e1d8b` converting M6 to positive passing assertions)

### Commits (PR 604 items)
- `7b24f6c8` — `fix(learner-ui): keep math keypad caret in numerator until slash and guard unfinished fractions` (S10 + M7)
- `e72e80e4` — `fix(learner-ui): guard cached step stages and tighten regulation supports` (F6 + `TutorStage.tsx:1300-1301` guard)
- `fddd7c5b` — `test(billing): enforce drizzle where conditions in checkout mock` (M5)
- `a17b7be1` — `test(platform-admin): pass caller step-up args in coupon contract test` (M6; Devin then landed F7 in `6c4e1d8b` and converted both `it.fails` cases to ordinary passing `it(...)` assertions)

### 1. iOS Focus plugin (`focus-compile-ios`)
- Read and acknowledged the lead's fix `30a46b06f` (`addExtensionTargets` with target-folder paths and three regression tests in `apps/mobile/src/__tests__/aivo-focus-contract.test.ts`). Did not redo it. Standing by for any macOS `pod install` / `xcodebuild` failure once Actions resumes.

### 2. Lead's five fixes in Antigravity's lane
- Read and verified all five (`lesson-shell-w2.test.tsx` stage fields, raw-colour token migration in `packages/learner-ui`, `plane-shell`/`plane-support-care-journeys` copy-selector fixes, `clever-roster-row.test.tsx` cast, `objective-delivery-validation.generated.json` hash regeneration). None of the six pinned renderers was edited in this pass, and all ratchets (`check-raw-colours.mjs`, `check-design-ratchets.mjs`, `copy-selector-ratchet.test.mjs`) pass.

### 3. Cached lesson `step.stage` check (`apps/mobile/src/screens/TutorStage.tsx:1300-1301`)
- **Can it happen?** Yes. `lessonCache.put` stores lessons locally on device and `openOfflineMobileReserveEnvelope` (`apps/mobile/src/lib/offline.ts:341`) opens cached reserve envelopes without re-parsing every step through `lessonSchema`, so an older cached payload or fixture step without a valid stage can reach `TutorStage` and ask for `t("stages.undefined")`.
- **Guard (`e72e80e4`):** Exported `KNOWN_LESSON_STAGES`, `normalizeLessonStage`, and `findNextDistinctStage` from `packages/learner-ui/src/regulationSupportsModel.ts` (re-exported via `@aivo/learner-ui`) and wired both `apps/mobile/src/screens/TutorStage.tsx` and `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` to normalize `step.stage` before translating stage labels. Unrecognized or missing stages yield `null` and fall back cleanly without throwing a missing-key error.

### 4. S10 — Math keypad numerator/denominator caret rule (`7b24f6c8`)
- Fixed `applyMathKeypadKey` (`packages/learner-ui/src/mathKeypadModel.ts`) and `padInput` (`packages/stage-engine/src/scene-engine.ts`) so pressing `fraction` inserts `□/□` and keeps the caret in the numerator until `/` (or a second `fraction` press) advances into the denominator:
  - `fraction, 1, 2, 5` → `125/□` (was `1/25`)
  - `fraction, 1, 2, /, 5` → `12/5`
  - `fraction, -, 3, 4` → `-34/□` (was `-/34`)
  - `fraction, -, 3, /, 4` → `-3/4`
  - `1, 2, fraction, 5` → `12/5`
- **Base failure proof (on `f57d95d5`):** `@aivo/learner-ui` `MathKeypad.test.tsx` 2 failed / 3 passed; `@aivo/stage-engine` `scene-engine.test.ts` 2 failed / 20 passed (`expected '1/25' to be '125/□'`, `expected 'submit' to be 'needs_input'`); `@aivo/web` `TutorSurfaceRenderer.mathInput.test.tsx` 1 failed / 2 passed (`expected '1/2' to be '12/□'`). After fix: `5/5`, `22/22`, and `3/3` passing.

### 5. M7 — Unfinished fraction guard, physical keyboard, parser-matched keys, layout, Jest collection (`7b24f6c8`)
- Widened `hasUnfilledMathSlot` to reject both `□` and leading/trailing `/` (`□/□`, `12/□`, `12/`, `/5`) and wired it to disable submit and block submission in `TutorSurfaceRenderer.tsx` (web + mobile), `StageScene.tsx`, `StageSceneNative.tsx`, and `scene-engine.ts` (`buildResponse`).
- Widened the physical keyboard listener in `StageScene.tsx` to accept allowed `-`, `.`, and `/` keys and refuse `Enter` while `hasUnfilledMathSlot` is true.
- Added `MathKeypadCapabilities`, `getMathKeypadGridKeys`, and `mathKeypadColumns` (3-column layout when fractions and parentheses are omitted) so every surface offers only keys its parser accepts:
  - `SpatialWorkspace` (web + mobile) and `MathWorkbench` (web + mobile): `{ fractions: false, parentheses: false }`.
  - `StageScene` (web + mobile): integer-only on `count` scenes; no parentheses on `range` scenes (defaulting fractions enabled when `projectSceneForClient` strips `numericGrammar`).
- **Layout points:** Widened web `SpatialWorkspace.module.css` `.layout` answer column to `minmax(312px, 30%)` (preventing overflow across 761–1339 px) and mobile `SpatialWorkspaceNative.tsx` tablet answer card to `320 pt` (preventing key overlap on tablet). Verified via style calculation and RNTL/jsdom tests (`SpatialWorkspace.test.tsx` tablet spy at `1024x768`, 7/7 passed); **NOT** rendered in a live browser or physical/simulated tablet in this sandbox (see "What was NOT checked on a device" below).
- **Jest collection:** Added `"<rootDir>/src/components/stage/**/__tests__/**/*.test.tsx"` to `apps/mobile/jest.config.cjs`; `npx jest --listTests | grep MathWorkbenchNative` matches and `MathWorkbenchNative.test.tsx` runs and passes.

### 6. F6 — First-then strip and visual timer (`e72e80e4`)
- **Producer identification & contract for Devin:** `handoff-devin.md` (**DV2-4 · Carry the dropped support fields**) assigns the server producer to **Devin**: `services/learning-svc/src/routes/lesson-shell.ts`, `packages/lesson-shell/src/adaptation.ts`, and `packages/lesson-shell/src/types.ts` should project `synthesisProfile.regulationSupports` (already defined in `LearnerSupportProfile.schema.json:388-389,650,656` and `services/iep-svc/src/lib/accommodation-token-seed.ts:34-35` with tokens `"first_then"` and `"visual_timer"`) onto `RenderProfile.regulationSupports?: string[]`, which `resolveRegulationSupports` already consumes. Those files sit in Devin's/lead's lane; the field agreement is listed under "Requests for the lead".
- **All five minor fixes landed (`e72e80e4`):**
  1. Removed dead `estimatedSeconds` casts on web (`LessonShellClient.tsx`) and mobile (`TutorStage.tsx`); `VisualTimer` receives `plannedSeconds={null}` (honest open-ended elapsed mode).
  2. Added `elapsedByStepRef` persistence to `VisualTimer` / `LessonRegulationSupports` (web + mobile) and wired `regulationElapsedRef` (reset per `session.sessionId`) in `TutorStage.tsx` so elapsed seconds survive break unmount/remount (`RegulationSupportsNative.test.tsx` proves it).
  3. Deduplicated identical `first`/`then` labels in `deriveFirstThenCopy` and advanced `then` to the next distinct stage via `findNextDistinctStage`.
  4. Replaced literal `→` in web `FirstThenStrip` with an RTL-mirrored inline SVG (`data-rtl-mirror="true"`, `rtl:-scale-x-100`, `transform: scaleX(-1)` in RTL).
  5. Strengthened `RegulationSupports.test.tsx` to assert actual clock reset (`0:10` remaining, no-rush cleared, `0:00` elapsed).
- **Base failure proof (on `7b24f6c8`):** `@aivo/learner-ui` `RegulationSupports.test.tsx` 1 failed / 5 passed; `apps/mobile` `RegulationSupportsNative.test.tsx` 1 failed / 2 passed. After fix: `7/7` (`@aivo/learner-ui`), `64/64` (`RegulationSupportsNative.test.tsx` + `lesson-shell-w2.test.tsx`), and `8/8` (`StageKillSwitchDraftContinuity.test.tsx` + `StepPresentation.test.tsx`).

### 7. M5 and M6 (`fddd7c5b`, `a17b7be1`)
- **M5 (`fddd7c5b`):** Replaced the condition-ignoring reservation lookup and tail-mutating update in `services/billing-svc/tests/t1-checkout-stripe-body.test.ts` with a fail-closed `PgDialect().sqlToQuery()` WHERE and ORDER BY evaluator. Added two M5 regression tests proving cross-user, cross-tenant, non-reserved (`checkout_created`), and expired holds are ignored and `attachReservationToCheckout` updates only the matching `id` while leaving bystander rows untouched. Base failure proof: 3 passed, 2 failed on the old mock; 5/5 passed immediately after; **7/7 pass** on branch tip after Devin added S3 & S6 cases on top of the evaluator.
- **M6 (`a17b7be1`):** Updated `apps/platform-admin/src/app/platform/coupons/__tests__/t14-coupon-console-contract.test.ts` to pass explicit caller `(stepUpToken, idempotencyKey)` arguments matching `apps/platform-admin/src/lib/platform-api/index.ts` conventions. When Devin subsequently landed F7 (`6c4e1d8b`), our updated assertions flipped red immediately and Devin converted both `it.fails` cases into ordinary passing positive `it(...)` tests (`2/2 passed`).

---

## D23

Date: 2026-12-15  
Branch: `integration/platform-redteam-2026-12-13`

### Commits (D23 items)
- `71377bed` — `test(mobile-e2e): support learner stage v1 across maestro flows`
- `bd4b1b1b` — `feat(admin): persist console v3 pins and rail state and restore popover focus` (D14 step 7 shell behaviour)
- `b652139d` — `test(e2e): add switch-on learner stage and admin console input specs` (D23 learner switch-on + D14 step 7 UI/plane specs)
- `2c759c40` — `docs(focus): record clinical lead D17 choice 10 conditions in native safety spec` (Group C document-only update; Focus Phase B remains closed)
- `5bcd0b66` — `test(mobile-e2e): align lesson-chrome P04 regexes with dual-state stage flows` *(E7 correction: supersedes non-existent SHA `53fb3958` cited in `ba6642b2`)*
- `e0f4cd46` — `test(admin): widen scope union type in console preferences test` *(E7 correction: supersedes non-existent SHA `8bcdb690` cited in `ba6642b2`)*
- `99a81a16` — `fix(learner-ui): project numericGrammar on range scenes and gate fraction keys` (#607 review finding 2)
- `8c661331` — `test(mobile): verify R5 unreadable surface retry and SecureStore cleanup` (R5 on phone)
- `a9ca0efb` — `fix(learner-ui): narrow range scene answer union before reading numericGrammar` (web + mobile strict typecheck)

### 1. Mobile E2E flows rewritten for `AIVO_FEATURE_LEARNER_STAGE_V1` (`71377bed`, `5bcd0b66`)
Audited all Maestro flows and helpers under `apps/mobile/.maestro/` against every UI change gated on `useLearnerStageFlag` / `getLearnerStageEnabled` (`TutorStage.tsx`, `LearnerStageFrame.native.tsx`, `LearnerStageHost.native.tsx`, `LearnerAppLayout.tsx`, `TodayTasks.tsx`, `MasteryCeremony.tsx`, `Complete.tsx`). Rewrote every affected flow and helper so each passes with `AIVO_FEATURE_LEARNER_STAGE_V1` **both ON and OFF** without deleting any flow or weakening any assertion:

| File changed | What broke with stage ON | Dual-state rewrite |
| --- | --- | --- |
| `apps/mobile/.maestro/flows/deeplink-stage-homework-mode.yaml` | Waited for `lesson-exit` (`TutorStage.tsx:1901` hides top header under stage); checked only `today-plan-root` & `learner-home-root` | Waits for `(lesson-exit\|exit)` and asserts `today-plan-root`, `learner-home-root`, and `today-tasks` are all absent |
| `apps/mobile/.maestro/flows/lesson-explainer-preview.yaml` | Waited for legacy-only `"Step .*"` after Start lesson (`LearnerStageFrame` renders `"2 / 8"`) | Waits for shared semantic root `lesson-root-step` (present in both states) |
| `apps/mobile/.maestro/flows/lesson-explainer-video.yaml` | Waited for legacy-only `"Step .*"` after Start lesson | Waits for shared semantic root `lesson-root-step` |
| `apps/mobile/.maestro/flows/learner-lesson-complete.yaml` | Loop checked `notVisible: "You did it!.*"`; completion asserted `CompleteCard` + `LegacyComplete` only (`stageEnabled` renders `MasteryCeremony` → `today-tasks`) | Loop stops on `lesson-root-completed`; branches on `mastery-ceremony` (`ceremony-done` → `today-tasks`) vs legacy (`You did it!`, `complete-review-later`, `lesson-complete-done`, `learner-session-complete`, `complete-back-to-today` kept intact) |
| `apps/mobile/.maestro/flows/learner-lesson-complete-recovery.yaml` | Tapped only `lesson-next` on armed finish and waited only for `"You did it!.*"` after reconnect | Taps `(lesson-next\|stage-submit)`; after `lesson-root-completed`, verifies `mastery-ceremony` + `ceremony-done` (stage ON) or `"You did it!.*"` (stage OFF); also wrapped `stage-submit` in `lesson-finish-armed` when `next && authority.finishArmed` (`LearnerStageHost.native.tsx:114`) |
| `apps/mobile/.maestro/flows/learner-lesson-lock.yaml` | Asserted `"Step .*"`, looped on `"You did it!.*"`, waited only for `"You did it!.*"` + `lesson-complete-done` | Asserts `lesson-root-(welcome\|step)`, loops on `lesson-root-completed`, supports `stage-choice-*`/`stage-submit`, and branches completion on `mastery-ceremony` vs `"You did it!.*"` |
| `apps/mobile/.maestro/flows/learner-focus-switch-guard.yaml` | Tapped `nav-tab-home` inside lesson (`LearnerAppLayout.tsx:41` hides tab bar when `stageOnly=true`) | Taps `nav-tab-home` when visible (stage OFF), otherwise triggers blocked navigation via `openLink: "aivo://learner"` (stage ON) |
| `apps/mobile/.maestro/helpers/walk-lesson-fast.yaml` | Did not handle `LearnerStageWorkspace` `stage-choice-*` or `stage-submit` | Added `stage-submit` into Step-1 enabled union and folded `stage-choice-.*` into existing choice regex for **zero added lookup cost** when stage is off |

- **Dual-state simulator proof (`apps/mobile/src/__tests__/stage-switch-maestro-flows.test.ts`):**
  - **Before rewrite:** `0 passed, 7 failed` (all 7 passed stage OFF and failed stage ON with exact predicted errors: missing `lesson-exit`, `"Step .*"`, `"You did it!.*"`, `nav-tab-home`).
  - **After rewrite:** `7 passed, 0 failed` across BOTH stage OFF and stage ON (including non-eligible and eligible `LearnerStageWorkspace` steps); `lesson-walk-sim.test.ts` `23/23` passed (all D19 Lever 1–5 budgets held); `e2e-flow-contracts.test.ts` `25/25` passed; `lesson-chrome.test.ts` **failed at `71377bed`** on its P04 regexes and reached `21/21` passed **only at `5bcd0b66`** (E7 correction); `LearnerStageHost.test.tsx` `9/9` passed; `npm run audit:e2e` and `node scripts/e2e-plan.mjs` pass.

### 2. Switch-on UI specs & D14 step 7 (`bd4b1b1b`, `b652139d`, `e0f4cd46`)
- **D14 step 7 shell behaviour (`bd4b1b1b`):** Added `apps/web/src/components/admin/v3/shell/useConsoleShellPreferences.ts` + wired into `ConsoleFrame.tsx` to persist per-console pinned destinations (filtered strictly against server-authorized hrefs), persist sidebar rail open/collapsed state across reloads, and restore focus to topbar popover invokers on Escape/close (condition 14). Unit verification: `dashboard-shell.test.tsx` (25/25) + `useConsoleShellPreferences.test.tsx` (2/2) = **27/27 passed**.
- **Four new dual-state Playwright specs (`b652139d`, zero copy selectors):**
  1. `e2e/tests/ui/learner-stage-switch.ui.spec.ts` — names `AIVO_FEATURE_LEARNER_STAGE_V1` & `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`; covers bounded frame, mid-lesson kill switch back to legacy frame, D11 official logo & target geometry, and S10/M7 math input via pointer, touch, and physical keyboard in both switch states (3 tests).
  2. `e2e/tests/ui/admin-input-shells.ui.spec.ts` — names `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`; covers all four shells (district, school, SPED, and sponsor 4th shell) at 1440 px and 390 px, condition 14 (skip link, named icon buttons, drawer breakpoint, search/palette, rail & pin persistence, Escape focus return), and **fails if any learner name appears in a home's visible text or accessible names** (8 tests).
  3. `e2e/tests/ui/admin-input-charts-and-boards.ui.spec.ts` — names `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`; covers chart companion tables, keyboard arrow inspection, Escape tooltip dismissal, pipeline Move-to menu keyboard/Escape focus return, and count-tile toggling across all four homes (4 tests).
  4. `e2e/tests/plane/plane-home-v3-input.plane.spec.ts` — names `AIVO_PLATFORM_HOME_V3`; tests Codex's rebuilt `PlatformHome` (`b66157d2`) inside today's `PlatformShell` for `PLATFORM_ADMIN` and `SUPPORT_AGENT` in both switch states, with provenance disclosure, chart table toggle, and home privacy gate (2 tests).
- **D15 Phase B status (updated 2026-12-15):** The owner opened D15 Phase B areas 1, 3, 4, and 5 (`3ca546d3`; areas 2, 6, 7 still wait for choice 13, the name). As of `report-codex-wave2.md:1046`, Codex has not yet landed page/reader structures for areas 1, 3, 4, or 5. `e2e/tests/ui/adult-input-*.ui.spec.ts` and D15 mobile parity screens will be added as Codex and Devin deliver each area.

### 3. Opened on 2026-12-15 — #607 review findings, R5 mobile, and D21 min-version gate proposal
1. **#607 Review Finding 2 — `numericGrammar` omitted by client projection (`99a81a16`, `a9ca0efb`):**
   - **Confirmed against code:** `packages/content-pack/src/scene-client.ts` returned `{ kind: "count" }` and `{ kind: "range", target }` without `numericGrammar`, while `StageScene.tsx:327` and `StageSceneNative.tsx:731` defaulted `allowFraction` to `true` when `numericGrammar` was absent — even though `interpretNumeric` (`DEFAULT_GRAMMAR = { version: "numeric/v1", decimal: "." }`) refuses fractions unless `numericGrammar.fraction === true`.
   - **TDD red→green fix:** Wrote failing tests first in `packages/content-pack/src/__tests__/scene-client.test.ts` (1 failed / 10 passed), `apps/web/src/components/learner/stage/StageScene.cloudCoachPhone.test.tsx` (1 failed / 7 passed), and `apps/mobile/src/__tests__/components/StageSceneNative.register.test.tsx` (1 failed / 1 passed). Then updated `ClientSceneAnswer` and `projectSceneAnswerForClient` in `packages/content-pack/src/scene-client.ts` to preserve non-key `numericGrammar` on `count` and `range` (deep-cloning `units`, zero leakage of `tolerance` or `target`, byte-for-byte unchanged for scenes without `numericGrammar`), and updated `StageScene.tsx:326` and `StageSceneNative.tsx:730` to gate `allowFraction` strictly on `Boolean(scene.answer.numericGrammar?.fraction)`. All suites pass (`scene-client.test.ts` + `scene-answer.test.ts` 17/17, `StageScene.cloudCoachPhone.test.tsx` 8/8, `scene-engine.test.ts` 22/22, `StageSceneNative.register.test.tsx` + `MathKeypadNative.test.tsx` 6/6, `teaching-isolation.test.ts` 33/33, `learning-svc` `lesson-shell-answer-keys.test.ts` 2/2 non-DB).
2. **#607 Review Finding 1 — regulation widgets hidden in served sessions (STOPPED & escalated to lead + Devin as Gate B):**
   - **Confirmed end-to-end across every session producer:**
     - Upstream producers (`services/assessment-svc/src/services/support-profile.ts:76-78`, `services/iep-svc/src/lib/accommodation-token-seed.ts:34-35`, migrations `0491`/`0495`, `LearnerSupportProfile.schema.json:388-389,650,656`) store `"first_then"` and `"visual_timer"`.
     - `services/brain-svc/src/brain_svc/services/adaptation_profile.py:175-186` (`support_profile_accommodations`) and `packages/lesson-shell/src/adaptation.ts:121-131` read `profile.regulation.supports` and project ONLY `"movement_breaks"`, dropping `"first_then"` and `"visual_timer"`.
     - `packages/pedagogy/src/adaptive/support-requirements.ts` (`SUPPORT_KEYS` / `SUPPORT_CATALOG`) has no entries for `"first_then"` or `"visual_timer"` (the exact same gap identified by the lead on R2 in `f0b58611`).
     - `packages/lesson-shell/src/types.ts:800-851` (`renderProfileSchema`) and `services/learning-svc/src/services/support-delivery.ts` emit neither `firstThen`/`visualTimer` flags nor `first_then`/`visual_timer` tokens on `PrepareLessonResponse.renderProfile` or `PrepareLessonResponse.supports`.
   - **Action per lead rule:** Stopped without modifying backend service contracts. Escalated to the lead and Devin under Requests for the lead (below) as a Gate B contract change aligned with Devin's R2 `SUPPORT_CATALOG` fix.
3. **R5 on the phone (`8c661331`):**
   - Verified `apps/mobile/src/components/TutorSurfaceRenderer.tsx:11` imports the shared `useSurfaceSubmission` hook (`@/lib/tutor-stage/useSurfaceSubmission`, containing Devin's `5b8e483ce` fix) backed by `secureKeyValueStore` (`apps/mobile/src/lib/secureStoreKey.ts`, which injectively encodes colon-containing `aivo:surface-operation:<scopeKey>` keys for `expo-secure-store`).
   - Added mobile R5 regression tests in `apps/mobile/src/__tests__/components/surface-scoring.test.tsx` covering (a) direct `POST /api/tutor/surface-submit` returning HTTP 200 `{ outcome: "unreadable", receiptId: null, correct: null, verdict: "confirmed" }` on `TutorSurfaceRenderer` (`math_expression`, `scoring: { mode: "exact" }`), verifying `secureKeyValueStore.removeItem`, real `createSecureKeyValueStore` encoded-slot deletion, editable input retention, and retry under a fresh `operationId`; and (b) simulated app restart + `GET /api/tutor/surface-submissions/:operationId` recovery confirming `outcome === "unreadable"` with `receiptId === null`, dropping the durable operation marker and retrying under a new `operationId` (**17/17 passed**).
4. **Proposal: D21 Mobile Minimum-Version Gate (`prompt-antigravity.md`, "Opened on 2026-12-15"):**
   *Proposal only — requires a backend route/contract (Gate B for Devin) and is turned on only once the D19 store release is live, on the owner's line.*
   - **Why a route/contract is needed:** `evidence/cutover-baseline.md:79` confirms no minimum-version or forced-update endpoint or client check exists today in `services/*/src` or `apps/mobile/src`.
   - **Proposed backend contract (Devin, Gate B):** Add an unauthenticated public endpoint `GET /api/identity/mobile/version-policy` (or an unauthenticated `mobileClientPolicy` block on the public bootstrap route) returning:
     ```json
     {
       "contractVersion": "mobile-version-policy/1",
       "enforcement": "off",
       "ios": { "minSupportedVersion": "1.0.0", "storeUrl": "https://apps.apple.com/..." },
       "android": { "minSupportedVersion": "1.0.0", "storeUrl": "https://play.google.com/..." }
     }
     ```
     Controlled strictly by server environment configuration (`enforcement`: `"off" | "warn" | "block"`, defaulting to `"off"` in every environment until the owner approves cutover after the D19 store release is live on both stores). Cacheable with short `Cache-Control: public, max-age=300`.
   - **Proposed mobile client behavior (`apps/mobile`, Antigravity):**
     - Read current installed version from existing `getBuildInfo().appVersion` (`apps/mobile/src/buildInfo.ts`, powered by already-installed `expo-application` — **zero native-config or binary changes**).
     - Fetch `version-policy` on app launch and foreground resume (debounced); compare `appVersion` against platform `minSupportedVersion` using strict numeric SemVer `(major, minor, patch)`.
     - **Fail-open on network error, 5xx, timeout, or `"unknown"` dev build version:** never lock out a learner because of a transient outage or local dev build.
     - When `enforcement === "warn"` and `appVersion < minSupportedVersion`: render a calm, dismissible banner linking to `storeUrl`.
     - When `enforcement === "block"` and `appVersion < minSupportedVersion`: render a full-screen accessible "Update Aivo to continue" gate above the root navigator (no old-design bypass, >= 48 pt primary button opening `storeUrl`, localized in all 10 mobile locales, accessible to VoiceOver/TalkBack and hardware keyboard).

### 4. Proposal: How the phone app learns D15 switches (`prompt-antigravity.md` §3)
*Proposal only — nothing built until the owner decides and Devin proposes any Gate B contract change.*

| Approach | How it works | Pros | Costs & risks |
| --- | --- | --- | --- |
| **Option A — Build-time settings per store release** (like `accountEntry.ts` `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2` & `eas.json` `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`) | Flag baked into the EAS build env at compile time; changing it requires shipping a new iOS/Android binary. | Zero network latency on cold start; works for signed-out pre-auth screens where no user/tenant exists; zero `identity-svc` contract change; no mid-session layout flicker. | Every enable or emergency rollback waits on Apple App Store + Google Play review (hours to days) and user update adoption; cannot enable per-tenant/staging cohort on one shared binary; requires maintaining parallel store/preview profiles in `eas.json`. |
| **Option B — Runtime server flag read** (like `useLearnerStageFlag` → `/api/learner/stage-config` backed by `identity-svc`) | Authenticated app polls/reads per-tenant/user flags from `identity-svc` (cached locally in `SecureStore` keyed by `userId:tenantId`). | Instant staging-line activation on shared preview builds; per-tenant/per-area gradual rollout; instant emergency kill switch without a store release. | Cannot govern **signed-out pre-auth** screens (`access` / sign-in) before authentication without a separate public/anonymous config endpoint; requires a **Gate B** change by Devin if `identity-svc`'s flags response adds D15 area keys; requires careful offline caching (`SecureStore`) to avoid flash-of-old-UI on cold launch. |

**Recommendation (Hybrid split):**
1. Keep **build-time** (`EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2`) **only** for the signed-out pre-auth access/sign-in surface, where no authenticated tenant context exists on first paint.
2. Use a **runtime server flag** (one versioned Gate B payload from `identity-svc` with per-area booleans + kill switches, cached per `userId:tenantId` in `SecureStore` for immediate offline first paint) for the post-auth D15 mobile areas (`family`, `educator`, `iep`, `assessment`), matching `useLearnerStageFlag` so staging validation and emergency rollback never block on a store release.

### 5. Native configuration impact
- **None.** Zero commits in this PR 604 + D23 pass modify `apps/mobile/app.json`, `app.config.*`, `eas.json`, `plugins/**`, `modules/**`, `ios/**`, or `android/**`. No new native binary build is required.

### 6. What was NOT checked on a device, emulator, or live browser (`prompt-antigravity.md` §4)
- **No physical device** (iOS Safari with VoiceOver, Android Chrome with TalkBack, or a tablet with a hardware keyboard) was used in this sandbox.
- **No Android emulator or iOS simulator** ran the 7 rewritten Maestro flows against a live staging backend; they were verified hermetically via `MaestroSim` (`stage-switch-maestro-flows.test.ts` + `lesson-walk-sim.test.ts`), `e2e-flow-contracts.test.ts`, `audit:e2e`, and `e2e-plan.mjs`.
- **No live Chromium browser / Next.js server** executed the 4 new Playwright specs in this sandbox (no Playwright browser binary installed in `~/.cache/ms-playwright`); they were verified by `tsc --noEmit`, `playwright test --list` (15 UI tests + 2 plane tests), and `copy-selector-ratchet.test.mjs` (2/2).
- **M7 layout fixes** (`SpatialWorkspace.module.css` 761–1339 px web column and `SpatialWorkspaceNative.tsx` 320 pt tablet card) were verified from computed style geometry and RNTL/jsdom tests, not visually inspected on a live browser or tablet simulator.

### 7. Verification commands (baseline vs final)

| Command | Baseline (before fix) | Final |
| --- | --- | --- |
| `pnpm --filter @aivo/learner-ui exec vitest run src/MathKeypad.test.tsx` | 3 passed, 2 failed (`1/25`, `-/34`) | 5 passed, 0 failed |
| `pnpm --filter @aivo/stage-engine exec vitest run src/__tests__/scene-engine.test.ts` | 20 passed, 2 failed | 22 passed, 0 failed |
| `pnpm --filter @aivo/content-pack build && pnpm --filter @aivo/content-pack exec vitest run src/__tests__/scene-client.test.ts src/__tests__/scene-answer.test.ts` | `scene-client`: 10 passed, 1 failed (omitted `numericGrammar`) | 17 passed, 0 failed |
| `pnpm --filter @aivo/lesson-shell exec vitest run tests/teaching-isolation.test.ts` | — | 33 passed, 0 failed |
| `services/learning-svc`: `node --test --import tsx tests/lesson-shell-answer-keys.test.ts` | — | 2 passed, 0 failed (10 DB-gated skipped) |
| `pnpm --filter @aivo/web exec vitest run src/components/learner/stage/StageScene.cloudCoachPhone.test.tsx` | 7 passed, 1 failed (plain range offered `/`) | 8 passed, 0 failed |
| `pnpm --filter @aivo/web exec vitest run src/components/learner/TutorSurfaceRenderer.mathInput.test.tsx src/components/learner/stage/SpatialWorkspace.test.tsx src/components/learner/stage/band/MathWorkbench.test.tsx src/components/learner/stage/StageScene.cloudCoachPhone.test.tsx` | `TutorSurfaceRenderer.mathInput`: 2 passed, 1 failed | 31 passed, 0 failed |
| `apps/mobile`: `npx jest --runInBand src/__tests__/components/StageSceneNative.register.test.tsx src/__tests__/components/MathKeypadNative.test.tsx` | `StageSceneNative.register`: 1 passed, 1 failed (plain range offered `fraction`) | 6 passed, 0 failed |
| `apps/mobile`: `npx jest --runInBand src/__tests__/components/surface-scoring.test.tsx` | — | 17 passed, 0 failed (includes R5 direct POST, restart+GET recovery, and SecureStore key encoding) |
| `apps/mobile`: `npx jest --config jest.config.cjs src/__tests__/components/MathKeypadNative.test.tsx src/components/stage/band/__tests__/MathWorkbenchNative.test.tsx src/__tests__/components/SpatialWorkspace.test.tsx --runInBand` | `MathWorkbenchNative` not collected | 3 suites passed (11+ tests, 0 failed) |
| `pnpm --filter @aivo/learner-ui exec vitest run src/RegulationSupports.test.tsx` | 5 passed, 1 failed | 7 passed, 0 failed |
| `apps/mobile`: `npx jest --config jest.config.cjs src/__tests__/components/RegulationSupportsNative.test.tsx src/__tests__/components/lesson-shell-w2.test.tsx --runInBand` | `RegulationSupportsNative`: 2 passed, 1 failed | 2 suites, 64 passed, 0 failed |
| `pnpm --filter @aivo/web exec vitest run src/components/learner/lesson-shell/StageKillSwitchDraftContinuity.test.tsx src/components/learner/lesson-shell/StepPresentation.test.tsx` | — | 8 passed, 0 failed |
| `services/billing-svc`: `node --test --import tsx tests/t1-checkout-stripe-body.test.ts` | 3 passed, 2 failed (old condition-ignoring mock) | 7 passed, 0 failed (includes Devin's S3/S6 tests) |
| `pnpm --filter @aivo/platform-admin exec vitest run src/app/platform/coupons/__tests__/t14-coupon-console-contract.test.ts` | 2 `it.fails` (did not pass caller step-up args) | 2 passed positive assertions (after M6 `a17b7be1` + Devin F7 `6c4e1d8b`) |
| `apps/mobile`: `node --experimental-strip-types --test src/__tests__/stage-switch-maestro-flows.test.ts src/__tests__/lesson-walk-sim.test.ts src/__tests__/e2e-flow-contracts.test.ts src/__tests__/lesson-chrome.test.ts` | `stage-switch-maestro-flows`: 0 passed, 7 failed; `lesson-chrome`: failed at `71377bed` | 76 passed, 0 failed at `5bcd0b66` (7 + 23 + 25 + 21; E7 correction) |
| `apps/mobile`: `npx jest --config jest.config.cjs src/__tests__/components/LearnerStageHost.test.tsx --runInBand` | — | 9 passed, 0 failed |
| `pnpm --filter @aivo/web exec vitest run src/components/admin/v3/shell/useConsoleShellPreferences.test.tsx src/app/admin/__tests__/dashboard-shell.test.tsx` | — | 27 passed, 0 failed |
| `e2e`: `tsc --noEmit` on 4 new specs + `playwright test --list` (`ui-chromium` & `playwright.plane.config.ts`) | — | 0 type errors; 15 UI tests + 2 plane tests listed |
| `node --test scripts/ci/__tests__/copy-selector-ratchet.test.mjs` | — | 2 passed, 0 failed |
| `node packages/design-tokens/scripts/check-raw-colours.mjs && node scripts/ci/check-design-ratchets.mjs && node scripts/ci/check-official-logo.mjs && pnpm learner:safety && node scripts/i18n-audit.mjs --quiet` | — | All PASS (0 findings, 0 new raw colours, 0 learner safety findings) |
| `apps/mobile`: `npm run audit:design && npm run audit:copy && npm run audit:e2e && npm test` | — | All PASS; **1,655+ passed, 0 failed** |
| `apps/mobile`: `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck && npm run lint` | — | **0 errors** (exit 0; 31 pre-existing hook warnings) |
| `apps/web`: `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit` | — | **0 errors** (exit 0) |

### 8. Requests for the lead
1. **Gate B contract for F6 (`first_then` & `visual_timer` in served sessions — #607 review finding 1):** Stopped on service/contract changes per instruction. Joint Gate B proposal is now filed at `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-regulation-supports-delivery.md` (B6.7; see `## Close-out` → G1).
2. **Gate B contract for D21 Mobile Minimum-Version Gate:** Filed as standalone proposal `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-mobile-version-policy.md` (B6.10; see `## Close-out` → G8).
3. **Wire the four switch-on browser specs into `e2e.yml` and the switch-on CI job** (Antigravity did not edit workflows; all four specs have now run in headless Chrome both switch-OFF and switch-ON — see `## Close-out` → G2 & E6):
   - `e2e/tests/ui/learner-stage-switch.ui.spec.ts` (`AIVO_FEATURE_LEARNER_STAGE_V1`, `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`)
   - `e2e/tests/ui/admin-input-shells.ui.spec.ts` (`AIVO_FEATURE_ADMIN_DASHBOARDS_V3`)
   - `e2e/tests/ui/admin-input-charts-and-boards.ui.spec.ts` (`AIVO_FEATURE_ADMIN_DASHBOARDS_V3`)
   - `e2e/tests/plane/plane-home-v3-input.plane.spec.ts` (`AIVO_PLATFORM_HOME_V3`)
4. **Owner decision on D15 mobile switches:** Filed as standalone proposal `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-mobile-d15-switches.md` (B6.11; see `## Close-out` → G8).
5. **Device / emulator follow-up:** Run the 7 rewritten Maestro flows on an Android emulator and iOS simulator with `AIVO_FEATURE_LEARNER_STAGE_V1` both ON and OFF, and verify M7 web/tablet layout plus D14 console keyboard/screen-reader paths on the requested device lane once provisioned.

---

## Close-out

*Reported against `docs/agent-handoff/platform-redteam-2026-12-13/closeout/prompt-antigravity.md` (including the 2026-12-16 review items E1–E8, the E2 Enter-key follow-up, the 16 Dec owner answers, and the 16 Dec evening note on held admin homes).*

### Commits in this close-out pass (branch `integration/platform-redteam-2026-12-13`, non-rebase merges only)
- `e99713a8` — `docs(switch-on): add Gate B proposals B6.7, B6.10, and B6.11` (G1, G8; folded into Devin's B6.7 file in merge `d1d89b16`)
- `96189384` — `fix(content-pack): keep numericGrammar on range scenes only and document header` (G3)
- `2f8e01c3` — `feat(admin): isolate console prefs per person and org, persist groups, and size drawer 44px` (G4)
- `27c6a276` — `fix(mobile): hide lesson-finish-armed wrapper from accessibility tree and add test` (G5.1)
- `9bc27fef` — `fix(studio-slices): raise native StudioUI action floor to 64pt and body to 18pt` (G6.4)
- `e6443b03` — `fix(admin): remove duplicate nested main landmark on sponsor page` (G2 browser unblock)
- `c006d3a4` — `fix(learner-ui): add stage-lets-go testid to StageScene instruction CTA` (G2 browser unblock)
- `cd5a2974` — `fix(admin): render heading and Retry button in SponsorDashboard unavailable states` (G2 browser unblock)
- `165bbfbf` — `fix(learner-ui): block fraction after bare sign or decimal and guard malformed slash` (E1)
- `80a05788` — `fix(learner-ui): preventDefault on accepted physical math keys in StageScene` (E2)
- `a760acb0` — `fix(learner-ui): skip StageScene physical keyboard handler on focused controls` (E2 Enter-key follow-up)
- `333e6f7a` — `fix(learner-ui): prevent First-Then from repeating fallback text on unknown legacy stages` (E3)
- `bdf0c584` — `test(mobile): retry second stage choice, keep placeholder check, and handle iOS focus-guard dialog` (E4)
- `f56f7e40` — `fix(admin): return ConsoleFrame popover focus only on Escape, close button, or trigger` (E5)
- `d3743829` — `test(studio): pin unified Studio switch and test served Today launch and retry with switch on` (E8)
- `c4ff5620` — `test(e2e): harden switch-on learner, admin, and platform browser specs (G2, E6)` (G2, E6)
- `d2f93563` — `docs(admin-dashboards): reconcile Phase A spec table with consolidated UI and plane specs (G2.4)` (G2.4)
- `7ac48033` — `test(mobile): use client-submittable unreadable expression in R5 surface tests after E1` (caught during G6.2 full sharded Jest run)

### E1–E8 Review Fixes (test-first)

- **E1 (`165bbfbf`, plus `7ac48033`):**
  - Refused `fraction` / `/` after a bare sign (`-`, `+`) or decimal point (`.`) and treated any `/` without digits on both sides (or multiple slashes such as `1//2`) as unfinished in both `packages/learner-ui/src/mathKeypadModel.ts` and `packages/stage-engine/src/scene-engine.ts`; rebuilt `@aivo/learner-ui` and `@aivo/stage-engine`.
  - **Before → After:**
    - `pnpm --filter @aivo/stage-engine exec vitest run src/__tests__/scene-engine.test.ts`: `22 passed, 1 failed` → **`23 passed, 0 failed`**.
    - `pnpm --filter @aivo/learner-ui exec vitest run src/MathKeypad.test.tsx`: **`5 passed, 0 failed`**.
    - `apps/mobile`: `npx jest --config jest.config.cjs --runInBand src/__tests__/components/StageSceneNative.register.test.tsx`: **`2 passed, 0 failed`**.
  - **Follow-on caught by G6.2 (`7ac48033`):** Because `TutorSurfaceRenderer.tsx:178` gates `tutor-math-submit` on `!hasUnfilledMathSlot(trimmedValue)`, the two R5 mobile tests in `apps/mobile/src/__tests__/components/surface-scoring.test.tsx` that previously typed `"1//2"` were now rightly blocked client-side before POST. Updated those two tests to enter `"1 + ?"` (passes client unfilled-fraction check and reaches the server's `outcome: "unreadable"` response): `15 passed, 2 failed (timeout)` → **`17 passed, 0 failed`**.

- **E2 (`80a05788`) and E2 Enter-key follow-up (`a760acb0`):**
  - `80a05788`: Called `event.preventDefault()` on accepted physical keyboard math keys (including `/`, digits, Backspace, Enter) in `apps/web/src/components/learner/stage/StageScene.tsx` so Firefox Quick Find never opens on `/`. Before: `8 passed, 1 failed` → After: **`9 passed, 0 failed`**.
  - `a760acb0`: Skipped the window `keydown` handler whenever focus is on a button, link, or other interactive control outside `[data-testid="stage-math-keypad"]`, and always skipped `Enter` on any focused interactive control (including keypad buttons) so pressing Enter on a hint/break/coach/keypad button activates that control instead of submitting the typed answer.
  - **Before → After:** `pnpm --filter @aivo/web exec vitest run src/components/learner/stage/StageScene.cloudCoachPhone.test.tsx`: `9 passed, 1 failed` → **`10 passed, 0 failed`**.

- **E3 (`333e6f7a`):**
  - Fixed `deriveFirstThenCopy` in `packages/learner-ui/src/regulationSupportsModel.ts` to use a distinct `"This step"` fallback so an unknown or empty cached legacy stage never repeats `"Finish and celebrate"` in both First and Then slots; rebuilt `@aivo/learner-ui`.
  - **Before → After:** `pnpm --filter @aivo/learner-ui exec vitest run src/RegulationSupports.test.tsx`: `7 passed, 1 failed` → **`8 passed, 0 failed`**.

- **E4 (`bdf0c584`):**
  - `apps/mobile/.maestro/helpers/walk-lesson-fast.yaml`: tracks retry on stage-on `stage-choice-.*` steps and taps `index: 1` (a different choice) instead of tapping `index: 0` again.
  - `apps/mobile/.maestro/flows/learner-lesson-complete.yaml`: preserved `assertNotVisible: ".*Jordan.*"` on the stage-on completion branch. **Product question for the lead:** `apps/mobile/src/components/learner-stage/MasteryCeremony.tsx:65-91` currently renders neither `${MAESTRO_LEARNER_NAME}` nor `"Here's what you worked through"` (recap copy), so those two assertions cannot pass against today's `MasteryCeremony` component without a product change. Flagged here rather than silently dropped.
  - `apps/mobile/.maestro/flows/learner-focus-switch-guard.yaml`: routed the stage-on deep link through `../helpers/certification-open-link.yaml` on iOS so the flow never hangs on an unanswered iOS SpringBoard "Open in Aivo?" system dialog.
  - **Before → After:** `apps/mobile`: `node --experimental-strip-types --test src/__tests__/stage-switch-maestro-flows.test.ts`: `7 passed, 1 failed` (new wrong-first-choice + iOS dialog tests) → **`8 passed, 0 failed`** (`stage-switch-maestro-flows.test.ts` + `lesson-walk-sim.test.ts` + `e2e-flow-contracts.test.ts` + `lesson-chrome.test.ts`: **`77 passed, 0 failed`**).

- **E5 (`f56f7e40`):**
  - Tracked `restoreFocusRef` in `apps/web/src/components/admin/v3/shell/ConsoleFrame.tsx` (`Panel`) so closing a topbar popover by clicking elsewhere leaves focus on the clicked target, and focus returns to the trigger button only on Escape, the panel's close control, or clicking the trigger itself.
  - **Before → After:** `pnpm --filter @aivo/web exec vitest run src/app/admin/__tests__/dashboard-shell.test.tsx`: `28 passed, 1 failed` → **`29 passed, 0 failed`**.

- **E6 (`c4ff5620`):**
  - Updated `e2e/tests/plane/plane-home-v3-input.plane.spec.ts` to assert minimum rendered counts (headings, cards, provenance disclosures, chart table toggles) before looping, fixed the invalid `"SUPPORT_AGENT"` role literal to canonical `"SUPPORT"`, and checked both `CommandChart`'s wide/compact toggle (`header button[aria-expanded]`) and its `<details><summary>` companion table. Verified in real headless Chrome in both switch states (**2/2 passed ON, 2/2 passed OFF**; see G2 below).

- **E7 (this commit):**
  - Corrected lines 444–445, 466, and 551 above: `5bcd0b66` and `e0f4cd46` are explicitly marked as superseding the non-existent commit SHAs (`53fb3958` and `8bcdb690`) cited in `ba6642b2`, and `lesson-chrome.test.ts` is explicitly marked as failing at `71377bed` and reaching `21/21` only at `5bcd0b66`.

- **E8 (`d3743829`):**
  - Pinned `unifiedStudioEnabled={false}` on the legacy cases in `apps/web/src/components/learner/studio/StudioSequenceClient.test.tsx` and added two served `aivo.lesson-envelope.v1` cases through `LearningStudioHost` with the unified Studio switch ON (Today occurrence launch and retry recovery).
  - **Before → After:** `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO=true pnpm --filter @aivo/web exec vitest run src/components/learner/studio/StudioSequenceClient.test.tsx`: `4 passed, 2 failed` → **`8 passed, 0 failed`** with `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO=true` AND **`8 passed, 0 failed`** with `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO=false`.

### G1–G9 Close-out Status

#### G1. Regulation supports delivery (B6.7)
- **Done (proposal phase):** Wrote Antigravity's half of the joint Gate B proposal in `e99713a8` and merged it cleanly into Devin's `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-regulation-supports-delivery.md` in non-rebase merge `d1d89b16`.
- Agreed on **one field shape** with Devin (`regulationSupports` / `supports` projection from `SUPPORT_CATALOG`), documenting which web (`LessonShellClient.tsx`) and mobile (`TutorStage.tsx`) renderers read it, older-app backward compatibility (optional field ignored safely by older clients), and the session-to-widget end-to-end tests on both web and mobile.
- **Per B6.6 and Gate B:** No product contract build started until the owner approves B6.7; no learner switch is enabled for any staging-representative run until B6.7 ships.

#### G2. Four switch-on browser specs fixed and run in real headless Chrome (`c4ff5620`, `d2f93563`, `e6443b03`, `c006d3a4`, `cd5a2974`)
- **Spec hardening (`c4ff5620`):**
  1. `e2e/tests/ui/learner-stage-switch.ui.spec.ts`: asserts `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` wire projection + `POST /api/lesson-shell/prepare`, asserts live draft preservation (`"2/4"` survives 30s kill-switch flip from bounded frame ON back to legacy `ChoiceGrid`), documents explicitly in the file header what is mocked (`stage-config` & `prepare` for deterministic math keypad tests) and what that leaves unproven (full `identity-svc`/`learning-svc` live stack), and exercises 834×1112 & 1112×834 tablet viewports (G6.1).
  2. `e2e/tests/ui/admin-input-shells.ui.spec.ts`: enforces `>= 44×44 px` touch targets at 390 px, actually opens the navigation drawer dialog and verifies Escape focus return, covers 1440 px, 1112 px, 834 px, 390 px, 320 px, 200% zoom, and Arabic (`dir="rtl"`), runs `@axe-core/playwright` WCAG 2.2 AA scans, and checks zero learner names in visible text or accessible names.
  3. `e2e/tests/ui/admin-input-charts-and-boards.ui.spec.ts`: asserts non-zero fixture minimums before every loop and tests both switch-OFF and switch-ON states.
  4. `docs/agent-handoff/platform-redteam-2026-12-13/admin-dashboards/interaction-spec.md` (`d2f93563`): reconciled the Phase A spec table so it lists the 3 consolidated specs (`admin-input-shells.ui.spec.ts`, `admin-input-charts-and-boards.ui.spec.ts`, `plane-home-v3-input.plane.spec.ts`) rather than separate `admin-input-patterns` / `admin-input-a11y` files whose assertions live inside the consolidated specs.
- **Real headless Chrome runs (`/usr/bin/google-chrome`, v158, `E2E_CHROMIUM_PATH=/usr/bin/google-chrome`):**
  - **Customer UI specs — Switches OFF** (`AIVO_FEATURE_LEARNER_STAGE_V1=false AIVO_FEATURE_LEARNER_EXPERIENCE_V2=false AIVO_FEATURE_ADMIN_DASHBOARDS_V3=false`, `E2E_PORT=3100`):
    - Command: `E2E_CHROMIUM_PATH=/usr/bin/google-chrome E2E_PORT=3100 AIVO_FEATURE_LEARNER_STAGE_V1=false AIVO_FEATURE_LEARNER_EXPERIENCE_V2=false AIVO_FEATURE_ADMIN_DASHBOARDS_V3=false pnpm --filter @aivo/e2e exec playwright test --project=ui-chromium tests/ui/learner-stage-switch.ui.spec.ts tests/ui/admin-input-shells.ui.spec.ts tests/ui/admin-input-charts-and-boards.ui.spec.ts`
    - Result: **`18 passed, 0 failed`** (9.5m).
  - **Customer UI specs — Switches ON** (`AIVO_FEATURE_LEARNER_STAGE_V1=true AIVO_FEATURE_LEARNER_EXPERIENCE_V2=true AIVO_FEATURE_ADMIN_DASHBOARDS_V3=true`, `E2E_PORT=3101`):
    - Command: `E2E_CHROMIUM_PATH=/usr/bin/google-chrome E2E_PORT=3101 AIVO_FEATURE_LEARNER_STAGE_V1=true AIVO_FEATURE_LEARNER_EXPERIENCE_V2=true AIVO_FEATURE_ADMIN_DASHBOARDS_V3=true pnpm --filter @aivo/e2e exec playwright test --project=ui-chromium tests/ui/learner-stage-switch.ui.spec.ts tests/ui/admin-input-shells.ui.spec.ts tests/ui/admin-input-charts-and-boards.ui.spec.ts`
    - Result: **`18 passed, 0 failed`** (9.7m).
  - **Platform Plane spec — Switch ON (`AIVO_PLATFORM_HOME_V3=true`):**
    - Command: `E2E_CHROMIUM_PATH=/usr/bin/google-chrome AIVO_PLATFORM_HOME_V3=true pnpm --filter @aivo/e2e exec playwright test -c playwright.plane.config.ts tests/plane/plane-home-v3-input.plane.spec.ts`
    - Result: **`2 passed, 0 failed`** (29.8s).
  - **Platform Plane spec — Switch OFF (`AIVO_PLATFORM_HOME_V3=false`):**
    - Command: `E2E_CHROMIUM_PATH=/usr/bin/google-chrome AIVO_PLATFORM_HOME_V3=false pnpm --filter @aivo/e2e exec playwright test -c playwright.plane.config.ts tests/plane/plane-home-v3-input.plane.spec.ts`
    - Result: **`2 passed, 0 failed`** (26.5s).
  - **Static gates:** `node --test scripts/ci/__tests__/copy-selector-ratchet.test.mjs` (`2 passed, 0 failed`), `pnpm --filter @aivo/e2e exec tsc --noEmit` (`0 errors`).
  - **Honest scope note (standalone web server & held admin homes):**
    - Standalone `apps/web` runs without `IDENTITY_SVC_URL` or `ADMIN_SVC_URL`. Without `IDENTITY_SVC_URL`, `learnerStageEnabled()` fails closed (`false` per `learner-stage-config.ts:14-15`); Test 14 explicitly verifies that fail-closed behavior plus `POST /api/lesson-shell/prepare` and V2 wire projection, while Test 15 proves live bounded-frame ON → `"2/4"` draft → 30s kill-switch flip OFF → `"2/4"` preserved in legacy `ChoiceGrid`.
    - Without `ADMIN_SVC_URL`, District/School/SPED fall back to `AdminConsoleShell` (`orgAdminContext()` unverified), while `/admin/sponsor` mounts `[data-admin-dashboard-v3="sponsor"]` and exercises all V3 `ConsoleFrame` interactions (rail collapse persistence across reload, pin persistence across reload, 1112 px zero overflow, Help popover Escape focus return, Ctrl+K command palette, axe WCAG 2.2 AA).
    - **Rebuilt admin homes are marked WAITING on acceptance** (per lead 16 Dec note and `evidence/builder-acceptance-2026-12-16.md`: only SPED is accepted for Codex to apply; District, School, Sponsor, and Platform builders returned to Devin). Codex's held patch was **not** applied.

#### G3. `numericGrammar` loose ends (`96189384`; B6.8 approved by owner 16 Dec)
1. Updated the kept/stripped field header in `packages/content-pack/src/scene-client.ts:14-50` to document `numericGrammar` explicitly as format-only metadata on `range` scenes.
2. Expanded `packages/content-pack/src/__tests__/scene-client.test.ts` to cover all 8 grammar fields (`version`, `decimal`, `fraction`, `units`, `canonicalUnit`, `grouping`, `percent`, `exponent`) plus `.strict()` schema rejection of any injected answer-like field (`value`, `target`, `tolerance`).
3. Stopped projecting `numericGrammar` on `count` scenes (range-only, matching the web and mobile renderers).
- **Before → After:** `pnpm --filter @aivo/content-pack exec vitest run src/__tests__/scene-client.test.ts src/__tests__/scene-answer.test.ts`: `10 passed, 1 failed` (`scene-client`) → **`17 passed, 0 failed`**.

#### G4. Console pins, rail state, group-collapse map, and drawer sizing (`2f8e01c3`)
- Keyed browser storage per `(personId, organizationId, scope)` as `aivo.admin.nav.v3:${person}:${org}:${scope}` in `apps/web/src/components/admin/v3/shell/useConsoleShellPreferences.ts` (two admins on one browser and one admin across two organizations never share pins, rail state, or collapsed nav groups).
- Added persisted nav-group collapse map in `ConsoleNav.tsx` and raised `AdminNavDrawer.tsx` close control to `size-11` (`44×44 px`).
- **Before → After:** `pnpm --filter @aivo/web exec vitest run src/components/admin/v3/shell/useConsoleShellPreferences.test.tsx src/app/admin/__tests__/dashboard-shell.test.tsx`: new two-person / two-org isolation tests failed before → **`32 passed, 0 failed`** (`3` + `29` including E5).

#### G5. Maestro rewrite follow-ups (`27c6a276`, `bdf0c584`)
1. **`lesson-finish-armed` wrapper (`27c6a276`):** Added `importantForAccessibility="no"` on the wrapper `View` in `apps/mobile/src/components/learner-stage/LearnerStageHost.native.tsx:114`. Layout impact: none (no flex/padding/margin styles; inherits child button geometry). Accessibility tree impact: wrapper is non-accessible (`importantForAccessibility="no"`), so VoiceOver/TalkBack sees only the inner `stage-submit` button with zero extra focus stop. Component test in `apps/mobile/src/__tests__/components/LearnerStageHost.test.tsx`: `9 passed, 1 failed` → **`10 passed, 0 failed`**.
2. **Stage-ON lane and fixture for L6:** No current CI lane enables `AIVO_FEATURE_LEARNER_STAGE_V1=true` (`learner-stage-v1.yaml` is tagged `flag-gated`, excluded by `FLAG_GATED_TAGS` in `apps/mobile/scripts/e2e-plan.mjs:64`). Once B6.7 ships and B6.6 permits turning the stage switch on in staging, wire a dedicated `mobile-e2e.yml` stage-on lane targeting a staging cohort tenant where `identity-svc` `/api/learner/stage-config` returns `enabled: true`, with `learner.alpha` seeded with a reviewed Nova lesson reserve in `4.NF.B.3d` and exact choice option IDs, running `deeplink-stage-homework-mode`, `learner-lesson-complete`, `learner-lesson-complete-recovery`, and `learner-stage-v1`.
3. **URGENT — `known-failures.json` expiry on 2026-12-20:** `learner-lesson-complete` (Android + iOS) and `learner-lesson-complete-recovery` (Android) expire from `apps/mobile/.maestro/known-failures.json` on **2026-12-20**. **Our Maestro flow rewrite will NOT by itself make them pass on staging**: both entries fail at `lesson-root-welcome` because staging's Nova reserve for `learner.alpha` cell `4.NF.B.3d` was empty and generation was refused (run 1633, `owner: lead / Devin DV1-6b`). Replenishing the staging `4.NF.B.3d` reserve and re-running Android shard 1 + iOS shard 1 in `mobile-e2e.yml` is required before 2026-12-20.
4. **Who runs the 4 non-default flows:**
   - `learner-lesson-lock.yaml` (`aivo-pad`): **Nobody in CI emulators/simulators** (`DEVICE_OWNER_EXCLUDED_TAGS`, `e2e-plan.mjs:78`); reserved for an enrolled device-owner AIVO Pad in the physical device lab.
   - `learner-focus-switch-guard.yaml` (`post-v1`): **Nobody** (`POST_V1_EXCLUDED_TAGS`, `e2e-plan.mjs:56`); Focus is excluded from v1 store builds and no switch-scanning-enabled fixture learner or Focus-enabled mobile lane exists yet.
   - `lesson-explainer-preview.yaml` (`flag-gated`): **Nobody in default lanes** (`FLAG_GATED_TAGS`, `e2e-plan.mjs:64`); requires `AIVO_FEATURE_LESSON_EXPLAINERS=true` and explicit `--include-tags flag-gated` / direct `maestro test`.
   - `lesson-explainer-video.yaml` (`flag-gated`): **Nobody in default lanes** (`FLAG_GATED_TAGS`, `e2e-plan.mjs:64`); requires `AIVO_FEATURE_LESSON_EXPLAINERS=true` plus a seeded `deterministic_video` (`mp4` + `captions`) rendition for `${MAESTRO_LESSON_TUTOR_SLUG}`.
5. **Android emulator:** Not available in this remote Linux sandbox (no Android SDK/AVD, KVM/emulator binary, or macOS iOS Simulator). The 7 flows were verified hermetically via `MaestroSim` (`stage-switch-maestro-flows.test.ts` 8/8, `lesson-walk-sim.test.ts` 23/23, `e2e-flow-contracts.test.ts` 25/25, `lesson-chrome.test.ts` 21/21 = **77/77 passed**). Real emulator/simulator execution goes to the mobile CI lane when Actions resumes.

#### G6. Things previously only described
1. **G6.1 — M7 tablet layout verified in real Chromium (`c4ff5620`):** Rendered the math keypad at `1112×834` (landscape tablet) and `834×1112` (portrait tablet) in `/usr/bin/google-chrome` with stage both OFF and ON inside `learner-stage-switch.ui.spec.ts`. Observed: `documentElement.scrollWidth - clientWidth <= 2` (zero horizontal overflow), `>= 10` keypad buttons rendered, every measured key `>= 44×44 px`, fraction keys visible when `numericGrammar.fraction === true` and omitted when absent, and brackets never offered.
2. **G6.2 — Whole-suite sharded mobile Jest count (4 shards, `apps/mobile`):**
   - Command: `npx jest --config jest.config.cjs --shard=<1..4>/4 --maxWorkers=2` (run on `7ac48033`):
     - Shard 1/4: `105/105` suites, `1,077/1,077` tests passed (`0` failed, `0` pending)
     - Shard 2/4: `105/105` suites, `824/824` tests passed (`0` failed, `0` pending)
     - Shard 3/4: `105/105` suites, `932/932` tests passed (`0` failed, `0` pending)
     - Shard 4/4: `104/104` suites, `1,794/1,794` tests passed (`0` failed, `0` pending)
   - **Whole-suite total across 4 shards:** **`419 / 419` unique suites passed, `4,627 / 4,627` tests passed, `0` failed, `0` pending.**
3. **G6.3 — iOS Focus plugin:** Requires macOS (`pod install` + `xcodebuild`); waits for the lead's macOS lane when Actions resumes (L8).
4. **G6.4 — Target-size fixes & ledger entries for L9 (`9bc27fef`):**
   - **Fixed (`9bc27fef`):** `packages/studio-slices/src/native/StudioUI.tsx` raised from `44 pt` action / `17 pt` body to `minHeight: 64` / `fontSize: 18` (`studio-access.test.tsx`: `7 passed, 1 failed` → **`8 passed, 0 failed`**).
   - **Recorded for lead `open-cells.json` ledger (L9) — remaining sub-64 pt mobile controls:**

| Surface / File | Control(s) | Measured size | Target floor | Owner | Note / Blocker |
| --- | --- | --- | --- | --- | --- |
| `apps/mobile/src/components/lessonShellW2.tsx` | `exitBtn`, `readAloudBtn`, `supportLauncher` | `48 pt`, `44×44 pt`, `56 pt` | `64 pt` | `antigravity` | Verbatim regex-pinned by `apps/mobile/src/__tests__/lesson-chrome.test.ts:84-87`; lift together with `lesson-chrome.test.ts` |
| `apps/mobile/src/components/lessonShell.tsx` | choice / hint / toggle / hearIt / `primaryBtnFill`; scratchpad / submit / offer | `48 pt`; `56 pt` | `64 pt` | `antigravity` | Legacy lesson chrome buttons |
| `apps/mobile/src/components/stage/band/CodeGridNative.tsx:364` | grid cell / action button | `44 pt` | `64 pt` | `antigravity` | Stage band control |
| `apps/mobile/src/components/stage/band/InkCanvasNative.tsx:261,264` | ink toolbar controls | `44 pt`, `48 pt` | `64 pt` | `antigravity` | Stage band control |
| `apps/mobile/src/components/learner-stage/StageSceneNative.tsx:822` | `ladderChip` | `44 pt` | `64 pt` | `antigravity` | Stage ladder chip |
| Mobile render matrix (`apps/mobile/scripts/run-render-matrix.mjs`) | 1,472 cells with declared sub-floor controls (`activity-exit`, `activity-mode-*`, `studio-hint`, `activity-skip`, `studio-symbol-*`, `studio-option-*`, `activity-choice-*`) | `44 pt` (and `64 pt` under `72 pt` in `prek2`) | `64 pt` / `72 pt` (`prek2`) | `antigravity` (controls) / `lead` (L9 `open-cells.json` wiring) | `renders`: 0 fail, `reachable-control`: 0 fail, `no-horizontal-scroll`: 0 fail |

#### G7. D15 specs & mobile parity
- **Status: Waiting on Codex/Devin.** Areas 1, 3, 4, 5 are open per the 15 Dec owner answers (and B1.13 set the product name to **"Aivo Learning"** on 16 Dec). `e2e/tests/ui/adult-input-*.ui.spec.ts` and D15 phone parity screens start as Codex lands each area's pages/screens (`C10`).

#### G8. Standalone Gate B proposals (`e99713a8`)
- `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-mobile-version-policy.md` (**B6.10**): covers settings names, ownership & update workflow, full test plan (below/at/above minimum, network failure fail-open, unknown version), OTA update interaction, and shipping with `enforcement: "off"`.
- `docs/agent-handoff/platform-redteam-2026-12-13/switch-on/proposal-mobile-d15-switches.md` (**B6.11**): covers build-time vs runtime split, conflict resolution when build-time and runtime disagree, and `/api/users/me/flags` coordination with Devin.

#### G9. Rebuilt console homes
- **Status: Waiting on acceptance** (per 16 Dec evening lead note and `evidence/builder-acceptance-2026-12-16.md`). Only the special-education builder is accepted (Codex applies SPED only in section 7); District, School, Sponsor, and Platform builders went back to Devin. Antigravity did **not** apply Codex's held patch and will add per-home tile/queue/empty-state/keyboard/name assertions as each accepted home lands on the branch.

### Native configuration impact
- **None.** No commit in this close-out pass touches `apps/mobile/app.json`, `app.config.*`, `eas.json`, `plugins/**`, `modules/**`, `ios/**`, or `android/**`.

### What was NOT run and why
- **No physical device** (iOS Safari with VoiceOver, Android Chrome with TalkBack, or tablet with hardware keyboard) — unavailable in this remote Linux sandbox.
- **No Android emulator or iOS Simulator** — no Android SDK/AVD, KVM, or macOS/Xcode in this sandbox; Maestro flows ran via `MaestroSim` only (`77/77` passed).
- **No macOS `pod install` / `xcodebuild`** for the iOS Focus plugin (G6.3 / L8) — requires macOS.
- **No live multi-service backend stack (`identity-svc`, `admin-svc`, `learning-svc`)** during the local headless Chrome Playwright runs — standalone `apps/web` fails closed on `learnerStageEnabled()` without `IDENTITY_SVC_URL` and falls back to `AdminConsoleShell` on District/School/SPED without `ADMIN_SVC_URL` (Sponsor V3 shell and Platform V3 plane home ran live in Chrome; math keypad tests mock `stage-config` & `prepare` as documented in `learner-stage-switch.ui.spec.ts`).
- **No rebuilt District/School/Sponsor/Platform/SPED home assertions** — held pending builder acceptance and Codex landing each accepted home (G9).
- **No GitHub Actions workflows edited or triggered, no PR opened, no staging touched.**







