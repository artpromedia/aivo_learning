# 02 — Canonical Data Model (Gate 2)

- **Plan gate:** Gate 2 of [plan.md](./plan.md) — "Specify LearnerProfile, SkillState, LessonDefinition, LessonRun, Step, EvidenceRecord, AdaptationDecision, and SafetyEvent. Exit: versioned JSON schemas, ownership, retention rules, and migration plan approved."
- **Method:** every claim about existing code below is grounded in a file/line read during this pass. Statuses follow the same discipline as the [Adaptive-Learning Correction Initiative audit](../adaptive-learning/adaptive-learning-audit.md): nothing is credited on the strength of type definitions or prompt text alone.
- **Builds on, never duplicates:** the Correction Initiative already delivered the three-concept contracts (`packages/pedagogy/src/adaptive/types.ts`), four adaptive tables (migration `0151`, `packages/db/src/schema/adaptive.ts`) and their planner (`services/learning-svc/src/services/adaptive-lesson-planner.ts`). This document maps the plan's eight entity names onto those artifacts and onto the lesson-shell runtime, and proposes new shapes **only** where nothing exists. Cross-reference: [adaptive-profile-schema.md](../adaptive-learning/adaptive-profile-schema.md), [mastery-model.md](../adaptive-learning/mastery-model.md), [adaptive-lesson-planner.md](../adaptive-learning/adaptive-lesson-planner.md).
- **Schemas:** eight JSON Schema (draft 2020-12) files in [`docs/structured-adaptive-lessons/schemas/`](./schemas/), each with `$id`, a `version: "1.0.0"` const, and an `x-status` marker.

**Status legend**

| Status | Meaning |
|---|---|
| EXISTS | A single repo artifact is the entity; the schema describes it faithfully (`x-status: canonical-existing`). |
| PARTIAL / COMPOSITE | The fields exist but are scattered across artifacts, or the entity exists with named gaps (`x-status: canonical-composite`). |
| PROPOSED | No repo counterpart. The schema is a **decision to be signed**, not a description of reality (`x-status: proposed`). |

## 0. Entity → repo reality overview

| Plan entity | Status | Canonical repo counterpart | Schema |
|---|---|---|---|
| LearnerProfile | EXISTS | `learner_adaptive_profiles` row (`packages/db/src/schema/adaptive.ts:20-54`) + `LearnerAdaptiveProfile` (`packages/pedagogy/src/adaptive/types.ts:98-112`) | [learner-profile.schema.json](./schemas/learner-profile.schema.json) |
| SkillState | EXISTS (flag-gated) | `learner_skill_mastery` row (`packages/db/src/schema/learner-skill-mastery.ts:12-39`) | [skill-state.schema.json](./schemas/skill-state.schema.json) |
| LessonDefinition | COMPOSITE | `lessonSchema` body (`packages/lesson-shell/src/types.ts:128-167`) + `LessonTemplate` envelope (`types.ts:449-458`) + `generated_lesson_scripts` (`packages/db/src/schema/lesson-shell.ts:50-77`); **no objective FK** | [lesson-definition.schema.json](./schemas/lesson-definition.schema.json) |
| LessonRun | PROPOSED | Composes over `lesson_sessions` + `session_data.lessonShell` + `adaptive_lesson_plans`; no unified run entity exists | [lesson-run.schema.json](./schemas/lesson-run.schema.json) |
| Step | EXISTS | `stepSchema` (`packages/lesson-shell/src/types.ts:76-125`) | [step.schema.json](./schemas/step.schema.json) |
| EvidenceRecord | EXISTS | `adaptive_mastery_evidence` row (`packages/db/src/schema/adaptive.ts:98-128`) | [evidence-record.schema.json](./schemas/evidence-record.schema.json) |
| AdaptationDecision | EXISTS | `adaptive_explainability_events` row (`packages/db/src/schema/adaptive.ts:135-156`) | [adaptation-decision.schema.json](./schemas/adaptation-decision.schema.json) |
| SafetyEvent | PROPOSED | Nothing lesson-run-scoped; nearest artifacts are model-scoped or jsonb-only (section 8) | [safety-event.schema.json](./schemas/safety-event.schema.json) |
| Binding envelope | PROPOSED | Nothing carries it today (section 10) | `$defs/BindingEnvelope` in [lesson-run.schema.json](./schemas/lesson-run.schema.json) |

Vocabulary note: the plan's names are adopted as **aliases onto existing names**, not renames. `LessonRun` ↔ `lesson_sessions` row, `EvidenceRecord` ↔ `adaptive_mastery_evidence`, `AdaptationDecision` ↔ `adaptive_explainability_events`, `LearnerProfile` ↔ `learner_adaptive_profiles`, `SkillState` ↔ `learner_skill_mastery`. No table rename is proposed anywhere in this document.

