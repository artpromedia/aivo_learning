# Antigravity report: D19 store release (M1, M2/M6, M7)

## 1. Commits

- **Starting SHA on `integration/platform-redteam-2026-12-13`:** `022f35f5` (rebased onto `c5369d02` for M1/M7 and `8bbb4545` for M2/M6)
- **Code commits pushed to `integration/platform-redteam-2026-12-13`:**
  - `0f6139db` — `fix(mobile-e2e): close chrome custom tab via close-tab control in web handoff (M1)`
  - `6773d42d` — `fix(mobile-e2e): clear android multiline fields via select-all and bounded fallback (M7)`
  - `72631cf2` — `fix(mobile): clear android 12+ splash exit animation listener in MainActivity.onCreate (M2, M6)`
- **Report commit:** this commit (`report-antigravity-store-release.md`)

## 2. Per work item

### M1: `teacher-curriculum-web-handoff` — partial (code + hermetic contract test closed; emulator proof not run on this VM)

- **Commit:** `0f6139db`
- **Evidence for cause:** `docs/agent-handoff/platform-redteam-2026-12-13/evidence/mobile-e2e-49390751469.md` records that in exact-release run `49390751469`, after dismissing Chrome's first-run screen and taking `teacher-curriculum-web-handoff-chrome`, a single `pressKey: Back` left the Chrome Custom Tab open on `"This site can't be reached"` for `web.aivo-handoff.test`. The step digest showed the tab's `"Close tab"` and `"Minimize tab"` controls.
- **What changed:**
  - `apps/mobile/.maestro/flows/teacher-curriculum-web-handoff.yaml`: replaced the single unconditional `- pressKey: Back` after `teacher-curriculum-web-handoff-chrome` with a comment citing run `49390751469`, `- tapOn: { text: ".*Close tab.*", optional: true }`, an optional 5 s wait for `source-view`, and a bounded fallback (`repeat` with `while: { notVisible: { id: "source-view" } }`, `times: 3`, pressing `Back` and checking `source-view`). Kept the 15 s hard `extendedWaitUntil` for `source-view`, Chrome first-run dismissal, URL/Close assertions, `assertNotVisible: source-view`, and screenshot.
  - `apps/mobile/src/__tests__/e2e-flow-contracts.test.ts`: added `D19 M1` contract test verifying the run `49390751469` citation, `"Close tab"` tap, `times: 3` bounded Back fallback, preserved first-run/pre-leave assertions, and preserved 15 s `source-view` wait.
- **Proof:**
  - Confirmed `D19 M1` failed on unmodified base (`23 pass, 1 fail`) and passed after the edit (`24 pass, 0 fail`).
  - Confirmed YAML parses cleanly (`2` docs, `47` top-level commands) and `npm run audit:e2e` passes.
- **What could not be verified:**
  - The 5 local API 36 `google_apis` x86_64 emulator runs (fresh Chrome via `adb shell pm clear com.android.chrome` and already-dismissed Chrome) could not be run on this remote VM (`/dev/kvm`, Android `emulator`, and `maestro` are not installed).

### M2 and M6: Android 12+ splash-screen handover timeout (`language-family-parent`, `login-teacher`, `clerk-email-wrong-code`) — partial (code + hermetic prebuild-pipeline test closed; emulator cold-launch proof not run on this VM)

- **Commit:** `72631cf2`
- **Evidence for cause:** `evidence/mobile-e2e-49390751469.md` ("Shard 5: what the artifacts show") established that all four shard 5 failures (`login-teacher` attempt 1, `clerk-email-wrong-code` attempt 1, `language-family-parent` attempts 1 and 2) were one fault: `ActivityTaskManager: Activity transferring splash screen timeout` on launch followed every 5 s by `WindowManager: Timed out waiting for animations to complete ... animationType=starting_reveal`, forcing every UiAutomation injected input event to wait out a 5 s timeout (10 s per key -> `DeviceServerDiedException: DEADLINE_EXCEEDED` at 120 s during `inputText`).
  - Root cause in `expo-splash-screen` (`31.0.13`, `SplashScreenManager.kt:27-73`): `SplashScreenManager.registerOnActivity(this)` unconditionally registers `splashScreen.setOnExitAnimationListener(...)`, opting `MainActivity` into Android 12+'s Binder splash-screen transfer handover. Whenever cold launch on a busy 2-core API 36 emulator exceeds Android's 2 s handover window, `ActivityTaskManager` times out the transfer and leaves a permanent `starting_reveal` animation leash on `MainActivity`.
