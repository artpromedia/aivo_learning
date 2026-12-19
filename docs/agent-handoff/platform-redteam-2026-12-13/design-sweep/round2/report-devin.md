# Devin Handoff Report — Round 2 D7 Mobile Client (`devin/611-d7-mobile`)

- **Base branch:** `origin/claude/611-switch-on` (`09cdeb9a2`)
- **Lane branch:** `devin/611-d7-mobile`
- **PR / Actions / Staging:** None opened, none triggered, staging untouched.

---

## Summary of Changes

1. **Native V2 template renderers (`apps/mobile/src/components/lessonShellV2Templates.tsx`, wired in `apps/mobile/src/components/lessonShellGeneratedActivity.tsx`):**
   - Added 9 new native carrier widgets supporting touch (`Pressable`, >= 56pt targets), switch scanning (`ScanTarget`), and VoiceOver/TalkBack (`accessibilityRole`, `accessibilityLabel`, `accessibilityState`, `accessibilityLiveRegion`), plus `V2PlacementCarrierAdapter` and `NATIVE_V2_TEMPLATE_RENDERERS` covering all 31 V2 planner-servable templates (15 planner-enabled new `@1`, 5 planner-enabled retained `@2`, and all 11 V1 `@1`).
2. **Six-beat native chrome (`apps/mobile/src/components/learner-stage/StagePhaseTrack.native.tsx`, `apps/mobile/src/screens/TutorStage.tsx`):**
   - Renders the 6 V2 beats (`start`, `watch`, `together`, `my_turn`, `extra`, `show`) driven directly by `@aivo/lesson-shell/client`'s `slotToV2Beat(slotId)` when `experienceVersion === "v2"`, using `learner.lesson.beats.*` keys across all 10 locales (`apps/web/messages/{en,es,fr,de,pt,ar,zh,ja,ko,hi}.json`) with `extra` named `"Practice"` (not `"Extra"`).
   - Preserves the existing 3-phase V1 track (`learn`, `practice`, `check`) completely unchanged for V1 sessions.
3. **Native V2 capability declaration (`apps/web/src/lib/lesson-shell/clientCapabilities.ts`):**
   - Added `learner_experience_v2: true, supported_activity_contract: "v2"` to the `navigator.product === "ReactNative"` object literal only (web branch untouched for Codex).
4. **Failing-first Jest test suite (`apps/mobile/src/__tests__/components/D7MobileV2.test.tsx`):**
   - Verified failing on base before implementation; covers all 31 servable templates from `@aivo/lesson-shell/client`, native capability declaration + removal-fails-coverage check, all 9 new native widgets (keyed answer, switch scan activation via `SwitchScanProvider`, VoiceOver/TalkBack labels), V2 6-beat chrome + Muse `s7` unscored display, and V1 3-phase track unchanged.

---

## Servable Templates and Native Renderers (31 / 31)