---

## 1. LearnerProfile — EXISTS

The plan's LearnerProfile is the Correction Initiative's canonical profile, already committed as contract **and** table **and** writer:

- Contract: `LearnerAdaptiveProfile` (`packages/pedagogy/src/adaptive/types.ts:98-112`), with `DomainPlacement` (`:30-41`), `AccessProfile` (`:53-67`), `CognitiveLearningProfile` (`:69-78`), `AccommodationEntry` (`:80-89`), `PrerequisiteGap` (`:91-96`), `EvidenceSource` (`:20-24`).
- Table: `learner_adaptive_profiles`, append-only versioned — a revision inserts `profileVersion + 1`, prior rows keep their evidence forever (`packages/db/src/schema/adaptive.ts:2-13,20-54`).
- Writer: `composeAdaptiveProfileRow` / `writeAdaptiveProfile` (`services/assessment-svc/src/services/adaptive-profile-writer.ts:135,226-235`), wired at baseline finalize (`services/assessment-svc/src/routes/baseline-run.ts:373-385`). This closes the "committed schema with no writer" gap the audit recorded at its close (`docs/adaptive-learning/adaptive-learning-audit.md`, R02).

| Plan concept | Repo field / column | Citation |
|---|---|---|
| Stable identity + version | `learner_id`, `profile_version` (append-only) | `packages/db/src/schema/adaptive.ts:25-26` |
| Grade-level objective anchor | `enrolled_grade`, `target_curriculum_grade` (distinct columns, never derived from access) | `adaptive.ts:27-28` |
| Per-domain placement incl. supported level | `academic_placements` jsonb = `Record<subjectKey, DomainPlacement>` with `currentIndependentLevel` / `currentSupportedLevel` / `confidence` | `adaptive.ts:31-32`; `types.ts:30-41` |
| Stable accommodations | `accommodations` jsonb = `AccommodationEntry[]`; `required: true` entries never auto-faded | `adaptive.ts:37-38`; `types.ts:80-89` |
| Access needs (how, not what) | `access_profile` jsonb = 13-field `AccessProfile` | `adaptive.ts:33-34`; `types.ts:53-67` |
| Cognitive/EF profile | `cognitive_profile` jsonb (contract name `cognitiveAndLearningProfile`) | `adaptive.ts:35-36`; `types.ts:108` |
| Provenance | `evidence_provenance` jsonb = `EvidenceSource[]`, `revision_reason` (`baseline\|lesson_evidence\|adult_edit\|rebuild`) | `adaptive.ts:41-44` |

**Known limits (documented, not fixed here):** legacy fragments still exist and are still read by other paths — `learners.grade_level`/`functioning_level` (`packages/db/src/schema/learners.ts:30-31`), `brain_states` jsonb, `learner_profiles`, `learner_accessibility_prefs` (`learners.ts:93-99`). Reader adoption of the canonical row is partial; the lesson planner still assembles its inputs from `brain_states` + `learner_profiles` (`services/learning-svc/src/routes/lesson-shell.ts:557-582`). Consolidating readers is M2 work, not a schema question.

**Ownership:** `assessment-svc` writes (baseline finalize); readers to converge on it in M2.
**Retention/DSR:** see section 12 — **not currently covered** by any governance subscriber.

---

## 2. SkillState — EXISTS (flag-gated)

One row per (learner, skill), owned by mastery-svc's BKT model. The table's own doc comment declares it the system of record replacing `brain_states.mastery_levels` (`packages/db/src/schema/learner-skill-mastery.ts:3-10`).

| Plan concept | Repo field / column | Citation |
|---|---|---|
| Mastery probability | `p_mastery` (BKT posterior, 0..1) | `learner-skill-mastery.ts:21-22` |
| Ability estimate feeding delivery level | `theta` = logit(pMastery) → `deliveryLevelFromTheta` | `learner-skill-mastery.ts:23-24` |
| Confidence / evidence volume | `n_obs`, `p_init` (cold-start prior kept for explainability) | `learner-skill-mastery.ts:25-27` |
| Trend | `last_trend` (`rising\|stable\|declining`), `recent_p` window | `learner-skill-mastery.ts:28-30` |
| Model provenance | `model_version` (default `bkt-v1`) | `learner-skill-mastery.ts:31` |
| Observation ledger (idempotent) | `mastery_observations`, unique `event_id` | `learner-skill-mastery.ts:46-63` |

