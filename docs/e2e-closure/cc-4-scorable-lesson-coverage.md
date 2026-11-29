# CC-4 step 6: scorable lesson coverage per tutor and grade

Package CC-4 part A, finding E2E-07 (and SUB-01 of the 2026-11-28 learner-journey review). Base `68fca8b2`. Date 2026-11-29.

This report says, for each of the 14 tutors and each grade K to 12, whether a learner can reach a lesson that is scored, and which cells only the hosted window covers. The hosted window is the Anthropic test bridge in production (`AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge"` in `infra/helm/aivo-service/values-production-learning-svc.yaml`), which ends with `AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL: "2026-12-05"` in `values-production-ai-svc.yaml`.

## Summary

| Band group | Cells | Authored scorable lesson | Only the hosted window | After 2026-12-05: practice only (unscored) | After 2026-12-05: nothing |
| --- | --- | --- | --- | --- | --- |
| K-2 | 42 | 42 | 0 | 0 | 0 |
| 3-5 | 42 | 33 | 9 | 6 | 3 |
| 6-8 | 42 | 11 | 31 | 12 | 19 |
| 9-12 | 56 | 7 | 49 | 4 | 45 |
| All | 182 | 93 | 89 | 22 | 67 |

- 89 of 182 cells have no authored scorable lesson. In production they are served only while the test bridge generates lessons for listed tenants. A tenant not listed in `AIVO_TEST_BRIDGE_TENANTS` already gets `authored_only` today (`effectiveLessonScriptModeForTenant`), so for it these 89 cells are already practice only or empty. The list lives in Vault (`aivo-prod/ai`; `*` means every tenant) and I could not read it.
- After the window, with no owned model serving (`activeTrafficBindings` 0), 67 cells have nothing and 22 have only an unscored studio practice lesson.
- Of the 93 authored cells, only 35 bind an authored lesson to the learner's next objective at that grade. 20 serve a prerequisite (bridge) lesson, usually below the grade, and 38 serve an in-band authored lesson for a different skill.
- SUB-01 still holds, with one correction. Authored scorable lessons do not stop at grade 5 for every tutor: Nova reaches grade 12, Harmony grade 11, Lingua grade 8, and Spark, Chrono and Compass reach grade 6 through bridge or grade-6 lessons. The rest stop at grade 5 or earlier. Echo (Speech), Cadence (Music) and Muse (Art) stop at grade 2.
- Writing and life skills have no authored lesson at any grade. Sage's four templates are reading only (`ccss-ela.*.RL`, `RI`, `RF`); Compass's four are executive function only. The matrix is per tutor, so Sage and Compass cells marked authored do not cover those two subjects.

## Matrix

Legend: `A` authored scored lesson for the walk's target at that grade; `b` authored scored lesson for a bridge (prerequisite) skill; `a` authored scored lesson in the grade's band group for another skill; `H` only a generated lesson can be scored, so only the hosted window covers it; `p` unscored studio practice only; `-` nothing. Production today serves `H` cells to test-bridge tenants only.

| Tutor (subject) | K | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| nova (Math) | A | a | a | A | b | a | A | b | b | a | A | a | b |
| sage (Reading & Writing) | A | a | a | A | b | a | H | H | H | H | H | H | H |
| spark (Science) | A | a | A | A | a | a | b | H | H | H | H | H | H |
| chrono (Social Studies) | A | a | a | A | b | A | b | H | H | H | H | H | H |
| pixel (Coding) | A | a | a | A | a | a | H | H | H | H | H | H | H |
| echo (Speech) | A | a | a | H | H | H | H | H | H | H | H | H | H |
| harmony (Feelings & SEL) | A | A | a | A | b | b | b | b | H | b | H | b | H |
| atlas (Geography) | A | a | a | A | b | a | H | H | H | b | H | H | H |
| cadence (Music) | A | a | A | H | H | H | H | H | H | H | H | H | H |
| vigor (Physical Education) | A | a | a | A | a | a | H | H | H | H | H | H | H |
| lingua (World Languages) | A | A | A | b | a | a | A | a | a | H | H | H | H |
| forge (Engineering) | A | A | b | A | a | a | H | H | H | H | H | H | H |
| compass (Executive Function & Life Skills) | A | b | a | a | A | A | b | H | H | H | H | H | H |
| muse (Art) | A | a | a | H | H | H | H | H | H | H | H | H | H |

After the window, these `H` cells become `p` (an unscored studio practice lesson exists): Pixel 6 to 12, Echo 6 to 8, Atlas 6 to 8, Cadence 3 to 8, Muse 3 to 5. Every other `H` cell becomes `-`. The per-cell result, template id, lesson title and readiness reason are in [`cc-4-scorable-lesson-coverage.csv`](cc-4-scorable-lesson-coverage.csv).

## Method

### Definition of scorable

