# ADR 0014 — Care-Team Baseline Readiness & AI-Generated Assessment/Lesson Delivery

**Status:** Accepted · 2026-07-30
**Relates to:** design handoff `design_handoff_baseline_readiness/` (PRODUCT-SPEC
invariants 1–12), ADR 0009 (evidence ledger), ADR 0012 (Brain Clone ownership),
ADR 0013 (curriculum domain), migrations `0186`–`0188`,
`docs/assessment/baseline-readiness-ai-delivery-matrix.json`.

## Context

Before this change, "is this learner's baseline ready to start/finalize?" had
no owner. The pure policy (`apps/web/src/lib/brain-clone/readiness.ts`) modeled
`requiredContributions`, but the production projection never populated them —
teacher/therapist input was de-facto always optional, the projection counted
**any** submitted `learner_assessments` row as the parent assessment (no
`respondent_role` filter), family "contribution" credited caregiver
*observations* as assessments, web onboarding continued to baseline after a
failed parent submit (best-effort `try/catch`), mobile showed a thank-you page
after a section PATCH with no explicit submit, adaptive baseline start/finalize
evaluated no adult-assessment prerequisites, the Brain Clone worker checked
consent + approved profile but no care-team evidence, and any direct API call
bypassed the (frontend-only) waiting states. On the content side, generated
lessons were flag-gated with **no** certification artifact and a **silent**
authored-template fallback, and the legacy LLM baseline silently substituted a
curated bank.

## Decision 1 — canonical requirement domain in `@aivo/db` (migration 0186)

`baseline_requirement_sets → baseline_requirements →
baseline_requirement_evidence_links` + `baseline_readiness_snapshots`, plus the
policy pin on `adaptive_baseline_sessions` (`requirement_set_id`,
`requirement_set_version`, `policy_hash`, `readiness_snapshot_id`).

Domain rules (enforced in assessment-svc, pinned by tests):

1. Exactly one ACTIVE requirement set per learner (partial unique index).
   ACTIVE sets are **immutable** — every edit creates version+1 with
   `supersedes_id` lineage and re-stamps `policy_hash`.
2. Requirement completion is **derived, never stored as truth**: the resolver
   re-reads canonical evidence rows (`parent_assessments`,
   `teacher_assessments`, `therapist_assessments`, `iep_profiles`) on every
   evaluation. `baseline_requirement_evidence_links` is an append-only
   attribution ledger (invalidation stamps a reason; links are never deleted).
3. A baseline session pins the ACTIVE set at start; **finalize re-evaluates
   the PINNED set**, so mid-run policy edits apply prospectively and
   historical sessions keep the policy and evidence they actually consumed.
4. Optional (`required = false`) rows never block. Late optional evidence
   creates a profile revision through the existing ADR-0009 synthesis + review
   pipeline — it never invalidates or overwrites a completed baseline.
5. Backfill: every existing learner gets a v1 ACTIVE `source=system` set with
   one member-specific `parent_assessment` requirement anchored to the primary
   parent (`waiver_allowed=false`). Nobody is marked complete by backfill —
   completion resolves from canonical rows only.

## Decision 2 — canonical evidence & the completion ladder

The evidence rungs are distinct persisted states, and UI claims map 1:1 to
them (design doc 04): local draft → local `submitted=true` → outbox
`sync_pending`/`sync_failed` → **canonical row in assessment-svc** →
**requirement-grade completeness** (instrument completeness contract per
evidence type + matching respondent + ACCEPTED relationship). Only the last
rung satisfies a requirement; a caregiver submission never satisfies a
member-specific parent requirement; a caregiver *observation* never satisfies
a `caregiver_assessment` requirement; an OT submission never satisfies a
`discipline_any(speech)` requirement. Teacher/therapist partial submissions
remain storable but are labeled partial and never requirement-satisfying.

## Decision 3 — one readiness resolver, enforced at every server boundary

assessment-svc owns `GET /api/assessments/baseline/:learnerId/readiness`
(`readinessVersion: "baseline-readiness-2.0"`): deterministic, fail-closed for
required evidence, non-blocking for optional, returning actionable
member-level blockers and machine `blockerCodes`. Consumers: baseline start
(409 `baseline_prerequisites_incomplete`, **no session row created**),
baseline finalize (re-check inside the finalize transaction; blocked runs park
as a typed resumable 409, learner responses preserved), legacy/discovery
routes (same resolver — no less-governed path), the web/mobile BFF (projection
only — BFFs may overlay local sync states for display but never override
`canStart`/`canFinalize`), Brain Clone worker (recheck before build), and
district/platform reporting. Readiness snapshots persist at every gate
decision (`baseline_readiness_snapshots`) and readiness changes publish
`baseline.readiness_changed` through the transactional outbox.

## Decision 4 — service/event ownership

* **family-svc** owns relationships, invitations, acceptance/decline/expiry/
  suspension/revocation, seats, permissions, member identity; publishes
  `relationship.*` events (now also mirrored into the durable outbox for
  assessment-svc consumption — readiness re-evaluation must not depend on a
  best-effort bus).
* **assessment-svc** owns adult instruments + canonical submissions,
  requirement sets, evidence resolution, readiness, baseline sessions,
  LLM item orchestration + provenance, finalization, readiness snapshots;
  publishes `assessment.*` / `baseline.*` events.
