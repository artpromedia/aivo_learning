# Antigravity Report: Mobile E2E #1635 iOS `learner-lesson-complete` Investigation and Fix

## 1. Commits and Base

- **Started from:** `07a48803` on `integration/platform-redteam-2026-12-13` (rebased onto latest tip before push; final SHA recorded in handoff reply).
- **Evidence inspected:** Mobile E2E run `49207841560` (#1635, `b0172b18a`), job `151424658017` (`ios-e2e (shard 2)`), plus sibling jobs in #1635 (`151397832595` `android-e2e (shard 2)`, `151497013788` `ios-device-e2e (ipad)`, `151497013862` `ios-device-e2e (small-iphone)`, `151497013818` `android-device-e2e (tablet-api36)`, `151497013840` `android-device-e2e (small-phone-api30)`), and recent Mobile E2E runs `#1633` (`49061790547`), `#1630` (`48935457847`), `#1629` (`48926746078`), and `#1628` (`48925160766`).

## 2. Classification and Evidence-Backed Answers

**Classification:** **Flow problem (two compounding Maestro flow bugs — no app defect, no server defect, no budget increase needed).**

1. **Was the lesson moving forward, or did it show the same activity again? Count the distinct activities reached.**
   - **It moved forward through every stage of the lesson.** The screen-hierarchy digests in job `151424658017` show **6 distinct stages / 7 distinct activities** reached cleanly in sequence (Attempt 1 timed out on stage 6 `Reflect`, one step before completion; Attempt 2 completed all 6 stages and reached both `#lesson-root-completed` and `#learner-session-complete`):
     - **Attempt 1 (`2026-12-14_055536`, 05:55:32 → 06:22:24, 1,612.0 s, timed out at 1,600 s):**
       1. `step-156`: `#lesson-root-welcome` ("A fraction is copies of its unit fraction", challenge notice).
       2. `step-206..360`: **Get Ready** — generated Studio `mark` (`6/1`, `1/5`, `1/6`; wrong pick #1 → `#feedback-retry` → pick #2 → advanced).
       3. `step-419`: **Learn (model)** — Teaching Studio `#teaching-studio-model-fraction-input` ("Start with 2/5.").
       4. `step-524`: **Learn (reteach)** — Teaching Studio `#teaching-studio-reteach-fraction-reteach` ("Multiply the numerators and denominators: 1/2 × 1/3 = 1/6.").
       5. `step-618..673`: **Try Together** — generated Studio `mark` (`1/4`, `1/5`, `5/4`; retry → advanced).
       6. `step-737..883`: **Practice** — generated Studio `sketch` (`#ink-pad` + `#studio-aac-board`, retry → advanced).
       7. `step-918`: **Show What You Know** — generated Studio `mark` (`7 × 3`, `3 × 1/7`, `7 × 1/7` → advanced).
       8. `step-972`: **Reflect** — `#lesson-root-reflection` generated Studio `mark` (`Drawing the bar`, `Counting the copies`, `I want more practice`) — 1,600 s budget expired here.
     - **Attempt 2 (`2026-12-14_062726`, 06:27:19 → 06:53:29, 1,570.1 s wall / 1,522.8 s Maestro, `exitCode: 1`):**
       - Walked all **6 stages / 7 activities** (`step-156` Welcome → `step-206..355` Get Ready → `step-419` Learn model → `step-524` Learn reteach → `step-618` Try Together → `step-673..819` Practice sketch → `step-854..909` Show What You Know → `step-973..978` Reflect).
       - **Reached `#lesson-root-completed` at `step-1023`** (`You did it!`, `1 of 4 answered on your own`, `+24 XP · Level 6`, `#lesson-complete-done` "Back to my world") — note `step-1023` and `step-1052` sorted lexicographically ahead of `step-156` in the job log (`L7867`–`L8167`), which made the log tail look like the flow stopped at `step-978`.
       - **Tapped `#lesson-complete-done` and reached `#learner-session-complete` at `step-1052`** (`L8127`, `Lesson complete / Great work, Alpha!`, `#complete-recap-summary`, `#complete-recap`, `#complete-back-to-today`).
       - Passed lines 506–524 (`learner-session-complete`, `"Here's what you worked through"`, `Alpha`, not `Jordan`, `complete-back-to-today`), then tapped `complete-back-to-today` (line 525) and failed **line 527 (`assertNotVisible: id: "learner-session-complete"`)** with `"Assertion is false: id: learner-session-complete is not visible"`.
   - **Why Attempt 2's tap on `complete-back-to-today` left `#learner-session-complete` visible (`Complete.tsx:107-139`, `navchrome.tsx:424-427`, `learner-lesson-complete.yaml:513-528`):**
     - `LearnerTabBar` is `position: "absolute", left: 0, right: 0, bottom: 0` (`apps/mobile/src/components/navchrome.tsx:424-427`, ~96 pt tall on iPhone 16 Pro Max with bottom safe area).
     - On `Complete.tsx`, the two recap cards (`#complete-recap-summary` + 4-row `#complete-recap`) pushed `complete-back-to-today` down to the bottom edge behind `#learner-tabbar` (in `step-1052`, `See my rewards` is at the bottom edge and `Take a calm break` is off-screen below it).
     - `learner-lesson-complete.yaml:513` only ran `scrollUntilVisible` for `"Here's what you worked through"` (already visible near the top → 0 scrolls), then asserted and tapped `complete-back-to-today` with **no scroll**. iOS XCTest reports a `ScrollView` child behind the absolute-positioned tab bar as `visible: true`, so `tapOn` hit `#learner-tabbar` and `#learner-session-complete` stayed on screen (the same occluded-bottom-control bug class previously fixed on `tutor-preview-start` at line 129 and `lesson-complete-done` at lines 489–498). `Complete.recap.test.tsx:63-69` and `AppContext.tsx:421-459` confirm `complete-back-to-today` calls `navigate("home")` cleanly when tapped.

2. **Does a wrong answer in a challenge lesson lead to more practice, so the lesson does not end?**
   - **No.** Every wrong answer on a generated `mark` step triggered `#feedback-retry`, `drive-generated-studio.yaml` revised the selection to the next option on the following pass, and the server ladder advanced the step after at most two wrong tries (`Solve together` → `lesson-next`). Neither attempt looped indefinitely or added extra practice stages; Attempt 2 completed the lesson and recorded `1 of 4 answered on your own`, `3 hints`, `1 step solved together with Nova`.

3. **Does the challenge lesson use an activity the flow does not handle?**
   - **Partially — `walk-lesson-fast.yaml` did not handle `generated-studio-workspace-native`, while the fallback loop did.**
   - Five of the six stages (`Get Ready`, `Try Together`, `Practice` sketch, `Show What You Know`, `Reflect`) rendered `generated-studio-workspace-native`.
   - `apps/mobile/.maestro/helpers/walk-lesson-fast.yaml` handled `teaching-studio-.*` (`drive-teaching-studio.yaml`), `band-*`, and shell choices, **but had no branch for `generated-studio-workspace-native`**.
   - As a result, on step 1 (`Get Ready`), `walk-lesson-fast.yaml` ran 4 idle scroll passes (`step-206`, `step-240`, `step-274`, `step-308`) and exited (`lwIdle == 4`), handing the entire 6-stage lesson to the slow fallback loop (`learner-lesson-complete.yaml:248-456`).
   - In the slow fallback loop, every single step ran `drive-generated-studio.yaml` and then probed all 6 optional shell controls (`lesson-advance`, `lesson-choice-0`, `lesson-speak-attest`, `lesson-scene-attest`, `lesson-move`, `submit-lesson-band.yaml`) — which is why the digest repeated that exact 5-tap cycle on every stage and burned ~45–60 s of missed Maestro lookup waits per pass.
   - Inside `drive-generated-studio.yaml` itself, every call also probed 7 non-matching tool kinds sequentially without short-circuiting (`order`, `grouped-board`, `sketch`, `free-board`, `compose`, `model`, `observe`) before reaching `mark` (the most common tool kind), and unconditionally ran a 6 s upward `scrollUntilVisible` for `studio-option-0` even on `sketch` steps (`step-699` on iOS, `step-973` on Android).

4. **Recent run history for `learner-lesson-complete.yaml` (iOS and Android, `#1628`–`#1635`):**
   - **#1635 (`49207841560`, `b0172b18a`):**
     - `ios-shard2`: Attempt 1 timed out (`1,612.0 s`, `exit null`, reached Reflect); Attempt 2 failed (`1,570.1 s`, `Assertion is false: id: learner-session-complete is not visible` at `step-1052`).
     - `android-shard2`: Timed out across 2 attempts (`1,201.1 s`, `exit 143`, stuck in the same slow fallback loop on generated Studio `Practice`).
     - `ios-device-e2e (ipad)`: Timed out across 2 attempts (`1,320 s` budget).
     - `android-device-e2e (tablet-api36)`: Timed out across 2 attempts (`1,350 s` budget).
     - `ios-device-e2e (small-iphone)`: Failed in `9m 38s` (`No visible element found: id: (lesson-choice-1|lesson-scene-attest|band-check)` — hit the fallback loop's retry scroll after `walk-lesson-fast.yaml` bailed out).
   - **#1633 (`49061790547`):** Failed on welcome wait (`lesson-root-welcome is visible`) on both `ios-shard1` (`526.3 s`) and `android-shard1` (`442.1 s`) — unrelated to the lesson walk.
   - **#1630 (`48935457847`):** `android-shard1` missing (cancelled/lease).
   - **#1629 (`48926746078`):** Timed out (`exit 143`) on BOTH `ios-shard2` (`1,608.1 s`) and `android-shard2` (`1,201.8 s`), plus `android-device-small-phone-api30` (`720.7 s`).
   - **#1628 (`48925160766`, exact-release):** Failed with `No visible element found: id: lesson-next` on `ios-shard2` (`1,176.9 s`) and `android-shard2` (`688.9 s`) — that was the `unchanged_starter` order-seed bug already fixed on `main`, plus `lesson-root-welcome` on `android-device-small-phone-api30` (`242.1 s`).

5. **Is the 1,600-second budget too short for a challenge lesson, or is the flow stuck?**
   - **The 1,600-second budget is NOT too short — the flow was burning ~500 s of avoidable missed-lookup waits** because `walk-lesson-fast.yaml` bailed on generated Studio steps and `drive-generated-studio.yaml` probed 7 non-matching tools per pass. No timeout or budget was raised.

## 3. Changes Made

- [apps/mobile/.maestro/flows/learner-lesson-complete.yaml](file:///home/antigravity/artpromedia/aivo_learning/apps/mobile/.maestro/flows/learner-lesson-complete.yaml): Before asserting and tapping `complete-back-to-today` on `#learner-session-complete`, added `scrollUntilVisible` (`id: "complete-back-to-today"`, `direction: DOWN`) + `- scroll` so `See my rewards`, `Take a calm break`, and `LearnerAppLayout`'s `120 pt` bottom padding lift `complete-back-to-today` clear of the `position: "absolute"` `#learner-tabbar` (matching `lesson-complete-done` above; harmless no-op on tablet). No existing assertions loosened or removed.
- [apps/mobile/.maestro/helpers/walk-lesson-fast.yaml](file:///home/antigravity/artpromedia/aivo_learning/apps/mobile/.maestro/helpers/walk-lesson-fast.yaml): Added a `generated-studio-workspace-native` branch (`notVisible: id: "lesson-next"`) delegating to `drive-generated-studio.yaml`, and excluded `generated-studio-workspace-native` from the generic shell scroll at the end of the loop.
- [apps/mobile/.maestro/helpers/drive-generated-studio.yaml](file:///home/antigravity/artpromedia/aivo_learning/apps/mobile/.maestro/helpers/drive-generated-studio.yaml): Checked `mark` (`studio-option-0`) first when visible, nested every subsequent tool kind and revision block inside an outer `when: true: '${output.gsActed != true}'` guard so Maestro skips non-matching tool visibility checks once a tool acts, and skipped the 6 s upward `studio-option-0` scroll when a non-mark tool (`ink-pad`, board, order, compose, model, observe) is mounted.
- [apps/mobile/src/__tests__/lesson-walk-sim.test.ts](file:///home/antigravity/artpromedia/aivo_learning/apps/mobile/src/__tests__/lesson-walk-sim.test.ts): Added a base-failing simulation test reproducing the exact 6-stage #1635 challenge lesson (`Get Ready` mark, `Learn` fraction teaching studio, `Try Together` mark, `Practice` sketch, `Show What You Know` mark, `Reflect` mark) across `android phone`, `ios phone`, `ios small-iphone`, and `ios tablet` (failed on base with `loopPasses = 14 !== 0`; passes after fix with `loopPasses = 0`).
- [apps/mobile/src/__tests__/lesson-chrome.test.ts](file:///home/antigravity/artpromedia/aivo_learning/apps/mobile/src/__tests__/lesson-chrome.test.ts): Added a base-failing contract test asserting `complete-back-to-today` is scrolled clear before tapping and `walk-lesson-fast.yaml` drives `generated-studio-workspace-native` directly (failed on base; passes after fix).

## 4. Verification and Measured Simulated Timings

### Base-failing confirmation
- Before edits to the three Maestro YAML files: `node --experimental-strip-types --test apps/mobile/src/__tests__/lesson-walk-sim.test.ts apps/mobile/src/__tests__/lesson-chrome.test.ts` failed **2 of 40** (`complete-back-to-today` clearance and `#1635` challenge lesson `loopPasses: 14 !== 0`).

### After fix
- `node --experimental-strip-types --test apps/mobile/src/__tests__/lesson-walk-sim.test.ts apps/mobile/src/__tests__/lesson-chrome.test.ts apps/mobile/src/__tests__/e2e-flow-contracts.test.ts`: **63 passed, 0 failed**.
- `npm --prefix apps/mobile run audit:e2e`: **PASS** (`323` asserted strings matched English catalog, Maestro transport tags OK).
- Simulated `#1635` 6-stage challenge lesson timings under Maestro's waiting rules (`lesson-walk-sim`):

| Target | Slow fallback loop (what #1635 hit after `walk-lesson-fast` bailed) | New `walk-lesson-fast` + old `drive-generated-studio.yaml` | Fixed `fast+loop` (`loopPasses = 0`) | Missed-lookup wait reduction (vs slow loop / vs old helper) |
| --- | --- | --- | --- | --- |
| `android phone` | `780 s` (missed `540 s`; base loop was `718 s` + ~45 s fast bail) | `586 s` (missed `367 s`) | **`602 s`** (missed `361 s`) | **−179 s / −6 s** |
| `ios phone` (`iPhone 16 Pro Max`) | `1,595 s` base loop (+ ~45 s fast bail ≈ `1,640 s`) | `1,306 s` (missed `614 s`) | **`1,104 s`** (missed `435 s`) | **−463 s / −179 s** |
| `ios small-iphone` | `1,606 s` base loop (+ ~45 s fast bail ≈ `1,651 s`) | `1,315 s` (missed `619 s`) | **`1,113 s`** (missed `440 s`) | **−465 s / −179 s** |
| `ios tablet` (`iPad`) | `1,230 s` base loop (+ ~45 s fast bail ≈ `1,275 s`) | `867 s` (missed `484 s`) | **`665 s`** (missed `306 s`) | **−529 s / −179 s** |

### R4-1 follow-up (restored comments + old-helper-failing bound)
- Restored all 17 original explanatory comment lines from `55de1fa9` in [drive-generated-studio.yaml](file:///home/antigravity/artpromedia/aivo_learning/apps/mobile/.maestro/helpers/drive-generated-studio.yaml) (`MISSING_COMMENTS=0`) and moved `scrollUntilVisible: studio-send` ahead of `visible: studio-revise` in the fast `mark` block so below-the-fold Android retries also stay on the fast path.
- Added strict iOS duration and missed-lookup bounds (`<= 1200 s` / `<= 500,000 ms` on `ios phone` and `ios small-iphone`; `<= 750 s` / `<= 400,000 ms` on `ios tablet`) to [lesson-walk-sim.test.ts](file:///home/antigravity/artpromedia/aivo_learning/apps/mobile/src/__tests__/lesson-walk-sim.test.ts).
- **Verified failure against old `drive-generated-studio.yaml` (`55de1fa9`):** with only the old `drive-generated-studio.yaml` swapped in (keeping the new `walk-lesson-fast.yaml` and `learner-lesson-complete.yaml`), `lesson-walk-sim.test.ts` + `lesson-chrome.test.ts` fails **1 of 40** (`#1635 challenge lesson on ios phone: simulated walk (1306s) must stay <= 1200s`); with our updated helper, **40 of 40 pass** and `audit:e2e` passes.

*(Full `apps/mobile` `npm test`, `typecheck`, `lint`, `audit:design`, `audit:copy`, and `test:components` counts are recorded in the final push summary.)*

## 5. What Was Not Proven

- **Local iOS Simulator run against staging:** Not run — this execution environment is Linux (`Ubuntu 24.04`) with no macOS / Xcode CoreSimulator, and hard rule 3 forbids running Maestro against staging. Verification on real iOS Simulator + Android emulator happens on the lead's next exact-release Mobile E2E run.
- **Predicted behaviour on next exact-release run:** `learner-lesson-complete.yaml` stays inside `walk-lesson-fast.yaml` across generated Studio stages (finishing well inside the 1,200 s Android / 1,320 s iPad / 1,600 s iOS budgets on attempt 1) and scrolls `complete-back-to-today` clear of `#learner-tabbar` so tapping it dismisses `#learner-session-complete` cleanly. If it still fails on `#learner-session-complete`, inspect the `step-*` screenshot around `complete-back-to-today` to verify whether a new overlay or banner sits above the button.