- **What changed:**
  - `apps/mobile/plugins/withAndroidDirectSplashHandover.js`: Expo config plugin (`withMainActivity`) that injects `if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) { splashScreen.clearOnExitAnimationListener() }` (and Java `getSplashScreen().clearOnExitAnimationListener();`) right after `SplashScreenManager.registerOnActivity(this)` in `MainActivity.onCreate`, before `super.onCreate(null)` and before first resume. Fails loudly if `SplashScreenManager.registerOnActivity(this)` is absent (guarding against plugin misordering). Keeps `SplashScreenManager`'s `OnPreDrawListener` (`preventAutoHideAsync()` / `hideAsync()`) intact while letting SystemUI remove the starting window directly on the first drawn frame with no IPC handover and no stale listener flag on warm starts.
  - `apps/mobile/app.json`: registered `"./plugins/withAndroidDirectSplashHandover"` immediately before `"expo-splash-screen"` so its `withMainActivity` mod executes after `expo-splash-screen`'s `withMainActivity` (Expo runs `withMainActivity` mods LIFO).
  - `apps/mobile/src/__tests__/android-splash-handover-m2-m6.test.ts`: added 3 hermetic tests running Expo's real `withPlugins` pipeline on Kotlin and Java `MainActivity` templates, verifying LIFO ordering, `Build.VERSION_CODES.S` guard, idempotency across repeated prebuilds, fail-loud misordering guard, and asserting no app JS calls `SplashScreen.setOptions(...)` (which would re-register `setOnExitAnimationListener`).
- **Proof:**
  - Confirmed `android-splash-handover-m2-m6.test.ts` failed on unmodified base (`1 pass, 2 fail`) and passed after the fix (`3 pass, 0 fail`).
  - Verified full `app.json` plugin pipeline emits `SplashScreenManager.registerOnActivity(this)` -> `if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) { splashScreen.clearOnExitAnimationListener() }` -> `super.onCreate(null)` with `import android.os.Build`.
  - Confirmed `apps/mobile/src/__tests__/components/launch-coordinator.test.tsx` and `launch-error-recovery.test.tsx` pass (`5/5`).
- **What could not be verified:**
  - Repeated cold launches on an API 36 emulator checking logcat for the absence of `Activity transferring splash screen timeout` and `Timed out waiting for animations to complete ... animationType=starting_reveal` (no `/dev/kvm`, Android `emulator`, or `maestro` on this VM).

### M7: `helpers/replace-multiline-text.yaml` — partial (code + hermetic contract test closed; emulator timings not measured on this VM)

- **Commit:** `6773d42d`
- **Evidence for cause:** `evidence/mobile-e2e-49390751469.md` records that on the API 36 emulator in run `49390751469`, each `eraseText: 128` took 34–38 s. Android ran `3 × eraseText: 128` (384 backspaces, ~102–114 s) before typing and another `3 × eraseText: 128` on retype (768 backspaces, ~204–228 s), pushing `teacher-curriculum-dirty-publish-blocked` past its 600 s flow cap. Seeded `objective-text-1-1` (`scripts/ops/staging-fixture-controller-core.mts:2009`) is 65 characters; authored text is 40 characters; homework callers start empty.
- **What changed:**
  - `apps/mobile/.maestro/helpers/replace-multiline-text.yaml`: preserved the iOS single `tapOn` + `eraseText: 128` path and added an Android path that focuses the field, long-presses (`longPressOn`), taps `"Select all"` when visible, and clears with `eraseText: 1` (1 backspace instead of 384). When `"Select all"` is absent, falls back to tapping the bottom-right corner (`point: "95%,90%"`) + `eraseText: 75` (initial) or `80` + `40` (retype). Preserved the Android typed-value check + retype + `assertVisible`, `# typing-guard-exempt:` annotations, and run `45266597854` comment history alongside the run `49390751469` note. No test-only product behaviour added.
  - `apps/mobile/src/__tests__/e2e-flow-contracts.test.ts`: added `D19 M7` contract test asserting comment history, preserved iOS path, Android `"Select all"` + `eraseText: 1`, `point: "95%,90%"` fallback, bounded backspace budgets (`<= 80` initial, `<= 125` retype vs 384 previously), and preserved verification/retype assertions.
- **Proof:**
  - Confirmed `D19 M7` failed on unmodified `replace-multiline-text.yaml` (`24 pass, 1 fail`) and passed after the edit (`25 pass, 0 fail`).
  - Confirmed YAML parses cleanly (`2` docs, `4` top-level commands) and `npm run audit:e2e` passes.
- **What could not be verified:**
  - Before/after API 36 emulator timings for `replace-multiline-text.yaml` and the three shard 1 flows (`< 450 s`) could not be measured on this VM.

### I2 (store-capture flows) and I5 (image accessibility checks) — not done (waiting on Gate S1)

