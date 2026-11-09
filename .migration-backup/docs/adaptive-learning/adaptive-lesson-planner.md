# Adaptive Lesson Planner

The deterministic policy layer that assembles every lesson: curriculum
target × access plan × mastery state × prerequisite bridge. The LLM writes
prose INSIDE this plan; it never chooses the target, the level, or the
scaffold.

Implementation: `services/learning-svc/src/services/adaptive-lesson-planner.ts`
(`planAdaptiveLesson`, `PLANNER_VERSION = "adaptive-planner/1"`).
Wired at: `services/learning-svc/src/routes/lesson-shell.ts` — `prepare` runs
the planner for EVERY lesson-mode session; `complete` closes the plan.
Enforced by: `scripts/check-adaptive-no-bypass.mjs` (CI fails if any lesson
path stops flowing through the planner).

## Stages

1. **Assemble learner context** — learner row, latest `brain_states`
   (alignment, functioning level, accommodations, scaffold rungs), baseline
   profile (modality order, frustration tolerance), durable mastered set and
   recent skills.
2. **Resolve grade targets** — per-subject `gradeTarget` + `deliveryLevel`
   (`grade-target.ts`); typed 422 when unresolvable, never a constant.
3. **Select the skill** — topological walk of the subject's prerequisite DAG
   (`skill-sequencer.ts`), windowed `[deliveryLevel .. gradeTarget]`, skipping
   mastered skills, avoiding immediate repeats, nearest-band fallback for
   sparse graphs. Returns standards metadata (`frameworkRefs`).
4. **Build the prerequisite bridge** — unmastered prerequisites below the
   selected skill are injected as bridge steps. Bridge skills NEVER credit
   the target standard (`standard_code = null` on their evidence rows).
5. **Resolve the curriculum target** — `resolveCurriculumTarget`
   (standards-anchored, never lowered; see `curriculum-target-resolution.md`).
6. **Resolve the access plan** — `resolveAccessLevel` from evidence (see
   `access-level-resolution.md`).
7. **Set the scaffold rung** — persisted per-skill rung from
   `brain_states.scaffold_levels` (fade slow, restore fast; see
   `scaffold-fade-model.md`).
8. **Plan mastery evidence** — which steps count as evidence against the
   standard, at what support level, feeding `classifyMasteryOutcome` on
   completion (see `mastery-model.md`).

The plan is persisted BEFORE the lesson runs (`persistAdaptiveLessonPlan` →
`adaptive_lesson_plans`), with the explanations for every adaptation
(`adaptive_explainability_events`). On completion,
`completeAdaptiveLessonPlan` records `scaffold_end` and
`persistMasteryEvidence` writes the honest outcomes.

## Explainability (persisted, audience-specific)

Every decision writes a row: why this target, why this access level, why
read-aloud, why the bridge, why the fade/restore — each with
`learner_facing_summary`, `parent_facing_summary`, `teacher_facing_summary`.
Example produced by the golden-path run on real Postgres:

> "This lesson teaches the grade-4 objective … written at a grade-2 reading
> level."

Read by `GET /api/learning/learners/:learnerId/adaptation-explainability`
and rendered by the parent `AdaptationExplainabilityCard`.

## Hand-off to generation

The prepare route forwards `access_plan` inside `brainContext` to ai-svc;
`prompt_builder.py` renders it as the "Access Plan (required presentation
contract)" block, and `quality_gate.py` enforces the text-checkable parts
(readability vs delivery level with corrective regeneration, reduced-text /
simple-language caps, choice-count on LESSON_SHELL JSON) — with honest
"unenforceable" notes for what a text gate cannot verify.

## Known limits

- The spec's named 8-stage model is realized as the stage list above; stages
  are not yet independently versioned/pluggable.
- The sequencer consumes `masteryAfter ≥ 70` rather than the six-state
  evidence store (see gap matrix R09).
- Interests/motivation themes influence generation prompts but are not yet a
  planner input.