**Known limits:** (1) the store is behind `AIVO_MASTERY_MODEL_ENABLED`, default OFF (`docs/adaptive-learning/adaptive-learning-audit.md` §2.3); (2) the lesson sequencer's mastered-set input is still `lesson_sessions.masteryAfter >= 70`, not this table (`services/learning-svc/src/routes/lesson-shell.ts:539-544`); (3) per-learner **misconception** state has no persistence anywhere — the plan's "classify misconception" (Interpret stage) currently has only a 6-entry static catalog in subject-brain-svc and free-text evidence notes (discovery digest, learner-data area). A misconception entity is deliberately **not** proposed in v1; it is listed as an open decision in section 13.

**Ownership:** `mastery-svc` (Python; Drizzle-defined, SQLAlchemy-mirrored).
**Retention/DSR:** not covered by any governance subscriber (section 12); mastery-svc has no erase/export code (grep over `services/mastery-svc/src` for erase/governance/delete: no hits).

---

## 3. LessonDefinition — COMPOSITE

Everything the plan wants in a LessonDefinition exists, but as three scattered artifacts and **without an objective FK**:

| Piece | What exists | Citation |
|---|---|---|
| Lesson body + invariants | `lessonSchema` zod: title/objective/why/already/byEnd/skillCode/steps(≥3)/nextUp/homeworkTie; superRefine enforces welcome-first, reflect-step required, ≥1 scored step, mcq/guided correct-choice, order items+answer | `packages/lesson-shell/src/types.ts:128-167` |
| Authored envelope | `LessonTemplate` {id, tutorSlug, version, skillCode, difficultyBand, lesson} — exactly one authored on-grade script per tutor in `packages/lesson-shell/src/templates/` | `types.ts:449-458` |
| Generated envelope | `generated_lesson_scripts` row keyed by (tutorSlug, skillCode, gradeTarget, deliveryLevel) with `model`, `quality_log`, human-retirable `status` (`active`/`retired`, no deploy needed) | `packages/db/src/schema/lesson-shell.ts:50-77` |
| Validation-or-discard | generated output is `lessonSchema`-validated and discarded (never patched) on failure; every failure serves the authored template and logs `fallback_lesson_used` | `services/learning-svc/src/routes/lesson-shell.ts:592-632` |

**What does not exist:** a per-objective lesson library. Objectives live as free text inside the body (`lesson.objective`) plus the adult-facing `skillCode` string; the never-lowered `CurriculumTarget` is resolved per-session and persisted per-session (`adaptive_lesson_plans.target_standard`, `packages/db/src/schema/adaptive.ts:72-73`), not attached to the definition. The schema therefore carries one PROPOSED field, `objectiveId`, and the decision in section 13 is whether it equals the skill-graph `skillId` (already the id space of `adaptive_mastery_evidence.skill_id`) or a new objective table fed by curriculum-svc.

**Migration note:** no data migration needed — the schema describes existing shapes. Materializing authored templates into a definitions table (so authored and generated definitions share one store and one `status` lever) is an M1 implementation option, not required by this gate.

**Ownership:** authored bodies — `packages/lesson-shell` (code-reviewed content); generated rows — `learning-svc` (`lesson-script-generator`), content produced by `ai-svc` behind `AIVO_FEATURE_GENERATED_LESSONS` (`packages/feature-flags/src/enterprise-flags.ts:42`, default false in k8s per the flag registry / audit).
**Retention/DSR:** content, not learner data — `generated_lesson_scripts` carries no learner id (`lesson-shell.ts:50-66`); out of DSR scope. Retirement lever is the `status` column.

---

## 4. Step — EXISTS

The plan's Step is the lesson-shell `stepSchema`, executed unmodified by the durable machine. The JSON schema is a field-faithful conversion; see [step.schema.json](./schemas/step.schema.json) for the full field-by-field citations.

| Plan concept | Repo field | Citation |
|---|---|---|
| Step identity | `id` (unique within lesson; the `step_id` in events and idempotency ledger) | `packages/lesson-shell/src/types.ts:77`; `machine.ts:99-106` |
| Runtime phase | `stage` ∈ ready/learn/guided/practice/show/reflect | `types.ts:20,78` |
| Interaction type | `kind` ∈ 10 kinds; scored = mcq/guided/order/speak/exit | `types.ts:23-34,171-173` |
| Multimodal content | `visual` (bars/sentence/scene), `chunks`, `readAloud`, `micSeed` | `types.ts:52-73,86-99,117-118` |
| Access-level variants | `simplePrompt`, `reduced` (choice subset), `hints` (≤3 ladder) | `types.ts:82-92,103-104` |
| Difficulty & evidence markers | `difficultyTier` (support/core/challenge), `isCheck`, `masteryDelta` (0–25) | `types.ts:109-124` |

