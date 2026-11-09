# Teaching-first frontend (teaching-segment/v1)

Owner: frontend (web + native). Server lesson, scoring, consent, safety,
assignment and persistence authorities are unchanged.

## What changed

- **Shared contract** `packages/lesson-shell/src/teaching-segment.ts`
  (`Step.teaching`, exported from `@aivo/lesson-shell` and `/client`). Structured data only:
  ordered beats, a guided task, and an optional misconception with reteach and a fresh
  guided task. The model is either fraction area or one of seven strict math scenes:
  number line, angle, balance, coordinate, linear function, count bond or array.
  No executable markup, URLs or media behaviour. The schema refuses: a model without a
  `plain` fraction-area variant, a variant not allowed for the construct, duplicate beat
  ids, invalid guided indexes and checkable misconception claims that disagree with the
  model.
- **Math engine** (same file): fraction helpers plus `numberLineLanding`,
  `numberLineLabel`, `angleKind`, `balanceX`, `balanceTilt`, `lineSlope`,
  `slopeLabel`, `lineIntercept`, `lineEquationLabel`, `bondLabel` and `arrayLabel`. Math-scene
  renderers derive labels from these helpers rather than authored strings.
- **Nova Learn (n4, `nova.comparing-fractions.v1`)** now carries a segment: one whole →
  4 equal parts → 1/4 → a same-size second whole in 3 parts → 1/3 → aligned compare;
  guided "choose one of 3 equal parts"; unequal-thirds misconception; overlay reteach;
  fresh "one of 4 equal parts". The lesson objective (comparing fractions) is unchanged.
  Unit fractions are taught inside the Learn step as the path to the target.
- **Web** `apps/web/src/components/learner/lesson-shell/teaching/` (TeachingStudio,
  FractionModelView and MathSceneView) mounted from `StepActivity` for a renderable segment. Captions are
  always on screen. The learner sets the pace with Next/Back/Replay, Play/Pause (hidden
  under reduced motion), Hear this step, See all steps (a static equivalent) and Skip to
  my turn. Fraction parts and math-scene choices work by tap, click or keyboard: no
  dragging, no timers. The step's static visual is not drawn twice.
- **Native** `apps/mobile/src/components/TeachingStudioNative.tsx` (react-native-svg),
  plus `MathSceneViewNative.tsx`, same states/testIDs, mounted from the native
  `StepActivity`.
- **Shell**: the always-on "Say or type to {tutor}" composer is replaced with a secondary
  **Ask {tutor} about this step** button. It opens the step-bound ChatDrawer, and the
  step underneath keeps its place. The drawer stops answer-shaped text (`1/3`, `1/3 > 1/4`,
  `B`, `yes`) and offers "Back to my step" or "Ask it as a question" (`askRouting.ts`).
  The co-learning card collapses to one small "Ask" control until it is expanded or an
  offer/helper is live. `?resume=<sessionId>` is shape-checked on the stage page and
  passed as the FIRST prepare's `resumeSessionId`. The server still decides validity.
- **Speak checks** (`isCheck`): the expected line is not captioned until the learner
  chooses Hear it or Show the example. It is then labelled "The example is help, not your
  answer". The tap attestation now says it is not recorded speech (web + native).
- **Fraction-area interests**: the usable profile interest (`usableInterestTheme`, read only on a
  KNOWN presentation, fail-closed) picks the realization: trains/train/vehicles →
  `train_cargo` (ONE cargo panel in equal sections, never counted cars),
  orange(s)/fruit → `orange`, apple(s) → `apple`, anything else → `plain`. Change picture
  / Use plain are available for fraction-area models. Math scenes are plain-only.
  Geometry, values and whole size are the same in every fraction-area picture.

## Dynamic Nova coverage

The shared `composeLesson` path calls `attachTeachingSegments` before the final
`lessonSchema` validation. For Nova only, it attaches one generated segment to the
first learn/teach step without authored teaching; existing teaching, reteach and
adaptive steps are left alone. Generation is deterministic and schema-validated.

Derivation priority:

1. The first practice/guided/show step with a supported `scene.bandActivity`:
   fracline → `number_line`; angle → `angle`; balance → `balance`; coordplot →
   `coordinate`; linear funcgraph → `linear_function`; supported novaMath
   count/bond, array, line and fraction tools → `count_bond`, `array`,
   `number_line` and `fraction_area`; supported mathlab linear functions and
   simple equations → `linear_function` and `balance`.
