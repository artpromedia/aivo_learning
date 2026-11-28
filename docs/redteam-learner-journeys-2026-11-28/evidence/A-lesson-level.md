# Audit A: lessons at the functional level, not the enrolled grade

Commit audited: `32cfd1e7` (equal to `origin/release/completeness`; local branch name `claude/cool-dirac-sci3yr`). 105 commits since the prior review base `eae6867eb`, 276 ahead of `main`. The WS1-WS9 work landed mainly in `367984a6`. All paths are repository-relative. Every claim below was read from executable code or deployment values at HEAD. No repository file was modified. Unit tests were not run: the checkout has no `node_modules`, and a full install was not worth it for questions that reading settled.

Persona: enrolled grade 7, math functioning at grade 5, ELA on grade.

## Verdict

| Requirement | Status at HEAD | Core reason |
| --- | --- | --- |
| (1) Read per-subject functional level from the baseline | Partial | Per-subject pipeline works, but the served policy is still v1, which places this persona's math at grade 7. v2 (grade 5) is served only after a parent approves a consent recommendation, in production and staging alike. |
| (2) Grade-7 objectives presented at grade-5 comprehension | Not delivered | The WS2 code (`LessonTarget`, `selectAuthoredServePlan`, offline leveling pipeline, ai-svc `target_objective`) is not called from any route. Live paths still teach a grade-5 skill in grade-5 language. Zero certified variants and no writer. Production generation is off. |
| (3) Raise difficulty toward the enrolled grade | Partial | Step-up is now grade-aware and reads the governed overlay. Every band step still needs an adult. Skill choice climbs automatically, but authored grade-6/7 lessons at grade-5 reading demand can be refused with no variant to fall back on. A re-baseline resets an approved band to v1. |
| Output level verified after generation | Partial | A hard Flesch-Kincaid ceiling now runs on generated lessons (EN/ES). Nothing checks number complexity, representations or scaffold depth against the delivery level. The unified envelope gate (accommodations, readability, WS9) is staging-only. |

## Persona trace, end to end

1. **Baseline finalize.** `services/assessment-svc/src/services/baseline-finalizer.ts:911-955` calls `applyBaselineDeliveryLevel` with `holdPolicyV2ForConsent: true` (`:923`). The bank is `baseline-core` v2 with ladder `b = (grade - 4) * 0.55` (`packages/scoring/src/delivery-level.ts:332-335`, `services/assessment-svc/src/services/subject-measurement.ts:100-101`).
2. **Persona math θ.** Grade-5 ability on that ladder is θ = (5 - 4) * 0.55 = **0.55**. ELA (grade 7) is θ = 1.65.
3. **What each policy gives** (math, enrolled 7):

   | Policy | Code | Computation | Band |
   | --- | --- | --- | --- |
   | v1 (served) | `delivery-level.ts:237-245, 288-289` | θ 0.55 >= 0.4, so offset 0 | **grade 7** |
   | v2 (served only after consent) | `delivery-level.ts:409-410` | round(4 + 0.55 / 0.55) = 5 | **grade 5** |
   | "shadow v2" (older formula, still written to subject measurements) | `delivery-level.ts:360`, `subject-measurement.ts:219` | 0.55 - 3 * 0.55 = -1.1, below -1.0, so offset 3 | grade 4 |

   Under v1 any math θ in [0.4, 0.825) (functional grade 5) lands on grade 7, and θ in [0.275, 0.4) lands on grade 6. ELA is grade 7 under all policies. The persona is worse off than the prior review's grade-4 case: v1 does not lower math at all.