**Plan-phase mapping (decision to sign, not fact).** The plan's ORIENT → ACTIVATE → MODEL → GUIDED PRACTICE → CHECK → ADAPT/RETEACH → INDEPENDENT PRACTICE → REFLECT/EXIT does not exist in code. The honest mapping onto the persisted 6-stage enum:

| Plan phase | Existing counterpart | Nature |
|---|---|---|
| ORIENT | `ready` stage (welcome/checkin kinds) | stage |
| ACTIVATE | `lesson.already` ("You already know…") | **content field, not a runtime state** (`types.ts:133-134`) |
| MODEL | `learn` stage (teach kind) | stage |
| GUIDED PRACTICE | `guided` stage | stage |
| CHECK | `isCheck: true` steps + `show` stage | flag + stage |
| ADAPT/RETEACH | **no state.** Mechanics only: hint ladder, solve-together, challenge-step trim after 2 supports (`services/learning-svc/src/routes/lesson-shell.ts:230-238`), scaffold-rung composition | missing |
| INDEPENDENT PRACTICE | `practice` stage | stage |
| REFLECT/EXIT | `reflect` stage + `exit` kind | stage + kind |

Renaming the persisted stage enum would break stored `session_data` lessons (7-day resume window, `packages/lesson-shell/src/machine.ts:15,63-69`). Recommendation carried to Gate 1/3: keep the persisted enum, add a **translation layer** for plan-phase reporting, and introduce ADAPT/RETEACH as machine behavior (step insertion/branch-back), not as an enum migration.

**Ownership:** step content per LessonDefinition ownership; step execution/scoring — `learning-svc` + web BFF via the shared pure engine (`packages/lesson-shell/src/machine.ts`, `score.ts`).
**Retention/DSR:** steps are content; learner responses to steps live in `LessonShellState.outcomes` and `lesson_shell_events` (section 5/12).

---

## 5. LessonRun — PROPOSED (composes over existing tables)

**No unified run entity exists.** Reality today:

- The live runtime writes `lesson_sessions` with the durable `LessonShellState` inside `session_data.lessonShell` (`packages/db/src/schema/learning.ts:34-67`; write at `services/learning-svc/src/routes/lesson-shell.ts:661-690`).
- The adaptive plan for the run is a separate row joined by `lesson_session_id` (`packages/db/src/schema/adaptive.ts:61-90`; write at `lesson-shell.ts:704-724`).
- Per-step events are `lesson_shell_events` (`packages/db/src/schema/lesson-shell.ts:19-38`); the completed-run summary is `lesson_session_summaries` (`lesson-shell.ts:79-99`).
- The web BFF keeps an in-process mirror (`web_lesson_shell_sessions`/`_events`) running the same pure engine (discovery digest, clients area — CONFIRMED verdict).
- A **dead** table family already named `lesson_runs` exists: header references a nonexistent `apps/web-v2`, text PKs/ISO-text timestamps, written only by seed scripts, yet read by parent/admin dashboards and DSR (`packages/db/src/schema/lesson-runs.ts:1-49`; reads in `services/learning-svc/src/routes/governance.ts:36-40`).

| Proposed field | Backfill source | Citation |
|---|---|---|
| `lessonRunId` | `lesson_sessions.id` (identity mapping — every session **is** a run) | `learning.ts:35` |
| `status` | `lesson_sessions.status` enum, kept verbatim | `learning.ts:17-24,44` |
| `mode` | `session_data.lessonShell.mode` / `content_type` | `types.ts:256`; `learning.ts:45` |
| `lessonDefinitionId`, `lessonVersion` | `session_data.lessonShell.templateId` / `.lessonVersion` | `lesson-shell.ts:669-670` |
| `objectiveId` | **PROPOSED FK.** Interim: `adaptive_lesson_plans.target_standard.targetSkillId`, fallback lesson `skillCode`; null for homework and pre-initiative rows | `adaptive.ts:72-73` |
| `objectiveSnapshot` | `adaptive_lesson_plans.target_standard` (CurriculumTarget) | `adaptive.ts:72-73` |
| `adaptiveLessonPlanId`, `plannerVersion` | join today is `adaptive_lesson_plans.lesson_session_id`; `planner_version` = `adaptive-planner/1` | `adaptive.ts:67,71`; `adaptive-lesson-planner.ts:37` |
| `policyVersion` | **PROPOSED concept** — does not exist (section 10) | — |
| `state` | `session_data.lessonShell.state` (LessonShellState, unchanged) | `types.ts:254-281` |
| `masteryBefore/After` | `lesson_sessions.mastery_before/after` | `learning.ts:61-62` |