2. Otherwise, the first learn/teach bars visual: one bar → `fraction_area`
   (or `number_line` when it includes a number line); two bars →
   `fraction_area` with a comparison.
3. Otherwise, resolve the template's `graphSkillIds` followed by `skillCode`
   through the static 549-row K–12 math topic map and adapt its topic spec.
4. Unsupported or absent structured data and topic data leave the authored
   chunks in place.

The topic map currently generates all 312 batch-one rows on the shared path.
The 237 rows with the 13 batch-two kinds remain explicitly pending:
`ratio_table`, `expression`, `function_family`, `probability`, `transformation`,
`solid_figure`, `circle_measure`, `right_triangle`, `proof_steps`, `unit_circle`,
`vector_plane`, `matrix_grid`, and `rate_of_change`.

Scored answer tokens come from correct choice labels and structured
`scene.answer` targets, expected values, and correct values. Generation retries
up to three deterministic per-kind siblings when a guided/fresh answer or final
model result would reuse a scored answer; if no safe sibling exists, the step
is left unchanged.

Generated number-line, balance, coordinate, linear-function, count-bond and
array demonstrations and practice tasks use deterministic siblings rather than
repeating the scored answer. Angle demonstrations may show the 90° benchmark;
for a non-90° scored target, generated model and choice states avoid that target.
If the supported range has no safe sibling, composition leaves the step
unchanged.

Each math-scene guided and fresh choice list is rotated deterministically from a
stable hash of `segmentId` and task id; the `correct` index moves with its
answer, so it is not tied to a fixed button position. Guided/fresh prompt states
and choice pictures follow a no-reveal rule: they do not display equations,
solutions, landing labels, right-angle marks or coordinate point labels. Rise/run
may be shown without the slope; coordinate text labels appear only on the
explicit plot beat.

## Remaining gaps

- Math-scene kinds are plain-only; they do not have interest-based picture variants.
- Generated teaching captions remain English; math-scene accessibility labels are localized.
- Other `mathlab` modes and `novaMath` tools outside the supported subsets above fall
  back to chunks.
- The teaching cursor is not durable across devices: web uses `sessionStorage`, while
  native keeps it in memory.

| Nova lesson | Grade band | Teaching kind |
|---|---:|---|
| Make 5 (`nova.stage-handoff.v1`) | K–2 | `count_bond` (explicit) |
| All-tutors entry lesson (`nova.all-tutors.v1`) | K–2 | `count_bond` (explicit) |
| Comparing fractions (`nova.comparing-fractions.v1`) | 3 | `fraction_area` (authored n4) |
| Fractions on a number line (`nova.fractions-number-line.v1`) | 3 | `number_line` |
| Right angles (`nova.right-angles.v1`) | 4 | `angle` |
| Balance equations (`nova.balance-equations.v1`) | 6 | `balance` |
| Coordinate plane (`nova.coordinate-plane.v1`) | 6 | `coordinate` |
| Linear functions (`nova.linear-functions.v1`) | 9–12 | `linear_function` |

## Evidence boundaries

Watching beats, guided picks, misconception answers and reteach are never sent
for scoring. Leaving the studio sends the teach step's existing
`{acknowledged: true}`, which is unscored (`isScoredKind("teach") === false`).
Independent evidence stays with the lesson's later server-scored steps.

## Backend contract requests: implemented (teaching-runtime/v1)

All five are implemented on the backend. The contract is in
`docs/learning-experience/teaching-runtime-v1.md`; the shared module is
`@aivo/lesson-shell` `teaching-runtime.ts`. Frontend status after merging
batch 1 into the backend branch:

| # | Backend | Frontend wiring |
|---|---|---|
| 1 | Prepare/resume return `teachingVariant`; `teaching_variant_chosen` saves the learner's picture | Delivered for server teaching-program lessons (feature-gated): Web/native seed from `teachingVariant`, hide the picker only when `lesson.teaching` is present, and suppress client interest reads for those lessons. Other lessons retain learner picture choice and post its event. Web in-process prepare does not yet provide the starting picture. |
| 2 | `teaching_cursor` is durable and returned on resume | Delivered for Web and native studios using `initialCursor` / `onCursorChange`; server cursor is used where supplied. |
| 3 | Help-history events, validated and replay-safe | Delivered by shared Web/native telemetry providers and Nova reference studios. Events are validated before posting and remain unscored. |
| 4 | `speak_model_revealed` makes the check answer modelled; taps are `tap_attestation` | Delivered: Web `SpeakPanel` and native `SpeakCard` post the reveal once; answer copy uses only supported response evidence. |
| 5 | Unresumable `resumeSessionId` → opt-in `409 resume_unavailable`, else `resumeOutcome` on the fresh lesson | Delivered in the Web/mobile shell with reason-specific recovery and a fresh-start action. The Web in-process prepare path does not yet return `resumeOutcome`. |
| Reviewer queues | Reviewer assignment and review workflows | Not delivered for teaching content. |
| Content invalidation | Invalidate/review served teaching content after authoring changes | Not delivered. |

