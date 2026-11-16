MAP: how a lesson that mounts a given studio kind is served (checkout /home/user/aivo-s16 @ 1245a23d7; nothing in the repo modified)

Method: read the code and tests; no Postgres here, so the real route was not run. I ran a read-only simulation with the built `@aivo/lesson-shell` (`selectLesson` + `selectStudioPracticeForEmptyGrade` + `composeLesson`) over every skill in each tutor's serving graphs, with a validated target at the skill's own grade. Results and scripts are in /tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/a6aa892f-9f0c-57f8-af30-9ca407e49406/scratchpad/s16/map2.json and /tmp/claude-0/-home-user-AIVO-LEARNING-ENTERPRISE-READY/a6aa892f-9f0c-57f8-af30-9ca407e49406/scratchpad/s16/map3.mts. The simulation does not run the planner, the DB or the post-compose gates.

## 0. Headline facts
- The two pinned Nova studios are two of the 128 manifest rows (`packages/lesson-shell/src/templates/studio-practice-manifest.ts:160-169`), so the total is 168 lessons, not 170.
- The client can name the skill: prepare accepts `objectiveGraphSkillId` (`services/learning-svc/src/routes/lesson-shell.ts:1569`, `:2051-2063`). The web already forwards it from `/learner/stage/<tutor>?graphSkillId=<id>` (`apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx:83` → `apps/web/src/lib/lesson-shell/useLessonSession.ts:1910` → `apps/web/src/lib/api/lesson-shell.ts:337-344`).
- 167 of 168 kinds are reachable deterministically as (tutor, skill, learner grade = skill grade). The exception is nova `number_line`, which needs a prior completed lesson (section 3).
- The kind is on the wire even though the DOM hides it: `lesson.steps[].teaching` is a teaching-segment/v1 with `domain` and `model.kind` (`packages/lesson-shell/src/teaching-segment.ts:1915-1919`). It is also stored as `lesson_sessions.quality_gate_result.teachingAttachment.kind` and `session_data.lessonShell.templateId` (`services/learning-svc/tests/studio-practice-prepare.integration.test.ts:189-218`).

## 1. Which engine answers the web
- `dual()` tries `/api/bff/learning/api/learning/lesson-shell/prepare`, then falls back to `/api/lesson-shell/prepare` on `SERVICE_UNCONFIGURED`, `SERVICE_UNREACHABLE`, `SVC_502` or `SVC_503` without a typed refusal (`apps/web/src/lib/api/lesson-shell.ts:42`, `:168-200`).
- The only switch is `LEARNING_SVC_URL` (`apps/web/src/lib/services/registry.ts:19`); unset gives the BFF's 503 `SERVICE_UNCONFIGURED` (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts:91`).
- The mirror cannot serve an objective:
  - its zod body has no `objectiveGraphSkillId`, so the field is silently stripped (`apps/web/src/app/api/lesson-shell/prepare/route.ts:27-53`);
  - it calls `selectLesson` with no `objective` and no `studioPractice`, and composes with no objective (`apps/web/src/server/services/lesson-shell/store.ts:737-769`).
- Hazard: an untyped 502/503 from learning-svc mid-run makes the mirror answer with an ordinary lesson. The journey must assert the BFF response or the wire kind.
- `e2e/fullstack/launcher.ts` boots identity, admin, billing, comms and governance only (`:266-297`), and gives web no `LEARNING_SVC_URL` or `TUTOR_SVC_URL` (`:316-328`). On that stack as it stands, lessons come from the mirror.

## 2. Inputs per authored_prepare class