A cell is scorable when the lesson `/api/learning/lesson-shell/prepare` would serve a fresh, on-grade learner contains at least one step whose kind the scoring ladder grades (`isScoredKind` in `packages/lesson-shell/src/types.ts`: `mcq`, `guided`, `order`, `speak`, `exit`, `manipulate`, `game`) with no `unscoredReason`, and the template writes graph-skill evidence (its `evidenceRole` is not `practice_only` and it is not a studio practice lesson). A generated lesson counts as scorable because `lesson-script-generator.ts` holds every generated script to `lessonSchema`, which refuses a lesson with no scored step.

The fresh learner: enrolled grade equal to delivery level (`curriculum_alignment` `{ grade_band: G, delivery_level: G }`), no mastery, baseline complete, consent ready, entitled.

### How each cell was computed

[`services/learning-svc/scripts/scorable-lesson-coverage.ts`](../../services/learning-svc/scripts/scorable-lesson-coverage.ts) calls the real modules, not a copy of their rules:

1. `decideLessonReadiness` (`services/learning-svc/src/services/lesson-readiness.ts`), the single decision the `/tutors` hub and `/prepare` share. It runs the skill walk (`decideNextSkill`), the grade guard (`allowedGradeRange`), the authored binding and bridge check, and the studio-practice rule. It is called twice per cell: with `scriptMode: "authored_only"` (no generation) and with `"llm_test_bridge"` (generation on, as for a bridge tenant).
2. `getTemplatesForTutor` and `isScoredKind` (`@aivo/lesson-shell`) for which authored templates are scorable and in the grade range.
3. The production values files and `infra/k8s/base/enterprise/feature-flags-configmap.yaml` for the lesson mode, the window date, `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS` (true) and `AIVO_FEATURE_SCORED_LESSONS` (false).

Classification: readiness `ready` with an authored bound template is `A`; `ready` with authored inventory and no bound template is `b` (the bridge template binds; objective-first selection is not grade-gated, so `/prepare` serves it); `practice_only` with a scorable in-band authored template is `a`; otherwise, an inventory of `generated_eligible` under the bridge is `H`; then `practice_only` is `p`; else `-`.

### Test

[`services/learning-svc/tests/cc4-scorable-lesson-coverage.test.ts`](../../services/learning-svc/tests/cc4-scorable-lesson-coverage.test.ts) checks that the matrix reads the production configuration it describes, that every authored cell names a scorable template, that every `H` cell is one where `selectLesson` (the band pick `/prepare` runs) returns nothing for the grade, SUB-01 for Sage grades 6 to 12, and that the committed CSV matches the computation.

```bash
cd services/learning-svc
pnpm exec tsx --test tests/cc4-scorable-lesson-coverage.test.ts   # 6 pass, run locally 2026-11-29
pnpm exec tsx scripts/scorable-lesson-coverage.ts                  # print the matrix
pnpm exec tsx scripts/scorable-lesson-coverage.ts --check          # exit 1 when the CSV is stale
```

### What the matrix does not show

- Learners placed below grade. A lower delivery level widens the grade guard downward, so such a learner reaches more authored lessons, labelled practice where they do not teach the objective. The matrix is for on-grade learners.
- `scored-lesson/v1` lessons. They are off in production (`AIVO_FEATURE_SCORED_LESSONS: "false"`) and on in staging; each also needs a reviewer approval of its current form digest in the database, which a pure computation cannot see. Staging can therefore show more scored cells than this matrix.
- Teaching programs (`AIVO_FEATURE_TEACHING_PROGRAMS: "false"` in production) are not counted.
- Reviewed objective teaching packs that `/prepare` can serve when a pack's review status is `reviewed` in the database. None can be seen without a database; I did not check staging.
- Certified generated scripts promoted for a cell (`certifiedAvailable`) are treated as absent. Production has none mounted (it is pending certification).
- Whether a generated lesson actually passes its gates for a given cell. `H` means generation would be attempted, not that it succeeds. A refused generation is a typed `generation_refused` state.
- The Learning Studio path. Today Studio assignments are not created under `authored_only` (STU-01, proven by `ls3-studio-today-source.integration.test.ts`).

## What would close it

- LJ-D7 (recorded as a recommendation in the review, section 5.1): at least three scored lessons per subject for grades 6 to 8 and 9 to 12, and writing and life-skills lessons for K to 5. `packages/content-pack/src/coverage-floor/lj-d7-floor-candidates.ts` holds candidates, all `pending_human_review` with no approver, and none is registered in a tutor's rotation. This needs educator review; proposed owner: the content lane (Antigravity) with a named educator reviewer.
- Owned generation (DV-3) or an extension of the hosted window (decision D1) for the 89 `H` cells.
- Until then, the honest state for a `-` cell is `empty_curriculum` with `no_lesson_for_grade`, which `/prepare` already returns. LJ-D7 also asks that the learner be offered a ready subject; that offer is not built (WS6 Codex item 4).
