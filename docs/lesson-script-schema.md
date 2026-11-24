# Lesson Script Schema

Field-by-field reference for the `Lesson`/`Step` contract the shell renders, its validation invariants, and template-store versioning.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Code: `packages/lesson-shell/src/types.ts` (Zod schemas) · templates: `packages/lesson-shell/src/templates/` · audits: `packages/lesson-shell/tests/templates.test.ts`
> Companions: [lesson-selection-composition](./lesson-selection-composition.md) · [tutor-session-state-machine](./tutor-session-state-machine.md) · design source: handoff `specs/03 §1`

The shell is a **renderer** for these scripts; the client never invents pedagogy. Scripts are composed server-side and validated with `lessonSchema` both in the template-store tests and again at composition time — an invalid script fails loudly at the server (`tutor_unavailable`), never renders as a broken shell.

## `Lesson`

| Field | Type | Meaning |
|---|---|---|
| `title` | `string` | Lesson name ("Comparing fractions") |
| `objective` | `string` | The teachable objective |
| `why` | `string` | Why-it-matters line (welcome card) |
| `already` | `string[]` | Activation of prior knowledge ("You already know…") |
| `byEnd` | `string` | Learner-facing goal ("By the end you'll…") |
| `skillCode` | `string` | Curriculum/IEP alignment code (e.g. `3.NF.d`) — **adult-facing**, never shown raw to learners |
| `steps` | `Step[]` (min 3) | The six-stage ordered sequence |
| `nextUp` | `string` | Recommendation seed for the complete screen / summary |
| `homeworkTie` | `string \| null` | Linked assignment line, if any |

## `Step`

| Field | Type | Applies to | Meaning |
|---|---|---|---|
| `id` | `string` | all | Unique within the lesson (idempotency key half) |
| `stage` | `"ready" \| "learn" \| "guided" \| "practice" \| "show" \| "reflect"` | all | Roadmap stage (fixed order) |
| `kind` | see below | all | Renderer + scoring behavior |
| `prompt` | `string` (default `""`) | all | Main learner-facing prompt; `welcome` composes its card from the lesson header |
| `simplePrompt` | `string?` | any | `simplifiedCopy` variant — the client promotes it when the flag is on |
| `title` | `string?` | teach | Teach-card title |
| `visual` | discriminated union | any | `bars` (1–4 segment bars, `den` 1–24, `fill`, `label`) · `sentence` (`words[]`, `hot[]` highlight indexes, `clue[]` reveal indexes) · `scene` (`emoji`, `caption`) |
| `chunks` | `string[]?` | teach | One idea per chunk; `chunking` profiles page them one at a time |
| `vocab` | `string[]?` | teach | Vocabulary preview chips |
| `choices` | `{t, e?, correct?}[]?` | mcq/guided/exit/checkin | Choice label, optional decorating emoji (aria-hidden), optional correct flag |
| `reduced` | `number[]?` | choice steps | Index subset rendered under `reducedChoices` |
| `items` / `answer` | `{t, e?}[]` / `number[]` | order | Tap-to-place items and the correct ordering (indexes into `items`) |
| `runLine` | `string?` | order | Pixel-style output line when an order step "runs" |
| `micSeed` / `micLabel` | `string?` | speak | Modelled/expected utterance (gentle token matching) / mic label |
| `subjects` | `{t, e?}[]?` | intake | Homework subject chips |
| `hints` | `string[]` (≤3, default `[]`) | all | Ordered scaffolds; wrong #1 auto-reveals `hints[0]` |
| `anotherWay` | `string?` | any | Alternate representation opened by solve-together / "Another way" |
| `brainWhy` | `string?` | any | Learner-safe personalization rationale ("Why this?") — **authored copy only** |
| `readAloud` | `string?` | any | TTS script when it should differ from the prompt |
| `feedbackRight` | `string?` | scored | Success feedback override (else deterministic pool pick) |
| `masteryDelta` | `number?` (0–25) | scored | Full-credit mastery points (ladder scales down; default 8, 12 for checks) |
| `noHintPenalty` | `boolean?` | show checks | First hint carries no credit penalty |
| `isCheck` | `boolean?` | show | Show-what-you-know marker (feeds summary "checks right" flag) |