- Waiting on Gate S1 approval, Devin's store fixture accounts, and Codex's I1/I4 samples and exported panels.

## 3. Commands run

| Stage | Command | Pass | Fail |
| --- | --- | --- | --- |
| M1 base check (new test on unmodified flow) | `node --experimental-strip-types --test src/__tests__/e2e-flow-contracts.test.ts` (cwd `apps/mobile`) | 23 | 1 |
| M1 post-fix | `node --experimental-strip-types --test src/__tests__/e2e-flow-contracts.test.ts` (cwd `apps/mobile`) | 24 | 0 |
| M7 base check (new test on unmodified helper) | `node --experimental-strip-types --test src/__tests__/e2e-flow-contracts.test.ts` (cwd `apps/mobile`) | 24 | 1 |
| M7 post-fix | `node --experimental-strip-types --test src/__tests__/e2e-flow-contracts.test.ts` (cwd `apps/mobile`) | 25 | 0 |
| M2/M6 base check (new test on unmodified `app.json`) | `node --experimental-strip-types --test src/__tests__/android-splash-handover-m2-m6.test.ts` (cwd `apps/mobile`) | 1 | 2 |
| M2/M6 post-fix + config/flow contract suites | `node --experimental-strip-types --test src/__tests__/android-splash-handover-m2-m6.test.ts src/__tests__/inter-font-cx2-1.test.ts src/__tests__/release-scope.test.ts src/__tests__/aivo-focus-contract.test.ts src/__tests__/clerk-native-exclusion.test.ts src/__tests__/e2e-flow-contracts.test.ts` (cwd `apps/mobile`) | 62 | 0 |
| Maestro audits | `npm run audit:e2e` (cwd `apps/mobile`) | pass (327 strings matched, tags OK) | 0 |
| Launch Jest component tests | `./node_modules/.bin/jest --config jest.config.cjs src/__tests__/components/launch-coordinator.test.tsx src/__tests__/components/launch-error-recovery.test.tsx` (cwd `apps/mobile`) | 5 (2 suites) | 0 |
| Mobile design, copy, and store-copy audits | `npm run audit:design && npm run audit:copy && npm run lint:store-copy` (cwd `apps/mobile`) | pass (all checks; 84 store-copy checks) | 0 |
| Full `apps/mobile` unit suite | `npm test` (cwd `apps/mobile`) | 1,639 | 0 |
| ESLint on modified plugin & test files | `./node_modules/.bin/eslint plugins/withAndroidDirectSplashHandover.js src/__tests__/android-splash-handover-m2-m6.test.ts src/__tests__/e2e-flow-contracts.test.ts` (cwd `apps/mobile`) | pass (0 errors/warnings) | 0 |
| YAML syntax validation | `python3` `yaml.safe_load_all` on `teacher-curriculum-web-handoff.yaml` and `replace-multiline-text.yaml` | 2 files | 0 |

## 4. Requests for the lead

1. **Emulator / exact-release verification for M1, M2/M6, and M7:** this remote VM lacks `/dev/kvm`, Android `emulator`, and `maestro`, so local API 36 emulator proof could not be executed here. All three fixes (M1 `0f6139db`, M7 `6773d42d`, M2/M6 `72631cf2`) are pushed to `integration/platform-redteam-2026-12-13` for the lead's M8 pull request and exact-release Android verification.
2. **Note for M8 cherry-pick / PR:** `72631cf2` adds `apps/mobile/plugins/withAndroidDirectSplashHandover.js` and registers it in `apps/mobile/app.json` ahead of `expo-splash-screen`. Because the Android APK is rebuilt via `expo prebuild --platform android --no-install` in `mobile-e2e.yml`, the next exact-release build will automatically generate the updated `MainActivity.kt`.

## 5. Predicted behaviour

- **M1 (`teacher-curriculum-web-handoff`):**
  - *Expected:* after `teacher-curriculum-web-handoff-chrome`, tapping `.*Close tab.*` closes the Chrome Custom Tab immediately and reveals `source-view` on both fresh-Chrome and dismissed-Chrome runs; if Chrome shows a different label, the bounded 3× `Back` loop closes it.
  - *If diagnosis is wrong:* the 15 s wait for `source-view` still fails after tapping `Close tab` and up to 3 Back presses, and the new M3 command trail / failure digest will show the blocking Chrome label or activity state.
