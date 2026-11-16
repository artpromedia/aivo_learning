Paths: `T/` = `/home/user/aivo-s16/apps/web/src/components/learner/lesson-shell/teaching/`, `D/` = `T/domains/`. Read-only; I ran no tests and no browser.

## 0. Findings that change the brief

- **Seven control dialects, not one.** Only 6 tutors root at `data-testid="teaching-studio"`: nova, sage, spark, forge, pixel, muse. The other 8 use `<tutor>-studio`: chrono, atlas, echo, harmony, lingua, cadence, vigor, compass (79 kinds).
- **The existing spec covers at most 75 kinds.** `studio(page)` and `stepStudio` (`/home/user/aivo-s16/e2e/tests/ui/teaching-studio-journey.ui.spec.ts:74,105-119`) never see those 8 roots. They also stall at Muse's `create` stage (14 kinds). They suit nova 33, sage 10, spark 14, forge 4, pixel 14.
- **Kind is already partly in the DOM**, on a child scene view rather than the root (see §4).
- **The answer key is on the wire, not in the DOM.** `projectStepForClient` passes `teaching` through whole, rewriting only `segmentId` (`/home/user/aivo-s16/packages/lesson-shell/src/answer-key.ts:350-377`). So `model.kind`, `guided.correct`, `misconception.claimHolds` and `misconception.fresh.correct` reach the browser in the lesson payload.
- **No reusable "drive to done" helper exists.** Each test has local ones: `walk` (`D/spark/SparkTelemetry.test.tsx:57`), `finishGuided` (`D/vigor/VigorStudio.test.tsx:51`), `finishPlayer` (`D/compass/CompassStudio.test.tsx:29`), `advance` (`D/atlas/AtlasStudio.test.tsx:39`), and an inline full walk at `T/TeachingStudio.test.tsx:147-172`. All read `correct` from the model.
- **Recording evidence will break a test.** `D/studioKindChecklist.test.ts:24-35,44` asserts `journey_evidence` equals `{web:[],native:[]}` and that no row is `journey-tested`. It names `packages/lesson-shell/tests/studio-kind-checklist.test.ts` as holding the same rule (not read).

## 1. DOM contract of a mounted studio

**Mount.** `/home/user/aivo-s16/apps/web/src/components/learner/lesson-shell/StepActivity.tsx:216-247` is the only web host. It runs for `step.kind==="teach"`, no `step.teachingModel`, and `isRenderableTeachingSegment(step.teaching)`. `ServerCursorBridge` renders only a context provider, no DOM (`T/ServerCursorBridge.tsx:132`).

**Stage machine (all studios).**
- `model`: beats, then "your turn".
- `guided`: a task, then next.
- `misconception`: a yes/no claim; either answer unlocks "show why".
- `reteach`: beats, then "try a new one".
- `fresh`: a second task, then next.
- Optional extra stage: Muse and Cadence `create`, Vigor and Compass `apply`, Harmony `practice` (only if `model.practice`).
- `done`.
- Nova only: `misconception` is optional in the schema (`teaching-segment.ts:331,1764`), so guided can go straight to done. Every other studio dereferences `model.misconception` unconditionally.

**What `teaching-done` does.** It calls `onDone`, which is `onAnswer({acknowledged:true}, pickMode)` (`StepActivity.tsx:245`). It is disabled while `awaitingNext`. The studio stays at `done`; the shell then renders `lesson-next` (`LessonShellClient.tsx:1658`). All studios except the fraction one guard with a once-only ref.

**Stage is also in sessionStorage.** Key `aivo.teaching.<sessionId>.<step.id>` (`StepActivity.tsx:219`) holds JSON `{stage, beat, …}`, written by every studio. This is the only uniform stage source: Echo, Lingua and Harmony have no `data-stage`.

**Root attributes.**

| Root | `data-stage` | Other |
|---|---|---|
| `teaching-studio` (Nova fraction, Nova scene, Sage) | yes | `data-beat` in player, `data-task` in tasks |
| `teaching-studio` (Spark, Forge, Pixel, Muse) | yes | none |
| `chrono-studio`, `cadence-studio` | yes | none |
| `atlas-studio`, `vigor-studio`, `compass-studio` | yes | `data-reduced-motion` |
| `harmony-studio` | no | `data-reduced-motion`; stage only as `<h3>` text |
| `echo-studio`, `lingua-studio` | no | none |

**"See all steps" swaps the root.** In Nova, Sage, Spark, Forge and Muse the root becomes `teaching-static` and `teaching-studio` disappears. Pixel and Compass nest `teaching-static` inside the root. A driver should not click it.