4. **Which band is served.** `curriculum-alignment.ts:268-270`: `servePolicy = holdV2ForConsent ? 1 : policy`. So v1 is served in staging (`AIVO_DELIVERY_POLICY=2`) and in production (unset) alike. `learners.curriculum_alignment.delivery_levels.math = "7"`, status `sufficient` (`curriculum-alignment.ts:321-366, 399-406`). The governed profile revision's `academicPlacements.math.currentInstructionalLevel` is also built from the v1 projection (`services/assessment-svc/src/services/adaptive-profile-writer.ts:330-343`, `subject-measurement.ts:211`).
5. **Consent path.** Finalize enqueues `baseline.placement_consent_requested` (`baseline-finalizer.ts:974-1015`). The assessment-svc outbox delivers it to `POST /api/recommendations/internal/placement-consent` (`services/assessment-svc/src/services/outbox-delivery.ts:168-196`; `RECOMMENDATION_SVC_URL` comes from the `aivo-svc-urls` ConfigMap, `infra/k8s/web/base/svc-urls-configmap.yaml:49`, which production assessment-svc mounts). recommendation-svc builds "Confirm initial math placement at grade 5 (parent consent required)" (`services/recommendation-svc/src/services/progression-candidates.ts:736-830`). Only a parent can approve it (`difficulty-approvers.ts:376-383`). On approval, `apply-persistence.ts:478-702` writes `delivery_levels.math = "5"`, `delivery_policy_version: delivery-policy/2`, and a new governed revision with `academicPlacements.math.currentInstructionalLevel = "5"` (`:944-950`). No code reads `AIVO_DELIVERY_POLICY` on this path, so **the v2 band is reachable in production, but only through parent consent.** I found no reminder, default or timeout. Until a parent acts, math is served at grade 7.
6. **Planner (after consent).** `planAdaptiveLesson` (`services/learning-svc/src/services/adaptive-lesson-planner.ts:704`) overlays governed placements, then calls `resolveGradeTargets`: gradeTarget 7, deliveryLevel 5. `decideNextSkill` walks the window [5..7], lowest band first, preferring skills with an authored lesson in `authored_only` (`skill-sequencer.ts:221-247`; planner `:820-824`). It picks a **grade-5 skill**, labelled a bridge ("below-target skill walk", `adaptive-lesson-planner.ts:891-900`). Reading demand is 5 (`packages/pedagogy/src/adaptive/access-plan.ts:126-129`).
7. **WS2 target is computed and dropped.** `resolveLessonTarget` builds a grade-7 `targetObjective` with bridge skills (`adaptive-lesson-planner.ts:1153-1161`) and returns it as `lessonTarget` (`:1189`). Nothing outside the planner and its tests reads `lessonTarget`.
8. **Instruction contract.** `targetSkill: boundSkill`, which is the grade-5 sequenced skill (`services/learning-svc/src/routes/lesson-shell.ts:3679, 3746-3753`).
9. **Production path (`authored_only`).** The certified-variant gate keys on the **served** skill code with targetGrade 7 and readingDemand 5 (`lesson-shell.ts:4718-4734`). `authored_variant_certifications` has no rows (see A-02), so the gate measures the default grade-5 template. That template almost certainly passes the FK <= 6.5 ceiling and is served. **What the learner sees: an authored grade-5 lesson with softened challenge steps (`packages/lesson-shell/src/compose.ts:86-99`), starting at scaffold rung 2 (`scaffold-fading.ts` `initialScaffoldLevel`).** It is remediation with grade-5 material, not grade-7 material brought down.
10. **Staging path (`llm_test_bridge`, bridge tenants).** ai-svc gets `topic: nextSkill.title` (the grade-5 skill, `lesson-shell.ts:4253`), `gradeTarget: 7`, `deliveryLevel: 5` (`lesson-script-generator.ts:978-998`). `curriculum_context.targetSkill` is the grade-5 skill (`lesson-script-generator.ts:595`). The system prompt still says "Aligned to 7 grade objectives / Delivered at 5 comprehension level" (`services/ai-svc/src/ai_svc/services/prompt_builder.py:1217-1218`). The generated lesson then passes the hard readability gate at grade 5 + 1.5 (`grounding-gates.ts:613`) and, with `AIVO_UNIFIED_ENVELOPE_GATES=true`, the envelope gate. The result is still a grade-5 skill lesson.

## Status of the prior findings