**Migration plan (to approve):**

1. **Phase A (no schema change):** treat `lesson_sessions.id` as `lesson_run_id` everywhere the plan says "lesson run". Zero migration; the proposed schema validates a view assembled from the three existing tables.
2. **Phase B (view/columns):** add nullable `objective_id` + `policy_version` columns to `lesson_sessions` (or a `lesson_runs_v2` view over sessions ⋈ plans). Backfill `objective_id` from `adaptive_lesson_plans.target_standard.targetSkillId` for sessions that have a plan row; leave null otherwise — no fabricated objectives for historical runs.
3. **Phase C (retire the dead family):** repoint the fixture readers — `services/family-svc/src/routes/parent-dashboard.ts`, `services/admin-svc/src/routes/platform.ts`, `services/learning-svc/src/routes/governance.ts` — from `lesson_runs`/`lesson_interactions` onto `lesson_sessions`/`lesson_shell_events`, then drop the dead tables. Until then parent/admin dashboards can display seed-only data the real runtime never updates (verified: only writers found are `packages/db/src/seed-pilots.ts` and admin test-helpers, per discovery digest mock/stub findings; the governance reader was verified directly this pass).
4. **Not migrated:** the dead family's `text` id convention (`newId("lr")`) and ISO-text timestamps are not carried forward (section 9).

**Ownership:** `learning-svc` (single writer of run state; the web BFF mirror must adopt the same shape or be folded in — flag for Gate 3).
**Retention/DSR:** `lesson_sessions` is erased/exported by learning-svc's governance subscriber (`services/learning-svc/src/routes/governance.ts:87-90,129`); `lesson_shell_events`, `lesson_session_summaries` and the `adaptive_*` rows joined to a run are **not** (section 12).

---

## 6. EvidenceRecord — EXISTS

Canonical: one `adaptive_mastery_evidence` row per (session, skill), written at completion. Bridge skills never credit the standard (`standard_code` null); access barriers are never recorded as low ability (`packages/db/src/schema/adaptive.ts:92-128`; `classifyMasteryOutcome`, `services/learning-svc/src/services/adaptive-lesson-planner.ts:276-291`; write path `persistMasteryEvidence` `:293-331`, called from `services/learning-svc/src/routes/lesson-shell.ts:1269-1308`).

| Plan concept | Repo column | Citation |
|---|---|---|
| Run binding | `lesson_session_id` (= proposed lessonRunId) | `adaptive.ts:104` |
| Skill/standard binding | `skill_id`, `standard_code` (null = bridge), `target_grade` | `adaptive.ts:106-108` |
| Support level | `support_level` = scaffold rung 0..3 in force | `adaptive.ts:109-110` |
| Raw counts | `attempted`, `correct`, `hints_used` | `adaptive.ts:112-114` |
| Honest outcome | `outcome` ∈ 6 states (`MasteryEvidenceOutcome`) | `adaptive.ts:115-116`; `packages/pedagogy/src/adaptive/types.ts:187-193` |
| Confidence | `confidence` = min(0.95, 0.4 + 0.1·attempts) | `adaptive.ts:117`; planner `:328` |
| Modality | `modality` column exists but is written as null by the shell path | `adaptive.ts:111` |

**Parallel ledgers this entity does NOT absorb in v1** (correlation, not consolidation): `tutor_session_evidence` (agent `file_evidence`, ±0.05 clamped nudge — `packages/db/src/schema/learning.ts:183-205`), `mastery_observations` (BKT feed — `learner-skill-mastery.ts:46-63`), `lesson_shell_events` (raw step events). The plan's `evidence_ids` in the binding envelope refers to `adaptive_mastery_evidence.id`.

**Ownership:** `learning-svc`. **Retention/DSR:** not covered (section 12).

---

## 7. AdaptationDecision — EXISTS

Canonical: one `adaptive_explainability_events` row per decision, with three audience summaries (`packages/db/src/schema/adaptive.ts:130-156`; contract `AdaptationExplanation`, `packages/pedagogy/src/adaptive/types.ts:168-176`). Writers verified: planner at prepare (target choice, access decisions, bridge — `adaptive-lesson-planner.ts:158-186,252-267`) and scaffold fade/restore at completion (`services/learning-svc/src/routes/lesson-shell.ts:1236-1255`).