**practice-route-tested (128, including both pinned).** Proven by `services/learning-svc/tests/studio-practice-prepare.integration.test.ts:180-242`.
- Request: `{learnerId, tutorSlug: row.tutor, mode: "lesson", objectiveGraphSkillId: manifest.skillId}` (`:184`).
- Learner: `gradeLevel` = manifest `gradeBand`, with PRE_K → K (`:70`); brain alignment `{grade_band: G, delivery_level: G}` (`:59`).
- Env: `AIVO_LESSON_SCRIPT_MODE=authored_only` (`:99`; also the default when unset, `services/learning-svc/src/services/lesson-script-mode.ts`); `AIVO_FEATURE_GENERATED_LESSONS` unset; `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS` on (`:101`; default true, `packages/feature-flags/src/enterprise-flags.ts:440`; per-tenant override, route `:3148-3149`); every outbound fetch fails (`:102-105`).
- Path: 116 rows through the practice branch of `selectLesson` (`packages/lesson-shell/src/select.ts:235-260`). 12 rows through `selectStudioPracticeForEmptyGrade` (`select.ts:398-457`, route `:3416-3446`): atlas@6, cadence@3/4/5/8, echo@7, muse@3, pixel@6, pixel@9 (test `:253`). My simulation reproduces 116/12 with zero mismatches.
- Result: `ready`, `contentSource` authored, template `<tutor>.studio-practice.<kind>.v1`, studio on step `sp-model` (stage learn). Pinned rows attach as `authored_step_model` (`:205-211`).
- Deterministic, with no randomness, provided that:
  - the skill's band equals the learner's target grade, so the target is `validated` (`packages/pedagogy/src/adaptive/curriculum-target.ts:303-330`). An above-grade skill is `unresolved` and not served; a below-grade skill is `bridge_only`, and any authored template teaching a bridge wins first;
  - the template is not among the learner's last 3 completed sessions for that tutor (`select.ts:236`; route `:2563-2580`). In the 12 empty-grade cells it is served again;
  - `AIVO_FEATURE_TASK_SUPPORT_BINDING` is off (default false, `enterprise-flags.ts:438`); otherwise practice can yield to an authored lesson (route `:3254-3273`).

**prepare-route-tested (22).** Proven only as a plain prepare (no objective) with the practice flag off (`services/learning-svc/tests/studio-authored-only-prepare.integration.test.ts:86`).
- A fresh K learner × 14 tutors (`:169-180`) and a fresh grade-3 learner (`:182-206`; 11 served; cadence, echo and muse answer `empty_curriculum`/`no_lesson_for_grade`).
- The test collects kinds without asserting which tutor got which (`:145`). My inferred split, from which template composes each kind:
  - K: atlas_place_sort, pulse_grid, chrono-civic-process, compass_routine_sequence, conversation_map, forge_design_cycle, feeling_explorer, lingua_register_roleplay, paint_layers, count_bond, command_grid, text_evidence, fair_test, movement_pathway.
  - Grade 3 adds: atlas_data_layers, chrono-source-inquiry, lingua_lexical_map, fraction_area, debug_test, word_meaning, life_process, effort_planner.
- A plain prepare is deterministic only for a fresh learner: the skill comes from the planner walk (`services/learning-svc/src/services/adaptive-lesson-planner.ts:477-499`), which reads mastery, recent skills and recent templates.

**compose-tested (18).** No route evidence exists.

**Deterministic alternative for the 40 authored kinds.** Send `objectiveGraphSkillId` = a skill an authored template binds, to a learner at that skill's grade. The target match wins before bridges and band picks and is never grade-gated (`select.ts:188-221`); the pick is the first registered, non-teaching, non-recent template; the studio is composed for the bound skill (route `:3830-3843`). The simulation finds such a route for 39 of 40.

## 3. kind → (tutor, skill, grade)
- 128 practice rows: read `STUDIO_PRACTICE_MANIFEST` directly (`studio-practice-manifest.ts:61-202`); each row is `{tutor, kind, skillId, gradeBand}`, grade = gradeBand with PRE_K → K. Pinned: finance_ledger = `ccss-math.7.RP.A.3`@7, logic_graph = `ccss-math.HSF.BF.A.2`@9.
- 40 authored rows, from the simulation (R = route-tested class, C = compose-tested):