| Prior finding | Status | Evidence at HEAD |
| --- | --- | --- |
| 2.1 Finalize chain works | Still working | `baseline-finalizer.ts:911`, `curriculum-alignment.ts:656` |
| 2.1 v1 miscalibration, v2 shadow only | PARTIAL | v1 is still served (`curriculum-alignment.ts:268-270`). v2 now applies after parent consent, in production too (`apply-persistence.ts:510-527, 603-616`). Persona math is grade 7 until then. |
| 2.1 v1 3-band cap | STILL OPEN while v1 serves | `delivery-level.ts:240-245` |
| 2.1 Backfill to enrolled band for thin subjects | PARTIAL | Still backfills (`curriculum-alignment.ts:452-457`), now labelled `insufficient_items` / `not_measured` |
| 2.1 Silent fallbacks in grade-target.ts | PARTIAL | Typed `fallbackReason`, `levelMeasured: false`, `measurementNotice` (`packages/pedagogy/src/adaptive/grade-target.ts:84-105, 122, 185-212`). Still serves the enrolled grade. The counter is an in-process `Map` that nothing exports (`adaptive-lesson-planner.ts:690-728`). `levelMeasured` has no consumer. The Learning Studio path bypasses the resolver (A-07). |
| 2.1 Write failure non-fatal | FIXED for `write_failed` | `baseline-finalizer.ts:956-964` throws, aborting the transaction. `learner_not_found` and `grade_band_unresolvable` still return quietly (`curriculum-alignment.ts:670-700`), and finalize continues. |
| 2.2 Intent only in prompt text | STILL OPEN | `prompt_builder.py:1217-1218`. The new `target_objective` / `bridge_skills` parameters (`:1177-1178`) are never passed by `routes/generate.py:409-424` or `:1043-1052`. learning-svc sends `prerequisiteBridge`, not `bridge_skills`. So `validate_topic_matches_grade_target` (`:1114`) only fires when a topic literally contains "grade N". |
| 2.2 Authored mode serves lower-grade bridge skills | STILL OPEN | Walk unchanged except for a refactor (`skill-sequencer.ts:221-247`). Contract target is the walked skill (`lesson-shell.ts:3746`). |
| 2.2 Certified variants: no rows, no seed | STILL OPEN | Only writers are `routes/content-variants.ts:147` (no caller anywhere in repo, scripts or infra) and `offline-leveling-pipeline.ts:233` (no caller). |
| 2.2 level-transforms is a modality ladder | Unchanged | No diff to `packages/level-transforms` since `eae6867eb` |
| 2.2 Bridge lesson topic contradicts grade_target | STILL OPEN | `lesson-shell.ts:4253` (`topic: nextSkill.title`) |
| 2.3 Every step needs adult approval | STILL OPEN, by decision D3 | Approvers widened to teacher/caregiver by enrollment (`difficulty-approvers.ts`). `requiresParentApproval: true` on every candidate (`progression-candidates.ts:245`). No auto-step. |
| 2.3 `masteryLevelFromScore` not grade-aware | PARTIAL | Grade context added (`packages/scoring/src/mastery.ts:39-65`) and used by the ramp (`progression-candidates.ts:298-311`) and the emitter (`mastery-signal-emitter.ts:177-194`). `web-mastery-writer.ts:154` still calls it with no context, and legacy callers default to eligible (`mastery.ts:40`). |
| 2.3 Ramp reads raw alignment | FIXED | `lesson-shell.ts:9114-9137` builds the ramp profile through `alignmentWithGovernedPlacements` |
| 2.3 `AIVO_MASTERY_MODEL_ENABLED` unset in production | STILL OPEN | Set only in `values-staging.yaml:89`. `docs/release/adaptive-runtime-policy.json` records production as "unset (off)". |
| 2.6 Profile and IEP reach the prompt | Still working | `generation-learner-context.ts`, `lesson_shell_activities.py` |
| 2.6 Shell readability soft | FIXED for generated content | `grounding-gates.ts:101-104` adds `readability-heuristic` to `HARD_GATE_KEYS`. The header comment at `:25-27` still says SOFT. Generation is off in production. |
| 2.6 Accommodations never verified | PARTIAL | `accommodation-verifier.ts:620` exists and is wired through `envelope-gate-runner.ts:847` and the Studio path. The served-lesson envelope gate runs only with `AIVO_UNIFIED_ENVELOPE_GATES=true`, set only in `values-staging-learning-svc.yaml:35`. |
| 2.6 Studio fail-open on learner-context error | FIXED | `lesson-studio-plan.ts:781-808` refuses on a throw and on an unavailable IEP |
| 2.6 Shell generates when IEP unavailable | FIXED | `lesson_shell_activities.py:1017-1019, 1125-1129` |
| 2.6 No learner name drops all goals | FIXED | `iep-goal-summary.ts:514-520` |
| 2.6 Interest theme / EF not wired | PARTIAL | Studio wires the interest theme (`lesson-studio-plan.ts:813-818`). Not traced further. |
| 2.6 English-only injection screen | PARTIAL, not deeply verified | Structural pass added (`iep-goal-summary.ts:150-240`) |

