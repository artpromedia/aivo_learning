# D11 coverage: activities, renderers and the adaptive samples

The owner asked for this inventory under D11 (`DECISIONS.md`): every supported activity template, subject, grade band and response modality mapped to a renderer. The lead built it from the code on the integration branch at `39c6022c` (read-only inventory, spot-checked by the lead). Paths are relative to the repository root. Line numbers are where the inventory found them and can drift; follow the code.

Devin owns the contract side and corrects this file where the code says otherwise (D11-R6). Codex and Antigravity own the web and native renderer columns.

## What a learner can receive

| Vocabulary | Count | Where |
| --- | --- | --- |
| Lesson-shell step kinds | 16 (14 take a response; `welcome` and `teach` only acknowledge) | `packages/lesson-shell/src/types.ts` `STEP_KINDS` |
| Lesson stages | 6: `ready`, `learn`, `guided`, `practice`, `show`, `reflect` | `types.ts` `LESSON_STAGES`; labels in `apps/web/messages/en.json` `learner.lesson.stages` |
| Task purposes | 7: `entry_check`, `teaching`, `practice`, `independent_check`, `retention`, `transfer`, `reflection` | `types.ts` `TASK_PURPOSES` |
| `generated-activity/v1` templates | 11, all version 1 | `packages/lesson-shell/src/generated-activity.ts` `ACTIVITY_TEMPLATES` |
| `aivo.studio-task` actions | 7 (5 reachable from a template; `model` and `observe` are not) | `packages/lesson-shell/src/generated-activity-contract.ts` `STUDIO_ACTIONS` |
| Scene primitives | 8: manipulate, order, pads, move, speak, checkin, ink, code | `packages/content-pack/src/scene-spec.ts` |
| Scene answer kinds | 13 | `scene-spec.ts` |
| Band activities | 38 kinds in the shared `sceneBandActivitySchema` discriminated union; the clients derive their renderer lists separately | `scene-spec.ts`; web `apps/web/src/components/learner/stage/band/index.tsx`, native `apps/mobile/src/components/stage/band/BandActivityNative.tsx` |
| P5 science activities | 9 kinds (11 union members) in `sceneScienceActivitySchema`, each with a web and a native renderer | `scene-spec.ts`; web `stage/band/science/index.tsx`, native `ScienceActivityNative.tsx` |
| P4 science activity kinds | 13 kinds in the exported `P4_ACTIVITY_KINDS`; these are also members of the shared band-activity union and use its web/native renderers | `science-engine.ts`; web `WEB_BAND_RENDERERS`, native `NATIVE_BAND_RENDERERS` |
| `learner-work/v1` response modes | 10 | `packages/lesson-shell/src/learner-work.ts` |
| Tutors | 14, plus the `homework` shell | `packages/lesson-shell/src/registry.ts` |

**Subjects.** No template has a subject field. Planner defaults are selected by tutor subject family, and scene carriers are gated by the exported `SCENE_TUTORS` allow-list: `nova`, `sage`, `spark`, `chrono`, `pixel`, `echo`, `harmony`, `atlas`, `cadence`, `vigor`, `lingua`, `forge`, `compass`, `muse` (14 current tutor slugs). Template choice is not subject-scoped, subject to each template's band, role and carrier constraints: Math (Nova), Reading & Writing (Sage), Science (Spark), Social Studies (Chrono), Coding (Pixel), Speech (Echo), Feelings & SEL (Harmony), Geography (Atlas), Music (Cadence), Physical Education (Vigor), World Languages (Lingua), Engineering (Forge), Executive Function & Life Skills (Compass) and Art (Muse).

**Grade bands.** Templates and scenes use three bands: `k5`, `6-8`, `9-12` (`activityBandForGrade`: grade 5 or below, or unreadable, is `k5`). The learner presentation uses four age bands (`prek2`, `g35`, `g68`, `g912`). Plain step kinds carry no band. At least eight other band or tier enums exist across packages; D11 dimension A (Pre-K to Grade 12) needs one mapping between them, which no file states today.

## Coverage matrix

When the host supplies `generatedTask` and the served step has `studioTask`, it routes through `GeneratedStudioWorkspace` on web or `GeneratedStudioWorkspaceNative` on mobile. Otherwise, a matching `activity` projection routes through `GeneratedActivityWorkspace` on web or `GeneratedActivityWorkspaceNative` on mobile. Without the matching host projection, a stored step can fall through to the classic `StepActivity` switch. `ACTIVITY_CARRIER_CAPABILITIES` names the classic carrier components used by the planner's carrier checks; `carrierRenderProblem` validates whether a stored step has the fields needed by that classic carrier.