| Tutor | Kind | Class | Skill | Grade |
|---|---|---|---|---|
| atlas | atlas_place_sort | R | `prek.geography.place` | K |
| atlas | atlas_grid_map | C | `ncge.k2.S1.1` | K |
| atlas | atlas_data_layers | R | `ncge.std1.elem` | 3 |
| cadence | pulse_grid | R | `ncas.music.k2.perform.steady_beat` | K |
| cadence | rhythm_grid | C | `ncas.music.k2.perform.echo` | K |
| cadence | motif_workshop | C | `ncas.music.depth.2.improvise-patterns` | 2 |
| chrono | chrono-civic-process | R | `prek.social-studies.community-role` | K |
| chrono | chrono-timeline | C | `c3.k2.D2.His.1` | K |
| chrono | chrono-source-inquiry | R | `c3.3.D2.His.1` | 3 |
| compass | compass_routine_sequence | R | `executive-function.K.sequence` | K |
| compass | compass_check_revise | C | `executive-function.5.monitor` | 5 |
| echo | conversation_map | R | `prek.speech.take-turn` | K |
| echo | sound_contrast | C | `asha.early.artic.initial` | K |
| forge | forge_design_cycle | R | `ngss.engineering.K.ETS1` | K |
| harmony | feeling_explorer | R | `casel.k2.self_awareness.feelings` | K |
| harmony | support_menu | C | `casel.k2.self_management.calm` | K |
| lingua | lingua_register_roleplay | R | `actfl.world-languages.K.communication` | K |
| lingua | lingua_lexical_map | R | `actfl.world-languages.2.communication` | 2 |
| muse | paint_layers | R | `prek.creative-arts.explore-material` | K |
| muse | composition_canvas | C | `ncas.arts.k2.create.draft` | K |
| nova | count_bond | R | `ccss-math.K.CC.A.1` | K |
| nova | fraction_area | R | `ccss-math.3.NF.A.1` | 3 |
| nova | number_line | C | `ccss-math.3.NF.A.1` (see below) | 3 |
| nova | angle | C | `ccss-math.4.MD.C.5` | 4 |
| nova | coordinate | C | `ccss-math.5.G.A.1` | 5 |
| nova | balance | C | `ccss-math.6.EE.B.5` | 6 |
| nova | linear_function | C | `ccss-math.HSF.BF.A.1` | 10 |
| pixel | command_grid | R | `csta.1A.AP.8` | K |
| pixel | block_events | C | `csta.1A.AP.10` | K |
| pixel | debug_test | R | `csta.depth.3.AP.15` | 3 |
| sage | text_evidence | R | `prek.ela.listen-respond` | K |
| sage | sound_boxes | C | `ccss-ela.K.RF.2` | K |
| sage | word_meaning | R | `ccss-ela.3.RI.7` | 3 |
| spark | fair_test | R | `prek.science.observe` | K |
| spark | force_motion | C | `ngss.K-PS2-1` | K |
| spark | particle_matter | C | `ngss.2-PS1-1` | 2 |
| spark | life_process | R | `ngss.3-LS1-1` | 3 |
| vigor | movement_pathway | R | `prek.pe-health.move-safely` | K |
| vigor | balance_base | C | `shape.k2.s1.balance` | K |
| vigor | effort_planner | R | `shape.depth.3.s3.fitness-concept` | 3 |

- nova `number_line`: `nova.comparing-fractions.v1` and `nova.fractions-number-line.v1` both bind `ccss-math.3.NF.A.1`, and the first registered wins. It is served only when comparing-fractions is among the learner's last 3 completed Nova sessions and number-line is not (`pick()`, `select.ts:193-194`; confirmed by simulation).
- nova `linear_function`: the bound skill sits at grade 10. Alternatively the grade-9 Nova band pick is `nova.linear-functions.v1`, which also composes linear_function.
- To recompute: for each tutor, take the skills of `SERVING_GRAPHS` filtered as `graphsForSubject` does (`services/learning-svc/src/services/skill-sequencer.ts:59-70`), call `selectLesson` with `{targetSkill, targetStatus: "validated"}`, then `composeLesson` with the bound skill. `packages/lesson-shell/tests/studio-kind-checklist.test.ts:24-46` does the compose half.

