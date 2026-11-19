# Backend Handoff — Deterministic Selection, Scoring, Exposure & Evidence Policy

> **Target Owners**: `services/learning-svc`, `@aivo/lesson-shell`, and `@aivo/scoring` services owners.
> **Machine-Readable Vectors**: [`deterministic-test-vectors.json`](./deterministic-test-vectors.json)
> **Runnable Contract Test Suite**: [`scripts/curriculum/__tests__/backend-handoff-vectors.test.mjs`](../../../scripts/curriculum/__tests__/backend-handoff-vectors.test.mjs)

---

## 1. Core Invariants Enforced by `@aivo/lesson-shell` & `services/learning-svc`

1. **Today Launch vs. Assigned Objective Agreement**:
   - Whether a learner enters via Today (`POST /api/learning/lesson-shell/prepare` from Today's primary action) or an explicitly assigned objective, both routes resolve the **exact same `targetSkillId` and `courseScope`** when `objective.targetSkill.id` is bound.
   - Mastery updates credit ONLY the skill actually demonstrated (`boundSkillId`); a prerequisite bridge (`objectiveBinding: "bridge"`, e.g., `ngss.5-PS1-1` for a Grade 7 learner on `aivo.sci.g7.ecosystems-matter-energy`) NEVER promotes target-grade mastery.
2. **Same-Grade Course Isolation (High School & Electives)**:
   - Two learners enrolled in the exact same chronological grade MUST be routed strictly by their assigned course/objective:
     - Grade 11 Learner A (Calculus assigned → `aivo.math.11.derivative-as-limit`) selects `nova.derivative-as-limit.v1` (`courseAssignmentStatus: "elective_when_assigned"`).
     - Grade 11 Learner B (Algebra II / Precalculus assigned → `ccss-math.HSF.IF.B.4` or other non-Calculus skill) MUST NOT receive `nova.derivative-as-limit.v1`.
     - Grade 12 Learner A (AP Statistics assigned → `aivo.math.12.two-sample-inference`) selects `nova.two-sample-inference.v1`; Grade 12 Learner B in Calculus or Quantitative Reasoning retains their assigned pathway.
     - Grade 9 `nova.linear-functions.v1` carries explicit `courseScope` (`Algebra I`, `Integrated Math I`, `assigned_course_required`).
3. **Conservative Review & Rollout Gates (Fail Closed)**:
   - `AIVO_FEATURE_SCORED_LESSONS=false` by default in production; `AIVO_DRAFT_CONCEPT_CONTENT` denied in production.
   - Until every required human specialist group approves the current SHA-256 digest in `learning_content_reviews`, ALL 6 `scored-lesson/v1` lessons and `bundle.science.ecosystems.matter-energy` serve as **`practice_only`** (zero graph mastery promotion, zero level movement).
   - Opening the feature flag alone NEVER promotes an unreviewed `draft_pending_review` digest to scored graph evidence.
4. **Exposure, Audio-Exposure & Fresh-Recheck Policy**:
   - Guided, reteach, and practice steps (`scoredLessonPracticeFor(templateId, stepId) !== null`) NEVER award independent mastery credit.
   - On decoding/phonics objectives (`readAloudScope: "directions_only"`, e.g., `sage.self-correct-with-context`), reading directions aloud preserves independence; reading the target word aloud records audio exposure (`markItemAudioExposed`) on its dedicated ledger without corrupting the general answer-exposure ledger, requiring a fresh unexposed reserve form (`~recheck`) for independent decoding evidence.
   - After a misconception + reteach branch (`misconceptionReteach`), independent evidence MUST come from an unexposed reserve recheck form (`scoredLessonFreshChecks`), never by re-scoring the exposed guided item.
   - Delayed retention checks come exclusively from `scoredLessonDelayedForms` after the retention interval.
5. **Legacy Session Identity, Retries & Idempotency**:
   - Every historical template ID and all 6 scored-lesson template IDs resolve cleanly via `getTemplateById(id)` so active/archived sessions remain replayable and reversible even when new versions land or feature gates toggle off.
   - Duplicate/retried answer submissions with identical `(sessionId, stepId, attemptNumber)` must remain idempotent (never double-apply `masteryDelta`).
6. **Access Barriers vs. Misconceptions**:
   - When audio, pen/canvas, switch, or AAC input is unavailable (`access_barrier`), the backend MUST record `status: "access_barrier_paused_or_rerouted"`, preserve zero-penalty attempt counts (`priorAttempts` unchanged), NEVER emit a misconception ID, and offer the construct-equivalent alternate mode (e.g., `keyboard_relationship_editor` or `aac_structured_statement_builder` for `ec-model-pond-transfer`).
7. **Observation-Only, Private Reflection & SLP Boundaries**:
   - **Pre-K (`prek_observation`)**: Records 4-state adult observation (`independent | prompted | partner_assisted | not_observed`); only `independent` indicates demonstration; NEVER generates numeric placement or failure records for `not_observed`.
   - **Harmony Private Reflection**: Excluded from generic mastery scoring and excluded from tenant-wide analytics.
   - **Echo Speech vs. Language**: AAC selection attests language formulation/self-advocacy only—NEVER attests phonological/articulation speech production.

---

## 2. Deterministic Vector Coverage Matrix (`deterministic-test-vectors.json`)

All **14 deterministic vectors** below are executed directly against compiled `@aivo/lesson-shell` runtime code and `SCIENCE_ECOSYSTEMS_BUNDLE` in `scripts/curriculum/__tests__/backend-handoff-vectors.test.mjs`:

| Vector ID | Scenario | Runtime Surface Exercised |
| --- | --- | --- |
| `V01-today-vs-assigned-agreement` | Today launch and explicit assignment agree on exact bound skill (`csta.2-AP-17` G8 Coding) | `selectLesson` |
| `V02-same-grade-different-hs-courses` | Two Grade 11 learners (Calculus vs non-Calculus) & two Grade 12 learners (AP Statistics vs non-Stats) receive distinct course-scoped selections | `selectLesson`, `courseScope` |
| `V03-gate-off-practice-fallback` | Rollout gate off (`scoredLessons: false`) falls back cleanly without serving scored evidence | `selectLesson` |
| `V04-independent-vs-guided-evidence` | Guided/reteach/practice steps return `{ mode: "guided" }`; independent/transfer/recheck/delayed return `null` (eligible for independent scoring when reviewed) | `scoredLessonPracticeFor`, `scoredFormFor`, `scoreAnswer` |
| `V05-misconception-reteach-fresh-recheck` | Wrong boundary choice on G8 Coding returns specific `misconceptionId`, neutral hint without key leak, triggers reteach, and pairs with unexposed reserve recheck (`db-recheck-battery`) | `scoreAnswer`, `scoredLessonFreshChecks`, `rootItemId` |
| `V06-ef-untimed-multiple-defensible-plans` | G10 Executive Function (`compass.replan-on-constraint`) scores planning quality, keeps `abandoned_core_goal` / `rebuilt_unaffected_steps` / `ignored_constraint_or_tradeoff` separate, and preserves acceptable variant rubric metadata | `scoreAnswer`, `COMPASS_REPLAN_CONSTRAINT` |
| `V07-aid-directions-vs-decoding-audio-exposure` | Reading G1 `directions_only` preserves independence while `markItemAudioExposed` isolates target-word audio exposure from general exposure | `markItemAudioExposed`, `isItemAudioExposed`, `isItemExposed` |
| `V08-wire-projection-strips-keys-and-reserves` | `projectLessonForClient` strips `correct`, `misconception`, `feedbackRight`, and all reserve IDs across all 6 scored lessons | `projectLessonForClient` |
| `V09-legacy-session-resolution` | Legacy band templates (`nova.right-angles.v1`, `nova.balance-equations.v1`, `nova.linear-functions.v1`) and all 6 scored lessons resolve by ID | `getTemplateById` |
| `V10-nova-band-no-answer-leak-composition` | `composeLesson` + `teaching-isolation` keeps `nova.balance-equations.v1`, `nova.right-angles.v1`, and `nova.linear-functions.v1` free of leaked/repeated answers | `composeLesson`, `getTemplateById` |
| `V11-retry-and-duplicate-attempt-determinism` | Repeated calls to `scoreAnswer` with identical `(step, answer, priorAttempts, hintsUsed)` are pure/deterministic and never mutate step state | `scoreAnswer` |
| `V12-access-barrier-equivalent-modes` | Audio/pointer unavailable on Grade 7 ecosystems pond task routes to `keyboard_relationship_editor` / `aac_structured_statement_builder` (`requiresPointerDrag: false`) without misconception penalty | `SCIENCE_ECOSYSTEMS_BUNDLE` |
| `V13-pending-human-review-stays-draft` | All 6 scored lessons + `SCIENCE_ECOSYSTEMS_BUNDLE` remain `draft_pending_review` in work-order/registry with matching SHA-256 digests | `work-order.json`, `SCIENCE_ECOSYSTEMS_BUNDLE` |
| `V14-observation-only-prek-boundary` | Pre-K work-order paths enforce `prek_observation` 4-state ladder (`independent`, `prompted`, `partner_assisted`, `not_observed`) and never emit numeric placement | `work-order/math.json` |
