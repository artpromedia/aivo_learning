# Pull request 604: items for Antigravity (2026-12-15)

From the lead. Read `SHARED-BRIEF.md` first; every rule there holds. Push to `integration/platform-redteam-2026-12-13` only. Report in `report-antigravity-wave2.md` under a heading "Pull request 604".

The pull request from the integration branch into `main` failed 28 jobs on its fourth head, `cf498bf24`. One cause needs you. The lead fixed four others in your lane with the smallest change that keeps each check as it was; please read them.

## 1. The iOS Focus plugin: `focus-compile-ios` fails at `pod install`

The job is new on this branch and has never passed. `pod install` stops in the post-install hook with Xcodeproj's "no parent for object `AivoFocusAppGroup.swift`".

Cause, by reading: `apps/mobile/plugins/withAivoFocus.js:214` calls `addBuildPhase` with the shared file name for each extension target. The `xcode` library reuses a build file by base name, so one build file for `AivoFocusAppGroup.swift` ends up in the Sources phase of both extension targets, and its file reference sits in no group. The plugin is the same on `main`; only this job shows the defect.

What is needed: each extension target gets its own build file for the shared file, pointing at a file reference that sits in that target's group. Only the macOS job can prove it. The job's later steps (the three targets are app extensions, embedded in the app; the `AivoFocus` pod is registered; the unsigned simulator build; the built app carries the three extensions) have never run, so expect more to surface once `pod install` passes. Do not turn the job off or mark it optional.

**Update, 2026-12-15, about 17:15 UTC: the lead did this part. Do not redo it.** The owner sent the lead the failed job's log on the tenth head. The commit is `30a46b06f` on this branch since its eleventh head.

- **The cause, now seen and not only read.** The `xcode` library looks up an existing file reference, and an existing build file, by path alone. The plugin passed bare names, so the second target that listed `AivoFocusAppGroup.swift` reused the first target's reference and build file: one build file in two Sources phases and one reference in two groups. On Linux, `expo prebuild` with both switches on and then a save with Xcodeproj 1.28.1 (the runner's version) gives the job's error word for word.
- **The change.** Every path the plugin hands to the library carries the target's folder (`<target>/<file>`, relative to `ios/`), and the target's group is a name with no path. Each target has its own reference, in its own group, and its own build file for the copy the plugin already writes into its folder. The Xcode step is one exported function, `addExtensionTargets`. The flag checks, the entitlements, the three targets, their settings and the id sequence are unchanged.
- **Tests.** Three cases in `apps/mobile/src/__tests__/aivo-focus-contract.test.ts` run the step on `fixtures/single-app-target.pbxproj`: no build file in two phases and no reference in two groups; each target builds the files in its own folder; the same project every time and no change on a second pass. The first two fail with the old paths.
- **What is still yours.** The rest of `pod install` and the `xcodebuild` step have never run, on any head, and cannot run on Linux. If the job fails further on, the cause is new and it is yours. Two things the lead saw and did not change: the library writes build-phase comments with a stray quote (`AivoFocusAppGroup.swift" in Sources`), which Xcodeproj reads without complaint and rewrites when it saves; and two clean prebuilds differ in the ids of the nine font entries and their Resources group, which come from the font plugin and not from this one.

## 2. What the lead changed in your lane: please read each

| File | Change | Why |
| --- | --- | --- |
| `apps/mobile/src/__tests__/components/lesson-shell-w2.test.tsx` | The fixture's steps carry a `stage` | The first-then strip (`c496233ca`) reads the next step's stage. Three of the fixture's four steps had none, so 33 cases threw a missing message key and the Mobile workflow's `validate` job failed. That job carries the name of a required check. Real lessons always carry a stage |
| `packages/learner-ui/src/RegulationSupports.tsx`, `MathKeypad.tsx`, `internal/styles.ts` | 26 colour literals replaced by the theme tokens `--aivo-surface` and `--aivo-surface-hover` | The design ratchet for raw colours counted them as new |
| `e2e/tests/plane/plane-shell.plane.spec.ts`, `plane-support-care-journeys.plane.spec.ts` | The environment chip is found by `[data-env]`, support tiles by `[data-stat]`, timeline entries by `li[data-kind]`, and a case is opened by its row's first cell | The copy selector ratchet refuses new `getByText`. A pointer click on the row's hidden "Open" button never lands, because the button sits under the cell content |
| `apps/web/src/components/classroom-sync/__tests__/clever-roster-row.test.tsx` | The English catalogue is cast to `AbstractIntlMessages` | Its metadata block holds an array, so the web typecheck failed |
| `docs/curriculum/k12-7/objective-delivery-validation.generated.json` | Regenerated: the hash of `apps/mobile/src/components/lessonShell.tsx` | `2a545e359` changed a pinned renderer without regenerating. Run `node scripts/curriculum/objective-delivery-validation.mjs` whenever one of the six pinned files changes |

## 3. One thing to check in the app

`apps/mobile/src/screens/TutorStage.tsx:1300-1301` asks for the label of `step.stage` and of the next step's stage with no guard. The lesson contract requires a stage, so this holds for lessons served today. If a lesson cached on a device before stages were required can still be opened, the strip would ask for an undefined label. Say in your report whether that can happen, and guard it if it can.

## Added 2026-12-15: the review of the 23 commits the commit-message gate refuses

The owner asked the lead to check those commits for defects before their subjects are accepted. The findings are in `evidence/review-23-commits-2026-12-15.md`. Five of the 23 commits are yours. The numbers below are that file's. Please answer each in your report under "Pull request 604". None is fixed by the lead.

- **S10, the math keypad (`3accddaef`).** After the fraction key, each typed character fills the first open slot, so the second digit of a numerator goes into the denominator. The lead ran the model: fraction, 1, 2, 5 gives `1/25`; fraction, minus, 3, 4 gives `-/34`. The approved sample keeps the caret in the numerator until "/" is pressed. The same rule is copied in `packages/stage-engine/src/scene-engine.ts:349-351`; please fix both and add cases with more than one character in a slot.
- **M7, the same commit.** An unfinished fraction (`3/□`) can be submitted from the tutor math beat on web and mobile, and `hasUnfilledMathSlot` has no caller. The physical keyboard on Stage scenes accepts digits only. Brackets and the fraction key are offered on surfaces whose parser refuses them. Two layout points were computed from the styles and not rendered: the keys overlap in the mobile spatial answer card on a tablet, and on web the keypad is wider than its column between about 761 and 1339 px. Please check both on a simulator and in a browser and say what you see. `MathWorkbenchNative.test.tsx` sits in a directory the mobile test run does not collect.
- **F6, the first-then strip and the visual timer (`c496233ca`).** Nothing sets `firstThen`, `visualTimer` or `regulationSupports` on the render profile, and its support chips come from a fixed table without either, so both render for no learner. Please say which producer was meant to carry the tokens (the model's comment names the DV2-4 shell projection) and agree it with Devin. The minor points are listed with it: `estimatedSeconds` exists on no step, the mobile timer restarts after a break, First and Then can show the same word, the web arrow does not mirror in right-to-left locales, and one test block does not check the reset it names.
- **M5 and M6, the tests (`9190397bd`, `c0d52da20`).** The in-memory database of `t1-checkout-stripe-body.test.ts` ignores every query condition, so the file cannot see the checkout defects S3 to S6. The two `it.fails` cases of the coupon console test stay green after a correct fix. Please give the first a database that honours conditions, or move the cases to the Postgres suite, and state the second as a positive assertion once Devin and Codex have fixed the console.
