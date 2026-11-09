# Curriculum Target Resolution

**The target is WHAT the learner is entitled to learn. Access evidence can
never move it.** A Grade-4-enrolled learner who reads at Grade 2 is taught
Grade-4 objectives — written at a Grade-2 access level, never swapped for
Grade-2 objectives.

Resolver: `resolveCurriculumTarget` — `packages/pedagogy/src/adaptive/curriculum-target.ts`.
Grade anchor: `resolveGradeTargets` — `services/learning-svc/src/services/grade-target.ts`.
Consumed by: `planAdaptiveLesson` (`services/learning-svc/src/services/adaptive-lesson-planner.ts`), persisted per lesson to `adaptive_lesson_plans.target_standard`.

## Resolution order

1. **Grade anchor** (`resolveGradeTargets`): per-subject
   `curriculum_alignment.grade_band` → learner row `grade_level` → typed
   `422 grade_unresolvable`. There is NO constant fallback — an unresolvable
   grade is an error, never a silent default.
2. **Target grade** (`resolveCurriculumTarget`):
   `authorizedModifiedTarget?.grade ?? input.targetGrade ?? input.enrolledGrade`.
3. **Standards anchoring**: framework, standard code, unit and objective come
   from the selected skill's `frameworkRefs[0]` (skill graphs,
   `@aivo/skill-graphs`); prerequisite skills from the graph edges.
4. **Source hierarchy** (highest wins): `teacher_plan` >
   `homeschool_curriculum` > `aivo_default`. (The fuller 6-level hierarchy in
   `services/brain-svc/.../curriculum_resolver.py` is consumed as provenance
   only — see gap matrix R04.)

## Classroom publication dates

Teacher publication to a classroom defaults to the governing calendar's local
date, using the shared term-calendar precedence and `America/Chicago` fallback.
A term-less classroom calendar does not replace a school's or district's term
timezone. The publisher passes this same server-resolved date to the atomic
publication operation when deciding whether an assignment is active or scheduled.

Explicit `effectiveFrom` dates remain unchanged. For example, after UTC midnight
but before midnight in Chicago, publishing without a date is effective today in
Chicago; explicitly choosing the next school day remains scheduled. This keeps
publication and the brain's school-local curriculum resolver consistent without
backdating fixtures or changing objective-binding assertions. Non-classroom
publication and legacy atomic-publication callers retain their existing UTC
defaults.

## Target vs bridge: the second guarantee (R02, Oct 2026)

A never-lowered grade LABEL is not proof the carried objective teaches that
grade. The resolver now also returns:

- `objectiveGradeBand` — the grade band of the objective it actually carries
  (the canonical objective's class grade, or the walked skill's own band);
- `targetStatus` — `validated` (canonical complete objective, on-grade graph
  skill, or an authorized modified target), `bridge_only` (lower-grade skill
  walked with no canonical objective pinned: taught as a prerequisite bridge,
  never credited as the target), or `unresolved` (no objective at the target
  grade can be established; `remediation` names the action);
- `creditsTargetGrade` — true only for `validated`.

The planner lists a `bridge_only` skill in `prerequisiteBridge`, the plan's
`masteryEvidencePlan` carries no standard for it, the adult explanation says
it is a bridge that does not count toward the target, and completion records
`standard_code = NULL` for it. The LessonInstructionContract
([lesson-instruction-contract.md](./lesson-instruction-contract.md)) carries
the same status to selection, generation and the cache key.

## The never-lower guarantee (four independent layers)

1. **By construction** — `resolveCurriculumTarget` has no parameter through
   which access evidence, θ, functioning level, diagnosis, or scaffold state
   can reach the target. The ONLY way to lower it is an
   `authorizedModifiedTarget` carrying `authorizedBy` (an accountable human
   decision, persisted as such).
2. **By clamp** — delivery level is clamped to ≤ enrolled band
   (`packages/scoring/src/delivery-level.ts` `deliveryLevelFromTheta`), so
   the access axis mathematically cannot exceed or redefine the target axis.
3. **By window ceiling** — the skill sequencer walks
   `[deliveryLevel .. gradeTarget]` (`skill-sequencer.ts`); the target end of
   the window is the grade target, always.
4. **By gate** — `scripts/check-adaptive-no-bypass.mjs` fails CI if the
   construction is weakened or the negative tests are removed.

## Negative tests (pinned behavior)

`packages/pedagogy/src/__tests__/adaptive-resolvers.test.ts`:

- no combination of low placement, accommodations, AAC, functioning level or
  frustration signals lowers the target;
- AAC use is never read as comprehension;
- motor-access response modes never lower the language band;
- a diagnosis label is not an input to any resolver.

## Known limits

- Only 3 of the spec's 6 curriculum sources are honored by the wired TS
  resolver (teacher plan, homeschool, AIVO default).
- Modified targets require `authorizedBy` but there is no adult-facing UI to
  create one yet; they arrive via data.