| Plan concept ("Decide" stage / replayability) | Repo column | Citation |
|---|---|---|
| Decision + reason | `decision`, `reason` (free text today) | `adaptive.ts:142-143` |
| Evidence linkage | `evidence_sources` jsonb = `EvidenceSource[]` (provenance descriptors, **not row ids**) | `adaptive.ts:144-145` |
| Confidence | `confidence` | `adaptive.ts:146` |
| Explainability to humans | `learner/parent/teacher_facing_summary` | `adaptive.ts:147-149` |
| Run binding | `lesson_session_id` (nullable — profile-level decisions allowed) | `adaptive.ts:141` |

**Secondary decision ledger (different runtime, not merged):** `tutor_decision_traces` — one row per agent turn with `seq`, `observation_digest`, validated `action`, `decision` (`accepted|rejected:<r>|fallback:<r>|skipped:<r>`), ladder `rung`, `latency_ms` (`packages/db/src/schema/learning.ts:152-181`). It covers the beats/agent path (tutor-svc orchestrator), which has no live lesson-shell consumer today (discovery digest, tutors area — CONFIRMED). When agents enter the lesson runtime (M3), each accepted agent action should ALSO produce an AdaptationDecision row or a superset — Gate 3 decision.

**Named gaps (v1.1 candidates, PROPOSED, not present):** no `step_id` column (decisions are session-scoped); no `policy_version` column (`planner_version` sits one join away on `adaptive_lesson_plans`, `adaptive.ts:71`); `decision` is not a closed vocabulary.

**Ownership:** `learning-svc`. **Retention/DSR:** not covered (section 12).

---

## 8. SafetyEvent — PROPOSED

**Nothing lesson-run-scoped exists.** Verified nearest artifacts, none of which satisfies the plan:

| Existing artifact | Scope | Why it is not SafetyEvent | Citation |
|---|---|---|---|
| ai-svc quality-gate verdicts (gates: `safety`, `pii_leak`, `readability`, `compliance`, `semantic_safety`) | per generated text | persisted only as jsonb blobs (`generated_lesson_scripts.quality_log`, `lesson_content.quality_gate_log`) or discarded with the failed generation; not queryable, no run/step binding | `services/ai-svc/src/ai_svc/services/quality_gate.py:273,291,370,476,231`; `packages/db/src/schema/lesson-shell.ts:64`; `packages/db/src/schema/learning.ts:81` |
| `rai_incidents` | model/tenant | human-reported, model-scoped, no lesson binding | `packages/db/src/schema/responsible-ai.ts:108-125` |
| Responsible-AI audit events `RESPONSIBLE_AI_BLOCKED/REVISED/ESCALATED` | per evaluate call | audit-log entries; the evaluate seam is warn-mode/fail-open from ai-svc (audit R-finding) | `services/responsible-ai-svc/src/lib/audit.ts:25-27`; `routes/evaluate.ts:54-58` |
| tutor-svc safe-chat fallback / RAI gateway | per chat turn | replaces text deterministically; leaves no dedicated safety row | `services/tutor-svc/src/lib/safe-chat-fallback.ts` (path verified via digest CONFIRMED verdict on the policy layer) |

The proposed v1 shape ([safety-event.schema.json](./schemas/safety-event.schema.json)) is the minimal union: `source` (which layer), `gate` (existing gate vocabulary), `action` (blocked / replaced_with_fallback / revised / escalated / discarded_generation / logged_only — each mapped to an existing behavior), `severity`, run/step binding, `contentDigest` (16-hex sha256 prefix, mirroring `observation_digest` — `services/ai-svc/src/ai_svc/agent/loop.py:93-96`; `learning.ts:172`), and version stamps. Raw learner content never lands on the row.

**Migration/backfill:** none required — the entity starts empty at M1. Optional best-effort extraction from `generated_lesson_scripts.quality_log` blobs can seed generation-time events (`contentRef` = script id, `lessonRunId` null); historical chat-path blocks are not reconstructible and should not be fabricated.

**Ownership (to sign):** single writer recommended — the lesson runtime (`learning-svc`) records events reported by ai-svc/responsible-ai-svc verdicts, so the row always carries the run binding. Alternative (each service writes its own) is rejected in draft because ai-svc doesn't know `lesson_run_id` today (section 10).
**Retention/DSR:** must be included in the learner-erase path from day one; carries `learnerId`.

---

## 9. ID conventions

What is actually in use, verified:

