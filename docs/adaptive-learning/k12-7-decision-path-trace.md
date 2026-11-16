# K12-7 — adaptive runtime decision-path trace

How a learner's next lesson is decided, retained, evidenced and projected, on
the lesson shell (learning-svc), the tutor agent (tutor-svc) and the
Kindergarten lesson route (tutor-svc). Written from the code on the K12-7
working tree (base `d4c36e9e`); line numbers are from that tree.

**Reading rules.** A claim with a `file:line` was read. Where a function was
not read line by line it says **not traced**. "Proven" means an automated test
drove the real route handlers against a real, migrated PostgreSQL with
synthetic rows — a functional assertion, not a learner outcome and not an
educator review. Observed JSON for each key journey is in
`docs/adaptive-learning/fixtures/k12-7/*.receipt.json` (`evidenceClass:
"ci-local-synthetic"`). Effective flag values are in
[`k12-7-runtime-flags.json`](./k12-7-runtime-flags.json).

## 0. What is true in production as committed

1. **The lesson shell is the only general (grades PreK–12) instructional route
   that is enabled**, and it serves reviewed authored *lesson-shell templates*
   (`AIVO_LESSON_SCRIPT_MODE=authored_only`), never content packs.
2. **The instruction contract is recorded, not enforced.**
   `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT` is unset → `record`, and no coverage
   cell is `supported`, so every lesson-shell serve is labelled
   `unqualified_practice` and a lesson that does not teach the planned
   objective is still served (as labelled practice).
3. **The tutor-agent plan path is off.** `AIVO_FEATURE_TUTOR_AGENTIC_MODE`,
   `TUTOR_AGENTIC_ENABLED` and `AGENT_ENABLED_TUTORS` are set nowhere;
   `POST /api/tutor/agent/session/open` answers `403 AGENTIC_DISABLED`
   (`services/tutor-svc/src/routes/agentSession.ts:691`).
4. **The Kindergarten lesson route is on** (no rollout flag) and is the only
   enabled route that serves a reviewed content-pack loop to a learner — for
   the K planning band only.
5. **Staging does not rehearse production content**: with the draft policies
   unset and `NODE_ENV=staging`, staging serves the draft cells concept bundle
   and draft tutor supplements; production denies both.

## 1. Entry points

| Entry | Route | What it decides | Notes |
|---|---|---|---|
| Today | `GET /api/learning/learners/:learnerId/mission` (`services/learning-svc/src/routes/mission.ts:451`, `deriveMission` `:340`) | Which ONE card to show: `continue`, `homeworkFirst`, `start`, `chooseTutor` | A read over sessions, teacher assignments, synced classwork and the decision ledger. It selects no objective. `deriveMission` body **not traced** beyond its header. |
| Hub | `GET /api/learning/lesson-shell/tutors?learnerId=` (`routes/lesson-shell.ts:848`) | Per-tutor readiness projection (§3.1) | Serves nothing. |
| Lesson | `POST /api/learning/lesson-shell/prepare` (`routes/lesson-shell.ts:1561`) | Everything in §2–§3 | The serve authority. |
| Assignment | same prepare with `entrySource: "teacher_assigned"` + `assignmentId` + `assignmentVersion` (`resolveAssignmentEntry`, `services/assignment-entry.ts:171`) | Whether the start is allowed (withdrawn / changed / not in cohort) and which open session to replay | The assignment's objective is recorded on the session but **does not steer the planner** (D-7). |
| Homework | prepare with `mode: "homework"`, `entrySource: "homework_upload"`, `intakeId` | Confirmed-intake gate; a homework frame, no curriculum target | Not the subject of this trace beyond the shared gates. |
| Concept | prepare with `conceptId` (resolved by `POST …/concepts/resolve`) | Pins the plan's target to the concept's node | Only one concept has content, and it is a draft. |
| Intake objective | prepare with `objectiveGraphSkillId` (resolved by `POST …/lesson-shell/intake`) | Pins the plan's target to a graph node of the tutor's own graphs (`lesson-shell.ts:2079`) | The one mechanism that pins an exact graph objective in lesson mode. |
| Tutor agent | `POST /api/tutor/agent/session/open` → `…/plan`, `…/replan`, `…/outcome` | §4 | Off in production. |
| K lesson | `POST /api/tutor/k-lessons/open` (`services/tutor-svc/src/routes/kLessons.ts:585`) | §6–§7 | On; K planning band only. |
| Plain plan | `POST /api/tutors/:tutorKey/plan` (`services/tutor-svc/src/routes/tutorSession.ts:220`) | A deterministic session plan (an activity list from the first band-matching pack, tutor-sdk `planSession`) | On (no flag). Not an objective-bound loop. `planSession` and which client calls this route **not traced**. |

A teacher **objective pin** (`POST …/adaptive/domains/:tutorSlug/objective-pin`,
`routes/adaptive.ts:1096`, table `teacher_objective_pins`) is written, listed
and shown on adult oversight. No reader of that table was found in
`resolveInstructionalTarget`, the planner, tutor-svc or brain-svc (grep over
those trees): it does not change what is served. Classified **unknown intent**
(owner: learning-svc curriculum target).

## 2. Boundary: curriculum and goal

| Decision | Function (file:line) | Inputs | Persists | Projected | Flags |
|---|---|---|---|---|---|
| Grade anchor: target grade and per-subject delivery level | `resolveGradeTargets` (`packages/pedagogy/src/adaptive/grade-target.ts`, re-exported `services/learning-svc/src/services/grade-target.ts:8`), called from `planAdaptiveLesson` (`services/adaptive-lesson-planner.ts:428`) | `brain_states.curriculum_alignment` (`grade_band`, `delivery_level(s)`, statuses) → `learners.grade_level`; the approved revision's `academicPlacements` laid over it (`alignmentWithGovernedPlacements`, `:394`) | `adaptive_next_action_decisions.delivery_level`, `.grade_target` | prepare `lessonGoal`, hub `deliveryBand` (adult callers only) | none. Unresolvable → prepare `empty_curriculum / grade_unresolvable` (`lesson-shell.ts:1982`) |
| Canonical target (school/home curriculum, weekly plan, Classroom Sync focus, break preview, state order, holiday item) | `resolveInstructionalTarget` (`services/instructional-target.ts:823`), called at `lesson-shell.ts:2391` | brain-svc `GET /api/brain/:learnerId/curriculum-context`; weekly plan rows; external focus queue; `holidayPlanItemId` | `lesson_sessions.curriculum_source`, `.curriculum_provenance` (weeklyPlan / externalFocus / holiday / objectiveBinding blobs), `.curriculum_version_id`, `.curriculum_unit_id`, `.curriculum_objective_ids`, `.pacing_plan_id` (`lesson-shell.ts:4531-4547`) | prepare `curriculum{…}`, `whyLesson`, `objectiveBinding{state, classClaimAllowed}` | `AIVO_WEEKLY_PLAN_PRIORITY`, `LEARNING_SVC_FAIL_OPEN`. Function body **partially traced** (signature, call site and persisted fields; the precedence ladder inside was not read line by line). |
| Which skill | `decideNextSkill` (`services/skill-sequencer.ts:224`) — or `conceptDecision` / `intakeObjectiveDecision` when the request pins one (`adaptive-lesson-planner.ts:258`, `:291`, chosen at `:490-492`) | subject graphs, window `[deliveryLevel..gradeTarget]`, mastered set, recent skills, gap skills, canonical focus, authored-lesson preference under `authored_only` (`skill-sequencer.ts:135`) | `adaptive_next_action_decisions` (`selected_skill_id`, `selection_reason_codes`, `candidates`, `excluded_counts`, `used_nearest_band_fallback`, sequencer/planner versions, profile/brain pins) (`adaptive-lesson-planner.ts:1180-1200`) | hub `readinessV2.objective`; prepare `lessonGoal.goal` | `AIVO_LESSON_SCRIPT_MODE` (authored preference) |
| Curriculum target and its honesty label | `resolveCurriculumTarget` (`packages/pedagogy/src/adaptive/curriculum-target.ts:251`) | the selected skill, enrolled/target grade, canonical target, prerequisite path | `adaptive_lesson_plans.target_standard` (`targetGrade`, `targetSkillId`, `standardCode`, `targetStatus` validated / bridge_only / unresolved, `creditsTargetGrade`, `remediation`) | prepare `lessonGoal.kind/role`; adult domain view | none. Access evidence cannot reach it (by construction). |
| Signed contract | `buildLessonInstructionContract` (`packages/pedagogy/src/adaptive/instruction-contract.ts:377`), built at `lesson-shell.ts:2950` | plan, approved revision, brain state, access plan, language context, coverage cell | `adaptive_lesson_plans.instruction_contract`, `.contract_digest`; `lesson_sessions.session_data.lessonShell.instructionContractDigest`, `.quality_gate_result.instructionContract` | adult/operator reads; `lesson_shell.contract_conformance` log event | — |