**`teaching-*` ids (Nova and Sage are the full set).** `teaching-mode`, `teaching-caption`, `teaching-step`, `teaching-next`, `teaching-your-turn`, `teaching-show-all` (Nova), `teaching-static-back` (Nova), `teaching-skip` (not Nova), `teaching-choice-<i>`, `teaching-guided-right`, `teaching-hint`, `teaching-guided-next`, `teaching-claim-yes|no`, `teaching-misconception-feedback`, `teaching-reteach`, `teaching-done`.
- Fraction only: `teaching-theme`, `teaching-choice-part-<i>`, `teaching-check`, `fraction-model[data-variant][data-aligned]`, `fraction-whole-<i>[data-parts][data-shape]`, `[data-part][data-size]`, `fraction-label-<i>`.
- Sage only: `teaching-draft-panel`, `teaching-draft-input`, `teaching-draft-checklist`, `teaching-theme-<interest>`.
- Spark, Forge, Muse, Pixel add `teaching-use-plain`; Pixel adds `teaching-play`, `teaching-all`.

## 2. Per domain: renderer, kinds, how to finish

"Trial" means clicking choices in order until the right one; no studio locks or penalises wrong picks. Choice counts by schema: exactly 3 for atlas, cadence, compass, forge, muse, pixel, spark, vigor; 2–4 for nova scene, sage, echo, harmony, lingua; at least 1 for chrono; fraction has 2–12 parts.

**Nova fraction_area** — `FractionTeachingStudio` (`T/TeachingStudio.tsx:86`), 1 kind.
- Player: `teaching-next` per beat, then `teaching-your-turn`.
- Task: click exactly one `teaching-choice-part-<i>` (any index is right, `isUnitFractionPick`), then `teaching-check`, then `teaching-guided-next`.
- Misconception: `teaching-claim-yes|no`, then `teaching-reteach` (rendered only after a claim).
- The fresh stage renders `data-stage="guided"` (hard-coded at line 444), so `fresh` is never visible for this kind.

**Nova scene** — `MathSceneStudio` (`T/MathSceneStudio.tsx:31`), 32 kinds: `TEACHING_MODEL_KINDS` minus `fraction_area` (`teaching-segment.ts:50-84`). This includes the pinned `finance_ledger` and `logic_graph`.
- Same player. Task: `teaching-choice-<i>`; the correct one is required (`teaching-guided-next` is disabled until then, line 137). The right pick disables all choices and shows `teaching-guided-right`.
- `teaching-reteach` is always rendered, disabled until a claim.
- Kind in DOM: `svg[data-testid="math-scene-view"][data-kind]` (`T/MathSceneView.tsx:283`). The 15 batch-two kinds also nest `<kind-with-dashes>-scene`, e.g. `finance-ledger-scene` (`T/scenes/SceneGeometryView.tsx:16`).

**Sage** — `SageStudio` (`D/sage/SageStudio.tsx`), 10 kinds (`D/sage/sage-types.ts:1`).
- Same as Nova scene.
- When `task.action==="draft"` there are no choice buttons and `teaching-guided-next` is enabled at once; typing in `teaching-draft-input` (pre-seeded) is optional (lines 136-155).
- The schema forces a draft fresh task for the four writing kinds: `letter_formation`, `sentence_builder`, `writing_planner`, `revision_lab` (`sage-schema.ts:107`).
- Kind in DOM: `sage-scene-view[data-kind]`.

**Spark** (14, `D/spark/SparkStudio.tsx`), **Forge** (4, `D/forge/ForgeStudio.tsx`), **Pixel** (14, `D/pixel/PixelStudio.tsx`).
- Same ids. The correct choice is required. A wrong pick leaves choices enabled and shows `teaching-hint`; a right pick shows `teaching-guided-right`.
- Kind is not in the DOM. State views are keyed by state shape: `spark-fair-test|measurement|matter|reactions|forces|energy|waves|circuits|field`, `forge-figure`, and `pixel-state`, `pixel-text-state` or `pixel-<family>-state`.

**Muse** — `MuseStudio` (`D/muse/MuseStudio.tsx`), 14 kinds.
- As Spark through `fresh`, then a required `create` stage (lines 87-94):
  1. Click any `muse-create-<optionId>` (ids are free text up to 80 characters).
  2. Click `muse-save` (disabled until a pick; writes sessionStorage).
  3. Click `muse-create-next` (disabled until saved).
  4. Click `teaching-done`.
- The reflection textarea is optional. `[data-testid^="muse-create-"]` also matches `muse-create-next`.

**Compass** — `CompassStudio` (`D/compass/CompassStudio.tsx`), 6 kinds, root `compass-studio`.
- Player uses `teaching-next`, `teaching-your-turn`.
- Choices are `teaching-choice-<i>` with `role="radio"`; they lock with `aria-disabled`, not `disabled`. Correct is required.
- Claims are `teaching-claim-0` (yes) and `teaching-claim-1` (no), not `-yes`/`-no`. Then `teaching-reteach`.
- `apply` stage: `compass-apply-<i>` is optional and `compass-apply-next` is always enabled. Then `teaching-done`.
- Kind only by workspace family: `compass-routine|timeline|money|check|sort|safe`.