| Id | Convention | Citation |
|---|---|---|
| Learner/tenant/session/plan/evidence/decision rows | DB-generated `uuid` PKs (`defaultRandom()`) across `@aivo/db` tables | `learning.ts:35`; `adaptive.ts:23,64,101,138`; `learner-skill-mastery.ts:15` |
| Dead `lesson_runs` family | app-generated opaque `text` ids (`newId("lr")`), ISO-text timestamps — explicitly **not** carried forward | `packages/db/src/schema/lesson-runs.ts:8-19` |
| `step_id` | authored string, unique within a lesson (not globally); joins `Step.id` ↔ `lesson_shell_events.step_id` ↔ `StepOutcome.stepId` ↔ idempotency ledger key | `types.ts:77`; `lesson-shell.ts` (db schema) `:28`; `machine.ts:99-106` |
| `clientEventId` | client-minted idempotency key; unique per (session, step) via the applied ledger and event dedupe | `types.ts:346`; `machine.ts:99-106` |
| `skillId` / `skillCode` | text ids from `@aivo/skill-graphs` nodes / adult-facing codes (e.g. `3.NF.d`); shared id space across `learner_skill_mastery.skill_id`, `adaptive_mastery_evidence.skill_id`, lesson `skillCode` | `types.ts:453-454`; `learner-skill-mastery.ts:19`; `adaptive.ts:106` |
| Tutor identity | 14 canonical keys owned by `packages/billing-entitlements/src/tutors.ts`; `homework` is a mode, not a 15th tutor | discovery digest (tutors, CONFIRMED); `types.ts:451` |
| Version stamps in force | `adaptive-planner/1` (`adaptive-lesson-planner.ts:37`), `adaptive-profile-writer/1` (`adaptive-profile-writer.ts:41`), `lesson-selector/1` (`packages/lesson-shell/src/select.ts:17`), `lesson-composer/1` (`compose.ts:21`), `bkt-v1` (`learner-skill-mastery.ts:31`), ai-svc `PROMPT_VERSIONS` (`services/ai-svc/src/ai_svc/prompts/versions.py:13`) | as cited |

**Conventions adopted for proposed entities:** uuid PKs, `timestamptz` timestamps, camelCase contract fields over snake_case columns (matching `@aivo/db` house style) — with one exception: the binding envelope's wire keys stay snake_case exactly as the plan mandates them.

---

## 10. The binding envelope — PROPOSED

The plan (Contracts section): *"Every AI response must bind to `lesson_run_id`, `objective_id`, `step_id`, `adaptation_reason`, `evidence_ids`, `policy_version`, model/prompt version, and provenance."*

**Verified absent.** Today no AI response carries any of these as a typed contract:

- ai-svc `TurnResult` = kind/action/tool_calls/rationale/fallback_reason/usage only (`services/ai-svc/src/ai_svc/agent/loop.py:84-90`); the turn request likewise carries no run/objective binding (`loop.py:60-75`).
- `lessonRunId` exists **only** session-side in tutor-svc's `AgentSessionState` (`services/tutor-svc/src/agent/orchestrator.ts:87-100`), never echoed through ai-svc requests/responses.
- The lesson shell's chat turn context carries only sessionId/stepId (discovery digest, clients area).
- `policy_version` does not exist as a concept in the lesson pipeline; nearest stamps are `planner_version` (per plan row) and prompt versions (per generation, log/audit only).

The envelope is defined once, as `$defs/BindingEnvelope` in [lesson-run.schema.json](./schemas/lesson-run.schema.json), so every agent-response schema in Gate 3 can `$ref` it. Existing fragments that will populate it: `adaptive_mastery_evidence.id` → `evidence_ids`; `adaptive_explainability_events.decision` vocabulary → `adaptation_reason`; `PROMPT_VERSIONS` → `prompt_version`; `TurnUsage.model` → `model_version`. `policy_version` requires a signed definition (one string naming the adaptation-policy bundle in force for the run) — flagged as a Gate 1/3 dependency.

Required fields are the plan's six; `provenance` distinguishes `deterministic` / `generated` / `generated_cached` / `deterministic_fallback` so the plan's no-blank-chat rule is auditable per response (existing precedent: `fallback_lesson_used`, `services/learning-svc/src/routes/lesson-shell.ts:624-632`).

---

## 11. Ownership matrix

| Entity | Writer (single) | Readers today | Notes |
|---|---|---|---|
| LearnerProfile | `assessment-svc` (baseline finalize) | reader adoption partial | `baseline-run.ts:373-385` |
| SkillState | `mastery-svc` | placement/delivery-level derivation; flag-gated | `learner-skill-mastery.ts:3-10` |
| LessonDefinition (authored) | `packages/lesson-shell` templates (code review) | selector/composer | `select.ts:17`; `compose.ts:21` |
| LessonDefinition (generated) | `learning-svc` via ai-svc | shell runtime; human retire lever | `lesson-shell.ts` (db) `:47-48` |
| LessonRun (proposed) | `learning-svc` | parent/teacher dashboards via summaries | web BFF mirror to converge (Gate 3) |
| Step execution/scoring | `learning-svc` + web BFF (shared pure engine) | shell renderer | `machine.ts`, `score.ts` |
| EvidenceRecord | `learning-svc` (completion) | not yet the sequencer's input (audit R03) | `lesson-shell.ts:1269-1308` |
| AdaptationDecision | `learning-svc` (planner + fade/restore) | no UI reader yet (audit: persisted, unrendered) | `adaptive-lesson-planner.ts:252-267` |
| SafetyEvent (proposed) | `learning-svc` (recording verdicts from ai-svc / responsible-ai-svc) | educator/admin review (M5+) | decision to sign |