## Findings

### A-01 (P0) The persona is served grade-7 math until a parent acts

- **Evidence:**
  - `curriculum-alignment.ts:269-270`: `const holdV2ForConsent = opts.holdPolicyV2ForConsent === true && policy === 2 && ladder !== null; const servePolicy = holdV2ForConsent ? 1 : policy;`
  - `baseline-finalizer.ts:923`: `holdPolicyV2ForConsent: true`.
  - `delivery-level.ts:241`: `{ minTheta: DELIVERY_THETA_BOUNDARIES[0], offset: 0 }` with boundary 0.4. θ = 0.55 gives offset 0, so grade 7.
  - The governed placement is also v1 (`adaptive-profile-writer.ts:330-343`).
- **Impact:** A child who works at grade 5 in math gets full grade-7 math lessons, at grade-7 reading demand, from day one. That lasts until a parent opens and approves the placement card. If the parent never does, nothing ever corrects it.
- **Fix:** For the pending-consent window, serve the lower of the v1 and v2 bands, or hold math lessons in a "confirm placement" state shown to the parent at the end of the baseline. Either way, do not serve the miscalibrated v1 band as `sufficient`. Write v2 into the governed `academicPlacements` with a `pending_consent` marker so the overlay cannot reassert v1. Add a reminder and escalation path for unanswered placement consent. Retire the old `projectOperationalBandShadowV2` formula (`subject-measurement.ts:219`): it records grade 4 for this persona while the served v2 says grade 5, which confuses any later analysis.

### A-02 (P0) "Bring grade-7 material down to grade 5" is not implemented on any live path

- **Evidence:**
  - `adaptive-lesson-planner.ts:1153` computes `lessonTarget` (grade-7 objective). Repo-wide grep finds no reader outside the planner and its test.
  - `content-variant-gate.ts:268` `selectAuthoredServePlan` and `offline-leveling-pipeline.ts:98` `runOfflineLevelingPipeline` have no non-test callers.
  - The live variant gate keys on `skillCode: selection.context.skillCode` (`lesson-shell.ts:4723-4726`), which is the walked grade-5 skill, not the grade-7 objective.
  - Instruction contract `targetSkill: boundSkill` (`lesson-shell.ts:3746`). Generation `topic: nextSkill.title` (`lesson-shell.ts:4253`).
  - ai-svc never receives `target_objective` (`routes/generate.py:409-424`).
  - `authored_variant_certifications`: no seed, and no caller of the internal upsert route (`routes/content-variants.ts:24`).
  - `services/learning-svc/tests/ws2-enrolled-grade-leveling.test.ts:104-217` tests these functions in isolation, so the tests prove code that the routes do not run.
- **Impact:** The persona is taught grade-5 skills with grade-5 materials. That is remediation. It is not the grade-7 objective in grade-5 language, numbers and scaffolds, which is what the product promises.
- **Fix:**
  1. Make `lessonTarget.targetObjective` the instruction contract's `targetSkill`, with the walked skill as a bridge.
  2. Key the certified-variant lookup on the target objective.
  3. Pass `target_objective` and `bridge_skills` from learning-svc to ai-svc, and send the topic from the objective.
  4. Schedule `runOfflineLevelingPipeline` as a job (staging bridge first) that writes certification rows.
  5. Replace the unit test with a route-level persona test through `/lesson-shell` prepare that asserts the served contract's target is grade 7 and the measured readability is at most grade 5 + 1.5.

### A-03 (P1) Output level checks cover prose readability only

