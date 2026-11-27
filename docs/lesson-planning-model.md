---
status: current
owner: learning-platform
last_verified: 2026-11-27
---

# Lesson Planning Model

How the runtime decides WHAT to teach a learner when they tap a tutor — canonical reference. Deep-dives: [adaptive-learning/adaptive-lesson-planner](./adaptive-learning/adaptive-lesson-planner.md) (policy layer) and [lesson-selection-composition](./lesson-selection-composition.md) (selector/composer mechanics).

> Implementation: `services/learning-svc/src/services/adaptive-lesson-planner.ts` · `skill-sequencer.ts` · `grade-target.ts` · `scaffold-fading.ts` · `packages/lesson-shell/src/{select,compose}.ts` · `lesson-script-generator.ts`

## Inputs (all deterministic, all server-resolved)

Tutor selected · curriculum assignment + grade-level standard (`resolveGradeTargets` → grade target vs delivery level per subject) · skill mastery + confidence (brain state, baseline thetas, BKT evidence) · recent sessions/mistakes (no-immediate-repeat, mastered/recent exclusion) · IEP/support flags → `AccessPlan` (13-field presentation contract via `resolveAccessLevel`) · scaffold rung per skill (fade engine) · entitlement/usage · homework context when in homework mode.

## The decision (≡ the prompt-spec's `LessonPlanDecision`)

`planAdaptiveLesson` assembles: target standard (`curriculumNodeId`), **skill code** (prerequisite-DAG walk via `pickNextSkill`; bridge skills flagged so they never credit the standard), target grade level + difficulty band, scaffold rung, access plan, and **explainability**: learner-safe, parent-facing, and teacher-facing rationales persisted to `adaptive_lesson_plans` + `adaptive_explainability_events`. The learner sees `brainWhy`/"Why this?" chips only.

A CI gate (`pnpm adaptive:no-bypass`) forbids any lesson-mode prepare that skips the planner — "Introduction to Mathematics" without structure cannot come back.

## Selection → (generation) → composition

1. **Selector v1** (`select.ts`, `lesson-selector/1`): authored template by tutor + band match + no-immediate-repeat; returns internal + learner-safe rationale.
2. **Leveled generation** (primary gate `AIVO_LESSON_SCRIPT_MODE`, plus `AIVO_FEATURE_GENERATED_LESSONS`): **in production, `AIVO_LESSON_SCRIPT_MODE` is pinned to `"authored_only"` and `AIVO_FEATURE_GENERATED_LESSONS` is `"false"`** (`infra/helm/aivo-service/values-production-learning-svc.yaml` and `infra/k8s/base/enterprise/feature-flags-configmap.yaml`), so live learners receive authored or deterministically compiled content. Only when `AIVO_LESSON_SCRIPT_MODE` allows LLM generation and `AIVO_FEATURE_GENERATED_LESSONS=true` in a certified environment may a generated script substitute (cache → generate → triple gate: quality gates, strict `lessonSchema`, cache status → persist; **any failure serves the authored template**, `fallback_lesson_used`). `skillCode` is always forced to the planned skill.
3. **Composer v1** (`compose.ts`, `lesson-composer/1`): difficulty-band shaping, scaffold-rung morphing (supports withdraw as independence is earned), `anotherWay` guarantee on slow pacing, `brainWhy` floor — then `lessonSchema.parse` re-validation (fails loudly → `tutor_unavailable`).

## Closure

On completion the plan is closed with honest evidence: `mastered_independent` / `mastered_with_support` / `access_barrier` / `prerequisite_gap` / `emerging` — access-signal failures are barriers, not low ability; supported success is not independent mastery. Scaffold rungs fade/restore from this evidence with parent-facing explanations.

## Tests

`golden-path-adaptive.test.ts` (the promise as an executable test), `scaffold-fading.test.ts`, `adaptive-routes.test.ts`, `lesson-script-generator.test.ts`, engine selection/composition suites, e2e `tutor-learning-brain-adaptation`.