"D11 sample" names the adaptive examples in `design/samples/2026-12-clean/adaptive-explore/examples/` that exercise the row.

### Generated templates

| # | Template | Bands | Roles | Response (contract) | Web renderer | Mobile renderer | D11 sample |
| --- | --- | --- | --- | --- | --- | --- | --- |
| T1 | `choose-answer@1` | k5, 6-8, 9-12 | warmup, practice, independent check | selection, keyed; tap, AAC, switch, partner, look | Studio Mark | native Mark | p1, p3 |
| T2 | `work-it-together@1` | all | guided | selection, keyed | Studio Mark | native Mark | none |
| T3 | `sort-into-groups@1` | k5, 6-8 | practice, independent check | placement, keyed | GroupedBoard | GroupedBoardNative | none (note 1) |
| T4 | `put-in-order@1` | all | guided, practice, independent check | sequence, keyed | Studio Order (tile bank, Earlier, Later, Remove) | native Order | p5 (note 2) |
| T5 | `draw-to-show@1` | k5, 6-8 | practice | artifact, unscored; draw, plus type, AAC, switch, partner, look | Studio Ink (sketch) | InkPad | none |
| T6 | `find-the-evidence@1` | 6-8, 9-12 | practice, independent check | selection, keyed; needs a passage of at least 3 sentences | Studio Mark; the host shows the passage | native Mark; the workspace displays the supplied stimulus unless the step visual already carries it (G1 is conditional) | none |
| T7 | `predict-first@1` | 6-8, 9-12 | warmup | selection, unscored | Studio Mark | native Mark | none |
| T8 | `read-the-results@1` | 6-8, 9-12 | practice, independent check | selection, keyed; needs at least 2 bars | Studio Mark; the host shows the bars | native Mark; the workspace displays the supplied stimulus unless the step visual already carries it (G1 is conditional) | none |
| T9 | `explain-your-thinking@1` | all | practice | explanation, unscored; voice, type, tap, plus AAC, switch, partner, look | Studio Compose (voice becomes a typed field) | native Compose | p6 |
| T10 | `build-the-model@1` | 6-8, 9-12 | practice, independent check | placement, keyed | GroupedBoard | GroupedBoardNative | none |
| T11 | `look-back@1` | all | reflection | selection, unscored | Studio Mark | native Mark | none |

### Step-kind renderers (classic dispatch, including carrier fallbacks)

| # | Step kind | Response | Scored | Web renderer | Mobile renderer | D11 sample |
| --- | --- | --- | --- | --- | --- | --- |
| K1 | `checkin` | choice | no | ChoiceGrid | ChoiceList | none |
| K2 | `guided` | choice | yes | ChoiceGrid or Learner Stage choices | ChoiceList or Learner Stage | none |
| K3 | `mcq` | choice | yes | ChoiceGrid or Learner Stage choices | ChoiceList or Learner Stage | none (p1 and p3 use the generated path) |
| K4 | `speak` | voice (consent-gated), type, tap | yes | SpeakPanel or Learner Stage speech | SpeakCard (no microphone outside the capture build) or Learner Stage | none (p6 uses Compose) |
| K5 | `order` | sequence | yes | OrderList, CodeGrid or RhythmPads (echo) | OrderPicker or CodeGridNative; **no echo branch** (gap G3) | none (p5 uses Studio Order) |
| K6 | `reflect` | choice | no | ChoiceGrid | ChoiceList | none |
| K7 | `exit` | choice | yes | ChoiceGrid | ChoiceList | none |
| K8 | `intake` | type, or tap a subject (homework) | no | IntakePanel | IntakeCard | none |
| K9 | `manipulate` | scene response | yes | StageScene, BandActivity (38) or ScienceActivity (9) | StageSceneNative, BandActivityNative or ScienceActivityNative | p0, p2, p4 (bin scenes only) |
| K10 | `ink` | drawing, accepted, not graded | no | InkPanel | StageInkActivityNative (flag on) or InkCanvasNative | none |
| K11 | `move` | count, accepted, not graded | no | MovePanel | MoveCard | none |
| K12 | `pads` | keyed echo rhythm is graded against the server-held scene answer; `answer.kind: none` is accepted ungraded | yes for keyed echo; no for `none` | RhythmPads (echo), else OrderList | RhythmPadsNative (echo), else SceneFallbackCard (gap G3) | none |
| K13 | `story` | typed retell or choice | no | StoryStepPanel | StoryStepPanelNative | none |
| K14 | `game` | choice on clients (the schema also allows order, scene, evidence form) | yes | GameStepPanel | GameStepPanelNative | none |
| — | unknown kind | — | — | UnknownActivityFallback | UnknownActivityCard | — |