- **Evidence:**
  - `grounding-gates.ts:613`: `const withinTolerance = measured <= demandGrade + READING_DEMAND_TOLERANCE_FK;` (tolerance 1.5, `content-variant-gate.ts:29`). It is a ceiling only, and only for English and Spanish (`:583-590`, otherwise `not-run`).
  - No gate checks number magnitude, operation count, step count, representations or scaffold depth against the delivery level. A grep for numeric-complexity checks in learning-svc and pedagogy finds nothing.
  - `scaffold-rungs` (`grounding-gates.ts:87`) checks that simple-prompt and hint structure exists, not that it suits the level.
  - In production the authored lesson is measured only when no certified variant exists, and is refused only on a measured breach (`content-variant-gate.ts:229-238`).
  - The unified envelope gate (accommodations, readability, WS9 reviewer) is staging-only (`values-staging-learning-svc.yaml:35`).
- **Impact:** A math lesson can pass at "grade 5" while using grade-7 numbers and multi-step problems, because FK only reads sentence length and syllables. Short math prompts make FK noisy.
- **Fix:** Add a deterministic math-load gate keyed to the delivery band: operand size, decimal and fraction denominators, number of steps, and a required representation per band. Run it on authored and generated output. Turn the unified envelope gate on in production for authored serves as a measure-only shadow first, then enforce it.

### A-04 (P1) The climb toward grade 7 can hit a refusal with no recovery

- **Evidence:**
  - The walk window is [delivery..enrolled] (`skill-sequencer.ts:221-247`), so once grade-5 skills are mastered the planner picks grade-6 and grade-7 skills while the reading demand stays 5.
  - For any lesson with demand below the target, `lesson-shell.ts:4768-4820` returns `content_variant_unavailable` when the default template measures above FK 6.5.
  - The queued `content_variant_requests` row has no consumer: the only reads are the dedup lookup in `content-variant-gate.ts:195-206` and the status route in `routes/content-variants.ts`.
- **Impact:** As the persona improves, math lessons for higher-grade skills may simply stop appearing ("preparing"), with nothing that will ever prepare them. Whether grade-6/7 authored templates actually exceed FK 6.5 was not measured (see "Could not verify").
- **Fix:** Wire the offline leveling job to drain `content_variant_requests`. Until it exists, fall back to the nearest certified or in-band skill and record why, instead of stopping.

### A-05 (P1) A re-baseline overwrites an approved placement with v1

- **Evidence:**
  - `curriculum-alignment.ts:349`: `alignment.delivery_levels = { ...existingLevels, ...deliveryLevels };` with `deliveryLevels` from v1 whenever consent is held (`:321-325`).
  - Finalize again sets `holdPolicyV2ForConsent: true`.
  - `buildRebaselineCandidate` (`progression-candidates.ts:391`) proposes re-baselines on age or stall.
- **Impact:** After a parent approved grade 5 and the child climbed to 6, a fresh baseline snaps math back to grade 7 and asks for consent again.
- **Fix:** When a subject has a parent-approved band (`delivery_levels_source_by_subject[key]` is `parent_approved_placement_v2` or `parent_approved_recommendation`), keep it served and file the new measurement as a recommendation only.

### A-06 (P1) The ramp is grade-aware but adult-gated at every band

- **Within a lesson** (automatic):
  - Fixed stage order with one `difficultyTier: "challenge"` practice step (`lesson_shell_activities.py:223-245, 574-576`).
  - Challenge steps are softened for below-grade bands unless the scaffold rung is 0 (`compose.ts:86-99`).
  - There is no item-level difficulty adaptation inside a session beyond reteach and hints.