### Stage / kind semantics

Ten `STEP_KINDS`; scoring behavior per kind is in [tutor-session-state-machine](./tutor-session-state-machine.md):

| Kind | Stage home | Scored? | Renders as |
|---|---|---|---|
| `welcome` | ready | accepted | Welcome card composed from title/objective/already/byEnd/why |
| `intake` | ready (homework) | accepted | Homework intake (chips + describe) |
| `checkin` | ready / reflect | accepted (feeds confidence) | Feelings/readiness chips — never wrong |
| `teach` | learn | accepted | Mini-lesson card (chunks, vocab, visual, read-aloud) |
| `guided` | guided | graded | Modeled example the learner completes (choices) |
| `mcq` | ready/practice/show | graded | Choice grid (+ visual) |
| `speak` | practice/show | graded (gently) | Mic + always-equal type fallback |
| `order` | practice | graded | Tap-to-place sequence (never drag-only) |
| `reflect` | reflect | accepted | Reflection chips |
| `exit` | reflect | graded **iff** it has a `correct` choice; otherwise a confidence check-in | Exit ticket |

The six stages and their roadmap labels are described in [adaptive-tutor-lesson-shell](./adaptive-tutor-lesson-shell.md) §Six-stage lesson model.

## Validation invariants

**Schema-level** (`lessonSchema.superRefine` — enforced on every parse, including composer output):

1. **Opening**: `steps[0].kind` must be `welcome` (or `intake` for homework scripts) — "a lesson is never a bare chat".
2. **Closing**: at least one `reflect`-stage step.
3. **Scored presence**: at least one scored-kind step (`mcq/guided/order/speak/exit`).
4. `mcq`/`guided` steps must have a choice marked `correct`.
5. `order` steps must have non-empty `items` + `answer`.
6. ≥3 steps; `hints` ≤3; `masteryDelta` ∈ [0, 25]; visual bars `den` ∈ [1, 24].

**Template-store audits** (`tests/templates.test.ts` — every template, every tutor):

- ≥1 full lesson per each of the 14 tutors, plus the intake-first homework template;
- all six stages present, in **monotonic roadmap order** (never regresses);
- unique step ids; at least one scored step;
- **reduced-subset-contains-correct**: for any scored choice step with a `reduced` subset, the subset must include a correct choice (so `reducedChoices` learners can still succeed) and all indexes must be in range;
- **learner-copy leak audit**: every learner-facing string (title/objective/why/byEnd/nextUp/homeworkTie/already, prompts, simplePrompts, titles, brainWhy, readAloud, feedbackRight, anotherWay, hints, chunks, vocab, choice/item labels) is checked against the forbidden clinical/internal vocabulary regex (`iep|diagnos|adhd|autis|dyslex|disabilit|deficit|percentile|functioning level|low-verbal|non-verbal|pre-symbolic|remedial|below grade`);
- every template's `tutorSlug` resolves in the shell registry.

## Template store versioning

`LessonTemplate` = `{ id, tutorSlug, version, skillCode, difficultyBand, lesson }`. Conventions:

- **Ids embed the version**: `nova.comparing-fractions.v1`, `homework.guided-support.v1`. A content revision that changes pedagogy ships as a new id/version — the id is persisted per session (`sessionData.lessonShell.templateId` + `lessonVersion`), recorded on the `lesson_started` event, and used by the selector's no-repeat window, so historical sessions stay interpretable.
- `difficultyBand` is the band the template targets; the selector matches the learner's band by distance ([lesson-selection-composition](./lesson-selection-composition.md)).
- Deep scripts for nova, sage, echo, harmony, pixel, compass and homework are the **production copy from the design handoff** (`lesson-data.js`) — final design intent, not to be reworded casually (header comments in each template file). The remaining seven tutors carry full six-stage lessons authored to their `specs/02` shell archetypes.
- The store is backend-controlled seed content compiled into the engine; there is no CMS/database template source in this pass.