Plan rule preserved throughout: agents return typed objects; **the runtime validates, authorizes, persists** — no agent writes any of these tables directly (existing precedent: tutor-svc write tools are capped adapters, `packages/tutor-sdk/src/agent-policy.ts:36-56`).

## 12. Retention and DSR — current coverage and gaps

Verified against the only governance subscribers in the repo (`registerGovernanceSubscriber` is called by seven service subscribers: tenant-svc, learning-svc, integration-svc, identity-svc, billing-svc, audit-svc, admin-svc — a repo grep also matches `services/data-governance-svc/src/__tests__/governance-subscriber.integration.test.ts`, a test harness, not a live subscriber).

**Covered today** by learning-svc's erase (`services/learning-svc/src/routes/governance.ts:31-120`): `lesson_runs`, `lesson_interactions`, `lesson_parent_summaries`, `generated_lesson_plans` (the dead family), `lesson_sessions`, `learning_paths`, `gradebook_entries`, `tutor_sessions`, `tutor_decision_traces`, `tutor_session_evidence`, `tutor_memories`. Export covers a subset (`:122-157`).

**NOT covered by any subscriber (verified by grep + reading the subscriber):**

| Table | Learner data? | Gap |
|---|---|---|
| `lesson_shell_events` | yes (per-step responses in `payload`) | not erased/exported |
| `lesson_session_summaries` | yes | not erased/exported |
| `learner_adaptive_profiles` | yes | not erased/exported; assessment-svc has no subscriber |
| `adaptive_lesson_plans` / `adaptive_mastery_evidence` / `adaptive_explainability_events` | yes | not erased/exported |
| `learner_skill_mastery` / `mastery_observations` | yes | mastery-svc has no governance code at all |

This is a **Gate 2 blocker to record**: the canonical entities this model rests on are outside the DSR path. Remediation (M1 backlog): extend learning-svc's subscriber to the shell/adaptive tables, add subscribers to assessment-svc and mastery-svc, and repoint the erase off the dead `lesson_runs` family as part of Phase C (section 5).

**Retention rules that exist:** `tutor_memories` 180-day expiry + parent-deletable (`packages/db/src/schema/learning.ts:207-228`). No TTL exists on any other entity here; append-only tables (`lesson_shell_events`, `mastery_observations`, `adaptive_explainability_events`, profile revisions) grow unboundedly — retention windows are a sign-off item below.

## 13. Decisions this artifact surfaces for sign-off

1. **Adopt aliases, not renames** — plan vocabulary maps onto existing tables per section 0; no persisted enum/table rename (stage-enum rename explicitly rejected, section 4).
2. **`objectiveId` definition** — skill-graph `skillId` as the objective id (zero new tables, matches evidence id space) vs. a new objective table backed by curriculum-svc's currently-unwired catalogue. Affects lesson-definition, lesson-run, binding envelope.
3. **LessonRun Phase A/B/C migration** (section 5), including retiring the dead `lesson_runs` family and repointing its dashboard/DSR readers.
4. **`policy_version` semantics** — what one string names (planner + composer + scaffold policy + prompt bundle?); prerequisite for the binding envelope and SafetyEvent.
5. **Binding envelope enforcement point** — runtime-side (learning-svc stamps it) vs. contract-side (ai-svc request/response carries it). Today ai-svc cannot populate `lesson_run_id` (section 10).
6. **SafetyEvent single-writer ownership** in learning-svc and its inclusion in DSR from day one (section 8).
7. **DSR gap remediation** for the seven uncovered learner-data tables (section 12) — recommended as an M1 exit criterion.
8. **Retention windows** for append-only ledgers (events, observations, explainability, profile revisions) — none exist today.
9. **Deferred, explicitly out of v1:** per-learner misconception entity (no persistence exists anywhere — section 2); consolidation of the parallel evidence ledgers (section 6); AdaptationDecision v1.1 columns (`step_id`, `policy_version`, closed decision vocabulary — section 7).