| Template Tag | Category | Native Renderer |
| --- | --- | --- |
| `place-on-a-line@1` | New V2 (`@1`, plannerEnabled) | `PlaceOnLineNative` (`lessonShellV2Templates.tsx`) |
| `highlight-in-passage@1` | New V2 (`@1`, plannerEnabled) | `HighlightInPassageNative` (`lessonShellV2Templates.tsx`) |
| `find-on-map@1` | New V2 (`@1`, plannerEnabled) | `FindOnMapNative` (`lessonShellV2Templates.tsx`) |
| `echo-the-rhythm@1` | New V2 (`@1`, plannerEnabled) | `EchoRhythmNative` (`lessonShellV2Templates.tsx`) |
| `run-the-steps@1` | New V2 (`@1`, plannerEnabled) | `RunTheStepsNative` (`lessonShellV2Templates.tsx`) |
| `fix-the-bug@1` | New V2 (`@1`, plannerEnabled) | `FixTheBugNative` (`lessonShellV2Templates.tsx`) |
| `test-and-improve@1` | New V2 (`@1`, plannerEnabled) | `TestAndImproveNative` (`lessonShellV2Templates.tsx`) |
| `share-out@1` | New V2 (`@1`, plannerEnabled) | `ShareOutNative` (`lessonShellV2Templates.tsx`) |
| `split-into-parts@1` | New V2 (`@1`, plannerEnabled) | `SplitIntoPartsNative` (`lessonShellV2Templates.tsx`) |
| `plan-a-route@1` | New V2 (`@1`, plannerEnabled) | `RunTheStepsNative` (`lessonShellV2Templates.tsx`) |
| `act-in-scene@1` | New V2 (`@1`, plannerEnabled) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `move-along@1` | New V2 (`@1`, plannerEnabled) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `listen-and-say@1` | New V2 (`@1`, plannerEnabled) | `GeneratedActivityWorkspaceNative` (`lessonShellGeneratedActivity.tsx`) |
| `make-and-describe@1` | New V2 (`@1`, plannerEnabled) | `GeneratedActivityWorkspaceNative` (`lessonShellGeneratedActivity.tsx`) |
| `teach-it-back@1` | New V2 (`@1`, plannerEnabled) | `GeneratedActivityWorkspaceNative` (`lessonShellGeneratedActivity.tsx`) |
| `sort-into-groups@2` | Retained V2 (`@2`, plannerEnabled) | `GroupedBoardNative` (`lessonShellGeneratedActivity.tsx`) |
| `put-in-order@2` | Retained V2 (`@2`, plannerEnabled) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `predict-first@2` | Retained V2 (`@2`, plannerEnabled) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `read-the-results@2` | Retained V2 (`@2`, plannerEnabled) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `look-back@2` | Retained V2 (`@2`, plannerEnabled) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `choose-answer@1` | V1 (`@1`) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `work-it-together@1` | V1 (`@1`) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `sort-into-groups@1` | V1 (`@1`) | `GroupedBoardNative` (`lessonShellGeneratedActivity.tsx`) |
| `put-in-order@1` | V1 (`@1`) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `draw-to-show@1` | V1 (`@1`) | `GeneratedStudioWorkspaceNative` (`lessonShellGeneratedActivity.tsx`) |
| `find-the-evidence@1` | V1 (`@1`) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `predict-first@1` | V1 (`@1`) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `read-the-results@1` | V1 (`@1`) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |
| `explain-your-thinking@1` | V1 (`@1`) | `GeneratedActivityWorkspaceNative` (`lessonShellGeneratedActivity.tsx`) |
| `build-the-model@1` | V1 (`@1`) | `GroupedBoardNative` (`lessonShellGeneratedActivity.tsx`) |
| `look-back@1` | V1 (`@1`) | `GeneratedPicks` (`GeneratedResponseControls.tsx`) |

---

## Maestro Flows (Not Edited)

`apps/mobile/.maestro/flows/learner-stage-v1.yaml` and `apps/mobile/.maestro/flows/learner-lesson-complete.yaml` cover the lesson journey. Per handoff rules, `.maestro/` was not edited. When a V2 tenant cohort is enabled on staging, Maestro coverage for V2 would need:
- An optional `stage-beat-track-v2` / `stage-beat-*` assertion branch when `learnerExperienceV2` is enabled for the fixture tenant (while keeping `stage-phase-track` on V1).
- Interaction branches for the new V2 widget `testID`s (`v2-line-*`, `v2-highlight-*`, `v2-map-*`, `v2-rhythm-pad-*`, `v2-steps-block-*`, `v2-bug-replace-*`, `v2-test-fit-*`, `v2-share-*`, `v2-split-*`) before tapping `activity-send`.

---

## Verification Run

| Command | Result |
| --- | --- |
| `pnpm exec jest src/__tests__/components/D7MobileV2.test.tsx` (in `apps/mobile`) | **1 suite, 14 / 14 passed** |
| `pnpm exec jest src/__tests__/components` (in `apps/mobile`) | **286 suites, 3,213 / 3,213 passed** |
| `node --experimental-strip-types --test "src/__tests__/**/*.test.ts"` (in `apps/mobile`) | **1,658 / 1,658 passed (0 failed)** |
| `pnpm exec tsc --noEmit -p .` (in `apps/mobile`) | **PASS (0 errors)** |
| `node scripts/i18n-audit.mjs` (repo root) | **PASS (0 findings, 0 missing, 0 empty, 0 EN-identical)** |
| `node scripts/check-language-surface-copy.mjs` (repo root) | **PASS (0 findings)** |

## Notes for Lead

- **Message key alignment with Codex:** Added `learner.lesson.beats.{start,watch,together,my_turn,extra,show,progress}` in all 10 `apps/web/messages/*.json` files (`extra` = `"Practice"` in EN and localized equivalents in all 9 other locales).
- **Session wire field:** `TutorStage.tsx` reads `(session as { experienceVersion?: string }).experienceVersion === "v2"` and `step.activity.contractVersion === "generated-activity/v2"` so once `useLessonSession` / prepare response forwards `experienceVersion` on the wire, V2 sessions switch immediately to the 6-beat chrome.

## What Was Not Run

- Live Android/iOS emulator Maestro execution (no emulator/staging run per handoff rules).
- GitHub Actions workflows — intentionally not triggered per handoff rules.