**Cadence** — `D/cadence/CadenceStudio.tsx` with `useCadence.ts`, 15 kinds, root `cadence-studio`. Every control has an id.
- Player: `cadence-next`, then `cadence-turn`.
- Task: `cadence-choice-<i>` (correct required), then `cadence-task-next`.
- Misconception: `cadence-yes|no` (locks after the first answer), then `cadence-reteach`.
- Create: `cadence-create-<id>`, `cadence-save`, `cadence-create-next`. Then `cadence-done`.
- Kind in DOM: `cadence-<kind>`.

**Vigor** — `D/vigor/VigorStudio.tsx`, 8 kinds, root `vigor-studio`. Every control is `vigor-<id>`.
- Player: `vigor-next` per beat; on the last beat the same button enters the task.
- Task: `vigor-choice-<i>` (correct required), then `vigor-task-next`.
- Misconception: `vigor-yes|no` (locks), then `vigor-reteach`.
- Apply: `vigor-apply-<id>` (a pick is required), then `vigor-apply-next`. Then `vigor-done`.
- Kind in DOM: `vigor-scene-<kind>`.

**Chrono** — `ChronoPlayer` (`D/chrono/index.tsx`), 7 kinds, root `chrono-studio`.
- Player: `chrono-next` (absent on the last beat), then `chrono-turn` (always present; skips if used early).
- Task: any `chrono-choice` (not indexed; correctness is not required), then a button with text only: "Continue" in guided, "Finish practice" in fresh.
- Misconception: "I think so" / "I don't think so", then "Look at the example again". Text only.
- The fresh-stage Finish calls `onDone` and moves to `done` in one click (line 52). There is no separate done click.
- Kind in DOM: `chrono-view-<kind>`.

**Atlas** — `D/atlas/index.tsx`, 11 kinds, root `atlas-studio`. No button has a test id.
- Player: "Next", then "Try together" (model) or "Try a fresh example" (reteach). ArrowRight works when the section itself is focused.
- Task: any button inside `[role="group"]` (aria-label "Choose an answer"; correctness not required), then "Continue".
- Misconception: "Yes" / "No", then "Show why another way". Done: "Ready to practise".
- Kind in DOM only in map view: `[data-view="map"][data-kind]` (`D/atlas/Scene.tsx:23`).

**Echo** (10, `D/echo/index.tsx`) and **Lingua** (10, `D/lingua/index.tsx`). Roots `echo-studio` and `lingua-studio`, no stage attribute.
- Player: `<p>-next` on every beat; the last beat enters the task.
- Task: `<p>-choice-<i>`; `<p>-guided-next` renders only after the correct pick.
- By text only: "Yes, it is" / "No, it isn't", then "Show me why"; done is "I'm ready to practise".
- Five Echo kinds have no skip button (`aac_board`, `direction_scene`, `semantic_map`, `sentence_builder`, `listening_timeline`), so the correct pick is the only way on.
- Kind is not in the DOM (`echo-scene`; Lingua panels are per display family).

**Harmony** — `D/harmony/index.tsx`, 12 kinds, root `harmony-studio`.
- Player: `harmony-next`. Task: `harmony-choice-<i>`; `harmony-guided-next` renders only after the correct pick.
- By text only: "Yes" / "No", then "Show why".
- If `model.practice` exists, a `practice` stage follows: "Finish practice". Done is "Continue".
- Kind in DOM: `harmony-scene[data-kind]`.

Text labels come from `/home/user/aivo-s16/apps/web/messages/en.json` (`learner.lesson.teaching` and `.domains.<tutor>`); nine other locales exist.

## 3. Differences inside one domain

One driver per studio shell is enough; kinds differ only in the scene view. Three places need a data-driven branch:
- **Nova:** fraction (part, then check) versus scene (choices), and the optional misconception.
- **Sage:** draft tasks have no choices.
- **Harmony:** the `practice` stage is optional.

Echo's skip button differs by kind but does not change the path. The dialects are:
1. `teaching-*`: Nova, Sage, Spark, Forge, Pixel, plus Muse's create stage and Compass's root, radio and claim-index variations.
2. `cadence-*`.
3. `vigor-*`.
4. `chrono-*` plus text.
5. Atlas: structure plus text.
6. Echo and Lingua: prefix plus text.
7. Harmony: prefix plus text.

## 4. Where `data-model-kind`, `data-domain`, `data-tutor` would go