## 3. Boundary: readiness and the teachable loop

### 3.1 Lesson shell

| Decision | Function (file:line) | Inputs | Persists | Projected | Flags |
|---|---|---|---|---|---|
| Hub readiness | `decideLessonReadiness` (`services/lesson-readiness.ts:177`), called per tutor at `lesson-shell.ts:1051` (and by prepare's empty-cell ordering at `:3325`) | grade/alignment (now with governed placements, D-3), mastered set (last 50 completed sessions per tutor), script mode, entitlement, baseline gate, teach gate + governing-profile authority (D-4), placement probe, preparation records | nothing (projection); `lesson_preparation_requests` only via `POST …/prepare-request` | `readiness[tutor].readiness`, `.nextLessonTitle`, `.deliveryBand`, `.readinessV2{state, reasons, inventory, objective, nextBasis, preparation, etag}` | `AIVO_LESSON_SCRIPT_MODE`, `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS`, `AIVO_ALLOW_UNGATED_TUTORS` |
| Gate chain | prepare `lesson-shell.ts:1879-2175`: learner row → brain row + approval (`:1898-1903`) → baseline gate `decideBaselineGate` (`services/placement-deferral.ts:117`, called `:1924`) → grade → governing profile `lookupGoverningProfile` (`:1992`) → concept / intake objective / open topic validation → entitlement | brain_states, learner_profiles, assessment-svc bank coverage, learner_adaptive_profiles, consents | `learners.curriculum_alignment.placement_deferral` marker | prepare `status` + `stateContext.reason` | `AIVO_DRAFT_CONCEPT_CONTENT`, `AIVO_OPEN_TOPIC_LESSONS`, `AIVO_ALLOW_UNGATED_TUTORS` |
| Resume vs fresh | `lesson-shell.ts:2177-2364` | open sessions for the tutor (7-day window), `resumeSessionId`, `startFresh` | resumed state; `ABANDONED` on start-fresh | `status: "resume"` offer, `resumeOutcome`, `409 resume_unavailable` (opt-in) | — |
| Prerequisite walk | `walkPrerequisites` (`packages/pedagogy/src/adaptive/prerequisite-walk.ts:213`), called `adaptive-lesson-planner.ts:620` | target, graph (+ concept overlay), per-skill evidence (sessions → entry check → baseline), reported floor, prior spent budgets | `learner_prerequisite_frontiers` (`status`, `frontier[]` with `action` teach/probe and `returnPath`, `visited`, `unresolved_references`, `cycles_detected`, `probes_used`, `sessions_used`, `version`; optimistic lock) (`services/adaptive-teaching-prepare.ts:117`, called `lesson-shell.ts:4738`); `adaptive_lesson_plans.prerequisite_bridge`, `.foundation_plan` | prepare `lessonGoal.warmUp`, `.bridgeKind`, `.plannedSessions`; `GET …/adaptive/frontiers` | policy `prerequisite-walk-policy/1`: depth 6, 40 nodes, 2 in-lesson bridge items, 8 probes total, adult review after 6 sessions (`prerequisite-walk.ts:96`) |
| Which lesson | `selectLesson` (`packages/lesson-shell/src/select.ts:136`), called `lesson-shell.ts:3219`: template teaching the bound target → template teaching a bridge skill → in-band template labelled `unbound`; concept bundle template only through its concept request; studio practice for an empty grade (`:3444`) | contract target/bridge skills, grade context, recent templates | `lesson_sessions.session_data.lessonShell.{templateId, lessonVersion, selectionRationale, objectiveBinding, servedRole, graphSkillIds, evidenceRole, servedContentPin}`, `.content_source`, `.content_hash` | prepare `lesson`, `lessonGoal.kind` (objective / practice / probe), `.role`, `contentSource`, `generationMode` | `AIVO_LESSON_SCRIPT_MODE`, `AIVO_FEATURE_STUDIO_PRACTICE_LESSONS`, `AIVO_FEATURE_TEACHING_PROGRAMS`, `AIVO_FEATURE_TASK_SUPPORT_BINDING` |
| No lesson | `lesson-shell.ts:3475-3486` | — | no session | `empty_curriculum` + `no_lesson_for_grade` / `no_lesson_available` / `generation_refused` / `concept_content_unavailable` / `concept_content_pending_review` | — |
| Required supports | `reevaluateReadiness` → `lesson-shell.ts:3958` | task supports, render profile, client capabilities, adult attestations | support decision ledger | `support_unavailable` + `supports[]`; no session | — |
| Conformance + qualification | `checkLessonConformance` (`instruction-contract.ts:656`) at `lesson-shell.ts:4010`; `decideServingQualification` (`services/instruction-contract-enforcement.ts:102`); refusal `:4114` | contract, served skill + graph ids, locale, readability, cited sources, support check, enforcement config | `lesson_sessions.quality_gate_result.{contractConformance, servingQualification}`, `adaptive_lesson_plans.contract_conformance` | `servingQualification{status, cellState, blockingChecks}`; refusal `empty_curriculum / objective_unverified` | `AIVO_INSTRUCTION_CONTRACT_ENFORCEMENT` |
| Plan row | `persistAdaptiveLessonPlan` (`adaptive-lesson-planner.ts:1056`), called `lesson-shell.ts:4683` | everything above | `adaptive_lesson_plans` (target, access plan, bridge, scaffold start, mastery-evidence plan, contract, digest, conformance, content source/version/locale, readability, profile version + revision id, support plan); `adaptive_explainability_events` | `GET …/adaptation-explainability`, adult domain view | — |

**What the lesson shell requires of a loop.** There is no per-phase
completeness check. An authored template is a fixed six-stage script — `ready`,
`learn`, `guided`, `practice`, `show`, `reflect` — and the release-relevant
facts are whether the served template declares the planned skill
(`graphSkillIds`) and carries at least one `show`-stage step with `isCheck`.
Nothing refuses a template for a missing stage; the catalogue's templates all
carry the six (proven for the three K12-7 bands in
`k12-7-readiness-prepare-parity`). The tutor planner, by contrast, refuses any
objective whose pack lacks instruction, guided practice, independent practice,
transfer, or a reflection item (`services/tutor-svc/src/agent/planner.ts:395`).

### 3.2 Tutor agent

| Decision | Function (file:line) | Inputs | Persists | Projected | Flags |
|---|---|---|---|---|---|
| May a session open | `agentSession.ts:685-765`: rollout flag → evidence gate → per-tutor gate | env, sealed scorecard, operator controls | `tutor_sessions` (`session_type agent_lesson`, `agent_state`) | `403 AGENTIC_DISABLED` / `AGENTIC_DISABLED_FOR_TUTOR`, `503 AGENTIC_UNAVAILABLE` | `AIVO_FEATURE_TUTOR_AGENTIC_MODE`, `TUTOR_AGENTIC_ENABLED`, `AGENT_ENABLED_TUTORS` |
| Planning band | `composeAndPersistPlanForSession` (`routes/learningPlan.ts:580`): canonical band → trusted service body → session delivery level → brain bands | session, brain context | audit `planningBand`, `planningBandSource` | — | — |
| Objective | same, `:683-745`: lesson-run binding (`resolveLessonRunObjective`, `lib/lesson-run-objective.ts:37`, reads learning-svc's `adaptive_lesson_plans`) → route-held `serverObjective` (K12-7) → request body `objectiveSkillIds` → rotation (K12-7) → derived: least-mastered skill the first composing pack can close (`planner.ts:463-478`) | plan row of the lesson run; brain `mastery_levels` | audit `objectiveSource`, `objectiveSkillIds` | plan `objective`; `409 objective_unmapped` + `reason` | — |
| Content | `resolvePlanContentPacksWithCms` (`:256`): published CMS + seeded packs by exact band → band group → starter; quarantined digests removed; draft supplements layered when allowed | tutor registry, CMS catalogue, quarantines | `tutor_learning_plans.document.provenance.contentPackRefs[]{packId, version, contentDigest, draftSupplement?}` | plan (adults/services); learner projection hides provenance | `AIVO_DRAFT_TUTOR_CONTENT`, `AIVO_ALLOW_SCAFFOLD_CONTENT` |
| Loop | `composeLearningPlan` (`agent/planner.ts:410`): band authored (`:416-430`); usable = serves the functioning level AND shares a response method with the learner (`:433-436`); loop completeness (`missingFor`, `:395`) | pack, adaptive state, pedagogy pack | `tutor_learning_plans` (version 1 root, unique per session) | `PlannerError`: `409 band_not_authored` / `band_not_declared`, `422 no_usable_content` / `plan_invalid` | — |
| Prerequisite | probes = up to two DIRECT prerequisites (`:630-640`); bridge only on a `prerequisite_gap` replan (`agent/replan.ts:186-202`) from the SAME pinned pack, returning to the target segment (`:282`) | graph edges, pinned pack | new plan version; `revision` | `revision.disposition` inserted / replaced / **refused** + `refusalReason`; `409 plan_version_conflict`, `409 pinned_content_unavailable` | — |

## 4. Boundary: evidence and progression

### 4.1 Lesson shell

| Decision | Function (file:line) | Inputs | Persists | Projected | Flags |
|---|---|---|---|---|---|
| One attempt = one transaction | answer route `lesson-shell.ts:5014`; `lib/lesson-shell-answer-persistence.ts` (contract in its header, `:1-20`) | attempt key, stored step, stored key | `lesson_shell_events` rows `response_submitted`, `<key>:verdict` (`answer_correct` / `answer_incorrect` / …, with the verdict snapshot), `scaffold_applied`, `stage_started`, `difficulty_adjusted`; `session_data.lessonShell.state` (`outcomes[]`, `applied{}`, `masteryEst`, `adaptive`, `reteach`) | answer response (`result`, `practice`, `masteryDelta`, `receipt`, `replayed`, `replacementSteps`) | — |
| Replay / stale retry | `lesson-shell.ts:5104-5114`, `replayCommittedAttempt` | same key → stored verdict; same key + different input → `409 idempotency_key_reused`; new key on a resolved step → stored outcome (`legacyReplay`); other out-of-order → `409 step_out_of_order` | nothing | as left | — |
| Guided vs independent | `lesson-shell.ts:5398-5403`: task-support practice ?? explainer narration (`practiceEvidenceFor`, `:7772`) ?? adaptive exposure (`isItemExposed`) ?? co-learning ?? teaching-program guided phase | explainer assignment, exposure ledger, co-learning state | `outcome.practice = "guided"` on the stored outcome and verdict | `practice` on the verdict; summary `independent.supported` | — |
| After a miss | `planContinuation` (`packages/lesson-shell/src/reteach.ts:263`) at `lesson-shell.ts:5437`: a check resolved `support` → teach another way → guided rehearsal → re-check; or a teaching program's misconception branch; or trim challenge steps | outcomes, hints | `state.reteach.entries[]` (diagnosis, recheck step, passed) | `replacementSteps`; `difficulty_adjusted` event | `AIVO_FEATURE_TEACHING_PROGRAMS` |
| Learner help | `decideAdaptiveAction` (`packages/pedagogy/src/adaptive/adaptive-action-policy.ts:237`) via `POST …/adapt` (`lesson-shell.ts:5889`) and the legacy `/event` | signal, step affordances, item history | `lesson_shell_plan_revisions`; `state.adaptive` (`planVersion`, `exposedItemIds`, per-item history) | `revision{action, disposition, reasonCodes, evidenceEffect, returnStepId}`, `replacementSteps`, `409 plan_version_conflict` | policy `adaptive-action-policy/1`: 3 reteaches per item, 8 per session |
| Completion | `lesson-shell.ts:6463`; `lib/lesson-shell-completion.ts` | graded outcomes, plan row | `lesson_sessions.status = COMPLETED`, `.completed_at`, `.mastery_after` (keyed by graph skill, `services/graph-evidence.ts:44`); `lesson_session_summaries`; `adaptive_mastery_evidence` (skill, `standard_code`, `target_grade`, `support_level`, `outcome`, counts, profile pins) via `persistMasteryEvidence` (`adaptive-lesson-planner.ts:1243`, called `lesson-shell.ts:7253`); `adaptive_policy_outcomes`; `learner_milestones`; outbox `learning.mastery_signals`, `learning.mastery_observations` (flag), `learning.lesson_completed` ×2, brain mastery-fold and scaffold commands; `web_skill_masteries`; `adaptive_lesson_plans.scaffold_end` | complete response `summary`, `delivery`; `GET …/completion-receipt` | `AIVO_MASTERY_MODEL_ENABLED` |
| What a row may credit | `classifyMasteryOutcome` (`adaptive-lesson-planner.ts:1221`): `mastered_independent` needs ≥ 80 % correct, no solve-together, no hints, scaffold rung ≤ 1; else `mastered_with_support` / `emerging` / `prerequisite_gap` / `access_barrier`. `standard_code` only when the served lesson taught the plan target (`lesson-shell.ts:7216`, D-1) | per-skill counts, bridge set, served role | as above | adult domain view, progress-to-grade-level | — |
| What counts as mastered for the next lesson | `deriveSkillEvidenceState` (`services/skill-evidence-state.ts:74`): latest score ≥ 70 with ≥ 2 mastery-level sessions = `mastered_current`; older than 45 days = `mastered_stale`; later score < 60 = `regressed` | last 50 completed sessions' `mastery_after` | nothing (derived each prepare) | hub objective; adult domain view `needsRetentionCheck` | policy `progression-policy/2` (`packages/pedagogy/src/adaptive/progression-policy.ts:19`), status `pending_owner_approval` |
| Scaffold rung | `scaffoldLevelFor` (`services/scaffold-fading.ts:138`) at plan time; `applyScaffoldEvidence` (`:84`) at completion proposes a change to brain-svc | `brain_states.scaffold_levels`; session outcomes | `adaptive_lesson_plans.scaffold_start/_end`; outbox scaffold command; explainability event | adult explanations | fade: two qualifying sessions; restore: any solve-together |
| Entry check (cells) | `entryCheckPolicyFor` (`services/entry-check/policy.ts:172`), `scienceCellsConstructState` (`services/entry-check/science-cells.ts:160`), read into the walk by `loadEntryCheckPrerequisiteEvidence` (`services/adaptive-teaching-prepare.ts:39`) | six items, two per construct | `entry_check_sessions`, `entry_check_evidence` (provisional counts) | entry-check routes; frontier | `AIVO_DRAFT_CONCEPT_CONTENT` |
| Retention | adult domain view `nextChecks[]` (`services/adaptive-domain-view.ts:568-571`), oversight `nextAction` (`services/adult-oversight.ts:534`) | last completion + `retentionCheckAfterDays` (7) | nothing | `nextChecks[{kind: "retention", dueAt, scheduled: false}]`, `nextAction.kind = "retention_check"` | — |

### 4.2 Tutor agent

`POST …/outcome` (`routes/learningPlan.ts:1106`, `recordSessionOutcome` `:1209`)
accepts receipt references only: a learner may not self-certify (`403`), inline
scores are `422`, a receipt must belong to this learner, this session's lesson
run, a time after the session began, the cited segment's stage/activity and the
pinned content version (typed `receipt_*` codes), and backs at most one outcome
(`tutor_outcome_receipt_claims`). `composeOutcomeRecord`
(`agent/outcome-updater.ts:162`) writes `tutor_outcome_records.document`
(`masteryEvidence[]`, `transferEvidence[]`, `misconceptionEvidence[]`, each
with `signalSources`, `evidenceChannel`, `linkage{activityRef, contentPackRef,
supportRecord, answerExposed, receiptKey}`), `completeness`, `next_review_at`.
`summarizeMastery` (`:431`) meets criteria only from `deterministic_scorer`
evidence: two distinct independent successes in an independent phase with
server-recorded support and no exposed answer, two real representations,
transfer in an unexposed reviewed context, an explanation, and delayed
retrieval after the review is due. Bridge and adult-observation evidence are
`supported` and never count toward the target.

## 5. Side by side: one objective, one learner, both paths

Objective `ngss.3-LS1-1`, a grade-3 Spark learner (delivery level 3,
`STANDARD`, no approved profile revision, no prior evidence). The lesson was
prepared by learning-svc's real prepare route; an agent session was then bound
to that lesson run and planned by the real tutor-svc plan route (test
`k12-7-agent-plan-paths` → "an agent session bound to a real lesson-shell
lesson run…", receipt `cross-path-shared-objective-side-by-side`).

| Aspect | Lesson shell | Tutor agent | Class |
|---|---|---|---|
| Objective selection | Sequencer walk over the tutor's graphs (`topological-order-first-eligible`, `authored-lesson-preferred`); pins only via concept or intake objective | Lesson-run bound: reads the shell's plan row; a client objective is ignored. Unbound: request body, else least-mastered closable skill of the first composing pack | **(i)** intentional. State: audit `objectiveSource: "lesson_run"`; `409 objective_unmapped` + `reason` when the shell's skill is outside the tutor's graphs (e.g. the cells concept node). Tests: `pf-evidence-lifecycle.db` Q13; `k12-7-agent-plan-paths` cross-path. |
| Unbound request-body objective | not possible from a learner body (`objectiveGraphSkillId` is validated against the tutor's graphs; `conceptId` against the registry) | `POST …/plan` honours `body.objectiveSkillIds` from ANY authorized caller, a learner included, when the session has no lesson run (`learningPlan.ts:718`) | **(iii)** unknown intent. No test pins who may request an objective on this route. Off in production. |
| Content source | Authored lesson-shell template `spark.what-plants-need.v1` v1 (`contentSource: authored`) | Reviewed content pack `science-3-5-fall-2026@1.0.0` + content digest | **(i)** intentional: two content systems. learning-svc never imports the content-pack registry (no `getSeededPack` / `SEEDED_PACKS` in `services/learning-svc/src`). State: `contentSource` vs plan `provenance.contentPackRefs`. No test asserts equivalence of the two contents for one objective — **none exists**. |
| Reviewed-source eligibility | Templates are code-reviewed source; a draft concept bundle is served only where `AIVO_DRAFT_CONCEPT_CONTENT` allows and is labelled `concept.reviewStatus = draft_pending_review`; quarantine by served content version | Sealed pack review digest; draft supplements only where `AIVO_DRAFT_TUTOR_CONTENT` allows, recorded as `draftSupplement{digest, status}`; quarantine by pack digest | **(i)** intentional; both typed. Tests: `a03-science-cells-entry-check`, `k12-7-readiness-prepare-parity` (draft denied), `draft-supplement-routes`, `replan-route` (drafts). **Drift in staging**: both policies default to allow when `NODE_ENV !== "production"` (see flags file). |
| Learning-svc content review status | `lx-content-reviews` governs teacher-made variants; not consulted for authored templates or for tutor packs | not consulted | **(iii)** not traced beyond the route list. |
| Required phases | None enforced; a fixed six-stage script (`ready, learn, guided, practice, show, reflect`), 11 steps, 2 checks | Enforced: `prerequisite_check, concept, context, worked_example, guided_practice, independent_practice, application, transfer, reflection`; refusal `422 no_usable_content` naming the missing phases | **(ii)** drift: the same objective "has a lesson" on one path and can be "unteachable" on the other (and the reverse). Reproduction: grade-7 science — the shell serves a bridge lesson, the tutor plan refuses (`k12-7-science-bridge`, `k12-7-agent-plan-paths`). No shared definition of a complete loop. |
| Functioning level | Shapes the access plan and render profile; never filters which template is served | Filters activities: an activity serves a level only if it declares it (`planner.ts:138`); level negotiated at open | **(ii)** drift candidate: a `LOW_VERBAL` learner can be refused a plan (`no_usable_content`) for an objective the shell serves with an access plan. No test compares them. |
| Response method | Required supports vs client capabilities → `support_unavailable`; per-step permitted methods (`services/lesson-shell-adaptive.ts:45`) | True intersection of activity-accepted and learner-usable methods; empty → not usable → `no_usable_content`; `response_method_incompatible` plan issue | **(i)** both typed. Tests: `pv-supports` P07, `k12-7-readiness-prepare-parity`; `pf-followup-regressions` Q03. The hub does not project it (D-11). |
| Prerequisite walk | Bounded ancestor walk (depth 6, 40 nodes, 8 probes, 2 in-lesson items), evidence-classified, persisted across sessions with return paths | Direct prerequisites only, at most two probes, no persistence across sessions; bridge only on an explicit `prerequisite_gap` replan, only from the pinned pack | **(ii)** drift: different reach, limits and vocabulary for the same graph. |
| Prerequisite fallback reasons | frontier `status`: `clear`, `diagnose`, `teach_prerequisite`, `unresolved`, `adult_review_recommended`; walk `reasonCodes` | `revision.disposition: "refused"` + free-text `refusalReason` (no machine code) | **(ii)** drift: the tutor refusal has no stable code. Test pins the text match only (`k12-7-agent-plan-paths`). |
| Prerequisite actually taught | Only when an authored template teaches the bridge skill (it is then the whole lesson, role `bridge`); a `teach` frontier item is otherwise not taught (D-5) | The bridge segment's reviewed activities, then return to the target segment | **(ii)** drift / defect D-5. |
| Guided vs independent | `practice: "guided"` when narrated, exposed by an adaptive action, adult-coached or a teaching-program guided task; everything else independent | `evidenceChannel` by segment phase and role; independent only in `independent_practice` / `application` (and transfer) on a target segment | **(i)** intentional, typed on both. |
| Supported practice | counted, never credited (`perSkill.guided`) | `supported` channel; never meets a criterion | **(i)**. Tests: `b11` B11-5; `agent-k12-journey` "withholds mastery when evidence is supported-only". |
| What may award mastery | One session can be `mastered_independent`; the sequencer needs two mastery-level sessions (≥ 70) | Two distinct independent successes + two representations + novel transfer + explanation + delayed retrieval | **(ii)** drift: the bars differ and neither feeds the other (a tutor outcome does not enter `lesson_sessions.mastery_after`; not traced whether brain-svc reconciles them). |
| Exposed answers | An adaptive action's exposure makes later passes guided; the standard solve-together reveal does not (D-6) | `linkage.answerExposed` evidence never counts | **(ii)** defect D-6. |
| Retention | Adult surfaces show a retention check due; nothing is scheduled; the skill is simply re-selected when mastery goes stale | `retentionSchedule spaced-2-7@1`, `next_review_at`, criterion `retrieval` pending until later evidence | **(ii)** drift; neither path serves a distinct retention activity (what opens the tutor review was **not traced**). |

## 6. Pinned for replay — and what is not

| Item | Lesson shell | Tutor agent |
|---|---|---|
| Target (grade, standard, status) | `adaptive_lesson_plans.target_standard` | `tutor_learning_plans.document.objective` (skill ids, standard refs, band) — **no target-status / credit flag** |
| Actual served skill | `session_data.lessonShell.graphSkillIds`, `lesson_sessions.skill_id`, `servedRole` | segment `skillId` per segment |
| Decision reason | `adaptive_next_action_decisions.selection_reason_codes`, `candidates`, `excluded_counts` | audit event `TUTOR_LEARNING_PLAN_CREATED.details.objectiveSource` only — **no candidate set, no reason codes on the plan row** |
| Prerequisite edge | `learner_prerequisite_frontiers.frontier[].returnPath`, `adaptive_lesson_plans.prerequisite_bridge` | `prerequisiteProbes[]`, bridge segment `returnToSegmentId` |
| Phase and activity ids | step ids + stages inside the stored lesson; `servedContentPin` (template id, lesson version, lesson digest, teaching digest, bound items) | segment ids, phases, `activityRefs` |
| Content revision | `lessonVersion`, `servedContentPin.lessonDigest`, `lesson_sessions.content_hash`, `contentVersion` (`cv1:<sha>`) on resume / GET | pack id + version + `contentDigest`; draft supplement digest |
| Rubric revision | **not pinned** for authored steps (the stored step is the rubric); pinned for banked domain items (`domain-review-integrity`: item version and rubric drift refuse) | **not pinned separately** — rubrics ride the pack version |
| Learner / profile revisions | `lesson_sessions.brain_state_id`, `.brain_version`, `.brain_approval_status`, `.profile_revision_id`; plan row `profile_version`, `profile_revision_id`; decision row `brain_state_seq`, `observed_state_version` | `provenance.adaptiveStateDigest` (+ scheme), `tutorProfileVersion`, `pedagogyPackVersion`; `tutor_sessions` brain identity columns — **no profile revision id on the plan** |
| Access settings | `adaptive_lesson_plans.access_plan`, `lesson_sessions.access_plan_version`, contract `accessPolicyFingerprint`, support ledger | `learnerAccess{responseMethods, requiredAccommodations}`, per-segment `responseMethodOptions`, `supports` |
| Measurement state | contract `knowledge{state, bands, sufficiency, freshness}`; `masteryStartBasis` | **not persisted** on the plan (only the digest of the adaptive state) |
| Evidence source | `adaptive_mastery_evidence.source_surface`, `.source_service`, `.model_version`; verdict receipt rows | `signalSources[]` incl. `receipt:<id>`, `linkage.receiptKey`, receipt claims |
| Assignment revision | `session_data.lessonShell.entry{assignmentId, assignmentVersion, objective}` | **not persisted** (no assignment concept) |
| Placement window / delivery policy | **not persisted** on the session (the band and its `source` are; the policy version lives in assessment-svc's alignment patch — read-only here) | **not persisted** |

Not persisted on the K lesson route beyond what the plan row carries: the
rotation's `completedAt` input (recomputed from answer rows each open) and the
list of candidates it skipped.

## 7. Which route can deliver a reviewed pack loop to a learner, per grade band, in the committed production configuration

| Route | Who may call | How the objective is chosen | Content source | Production state | Proving test |
|---|---|---|---|---|---|
| `lesson_shell_prepare` — `POST /api/learning/lesson-shell/prepare` | learner (self), linked adult, service | sequencer walk; or pinned by a concept request / intake-resolved graph skill; canonical school/home target via brain-svc; **not** by a teacher assignment's objective (D-7) or an objective pin | authored lesson-shell **templates** (60 at base; never a content pack) | **on** (`authored_only`, contract recorded) | `lesson-shell.test`, `b01-lesson-readiness.integration`, `b23-honest-grade-serving`, `k12-7-readiness-prepare-parity`, `k12-7-evidence-scope` |
| `k_lesson_session` — `POST /api/tutor/k-lessons/open` (+ steps / answer / skip / complete) | learner (self), linked adult, service | **K12-7:** a service caller's `objectiveSkillIds` (validated against the tutor's graphs), else derived by rotation across the exact-K packs. Never a learner/parent body. Before K12-7: always the first closable skill of the first composing K pack | reviewed content **packs** through the real resolver + objective-bound planner (drafts denied in production) | **on** — no flag; planning band must be K; inherits entitlement, profile, authority and the lesson shell's baseline gate | `k-lessons-route.test`, `k-lesson-shell-gates.test`, `k12-7-k-lessons-objective.test` |
| `tutor_agent_plan` — `POST /api/tutor/agent/session/open`, `…/:id/plan`, `…/replan`, `…/outcome` | open: learner/adult/service; plan: any authorized caller; outcome: adult or service only | lesson-run bound (server-held) → request body → planner-derived | reviewed content packs (the only route with the full objective-bound loop for every band) | **off** — `403 AGENTIC_DISABLED` (rollout flag unset, evidence gate unset, no enabled tutor) | `agentic-flag-rollout.test`, `k12-7-agent-plan-paths` "production gate" |
| plain plan — `POST /api/tutors/:tutorKey/plan` | authorized learner-scope caller with a verified family consent, or service | tutor-sdk `planSession` over the first band-matching pack (not objective-bound; mastery/recency inputs from a service caller only) | reviewed content packs — an activity list, not a planned loop | **on** — no flag | `tutor-plan-level-binding.test`, `k12-5-prek-binding.test` (other agent's) |
| Pre-K observation (adult-recorded) | adult | n/a | assessment-svc protocols | on (no flag) — assessment-svc, not traced here | `services/assessment-svc/test/prek-observation-evidence.test.ts` |

**Stated plainly.**

- **Grades 1–12: no route enabled in production serves a content-pack *plan*
  (the objective-bound instruction → guided → independent → transfer →
  reflection loop) to a learner.** The tutor-agent path that would is off; the
  K lesson route refuses every band but K (`409 not_k_band`). Learners in
  grades 1–12 are taught from lesson-shell templates. The plain plan route is
  on and returns pack activities for those grades, but it is an activity list
  with no planned loop, no objective binding and no outcome boundary of its
  own.
- **Kindergarten:** the K lesson route serves a reviewed pack loop.
- **Pre-K:** PRE_K-labelled packs are planned only through the tutor-agent
  path (off) or listed by the plain plan route; the tutor-svc Pre-K probe
  producer (`lib/prek-probe-observations.ts`) runs inside the agent outcome
  route and is therefore unreachable in production. Adult-recorded Pre-K
  observations go to assessment-svc directly.

**Can an assigned objective reach a production-enabled pack route?**
Before K12-7: no. `k-lessons/open` passed an empty body and a null lesson run
to the composer, so the objective was always planner-derived. With K12-7 a
**service caller** may assign `objectiveSkillIds` on `k-lessons/open`; the
composer then plans exactly that skill from the first pack in the K-2 band
group that closes it, or refuses with `422 no_usable_content` naming the skill.
For the kindergarten-anchored band standards the K12-7 packs teach at their own
grade — five CSTA 1A (`csta.depth.1.AP.11`, `.1.AP.12`, `.2.AP.13`, `.2.AP.15`,
`.2.NI.04`) and five C3 K-2 (`c3.depth.1.Eco.1`, `.1.Geo.1`, `.1.His.1`,
`.2.Civ.1`, `.2.His.2`) — a service-assigned objective on the K route now
answers `200` with a plan from the grade-1 or grade-2 pack that teaches it
(`coding-1-depth`, `coding-2-depth`, `social-studies-1`, `social-studies-2`,
all `-fall-2026`), reached through the K-2 band group; the pack keeps its own
grade label and the learner stays enrolled in K (test
`k12-7-k-lessons-objective` "each of the ten…", receipts
`case5-k-anchored-band-objectives-service-assigned` and
`case5-k-gap-anchored-grade1-objective`). When this trace was first written
those packs were not registered and the same request answered
`422 no_usable_content`; that refusal remains the contract for an objective no
registered pack teaches.

**Remaining named gap (G-K1).** No production caller supplies that assignment:
the web/mobile K stage calls the route with the learner's session, and nothing
in learning-svc forwards a teacher assignment or a school goal to tutor-svc for
a K learner. Smallest safe change: learning-svc (service identity) opens the K
lesson on the learner's behalf when a `teacher_assigned` entry names graph
skills, or tutor-svc resolves an `assignmentId` server-side from
`teacher_lesson_assignments` the way `lesson-run-objective.ts` resolves a
lesson run. Owner: learning-svc assignment entry + tutor-svc K lessons.
Not implemented here: it crosses two services and needs an authorization
decision.

## 8. Use collected evidence to change the next lesson

| Path | What changes the next lesson | What does not |
|---|---|---|
| Lesson shell | `lesson_sessions.mastery_after` of the last 50 completed sessions per tutor → `deriveSkillEvidenceState` → mastered set, gap set, stale set → sequencer + prerequisite walk. Two mastery-level sessions move the plan off a skill; a low score makes a gap that excludes dependents; evidence older than 45 days puts the skill back. Entry-check and baseline rows fill skills the sessions say nothing about. Scaffold rung through brain-svc. | A teacher assignment's objective (D-7); an objective pin; the tutor agent's outcome records; a retention schedule. For the cells concept, completed-lesson evidence did not reach the planner before D-2 was fixed. A `teach` frontier item changes labels, not content (D-5). |
| Tutor agent | Brain `mastery_levels` (least-mastered rule), prior exposures (transfer prefers unexposed items), recent misconceptions (hypotheses) | The lesson shell's per-skill session evidence is not read (only brain context). |
| K lesson | **K12-7 rotation**: completed K lessons (objective skill with ≥ 1 scored answer, from `tutor_k_step_answers` + the session's plan) move the next lesson to the next closable skill of the exact-K packs; brain `mastery_levels` still orders skills not yet completed | Mastery: "Nothing here moves mastery" (`kLessons.ts:21`). A confirmed adult rubric review of a K summative emits ONE mastery observation — only when `AIVO_MASTERY_MODEL_ENABLED` is on (off in production). K4 progress (`services/learning-svc/src/services/k-progress.ts`) is a display projection. Whether brain-svc ever writes skill-keyed `mastery_levels` from those observations was **not traced** (brain-svc is out of scope). |

**Coordinator's measurement, confirmed on the real route** (test
`k12-7-k-lessons-objective`, drafts denied, STANDARD, no prior mastery).
Before K12-7, two consecutive K lessons for one learner and tutor planned the
same skill even after the first was completed with scored work (the test failed
with `expected ≠ 'csta.1A.AP.8'`, `actual 'csta.1A.AP.8'`): nothing rotated the
objective. Reach of the route per tutor (receipt
`case5-k-lessons-reach-per-tutor`):

| Tutor | Lead K pack (closable skills) | Closable across the exact-K tier | Reachable before K12-7 | Closable in the tutor's `*-k-lessons` packs |
|---|---|---|---|---|
| nova | math-k-lessons (23) | 23 | 1 | 23 |
| sage | ela-k-lessons (43) | 67 | 1 | 64 (43 + 21 writing) |
| spark | science-k (1) | 17 | 1 | 15 |
| chrono | social-studies-k-lessons (76) | 76 | 1 | 76 |
| pixel | coding-k2 (1) | 11 | 1 | 10 |
| echo | speech-k-lessons (20) | 20 | 1 | 20 |
| harmony | sel-k (1) | 13 | 1 | 10 |
| atlas | geography-k (1) | 19 | 1 | 18 |
| cadence | music-k (1) | 18 | 1 | 16 |
| vigor | pe-health-k (1) | 18 | 1 | 16 |
| lingua | world-languages-k-lessons (10) | 10 | 1 | 10 |
| forge | stem-engineering-k (2) | 5 | 1 | 3 |
| compass | life-skills-k (2) | 36 | 1 | 33 (19 + 14) |
| muse | creative-arts-k (1) | 17 | 1 | 14 |
| **all** | **183** | **350** | **14** | **328** |

"Reachable before K12-7" is one per tutor because the derived objective was
the least-mastered closable skill of the lead pack, pack order breaking ties,
and nothing on this route writes the brain mastery that ordering reads: with
no prior mastery it is always the first closable skill. Had brain mastery
moved by another path, the reach would still have ended at the lead pack (183
across the tutors). For nine tutors that one skill was not even a
K-lessons-pack skill. With rotation the route reaches every closable skill of
the exact-K tier (350, of which 328 are the K-lessons packs' skills).

The last column was measured here by composing each skill; its total equals
the 328 lesson skills the coordinator reports as credited in the K ledger. The
ledger itself was not read per tutor. "Closable" is the objective-bound
planner composing a full loop for that skill at STANDARD with level-default
response methods; other functioning levels were not measured here.

## 9. Defect and drift register

| Id | Finding | Reproduction | Status | Owner / suggested fix |
|---|---|---|---|---|
| D-1 | An `unbound` practice serve (and any serve under a `bridge_only` target) stamped the plan target's standard code on evidence rows for a different skill: a learner re-served the grade-3 lesson `ngss.3-LS1-1` under a grade-6/7 goal got a row crediting `MS-LS1-1`; practice on a mastered `6.EE.B.5` credited `6.NS.C.5`. | `k12-7-evidence-scope` tests 3–4 (failed before: `actual 'MS-LS1-1'`, `actual '6.NS.C.5'`) | **fixed** — `lesson-shell.ts:7199-7222`: the standard is credited only when the served lesson taught the target. Old sessions (no `servedRole` / `targetStatus`) keep the previous stamping. | — |
| D-2 | The cells concept template declared no `graphSkillIds`, so its evidence was keyed by the display skill code; the planner's mastered set and prerequisite walk never saw a completed concept lesson. | `k12-7-science-bridge` test 3 (failed before on `masteryAfter` key) | **fixed** — `services/concepts/science-cells-bundle.ts` template `graphSkillIds: [CELLS_TARGET_SKILL_ID]`. Changes the draft bundle's computed digest; in-flight sessions keep their stored lesson and legacy key. | — |
| D-3 | The hub ignored the approved revision's `academicPlacements`: it showed a grade-6 next lesson where the serve planned grade 3. | `k12-7-readiness-prepare-parity` "D-3" (failed before: band `'6'` vs `'3'`) | **fixed** — shared `alignmentWithGovernedPlacements` (`adaptive-lesson-planner.ts:394`), used by the hub (`lesson-shell.ts:1024`). | — |
| D-4 | The hub said `ready` for a learner whose consent was withdrawn (prepare answers `missing_brain / consent_withdrawn`). | same file "D-4" (failed before: `'ready'`) | **fixed** — the hub reads the same governing-profile lookup; `authority_withdrawn` → `locked / consent_required` (`lesson-shell.ts:917-937`). The K lesson gate treats that as not clear (existing `k-lesson-shell-gates` rule). | — |
| D-5 | A prerequisite `teach` decision is retained and labelled (frontier, bridge, goal-card warm-up, planned sessions) but not enacted: the served steps are identical for a learner with gaps and one without; the bundle's prerequisite teaching is unreachable because the bounded-work policy stops at `item-reteach-bound` (3 reteaches) before "representations exhausted" on every step that names a prerequisite. The goal card promises a warm-up the lesson does not contain. | `k12-7-science-bridge` test 3 (pins), `k12-7-evidence-pathways` case 1 (pins); probe over every cells step and signal in the trace run | **open** | pedagogy policy owner + lesson-shell owner. Either compose the frontier's `teach` items into the lesson at prepare (the bundle already carries reviewed-shape teaching + check per prerequisite), or let the policy branch to the prerequisite when the item bound is reached and one is available. Both change approved-pending policy behaviour — not a local fix. |
| D-6 | After a failed check, solve-together reveals the key (`reveal.choiceIndexes`), a guided rehearsal re-asks the same choices, and the re-check re-asks the same item; its pass is recorded independent with full credit. The reveal does not write the exposure ledger. | `k12-7-evidence-pathways` case 3b (pins) | **open** | lesson-shell runtime + educational-measurement owner. Record the root item as exposed when a `support` verdict carries a reveal, so the re-check is labelled guided (as adaptive exposure already is), and re-check on a fresh item where one exists. Shared with the web in-process runtime; changes pinned reteach-ledger semantics. |
| D-7 | A `teacher_assigned` lesson start records the assignment's objective on the session and echoes it, but the planner does not consume it: an assignment for `ccss-math.5.G.A.1` (a reviewed lesson exists) served the generic walk's `6.EE.B.5`, with no response state saying the lesson does not teach the assigned objective. | `k12-7-evidence-pathways` "observation D-7"; receipt `observation-teacher-assigned-objective-not-steering` | **open — intent unknown** | learning-svc assignment entry. If steering is intended: when `objectiveSnapshot.skillIds` names a node of the tutor's graphs, pin it the way `objectiveGraphSkillId` is pinned (≈ 10 lines at `lesson-shell.ts:2079`), and add `entry.objectiveBinding`. Interacts with the tenant teacher-alignment policy (BX06). |
| D-8 | A fresh independent item inserted because the current item was exposed is itself labelled guided: its step id is rooted at the exposed item (`<root>~aN-fresh-check`, `packages/lesson-shell/src/adaptive-insertion.ts:210`) and exposure is tested by root id. The one item that exists to give independent evidence cannot give it. | `k12-7-evidence-pathways` case 3b′ (pins) | **open** | `@aivo/lesson-shell` owner (not in this agent's scope; the service consumes the built package). Give the inserted fresh item its own root (e.g. `<freshId>~aN`). A service-side bypass was rejected: several writers feed the exposure ledger, so it could count an item exposed after insertion as independent. |
| D-9 | The answer route does not re-check authority: with consent withdrawn mid-session, resume is blocked but an already-open session still accepts and scores an answer. | `k12-7-replay-recovery` test 4 (pins) | **open — policy decision** | learning-svc + privacy owner. Check the governing-profile lookup on `/answer` and `/complete` and answer a typed `409 authority_withdrawn` (saved work kept). |
| D-10 | An adult observation on a plan segment with no mastery criterion (probe/check, concept, context, worked example, reflection) fails outcome contract validation (`422 outcome_invalid: insufficient_mastery_signal`), refusing the whole outcome request; on a criterion segment the same observation is accepted. | `k12-7-agent-plan-paths` case 4 (pins) | **open** | tutor-svc outcome contract owner. Either accept adult observations as supported context on any segment (the summary already never counts them) or refuse them with a specific typed code before composing. Off in production with the agent path. |
| D-11 | The hub cannot project required-support unavailability: `support_not_ready` is in the readiness vocabulary and never emitted. | `k12-7-readiness-prepare-parity` test 3 (named limit) | **open** | learning-svc readiness. Needs the client's capabilities on the hub request. |
| D-12 | The hub labels a cell `practice_only / objective_unaligned` where the serve delivers a bound prerequisite bridge (`lessonGoal.kind: "objective"`, `role: "bridge"`); the projection does not run the prerequisite walk. Coarse agreement (hub serves ⇔ prepare serves) holds and is pinned by `b01-lesson-readiness.integration`. | `k12-7-science-bridge` test 2 receipt | **open** | learning-svc readiness: run the walk (or at least the bridge-template check) in the projection. |
| D-13 | An `unbound` practice goal card still carries the plan's bridge warm-up, `bridgeKind` and `plannedSessions` for an objective the lesson does not teach (`lesson-shell.ts:4155-4199`). | receipts `case3a-strong-evidence-advances`, `case7-evidence-scope-unbound-validated` | **open** | learning-svc prepare: emit the bridge trace only for bound serves. Small; not done because no failing acceptance test was written for it. |
| D-14 | Resuming under a newer assignment revision: the resume offer for the in-flight session does not say it belongs to the older revision. | `k12-7-replay-recovery` test 3 receipt | **open — observation** | learning-svc assignment entry: add the session's `assignmentVersion` to the `resume` block. |
| G-K1 | No production caller assigns an objective to a K lesson (§7). | — | **open** | see §7. |

K-lesson objective changes made in K12-7 (not defects of this trace's making,
but behaviour changes to review): rotation (`routes/learningPlan.ts:543-578`,
`:721-745`; `routes/kLessons.ts:411-465`) and the service-assigned objective
(`routes/kLessons.ts:654-688`). The first K lesson for a learner is unchanged
(the lead pack's first closable skill); every existing `k-lessons-route` test
passes.

## 10. Acceptance matrix

`E:` existing test. `N:` new K12-7 test. Files are under
`services/learning-svc/tests/` or `services/tutor-svc/tests/` unless a path is
given.

| # | Case | Proven by | Not proven (reason, owner) |
|---|---|---|---|
| 1 | Same grade, same objective, different evidence → different valid paths; both reach independent evidence for the correct skill | N: `k12-7-evidence-pathways` case 1 (reviewed: Nova grade 10, `HSF.BF.A.1`); N: `k12-7-science-bridge` test 3 (draft cells, entry-check evidence). E: `a05-prerequisite-walk-planner` (planner level), `golden-path-adaptive` | **Content difference**: the recorded pathway differs; the served steps do not (D-5). Owner: pedagogy policy + lesson shell. |
| 2 | Grade 7 science, grade 5 prerequisite gap | Exact case typed unavailable — N: `k12-7-science-bridge` test 1 (shell), `k12-7-agent-plan-paths` "exact case" (tutor). Bridge-and-return on the closest reviewed slices — N: `k12-7-science-bridge` test 2 (shell: grade-7 target kept, edge `MS-LS1-1.g6 → 3-LS1-1`, prerequisite taught and checked, plan returns), `k12-7-agent-plan-paths` "closest reviewed science slice" (tutor: `HS-PS3-1 ← HS-PS2-1`, bridge returns to target). Remove edge/activity → typed — N: `k12-7-agent-plan-paths` "remove the activity or the edge"; E: `adaptive-teaching-prepare.integration` B3 (no content), `a05-prerequisite-walk-planner` (unresolved reference) | **The exact journey**: no reviewed grade-7 science objective with a grade-5 prerequisite edge and reviewed prerequisite content exists. Six grade-7 nodes (`ngss.MS-PS2-2.g7`, `ngss.MS-LS2-4.g7`, `aivo.science.7.*` ×4): none has a direct grade-5 prerequisite; no authored Spark lesson above grade 3; `science-6-8-fall-2026` closes no loop; the cells bundle is a draft with grade 6/4/3/1 prerequisites. On the shell the return to the goal is labelled practice (no goal lesson). Owner: curriculum content (`packages/content-pack`, lesson-shell templates) and the cells bundle reviewer. |
| 3 | Strong evidence → advance / stretch; failed check → reteach + another form; stale → retention check | Advance — N: `k12-7-evidence-pathways` case 3a; E: `b11` B11-6, `b01-lesson-readiness.integration` "returning learner". Failed check → reteach — N: case 3b; E: `lesson-shell-c04-fix3-adjust-slot` "positive", `lesson-shell-c03-probe-narrated-check-recheck`. Stale → re-selected + adult retention action — N: case 3c; E: `r07-skill-evidence-state` | **Stretch task**: no route serves an above-grade stretch task; only the refusal of an unauthorized above-grade target is proven (E: `packages/pedagogy/src/__tests__/bx06-objective-binding.test.ts`). **Another form**: the standard re-check is the same item (D-6); the fresh item on the draft bundle is served but mislabelled (D-8). **Retention check**: named and dated for adults, not scheduled, no distinct activity. Owners as in §9. |
| 4 | Pre-K: observation changes next play; declined / prompted keep status; parent observation attributable | Tutor-svc side — N: `k12-7-agent-plan-paths` case 4 (independent, partner-assisted, not-observed on the real outcome route; parent observation recorded, audited to the adult, no ladder record). E: `prek-probe-observations.test` (prompted derivation, drain), `learning-plan-route.test` (adult observations never independent). Next play recommendation — E (other agent's, cited not duplicated): `services/assessment-svc/test/prek-observation-evidence.test.ts` "next steps: only unobserved protocols…", "db: recording is adult-only and relationship-bound…" | **Prompted on the route**: hints reach a ladder record only from lesson-shell sibling rows; not driven through a route here. **End to end in production**: the producer sits behind the agent path (off). D-10 limits where a parent observation is accepted. Owner: tutor-svc outcome contract; assessment-svc agent for the recommendation. |
| 5 | Exact objective at K, middle band, high school reaches a reviewed loop; incomplete objective / unsupported response mode typed through prepare AND readiness | N: `k12-7-readiness-prepare-parity` tests 1–3 (routes: `GET /api/learning/lesson-shell/tutors`, `POST …/prepare`, `POST …/:sessionId/answer`, `POST …/:sessionId/complete`). K pack route — N: `k12-7-k-lessons-objective` (routes: `POST /api/tutor/k-lessons/open`, `…/steps/:stepId/answer`, `…/complete`): rotation, service-assigned exact objective, the ten K-anchored band objectives planned from their own grade's pack when service-assigned, body never selects. E: `k-lessons-route.test`, `b23-honest-grade-serving`, `studio-authored-only-prepare.integration` | **Readiness for an unsupported response mode**: prepare types it; the hub cannot (D-11). **K-anchored band standard delivered to a learner**: with the K12-7 packs registered the route plans each of the ten when a service caller assigns it, but no production caller assigns one (G-K1), so no kindergarten learner is served them. Release qualification is scoped to the routes named; the lesson shell's loop is a template, not a pack. |
| 6 | Replay → one effect; pause/resume on the same content version, later session newer; assignment revision; permission change; no double credit; stale retry cannot overwrite | E: `b11` B11-1/B11-2 (completion once, projections once), `lesson-shell-c04-probe-attempt-keys`, `lesson-shell-c04-probe-concurrent-writers`, `lesson-shell-c04-probe-replay-siblings`, `lesson-shell-answer-receipts`, `lesson-shell.test` "pause → resume", `d05-assignment-entry`, `r2-entry-integrity`, `pv-supports` P12/P13/P03, `pf-evidence-lifecycle.db` Q05/Q10/Q12 (tutor). N: `k12-7-replay-recovery` (content-version binding across a newer template version; stale retry; assignment revision recovery; consent withdrawn and restored; unrelated adult 404) | **Authority on `/answer`** (D-9). The newer "approved version" is a synthetic in-process template version (no content-approval workflow exists for authored templates). |
| 7 | Production-mode flags: matching / mismatching objective, no eligible activity, incomplete phases, expiry, draft eligibility, later-ineligible prepared content — typed from prepare and readiness; practice/draft/generic-band results carry the right scope and label | N: `k12-7-evidence-scope` (target / bridge / unbound scope of evidence, D-1), `k12-7-readiness-prepare-parity` (incomplete objective, draft denied, required support, governed placement, withdrawn authority), `k12-7-agent-plan-paths` (incomplete phases → `no_usable_content`; agent gate). E: `a01-serving-qualification` (record vs enforce), `b23` C1/C2, `lesson-shell-quarantine`, `replan-route` (draft pin later denied → explicit recovery), `pf-evidence-lifecycle.db` Q12 (withdrawn pack version), `boot-env.test` | **Expiry**: no expiry of prepared lesson-shell content exists beyond the 7-day resume window (E: `lesson-shell.test`); a quarantine after prepare is typed on resume (`contentStatus`) — the resume-after-quarantine route path was not driven by a new test (E covers the scope math only). **Enforce mode in production**: not the committed configuration; the behaviour is proven at unit level only (`a01`). **Draft evidence label**: evidence rows carry no draft marker — only the session / plan row do. Owner: learning-svc. |

## 11. Not traced

- brain-svc: the curriculum-context resolver, the mastery fold, the scaffold
  adjudication, and whether tutor outcomes or K summative observations ever
  reach `brain_states.mastery_levels`.
- `resolveInstructionalTarget`'s internal precedence ladder; `deriveMission`.
- tutor-sdk `planSession` and the surface-submit receipt writer
  (`routes/surfaceSubmit.ts`) — agent outcome tests seed receipt rows.
- The turn orchestrator (`agent/orchestrator.ts`) and the eval gate's scorecard
  verification.
- What opens a tutor retention review (`next_review_at` is written; its reader
  was not found in the routes read).
- Web and mobile clients (which routes they call, and when).
- assessment-svc placement and Pre-K observation internals (another agent's).