## 4. What the client may send, and what can refuse
- Accepted (`lesson-shell.ts:1541-1633`): `objectiveGraphSkillId`, `conceptId`, `openTopic.subjectText`, `entrySource`/`assignmentId`/`intakeId`, `holidayPlanItemId`, `supplemental`, `startFresh`, `resumeSessionId`. There is no free-text topic or `objective` field on prepare; text goes through `POST /lesson-shell/intake`, which returns a `graphSkillId` (`:1274-1334`).
- `objectiveGraphSkillId` must be a node of the tutor's own graphs, else 422 `unknown_graph_skill` (`:2052-2062`). It is ignored in homework mode or alongside a concept.
- `openTopic` is 403 `open_topic_disabled` unless the open-topic flag is on (`:2077-2084`).
- Gates, in order:
  - learner access, 404 (`:1645`). A LEARNER token needs `sub` or its `learnerId` claim equal to `learners.id` (a UUID) in the same tenant (`services/learning-svc/src/lib/tenant.ts:286-299`).
  - `learner_inactive` (`:1856`).
  - `missing_brain`: no brain_states row, or approval not approved/amended (`:1871-1876`).
  - `baseline_required` (`:1929`): `learner_profiles.baseline_completed_at` defaults to now (`packages/db/src/schema/assessments.ts:255`), so inserting the row passes. With no row, the lesson is served only if assessment-svc says the grade is unmeasurable (`services/learning-svc/src/services/placement-deferral.ts:117-165`).
  - `empty_curriculum`/`grade_unresolvable` (`:1955`).
  - governing profile: 503, or `missing_brain` when a `child_data_collection` consent is withdrawn or expired or the guardian requested changes (`:1965-1985`; `packages/db/src/governed-profile.ts:339-362`). No consent row is required.
  - entitlement: `subscription_needed` or `weekly_limit_reached` (`:2123-2148`); skipped for a service caller or `AIVO_ALLOW_UNGATED_TUTORS=true`.
  - `resume` when an in-flight session exists (`:2318-2327`).
  - `empty_curriculum`/`no_lesson_for_grade` (`:3447-3458`).
  - `content_variant_unavailable`, only when the delivery level is below the grade (`:3663-3784`).
  - `support_unavailable` (`:3936`).
  - contract conformance refusal `objective_unverified` (`:4086-4103`). The default is record-only, but a "supported" coverage cell always enforces (`services/learning-svc/src/services/instruction-contract-enforcement.ts:7-26`).
- Three things can drop a studio without refusing the lesson:
  - the reading-demand guard, only when a refusal is imminent; never for practice lessons or authored models (`:3985-4048`);
  - the final answer-isolation re-check (`:4331-4382`);
  - the whole-learner serve policy, which blanks steps carrying a whole-learner `domainTask` (`services/learning-svc/src/services/whole-learner-policy.ts:289-318`). Practice lessons have none.
- Kindergarten switch: learning-svc has none; the K test serves all 14 tutors. It is web-only:
  - `isPlainLessonEntry` ignores `graphSkillId` (`apps/web/src/components/learner/kindergarten/stageRouting.ts:20-28`; `page.tsx:92-104`), so a `?graphSkillId=` launch still asks `KStageSwitch`;
  - if tutor-svc answers eligible (planning band K, entitled, brain usable; `services/tutor-svc/src/routes/kLessons.ts:474-497`), the page mounts `KStageClient` and never calls prepare;
  - 85 of the 168 rows need a K learner (61 practice + 24 authored);
  - with `TUTOR_SVC_URL` unset, the eligibility read fails and the lesson shell renders (`KStageSwitch.tsx`).

