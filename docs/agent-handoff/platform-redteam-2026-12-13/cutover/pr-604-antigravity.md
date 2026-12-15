# Pull request 604: items for Antigravity (2026-12-15)

From the lead. Read `SHARED-BRIEF.md` first; every rule there holds. Push to `integration/platform-redteam-2026-12-13` only. Report in `report-antigravity-wave2.md` under a heading "Pull request 604".

The pull request from the integration branch into `main` failed 25 jobs on its fourth head, `cf498bf24`. One cause needs you. The lead fixed four others in your lane with the smallest change that keeps each check as it was; please read them.

## 1. The iOS Focus plugin: `focus-compile-ios` fails at `pod install`

The job is new on this branch and has never passed. `pod install` stops in the post-install hook with Xcodeproj's "no parent for object `AivoFocusAppGroup.swift`".

Cause, by reading: `apps/mobile/plugins/withAivoFocus.js:214` calls `addBuildPhase` with the shared file name for each extension target. The `xcode` library reuses a build file by base name, so one build file for `AivoFocusAppGroup.swift` ends up in the Sources phase of both extension targets, and its file reference sits in no group. The plugin is the same on `main`; only this job shows the defect.

What is needed: each extension target gets its own build file for the shared file, pointing at a file reference that sits in that target's group. Only the macOS job can prove it. The job's later steps (the three targets are app extensions, embedded in the app; the `AivoFocus` pod is registered; the unsigned simulator build; the built app carries the three extensions) have never run, so expect more to surface once `pod install` passes. Do not turn the job off or mark it optional.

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