## Script contract version (`lesson-script/1`)

The `Lesson`/`Step` Zod contract documented above is versioned as
**`lesson-script/1`** (`LESSON_SCHEMA_VERSION` in
`services/learning-svc/src/services/lesson-script-versions.ts`). The
generated-lesson certification scorecard
(`docs/quality/generated-lesson-scorecard.schema.json`) binds to this value
via its `lessonSchemaVersion` field: a change to `lessonSchema` that alters
what a valid script IS must bump the version, which invalidates every sealed
scorecard (llm modes then refuse to boot in production/staging until a new
eval run certifies against the new contract) and — because the version is
part of the `generated_lesson_scripts` provenance chain via
`LESSON_PROMPT_VERSION`/`MODEL_POLICY_VERSION` cache keys — keeps historical
sessions interpretable against the schema they were served under.

## Generated activities (`generated-activity/v1`, `aivo.studio-task.v1`)

Two optional `Step` fields exist only on GENERATED lessons. Both are additive
(an authored template never carries them, and `lesson-script/1` is unchanged);
a generated lesson is held to them by the serving gates (`grounding-gates/4`)
under prompt contract `lesson-shell/2.0.0`, not by `lessonSchema`.

| Field | Written by | On the wire | Meaning |
|---|---|---|---|
| `activity` | the realizer (`realizeGeneratedLesson`), never a model | yes, without `rubric` and `content` | The work contract of a response step: template `{id, version}`, role, evidence type, `demand` / `responseForm`, `alternateOf`, the bounded `task`, the editable `starter` (learner-work/v1 parts), `accessibleEquivalent`, `responseBinding` (surface, carrier, response modes, `scoring`, `skip`), the server-held `rubric`, `supportLadder`, and the `independentCheck` it leads to |
| `studioTask` | the realizer | yes, unchanged | The client projection for the template kinds that map onto a studio action (`mark`, `order`, `compose`, `sketch`). Absent for `sort-into-groups` and `build-the-model`, which have no faithful action |

A generated lesson is eight steps, one per slot of its plan
(`planLessonActivities`): welcome, warm-up, teach, guided, two practice slots,
a fresh independent check, and a reflection with choices. The templates are in
`packages/lesson-shell/src/generated-activity.ts`; ai-svc's prompt examples
for them are in `services/ai-svc/src/ai_svc/services/lesson_shell_activities.py`
and are pinned to the validator by
`packages/lesson-shell/fixtures/generated-activity-contract.json`.

Step kinds a generated lesson may use are the ones both learner clients
render as a usable activity (`ACTIVITY_CARRIER_CAPABILITIES`): `mcq`,
`guided`, `checkin`, `reflect` (each with at least two choices), `order`
(with items), `manipulate` and `ink` (each with a compiled scene) and `speak`.
A drawing (`ink`) and an explanation (`speak`) are not scored: the server
saves them, they stay unassessed, and they may be passed.

## Derived contract: the lesson explainer (`lesson-explainer/1`)

The Personalized Lesson Explainer (ADR 0017,
[personalized-lesson-explainer.md](personalized-lesson-explainer.md)) is a
DERIVED artifact of this schema, never an extension of it: the storyboard
composer (`@aivo/lesson-media`) compiles scenes exclusively from validated
`Lesson` fields (`title`, `objective`, `already`, `byEnd`, teach
chunks/visuals, the guided step's choices, `hints[0]`, `nextUp`) and may
introduce no new facts. `lessonSchema` itself is unchanged — the explainer
descriptor rides `PrepareLessonResponse.explainer?` additively, versioned
independently as `lesson-explainer/1`, so nothing here invalidates sealed
lesson scorecards.