The original requests, for reference:


1. **Prepare-time interest + variant**: return `teachingVariant` (selected
   variant id, source `profile_interest|learner_choice|plain`) on prepare. Today
   the client reads `/learner-interests`. Persist the learner's Change picture /
   Use plain choice per session.
2. **Durable teaching cursor**: accept `teaching_cursor` events
   `{ stepId, segmentId, stage, beat, variant }` and return them on resume. Today
   the web cursor is in sessionStorage and the native cursor is in memory. Without
   this, cross-device resume starts the demo again.
3. **Assistance ledger events** (add to `SHELL_EVENT_TYPES`): `teaching_beat_viewed`,
   `teaching_guided_attempt` (picked count, correct, hint index), `teaching_misconception_answered`,
   `teaching_reteach_viewed`, `teaching_skipped`, `speak_model_revealed`. All unscored.
   The client does not post them yet because the C04 vocabulary guard rejects unknown types.
4. **Speak model exposure**: when `speak_model_revealed` precedes a check answer,
   record the attempt as modelled/assisted (non-independent). Keep `saidAloud` taps
   recorded as `tap_attestation`, never as observed speech.
5. **Resume validation**: on an invalid `resumeSessionId`, return a distinct refusal
   code so the shell can say "that lesson can't be resumed" and does not quietly
   prepare a different one.

## 16-domain source-to-screen map

| Domain | Tutor | Teaching workspace | Today's renderer | Teaching-segment model |
|---|---|---|---|---|
| math | Nova | semantic manipulatives + notation | Fraction area + math-scene SVG renderers | `fraction_area`, `number_line`, `angle`, `balance`, `coordinate`, `linear_function`, `count_bond`, `array`, `count_compare`, `shape_attributes`, `measurement`, `data_display`, `pattern`, `open_line`, `place_value`, `tape_diagram`, `fraction_ops`, `area_model` |
| reading | Sage | real text, sounds, evidence | passage/sentence visuals, evidence highlighter | gap → authored chunks |
| writing | Sage | drafting + revision | domain task panel | gap |
| science | Spark | phenomena, controls, data | ScienceActivity | gap |
| social_studies | Chrono | sources, timeline, claims | band timeline/source tasks | gap |
| geography | Atlas | the map | band map workbench | gap |
| communication | Echo | supported exchanges | speak/echo panel, AAC strip | gap |
| sel | Harmony | scenarios + strategy practice | choice/reflect steps | gap |
| coding | Pixel | editor + execution | CodeGrid | gap |
| engineering | Forge | design, test, revise | band engineering workbench | gap |
| art | Muse | creative canvas | InkPanel | gap |
| music | Cadence | playable rhythm + notation | RhythmPads | gap |
| pe_health | Vigor | adapted movement | MovePanel | gap |
| world_languages | Lingua | contextual language | speak + target-language Stage | gap |
| life_skills | Compass | practical procedures | order steps | gap |
| executive_function | Compass | planning + self-monitoring | order/checklist steps | gap |

Registry: `TEACHING_STUDIOS` (16 domains, 14 tutors). A segment whose model kind has no
renderer fails `isRenderableTeachingSegment`, and the step keeps its authored chunks
(`TeachPanel`/`TeachCard`). It never becomes a bare quiz.

## Known gaps

- Math-scene kinds are plain-only; they do not have interest-picture variants.
- Generated math-scene captions are English. Accessibility labels are localized;
  the authored fraction model still supports the existing picture variants.
- mathlab modes other than linear function and simple equation, and novaMath
  tools other than count/bond/array/line/fraction, fall back to authored chunks.
- The other 15 domains still need model kinds and renderer coverage.
- The cursor is server-durable on web (all studios via the bridge) and on native for the fraction and math-scene studios; the remaining native studios and three help-history events still need wiring (see the table above).
- Captions are authored English, like every existing template chunk.