- **M2/M6 (`withAndroidDirectSplashHandover`):**
  - *Expected:* across every cold start on Android API 36, logcat contains zero `Activity transferring splash screen timeout` lines and zero `WindowManager: Timed out waiting for animations to complete ... animationType=starting_reveal` lines. Taps on `auth-email-input` / `auth-clerk-email-input` stay ~3–4 s (not 12.4 s) and `inputText` completes in ~15–35 s (not 120 s `DEADLINE_EXCEEDED`), eliminating the first-attempt retries on `login-teacher`, `clerk-email-wrong-code`, and both failures on `language-family-parent` (recovering ~580 s in shard 5 so all 20 flows execute inside the 3,120 s budget).
  - *If diagnosis is wrong:* `Activity transferring splash screen timeout` or `animationType=starting_reveal` would still appear in `device-logcat.txt` (meaning something else re-registered an exit animation listener after `onCreate`), or `inputText` would still stall for a different reason visible in logcat/M3 trail.
- **M7 (`replace-multiline-text.yaml`):**
  - *Expected:* on pre-filled `objective-text-1-1`, Android's `"Select all"` + `eraseText: 1` clears the field in ~2–4 s instead of ~108 s, cutting ~100–200 s per curriculum flow so all three shard 1 flows finish comfortably under 450 s. Even if `"Select all"` is absent, `point: "95%,90%"` + `eraseText: 75` finishes in ~21 s instead of ~108 s without leaving a wrapped tail.
  - *If diagnosis is wrong:* if Android API 36 places `"Select all"` in the overflow menu, the `point: "95%,90%"` fallback runs (~21 s, still ~5× faster); if `point: "95%,90%"` misses trailing text on a tall field, the preserved Android `notVisible` guard catches it and runs the bounded retype block (visible in the Maestro step log).

## 6. New gaps found and did not fix

- **Empty-field callers of `replace-multiline-text.yaml`:** `homework-typed-entry-guided.yaml` (lines 97, 117) and `homework-photo-unavailable-typed-entry.yaml` (line 73) call `replace-multiline-text.yaml` on fields (`homework-typed-intake`, `homework-chat-input`) that start empty. When empty, `"Select all"` does not appear, so Android runs the `eraseText: 75` fallback (~21 s on API 36 vs ~108 s previously). Left unchanged to avoid adding test-only state to the app or splitting caller contracts unless shard timing later requires reclaiming those ~21 s.

## 7. Speeding up `learner-lesson-complete` (1,140 s) and `learner-lesson-complete-recovery` (1,006 s) on Android (pending owner's word)

No flow was edited for this item yet (pending owner approval). Profiling both flows against `apps/mobile/src/__tests__/support/maestro-sim.ts` on the `#1635` generated-Studio challenge lesson (`belowFold: true`, Android) and comparing `origin/main` against `integration/platform-redteam-2026-12-13` identifies five concrete speedups that drop zero assertions, raise no caps, and add no test-only product behaviour:

1. **Land R4 (`73f1f554`, `af5559bc`) and M2/M6 (`72631cf2`) from this branch:**
   - Run `49390751469` (`7eaba0228` on `main`) ran without R4 (`walk-lesson-fast.yaml` had no generated-Studio handler, so it bailed out after 4 idle passes into the slow 40-iteration fallback loop). In simulation on Android, R4 alone cuts the challenge lesson from `749 s` (`509 s` missed wait) to `602 s` (`361 s` missed wait).
   - M2/M6 (`72631cf2`) also removes the risk of a stuck `starting_reveal` leash on cold launch and on `learner-lesson-complete-recovery`'s `stopApp` + `launchApp` restart.