`welcome` and `teach` only acknowledge: WelcomeCard and TeachPanel or the teaching studio on web, their native mirrors on mobile.

### Response modes

| Mode | Status on clients |
| --- | --- |
| tap | Implemented everywhere |
| type | Implemented (SpeakPanel, IntakePanel, StoryStepPanel, Studio Compose, SpeakCard) |
| voice | Partial: web speech recognition behind consent and `stageRealSpeechCapture`; mobile records only in the capture build; Studio Compose turns voice into a typed field |
| aac | Words only, no symbol library (D3) |
| switch | Implemented (web access input provider, mobile SwitchScan) |
| look | Implemented as dwell on web and mobile |
| partner | Relabel only on both clients; the Studio Observe surface exists but no template reaches it |
| draw | Canvases exist; generated sketch sends a stroke count or markers, never strokes |
| pen | Declared, never sent; the profile mapping never produces it |
| ink | Declared, never sent |

## Coverage of the adaptive samples

| Dimension | Covered by the seven samples | Total |
| --- | --- | --- |
| Templates | 3 (choose-answer, put-in-order, explain-your-thinking) | 11 |
| Studio actions | 3 (mark, order, compose) | 7 |
| Step kinds taking a response | 4 (mcq, order and speak through the generated path only; manipulate) | 14 |
| Scene answer kinds | 2 (choice, placement) | 13 |

The samples are references, as D11 says, not the limit. CX3-1 and AG3 owe a renderer for every row above, in the D11 direction, before any D11 surface is mounted.

## Gaps found by the inventory

| Gap | Finding | Owner | Status |
| --- | --- | --- | --- |
| G1 | Native generated Studio conditionally shows stimulus: `GeneratedStudioWorkspaceNative` renders `stepVisual` itself, and otherwise supplies `task.stimulus` to `StudioWorkSurface`; `hideStimulus` is true only when `stepVisual` exists (`apps/mobile/src/components/lessonShellGeneratedActivity.tsx`). Assignment-level visibility still depends on which visual the served step carries. | Antigravity | The categorical "never renders stimulus" finding is corrected; confirm assignment-level cases on a device |
| G2 | Studio Mark is a multi-select checkbox list on web and mobile, even for single-answer keyed items. | Codex (web) and Antigravity (native), with Devin for the contract | Open |
| G3 | Mobile does not route echo scenes on `order` steps to RhythmPads, and shows a fallback card for `pads` without echo; web shows RhythmPads and OrderList. | Antigravity | Open |
| G4 | No renderer reads the scene `variant` (ring, bin, tile render alike). | Codex and Antigravity | Open; decide whether variants are needed |
| G5 | `order` scenes with a band activity (literacy compose and trace) become `order` steps, and neither client's `order` case checks for a band activity. | Devin (contract), Codex and Antigravity | Open; not known whether any served lesson contains one |
| G6 | `ACTIVITY_CARRIER_CAPABILITIES` names classic carrier components, not the generated Studio action renderer. Planner carrier checks use this capability map; a current generated Studio task takes the workspace route, while an older stored generated step without the task projection can still use the classic carrier. | Devin | Inventory wording corrected; no behavior change |
| G7 | With `learnerExperienceV2` off (the default), learners receive studio-task v1, including `gradeLabel`; v2 drops it. | Devin | Open; check `gradeLabel` against D11 dimension A (age-respectful presentation for older learners on foundational skills) |
| G8 | No single mapping between the band and tier enums (template bands, age bands, scratch-pad tiers, analytics bands and others). | Devin | Open; needed for D11 dimension A |

## Not determined

- The grade band of samples p1, p3 and p5 (no band field; v2 drops `gradeLabel`).
- Whether any served lesson contains an `order` step with a band activity (G5).
- Authored template counts per tutor and their grade spans.
- Which served mobile assignments carry a `stepVisual` instead of relying on the Studio stimulus; the native workspace has a conditional display path, so source alone does not establish assignment-level visibility.
- Whether clients behave the same with studio-task v1 and v2.
- Whether band and science activities behave the same on web and mobile; both registries cover every kind, but the interactions were not compared.