- **Across lessons, scaffolds** (automatic, per skill): two qualifying sessions at >= 80% unaided fade one rung, and any solve-together restores one (`scaffold-fading.ts:1-27, 95-130`).
- **Across lessons, skills** (automatic): mastered skills drop out of the walk, so skill grade climbs inside [5..7] (`skill-sequencer.ts:282-288`).
- **Across lessons, delivery band** (adult-gated): a step-up needs >= 3 distinct skills with score >= 0.65, confidence >= 0.6, and skill band >= current delivery band (`progression-candidates.ts:84-86, 267-311`). It then needs one approval by the D3 rule. The first valid approval applies automatically (`apply-persistence.ts:478-702`). The next band is capped at enrolled (`progression-candidates.ts:353-355`). The persona needs two approvals (5 to 6, 6 to 7).
- **Gaps:**
  - `web-mastery-writer.ts:154` still writes `masteryLevelFromScore(after)` with no grade context, so the web mastery store labels a mastered grade-5 skill `on_grade_level` for a grade-7 learner.
  - Even with context, "on grade level" means "at the delivery band" (`mastery.ts:39-45`), not the enrolled grade.
  - `AIVO_MASTERY_MODEL_ENABLED` is off in production, so the BKT model gets no item evidence there.
- **Impact:** The child's material gets harder on its own within a band, but moving the language and presentation up a grade waits on an adult each time. Parents may see "on grade level" while the child is two grades below.
- **Fix:** Rename the level or pass the enrolled grade so `on_grade_level` means the enrolled grade. Thread grade context through `web-mastery-writer.ts`. Decide, as product, whether a step-up recommendation that no one answers in N days escalates.

### A-07 (P1) The Learning Studio path skips the grade-target resolver and the governed overlay

- **Evidence:**
  - `lesson-studio-plan.ts:724-733`: `const alignment = (brainRow.curriculumAlignment ?? learnerRow.curriculumAlignment ?? {})`, then `deliveryLevels[subjectKey] ?? alignment.delivery_level ?? targetGrade`.
  - It falls back silently to the target grade and ignores `delivery_levels_status` backfill labels and governed `academicPlacements`.
- **Impact:** Where Studio generates (staging bridge tenants), a learner with a missing or backfilled placement gets enrolled-grade delivery with no notice. A governed placement newer than the brain copy is ignored.
- **Fix:** Use `resolveGradeTargets` on `alignmentWithGovernedPlacements(...)` here, and refuse or label when `levelMeasured` is false.

### A-08 (P2) Adult-facing copy overstates what was served

- **Evidence:** `adaptive-lesson-planner.ts:990`: `` `Target: Grade ${targets.gradeTarget} standards. ... AIVO kept the Grade ${targets.gradeTarget} learning goal and adjusted language...` ``. This is emitted whenever reading demand differs from the target, including when the served skill is a grade-5 bridge (`:891-900`).
- **Impact:** Parents and teachers are told the grade-7 goal was kept when the lesson taught a grade-5 skill.
- **Fix:** Emit this line only when the contract's target skill is at the enrolled grade. Otherwise say "building block toward grade 7".

### A-09 (P2) Placement writes that silently do nothing

- **Evidence:** `curriculum-alignment.ts:670-700` returns `learner_not_found` or `grade_band_unresolvable` without throwing. Finalize only aborts on `write_failed` (`baseline-finalizer.ts:956`), so a baseline can commit with no placement. Only a `warn` log records it, with no metric.
- **Impact:** A learner with a free-text grade the parser cannot read finishes the baseline but lessons fall back to the enrolled grade, or are refused.
- **Fix:** Treat both as finalize failures with a typed outcome and a counter. `learner_not_found` inside a transaction that just read the learner is a bug signal.

### A-10 (P2) Database: tenant isolation on placement tables rests on app predicates

- **Evidence:**
  - `learners` has RLS enabled but not forced (`packages/db/drizzle/0106_rls_backstop.sql`).
  - `learner_adaptive_profiles`, `profile_recommendations_v2` and `content_variant_requests` have no RLS in any migration.
  - Only 7 tables use `FORCE ROW LEVEL SECURITY` (for example `0458`, `0469`).
  - `authored_variant_certifications` is global content without a tenant column, which is fine, but it has zero rows.
  - recommendation-svc scopes the learner to the outbox tenant before writing (`internal-placement-consent.ts:110-116`), which is good, but that is an app check.
- **Impact:** A missing `tenant_id` predicate in any reader of the governed profile or recommendations would leak placement data across tenants. Nothing in the database would stop it.
- **Fix:** Add RLS policies and `FORCE` on `learner_adaptive_profiles`, `profile_recommendations_v2`, `content_variant_requests` and `learners`, with `withTenantContext` on the readers, as `0458` did for the reserve.