2. **Put `learner-lesson-complete-recovery.yaml` onto `helpers/walk-lesson-fast.yaml` (biggest single win for recovery):**
   - `learner-lesson-complete-recovery.yaml:119-308` currently runs *only* the slow 40-iteration fallback loop — it never calls `walk-lesson-fast.yaml`.
   - Calling `walk-lesson-fast.yaml` first with `LESSON_STOP_ID: "lesson-finish-armed"` (keeping the fallback loop behind it and leaving lines 310–384's offline/retry/restart/reconcile assertions untouched) cuts simulated Android walk time by 41–53% on shell/studio lessons (`355 s -> 168 s` shell-only, `435 s -> 258 s` fraction studio) and stops safely before the finishing `lesson-next` tap because `walk-lesson-fast` checks `LESSON_STOP_ID` before every single action.
3. **Eliminate the 114 s of Step-1 missed lookups in `walk-lesson-fast.yaml` while a generated Studio workspace is active:**
   - Simulator profiling of `walk-lesson-fast.yaml` on Android (`challengeLesson`, `361 s` total missed wait out of `594 s`) shows `114 s` (17 × 7 s) spent on the Step-1 shell-control union (`lesson-next|lesson-advance|...|lesson-choice-N`) on passes where `generated-studio-workspace-native` owns the step and `lesson-next` is not visible.
   - Because `evalScript` at the end of every pass (`walk-lesson-fast.yaml:399-402`) resets Maestro's 7 s `adjustedToLatestInteraction` clock, every generated-Studio pass pays a fresh 7 s miss before reaching Step 2's `drive-generated-studio.yaml`. Combining Studio detection into the fast dispatch (or keeping Studio steps inside a short inner loop while `generated-studio-workspace-native` is visible and `lesson-next` is absent) avoids paying Step 1's 7 s miss on every Studio action.
4. **Eliminate the ~188 s of missed lookups inside `helpers/drive-generated-studio.yaml`:**
   - Top simulated missed-lookup buckets on Android `challengeLesson`:
     - `91 s` (13×): `{"id":"studio-send","enabled":true}` — lines 820–831 scroll and wait 7 s for enabled `studio-send` even on passes where `gsActed == false` (e.g., `studio-send` is disabled after a right answer while `lesson-next` sits below the fold). Gating the `studio-send` scroll/tap on `gsActed == true` (or only when no verdict is showing) eliminates these misses.
     - `73 s` (26×): `generated-grouped-board-native` (`31 s`), `studio-tile-.*` (`30 s`), `studio-free-board` (`9 s`), `studio-compose-field-0` (`3 s`) — when a `mark` step has already selected an option and `studio-revise` is absent, `gsActed` stays `false` and the helper falls through all non-mark tool checks. Setting a `gsKnownKind` guard when `studio-option-0` is visible prevents fall-through to other tool kinds.
     - `22 s` (3×): `{"id":"studio-option-3","selected":true}` — the `mark` revision block (`lines 124-208`) probes options descending (`3 -> 2 -> 1 -> 0`) after scrolling, so revising option `0 -> 1` always misses `3`, `2`, `1` first. Probing ascending (`0 -> 1 -> 2 -> 3`) with a `gsMoved` guard hits on the first lookup for every first/second retry (and the server ladder resolves by miss #2).
     - Leading `- evalScript: '${output.gsActed = false}'` at line 59 restarts Maestro's 7 s lookup clock right before `studio-option-0` (`15 s` missed); resetting at the end of the helper avoids restarting the clock ahead of the first lookup.
5. **Trim secondary missed lookups (~30–50 s):**
   - `drive-teaching-studio.yaml` pays `29 s` of missed stage checks (`teaching-next` 15 s, `teaching-studio-done` 7 s, `teaching-studio-misconception` 7 s) that shrink by checking the union of stage controls first.
   - Pre-lesson navigation (`tutors-show-all` and `reveal-lesson-start.yaml` resume decline) can avoid 7 s optional waits when the catalog is already expanded or no resume offer exists.

**Estimated impact:** levers 2–4 alone cut simulated Android `challengeLesson` missed-lookup waits from `509 s` (`loop`) / `361 s` (`fast+loop`) to `< 80 s` (total simulated walk `749 s -> ~300 s`), projecting roughly **350–450 s saved per flow** (**700–900 s combined** across `learner-lesson-complete` and `learner-lesson-complete-recovery` on shard 2), which brings shard 2's lesson unit well under the 7,800 s fixture lease window without raising any cap, splitting lease domains, or dropping any assertion. All changes can be gated by stricter simulated-time and missed-wait bounds in `lesson-walk-sim.test.ts` before an emulator run.

## 8. Run 49390751469 follow-up: 5 levers built, `main` cherry-pick audit, iOS attempt 2 (`lesson-root-preparing` 0%), and small-phone API 30

### 8.1 Five approved lesson-walk speedups (no assertions dropped; no cap, budget, wait, or retry changed)

| Lever | Commit(s) | What changed | Failing-on-base simulator proof | Simulated `#1635` challenge lesson (`Android phone` / `iOS phone` / `iOS tablet`) |
| --- | --- | --- | --- | --- |
| **Lever 1** (already on branch) | `73f1f554`, `af5559bc`, `72631cf2` | Fast-path `generated-studio-workspace-native`, tab-bar scroll on `complete-back-to-today`, Android 12+ splash handover fix | `Mobile E2E #1635` test (`af5559bc`: failed `1,306 s > 1,200 s` on old helper); `android-splash-handover-m2-m6.test.ts` (`72631cf2`: failed 2/3 on base `app.json`) | `749 s -> 602 s` / `1,306 s -> 1,104 s` / `867 s -> 665 s` |
| **Lever 2** | `9a413863` | Put `learner-lesson-complete-recovery.yaml` onto `helpers/walk-lesson-fast.yaml` with `LESSON_STOP_ID: "lesson-finish-armed"` ahead of its 40-iteration fallback loop (offline/retry/restart/reconcile assertions untouched) | `D19 Lever 2` test (`lesson-walk-sim.test.ts`: failed 1/20 on base recovery flow; passes 20/20 after; proves `completed === false`, `lesson-finish-armed` visible, `loopPasses === 0`) | Android recovery: shell `355 s -> 168 s`, fraction studio `435 s -> 244 s`, challenge `~740 s -> ~246 s` |
| **Lever 3** | `fe9df1d2` | Track `lwStudio` / `lwTryStudio` in `walk-lesson-fast.yaml` to skip Step-1 shell-control misses on consecutive Studio stages, and reveal `(lesson-next\|feedback-retry)` on Android right after `drive-generated-studio.yaml` | `D19 Lever 3` test (`lesson-walk-sim.test.ts`: failed `602 s > 400 s` on base; passes 21/21 after) | `602 s -> 320 s` (missed `361 s -> 149 s`) / `1,104 s -> 1,092 s` / `665 s -> 656 s` |
| **Lever 4** | `c6624354` | In `drive-generated-studio.yaml`: ascending mark revision (`0 -> 1 -> 2 -> 3` with `gsMoved`), move `gsActed`/`gsKnownKind`/`gsMoved` reset to helper exit, set `gsKnownKind` on mark steps and gate `studio-send` tail, check `studio-sketch-description` before `studio-free-board` | `D19 Lever 4` test (`lesson-walk-sim.test.ts`: failed `320 s > 290 s` on base; also verifies `<= 10 s` missed wait on already-solved mark pass; passes 22/22 after) | `320 s -> 268 s` (missed `149 s -> 116 s`) / `1,092 s -> 1,029 s` / `656 s -> 592 s` |
| **Lever 5** | `2b64e1bf` | In `drive-teaching-studio.yaml`: gate `model/reteach` on stage root and use zero-lookup `tsSawMisconception`/`tsActed` so misconception skips `done` and `fresh` skips `misconception`. In `reveal-lesson-start.yaml` and both lesson flows: skip 7 s `lesson-resume-offer` miss when `lesson-start` is visible and skip 7 s `tutors-show-all` miss when `tutors-card-${MAESTRO_LESSON_TUTOR_SLUG}` is visible | `D19 Lever 5` test (`lesson-walk-sim.test.ts`: failed `268 s > 258 s` on base; also asserts `0 ms` missed wait on fresh welcome & expanded catalog while preserving resume-offer decline & collapsed-catalog tap; passes 23/23 after) | `268 s -> 254 s` (missed `116 s -> 101 s`) / `1,029 s -> 993 s` (missed `375 s -> 342 s`) / `592 s -> 555 s` (missed `247 s -> 214 s`), plus `-14 s` pre-lesson |

- **Total simulated walk savings vs `origin/main` (`7eaba0228`):** Android phone `749 s -> 254 s` (`-495 s`, `-66%` walk + `-14 s` pre-lesson), iOS phone `1,306 s -> 993 s` (`-313 s`, `-24%` walk + `-14 s` pre-lesson), iOS tablet `867 s -> 555 s` (`-312 s`, `-36%` walk + `-14 s` pre-lesson).
- **Checks after Lever 5:** `lesson-walk-sim.test.ts` + `lesson-chrome.test.ts` + `e2e-flow-contracts.test.ts` **69/69 pass**; `npm run audit:e2e` **pass** (327 strings, tags OK); all 6 modified YAML files parse cleanly.

### 8.2 Exact ordered commit list for `main` PR and `origin/main` dependency audit

Checked directly against `origin/main` (`git grep`, `git log origin/main..HEAD`, and `git log HEAD..origin/main` — zero commits on `origin/main` conflict with these paths).

**Exact ordered cherry-pick list under `apps/mobile/.maestro` + its simulator/contract tests:**
1. `00ad7d589c0` — `feat(mobile-e2e): drive every generated studio task kind in lesson walk` *(includes its own app-side `studio-*` testIDs in `packages/studio-slices/src/native/StudioWorkSurface.tsx` and `StudioSymbolField.tsx` — see below)*
2. `054f281e543` — `fix(mobile-e2e): keep lesson taps clear of support bar and dump welcome state`
3. `32343a7d860` — `test(mobile-e2e): sync lesson-chrome static contract assertions with AG1-1 and AG1-2` *(**required between `054f281e543` and `73f1f554044`** — without it, `apps/mobile/src/__tests__/lesson-chrome.test.ts` fails 3 static regex assertions against `00ad7d589c0` + `054f281e543`)*
4. `73f1f554044` — `fix(mobile-e2e): drive generated studio on fast walk and clear tab bar on complete` *(note: trivial end-of-file context hunk in `lesson-walk-sim.test.ts` adjacent to `285b9997`, zero code dependency on `285b9997`; also drops/skips the handoff doc `report-antigravity-ios-lesson-complete-1635.md` if not wanted on `main`)*
5. `af5559bcaa3` — `test(mobile-e2e): bound generated studio walk time and restore helper comments (r4-1)`
6. `9a413863` — `perf(mobile-e2e): run walk-lesson-fast ahead of fallback loop in recovery flow (D19 Lever 2)`
7. `fe9df1d2` — `perf(mobile-e2e): fast-dispatch generated studio and reveal next after send in walk-lesson-fast (D19 Lever 3)`
8. `c6624354` — `perf(mobile-e2e): cut missed lookups inside drive-generated-studio (D19 Lever 4)`
9. `2b64e1bf` — `perf(mobile-e2e): trim secondary teaching-studio and pre-lesson lookup waits (D19 Lever 5)`

*(Plus for the other D19 store-release fixes already on this branch if bundled into the same PR: `0f6139db` M1, `6773d42d` M7, `72631cf2` M2/M6, and the runner commits `58e5c9f9`, `3826791c`.)*

**App-code dependency check against `origin/main`:**
- **ONLY ONE commit carries app-code testIDs that `origin/main` lacks: `00ad7d589c0` itself** (`packages/studio-slices/src/native/StudioWorkSurface.tsx` and `StudioSymbolField.tsx`, which add `studio-board-*`, `studio-model-*`, `studio-order-*`, `studio-compose-field-*`, `studio-sketch-description`, `studio-observe-*`, `studio-aac-remove`, `studio-ink-*`). Bringing `00ad7d589c0` whole brings those testIDs along with the helper.
- **Confirmed ALREADY PRESENT on `origin/main`:** `studio-revise`, `studio-send`, `studio-response`, `studio-option-0`, `generated-studio-workspace-native`, `complete-back-to-today`, `lesson-support-fab-slot`, `lesson-root-welcome`, `lesson-root-error-recoverable`, `lesson-finish-armed`, and every `teaching-*` id.
- **NOT needed on `main` (zero dependency):** `2a545e35907` (Studio stimulus rendering), `285b9997` (AG2-8 scanned equivalents/presentation adapter), `45228387` (AG2-4), `c496233c` (AG2-3), and all Focus / lesson-lock commits (`54d26e9c`, `464ebb67`, `a3e1a7c6`, `ea3cd230`).

### 8.3 iOS attempt 2 (`lesson-root-preparing` at 0% after attempt 1 left the session at Reflect) — Diagnosis & Devin Handoff

- **What `6 m 19 s` and `0%` mean:** `6 m 19 s` is total flow elapsed time from `launchApp` (sign-in + Tutors + Preview + prepare wait), not 6 minutes on `lesson-root-preparing`. `0%` is simply the header progress bar while `session.status === "loading"` (`TutorStage.tsx:916-922`, `lessonShellSemantics.ts:113-114`); prepare does not stream intermediate percentages.
- **Two exact code-verified mechanisms (both point to `learning-svc` / leftover state, NOT a flow paper-over):**
  1. **Leftover Reflect-stage session -> `startFresh: true` slow cold prepare outlasting `reveal-lesson-start.yaml`'s 60 s wait (likely if step 154 was `reveal-lesson-start.yaml:46`):** Attempt 1 left an `IN_PROGRESS` session at Reflect (`stepIndex < lesson.steps.length`, `completedAt = null`), so `isResumable` (`packages/lesson-shell/src/machine.ts:64-74`) returned `true` and Attempt 2's initial `POST /prepare` returned `status: "resume"` (`lesson-root-welcome` + `lesson-resume-offer`) immediately. `reveal-lesson-start.yaml` tapped `lesson-resume-start-fresh` (`startFresh: true`), returning the UI to `lesson-root-preparing` (0%). Because Attempt 1 had already claimed a reserve copy and left it `IN_PROGRESS`, cold generation + review (`AIVO_PREPARE_INTERACTIVE_BUDGET_MS = 25 s` -> `202 preparing` -> up to `AIVO_PREPARE_HARD_DEADLINE_MS = 110 s` / client `PREPARE_RECONCILE_BUDGET_MS = 120 s`) can exceed `reveal-lesson-start.yaml:49`'s `timeout: 60000` while the app legitimately stays in `lesson-root-preparing`.
  2. **Initial `POST /prepare` stalled past 25 s / 120 s — real `learning-svc` bug found (`services/learning-svc/src/routes/lesson-shell.ts:7620-7657`):** If step 154 was `learner-lesson-complete.yaml:156` itself (`timeout: 120000`), then initial `POST /prepare` never returned `status: "resume"` within 120 s. In addition, inspecting `lesson-shell.ts:7620-7657` reveals a real service defect: whenever `POST /prepare` exceeds the 25 s interactive budget (`202 preparing`) and the background `executeAndFinalize()` resolves to `status: "resume"` (or any `200` status other than `"ready"` / `"placement_deferred"`), line 7622 treats it as non-ready and line 7648 calls `releasePendingPrepareOperation`, deleting the idempotency row so subsequent `GET /lesson-shell/prepare` polls fail with `404 prepare_operation_not_found`. Furthermore, in `apps/web/src/lib/api/lesson-shell.ts:769-773`, a single `prepare_operation_expired` response restarts `prepareLessonShell` with a second 120 s budget (up to 240 s total in `lesson-root-preparing`), and a prepare timeout maps `errorCode: "prepare"` to `lesson-root-service-unavailable` (`lessonShellSemantics.ts:127`) rather than `lesson-root-error-recoverable`.
- **What the flow should do:** **Do not paper over it** (no timeout increase, no retry, no loosened assertion). Wait for `wait-for-lesson-welcome.yaml` (`054f281e543`) on `main` so future failures dump the exact hierarchy + screenshot, and route the service investigation to Devin.
- **Handoff note for Devin (`learning-svc`):**
  1. Check staging `learning-svc` logs around `2026-12-14 23:44–23:50 UTC` (`lesson_shell.prepare_trace`, `POST/GET /api/learning/lesson-shell/prepare`) for the iOS shard 2 fixture learner to confirm whether Attempt 2 got `status: "resume"` + stalled on `startFresh: true` cold generation (reserve depleted by Attempt 1's abandoned Reflect session), or stalled before line 3415 on initial prepare.
  2. Fix `services/learning-svc/src/routes/lesson-shell.ts:7620-7657` so a background prepare that exceeds `prepareInteractiveBudgetMs` (25 s) and finishes with `status: "resume"` is preserved/published for `GET /lesson-shell/prepare` reconciliation instead of deleted via `releasePendingPrepareOperation` (`404`).
  3. Confirm whether `startFresh: true` with an abandoned `IN_PROGRESS` session can still claim a ready reserve copy (and whether reserve depth >= 2 for the staging learner prevents cold-path generation on a retry after a killed attempt).

### 8.4 Android small phone (API 30): `No visible element found: id: (lesson-choice-1|lesson-scene-attest|band-check)` — Do the four commits cover it?

- **Answer: mostly yes via `73f1f554044` (and our Lever 3 `fe9df1d2`), with one remaining fallback-loop edge case to be transparent about.**
- **Why it failed on `main` (`7eaba0228`):** That selector lives only in the fallback loop's retry branch (`learner-lesson-complete.yaml:423-432`: `when: visible: feedback-retry, notVisible: lesson-next` -> `when: notVisible: generated-studio-workspace-native` -> non-optional `scrollUntilVisible: (lesson-choice-1|lesson-scene-attest|band-check)`). In `TutorStage.tsx:1428,1583`, `<FeedbackBanner>` (`feedback-retry`) renders *below* `<StepActivity>` (`generated-studio-workspace-native`). On `main`, `walk-lesson-fast.yaml` lacked generated Studio support so every generated Studio lesson bailed into the fallback loop; on the short API 30 viewport, scrolling down to `studio-send` / `feedback-retry` pushed `generated-studio-workspace-native` above the fold so `notVisible: generated-studio-workspace-native` evaluated true and the non-optional UP scroll for shell choice controls crashed (the same mechanism recorded on `ios-small-iphone` in `#1635`).
- **What the four commits + Levers 2–5 cover:** `73f1f554044` puts generated Studio inside `walk-lesson-fast.yaml`, and Lever 3 (`fe9df1d2`) keeps consecutive Studio stages on `walk-lesson-fast.yaml` so `learner-lesson-complete` completes the lesson with `0` fallback-loop passes — avoiding line 425 completely on generated Studio lessons.
- **Residual edge case not covered by the four commits alone:** Neither `00ad7d589c0`, `054f281e543`, `73f1f554044`, nor `af5559bcaa3` changes the `notVisible: generated-studio-workspace-native` guard in `learner-lesson-complete.yaml:425` (or `walk-lesson-fast.yaml:222`). If a very tall generated Studio step on API 30 ever scrolls `generated-studio-workspace-native` completely above the viewport while `feedback-retry` + `studio-revise` remain visible at the bottom, `walk-lesson-fast` could still fail to match `generated-studio-workspace-native` and bail to line 425. (Left unchanged here so `lesson-chrome.test.ts:238` and `:442` stay untouched unless a small-phone API 30 artifact confirms `generated-studio-workspace-native` itself was reported off-screen after `73f1f554044` + Lever 3 land.)