## 5. Learner row and how many learners
What the tests seed (`studio-practice-prepare.integration.test.ts:50-68`):
- `tenants` (B2C_FAMILY), a parent and a child in `users`;
- `learners {tenantId, userId, parentId, gradeLevel}`;
- `brain_states {approvalStatus: "approved", curriculumAlignment: {grade_band, delivery_level}, functioningLevelProfile: {level: "STANDARD"}, version: 1}`;
- `learner_profiles` (baseline done by default);
- `subscriptions {plan: "premium", stripeStatus: "active", currentPeriodEnd: future}`;
- `learner_adaptive_profiles {reviewStatus: "approved", enrolledGrade, targetCurriculumGrade}`.

Plan:
- premium and enterprise include all 14 tutors, unmetered (`packages/billing-entitlements/src/plans.ts:217-218`, `:244-245`);
- free and base pro include only sage and nova (`:166-167`, `:192-193`); harmony and echo are premium-only (`packages/billing-entitlements/src/subjects.ts`).
- A tenant subscription covers a learner only when the tenant has exactly one learner (`packages/entitlement-runtime/src/learner-plan.ts:139-149`). So use one tenant per learner, or a `learner_plan_assignments` row per learner (`:113-130`).

Browser identity: the stage page sends `learnerId = session.userId` (`page.tsx:62`; `apps/web/src/lib/auth/session.ts:347-361`) and the BFF mints `sub = session.userId` (`apps/web/src/lib/services/auth.ts:113-117`). The learner cookie's `userId` must therefore be the `learners.id` UUID, with role learner and the same tenant.

Learner count, with grade = skill grade:
- minimum 10 learners, grades K–9 (an eleventh at grade 10 if linear_function must be target-bound);
- 61 tutor×grade cells;
- 168 for one learner per row, which is what the tests do.

## 6. Reusing the test seed
- `seedFamily` is a private function copied into each test file (about 20 of them), using drizzle inserts from `@aivo/db`. It is not exported; a launcher would have to copy it into a seed module.
- The tests build learning-svc in-process (`buildApp`, `:111`) with fetch stubbed to fail.
- The launcher's existing seed (`packages/db/src/seed-release-certification.ts:101-134`, run at `launcher.ts:177-180`) is unusable for this: roster learners are grades 1–8, `userId` is the guardian, and there is no brain state, adaptive profile or premium plan.

## 7. Does order matter
- An in-flight session: once any step is answered it is resumable for 7 days (`packages/lesson-shell/src/machine.ts:64-74`). The next prepare for the same learner, tutor and mode returns `resume`, whatever the objective, unless `startFresh: true`, which abandons it (`:2328-2336`). The web shows a resume card; its button is `lesson-resume-start-fresh` (`apps/web/src/components/learner/lesson-shell/LessonStateScreen.tsx:256`).
- Completed sessions: the last 3 template ids per learner and tutor feed selection (`:2577-2580`).
  - A practice lesson is offered once, then yields to the authored rotation (test `:338-350`).
  - An authored target pool rotates to its next template, which can change the kind (nova fraction_area → number_line).
- Mastery: completed authored lessons write `masteryAfter`, which changes plain prepares and bridges, not a validated objective target. Practice lessons write no graph evidence (test `:331-336`).
- Prepare alone changes no mastery. Premium is unmetered. The web sends no Idempotency-Key.
- To keep requests independent: one learner per row; or one learner per tutor×grade, never completing, with start-fresh each time. Treat number_line as an explicit two-step case (complete comparing-fractions first, or seed a completed session row).

## 8. Not determined
- Whether the 39 objective routes for authored kinds serve on the real route. Not simulated: planner bridges, a canonical target when brain-svc is reachable, conformance in "supported" cells, the reading-demand guard. The route comment names chrono×3, chrono×4 and cadence×2 as enforced cells (`:3990-3993`), which touches chrono-source-inquiry and motif_workshop.
- Whether learning-svc boots under the launcher's environment with only Postgres.
- Whether the learner app layout adds guards before `/learner/stage` renders.
- What tutor-svc's K eligibility answers for a seeded K learner.