* **brain-svc** owns clone job consumption, canonical readiness recheck
  (parks `awaiting_required_inputs` with structured, PII-safe blocker codes;
  re-evaluates on events, not only polling), approved-profile consumption,
  teach gate.
* **learning-svc** owns the adaptive plan, lesson-script orchestration,
  lesson source provenance, quality gates, session evidence.
* **ai-svc** owns the model gateway, prompt execution, structured generation,
  retry/cascade, safety/quality evaluation — and has **no authority** over
  assessment truth, requirement completion, curriculum authority, or scoring.
* **web/mobile BFF** owns session enforcement and composed workflows
  (invite + requirement sagas with idempotency keys and explicit partial-
  failure surfacing); it is never an independent readiness source of truth.

## Decision 5 — LLM assessment boundary (migration 0187)

The frozen approved bank remains the measurement authority. Per served item,
the LLM may individualize **presentation only** (stem wording, scenario,
distractor wording within constraints, hints, accessible surface directives);
it may never alter the skill, objective, correct-answer semantics, IRT
parameters, scoring, stopping, enrolled grade, or readiness. Every
presentation is validated (schema, deterministic answer verification against
the blueprint, semantic skill equivalence, curriculum code, readability,
PII, safety, accessibility, duplicate/exposure) and **frozen** into
`baseline_generated_items` before serving; `/respond` accepts only the served
item id and scores against the server-held blueprint binding (stale/unserved/
modified items are rejected; answered items are never regenerated).
`AIVO_BASELINE_ITEM_MODE` ∈ `llm_required | llm_preferred | reviewed_bank`:
`llm_required` returns a typed resumable unavailable state on model failure
(no silent bank substitution) and is certification-gated before production;
`llm_preferred` serves a reviewed-bank fallback persisted + evented as
`reviewed_bank_fallback`; `reviewed_bank` is the deterministic default.
PRE_SYMBOLIC observational pathways and adult structured instruments are
exempt (adult instruments are versioned and LLM-untouched; AI may clarify/
translate/follow-up in a side channel only). The legacy batch LLM baseline is
retired from production routing behind `AIVO_FEATURE_LEGACY_CLIENT_BASELINE`.

## Decision 6 — LLM lesson source & fallback rules (migration 0188)

The active web/mobile Lesson Shell is the one production lesson system. The
deterministic planner keeps selecting curriculum version, unit, objective,
skill, grade target, delivery level, bridge, mastery plan, access plan; the
LLM writes the structured script inside that plan for **every normal lesson
plan** (not only grade/delivery mismatch cells) subject to
`AIVO_LESSON_SCRIPT_MODE` ∈ `llm_required | llm_preferred | authored_only`.
Every serve persists source provenance on `lesson_sessions` (contentSource,
generationMode, generatedScriptId, model, promptVersion, modelPolicyVersion,
skillId, accessPlanVersion, gate results, fallbackReason, contentHash) and
emits `lesson.source_served` — an authored fallback always carries its reason
and is visible to adults ("Why this lesson?"); learner-facing copy stays calm
and source-neutral. The generation cache key is
(tutor, skill, gradeTarget, deliveryLevel, accessPlanClass, locale,
promptVersion, modelPolicyVersion) — cross-learner by design, never learner
PII. Generated-lesson enablement is bound to a sealed certification scorecard
(model policy + prompt version + schema version + runtime image + evaluator
version, reusing the agent-certification machinery); breach of
safety/correctness SLOs rolls back to `authored_only`.

**Amendment (work order C10, product-owner direction).** The target state for
every environment is `llm_required`: every lesson is generated for the
learner, or the learner gets an honest typed unavailable state. `authored_only`
is the pin only while an environment is pending certification, and is logged
and gated as such. `llm_preferred` remains for local development and tests;
staging and production refuse to boot with it and the CI pin gate rejects it.
The last clause above is superseded for an `llm_required` deployment: a breach
of safety/correctness SLOs **pauses** generated lessons with the kill switch
(typed 503 `lesson_generation_paused`, no model call, saved sessions
resumable) and does not switch learners to authored templates. Returning a
certified environment to the `authored_only` pin is a separate, approved
configuration change. Each serve also records a serving-decision receipt
(scope, flag precedence, source, versions) with its provenance. Procedure:
`docs/runbooks/generated-lesson-pilot.md`.

## Decision 7 — Brain Clone consumption

Baseline finalization stamps the queued job with the readiness pin
(`policy_version` = policy hash, `source_snapshot_hash` = readiness snapshot
hash). The clone worker rechecks canonical readiness (finalized baseline,
pinned requirement evidence, active consent, approved profile revision) before
building, parks with structured blocker codes (no PII), and re-evaluates when
contribution/consent/relationship/policy events arrive via an internal recheck
route — not only on the polling cadence. The web readiness projection now
filters the parent assessment by respondent role and populates
contributors/required contributions from the canonical resolver. Consent and
parent approval (teach gate) remain separate required gates.

## Consequences

* One policy, one resolver, one vocabulary (`packages/events`), enforced
  server-side; frontend states become projections.
* Historical sessions/baselines are replayable forever (pins + snapshots +
  append-only links).
* Honest content sourcing is structural: provenance columns + mandatory
  source events + explicit fallback reasons make silent fallback a schema-
  level violation, not a code-review hope.
* Cost: readiness evaluation adds reads on start/finalize/clone paths
  (bounded: one set + its requirements + per-requirement canonical lookups);
  requirement-set versioning grows rows per policy edit (acceptable, audited).