**One point: `StepActivity.tsx:216-247`.**
- In scope: `step.teaching` (validated; `.domain`, `.model.kind`, hashed `.segmentId`), `step.id`, `sessionId`, `Studio`, and `tutor`. `tutor` is the lesson's tutor, and its `slug` type includes `"homework"`.
- The checklist's `tutor` column is the owner: `teachingStudioOwner(step.teaching.domain)` (`D/registry.ts:35`), or `teachingSegmentOwner()`, which returns `{tutor, domain, kind}` (`teaching-segment.ts:1915`).
- `data-tutor` is needed alongside the kind: `sentence_builder` belongs to both Sage and Echo (168 rows, 167 distinct kinds).
- No element exists here today, so this means a new wrapper. The shell already uses `className="contents"` wrappers (`LessonShellClient.tsx:138,141`).

**Alternative: every studio root.**
- Each studio knows `segment.domain`, `segment.model.kind` and `segment.segmentId`, but not the owner without the registry.
- Atlas, Echo, Lingua and Harmony do not destructure `tutor`.
- Return sites: 5 in `T/TeachingStudio.tsx` (247, 269, 377, 444, 520), 5 in `T/MathSceneStudio.tsx` (83, 95, 120, 146, 163), 5 in `D/sage/SageStudio.tsx` (91, 103, 132, 164, 181), and one root in each of the other 11.

## 5. Native

- **Registry is a parallel copy, not shared.** `/home/user/aivo-s16/apps/mobile/src/components/teaching/domains/registry.ts` has the same exports, typed to `TeachingStudioNativeProps`. Both derive ownership from the shared `TEACHING_STUDIOS`, so `teachingSegmentOwner()` gives the same triple on both platforms.
- **Mount:** `/home/user/aivo-s16/apps/mobile/src/components/lessonShell.tsx:252-273`, with `step.teaching` in scope. `ServerTeachingStudio` (517-557) renders a provider and the Studio, with no wrapping View.
- **React Native has `testID` only**, no `data-*`. Native roots encode stage in the id:
  - `teaching-studio-<stage>-<beat|task id>` for Nova and Sage.
  - `teaching-studio-<stage>` for Pixel, Spark, Forge, Muse.
  - `cadence-studio-<stage>`.
  - Bare `compass-studio`, `vigor-studio`, `chrono-studio`, `echo-studio`, `harmony-studio`, `lingua-studio`.
  - Atlas: my grep found no root id.
- **Maestro:** `/home/user/aivo-s16/apps/mobile/.maestro/helpers/drive-teaching-studio.yaml` drives only Nova's two studios (its lines 27-29 say so). It is called from `walk-lesson-fast.yaml`. It taps `teaching-part-0`, where web uses `teaching-choice-part-0`.

## 6. Reduced motion and headless Chromium

Nothing found that makes a studio impossible to finish.
- **Rendering:** no canvas; everything is SVG or HTML.
- **Gestures:** no drag. Atlas place-sort is click a card then click a bin, and is not required.
- **Timers:** the only one is the optional 5 s auto-play. Under reduced motion Play is hidden (Nova, Sage, Chrono, Atlas) or disabled (Spark, Forge, Pixel, Muse, Cadence). Echo and Lingua hide it only on the host prop, so it may show but does nothing.
- **Audio and speech:** Cadence's `AudioContext` runs only on the optional `cadence-audio` button and is wrapped in try/catch (`D/cadence/audio.ts`). `onSpeak` buttons are optional. There is no speech recognition.

Hazards for a driver:
- **Text-only controls** in Chrono, Atlas, Echo, Lingua and Harmony are locale-dependent.
- **"Watch again" sits beside the done button** in every studio and resets to `model`.
- **Decoy buttons inside scenes:** Atlas cards, bins and layer checkboxes; Lingua `lingua-span-<n>` and "I practised"; Pixel trace selectors; Echo's practice `<details>`; Harmony's practice modes. Generic "click any enabled button" will wander.
- **Resume:** studios restore stage from sessionStorage and the server cursor, so a retry in the same session can start mid-studio or at `done`.
- **Once-only done refs:** if the acknowledge POST fails, a second click is a no-op. Chrono's finish button stays disabled once `done.current` is set (`D/chrono/index.tsx:82`).

## Not determined

- Whether the learning-svc response keeps `teaching.model.*.correct`; I read only the shared projector.
- Which served Nova lessons include a `misconception`, and which Harmony models carry `practice`; both depend on content.
- Whether Echo and Lingua's `t("why")` call without its `{text}` argument (`D/echo/index.tsx:71,73`, `D/lingua/index.tsx:77,79`) logs console errors in a production build.
- The native checklist test and `packages/lesson-shell/tests/studio-kind-checklist.test.ts` were not read.