### A-11 (P1) The release gate does not test this requirement

- **Evidence:**
  - `.github/workflows/adaptive-persona-release-gate.yml:14-31`: push and PR runs only build the contract suites and check that the spec typechecks and collects. The live staging run is `workflow_dispatch` only.
  - `e2e/tests/adaptive-persona.spec.ts` has no assertion that the math lesson's objective is grade 7 or that its readability is at the functional level. S7 asserts `prepared.deliveryLevel` equals the prior level under a smaller-step variation (`:128`).
  - The workflow header still describes the persona as math = 4, not the grade-5 case audited here.
- **Impact:** CI is green while requirement (2) is unmet.
- **Fix:** Add a persona assertion on the served contract: target grade 7, delivery 5, target skill at grade 7, measured FK at most 6.5. Make the staging run a required check for release branches.

### A-12 (P2) Stale comments contradict the code

- `grounding-gates.ts:25-27` says the readability gate is SOFT; `:101-104` makes it hard.
- `values-staging-learning-svc.yaml:72` says staging is `authored_only`; `:30` sets `llm_test_bridge`.

## Infrastructure: flags on this path

| Flag | Production | Staging | Effect for the persona |
| --- | --- | --- | --- |
| `AIVO_LESSON_SCRIPT_MODE` | `authored_only` (`values-production-learning-svc.yaml:42`, `infra/k8s/base/enterprise/feature-flags-configmap.yaml:113`) | `llm_test_bridge` (`values-staging.yaml:82`, `values-staging-learning-svc.yaml:30`) | Production never generates. Staging generates only for Vault-listed bridge tenants. |
| `AIVO_FEATURE_GENERATED_LESSONS` | `"false"` (`feature-flags-configmap.yaml:102`, `infra/k8s/web/base/feature-flags-configmap.yaml:157`) | `"true"` (`values-staging-learning-svc.yaml:29`) | Kill switch engaged in production |
| `AIVO_DELIVERY_POLICY` | unset, so v1 (`delivery-level.ts:379`) | `"2"` (`values-staging.yaml:88`, `values-staging-assessment-svc.yaml:27`) | In both environments v1 is served until consent (A-01). In staging the flag only widens the baseline grade window (`baseline-grade-window.ts:34-39`) and marks `pending_consent`. |
| `AIVO_MASTERY_MODEL_ENABLED` | unset (off) | `"true"` (`values-staging.yaml:89`) | No BKT evidence in production. The EWMA ramp still works. |
| `AIVO_UNIFIED_ENVELOPE_GATES` | unset (off) | `"true"` (`values-staging-learning-svc.yaml:35`) | No accommodation verifier, envelope readability or WS9 review on served production lessons |
| `AIVO_TEST_BRIDGE_ENABLED` | not set | `"true"` (staging ai-svc, learning-svc, assessment-svc) | Staging only |
| `AIVO_REDTEAM_ALLOW_BRIDGE_SAME_FAMILY` | not set | `"true"` (`values-staging-learning-svc.yaml:36`) | Staging reviewer is the same model family as the generator |
| `RECOMMENDATION_SVC_URL` | from `aivo-svc-urls` (`svc-urls-configmap.yaml:49`) | explicit (`values-staging-assessment-svc.yaml:29`) | The placement-consent outbox can deliver in both |

Code-complete but flag-off in production, so not delivered there: LLM generation, the envelope gate with the accommodation verifier and WS9 review, and the mastery model. The WS2 leveling code is not delivered in any environment, because no route calls it.

## Could not verify

- Whether the production frozen bank is `baseline-core@v2.x`. If it is not, `authoredGradeLadderFor` returns null (`subject-measurement.ts:100-101`). Then no v2 band and no consent recommendation exist, and v1 is final. Repo references point to `baseline-core@v2.0.0`.
- Actual Flesch-Kincaid grades of the authored grade-6/7 math templates, which decide how often A-04's refusal fires.
- Whether the governed profile revision written at finalize is auto-approved or waits for brain approval. Either way v1 is served until consent.
- Runtime behaviour in staging (no live access). No unit tests were run.
