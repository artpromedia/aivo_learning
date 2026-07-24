# ADR 0009 — Assessment evidence ledger, deterministic profile synthesis, and the IDEA boundary

- Status: accepted
- Date: 2026-07-24
- Owners: assessment platform
- Supersedes: the parent-only sync bridge (`apps/web/src/server/services/assessment/sync.ts` v1), score-derived functioning levels, and the AI eligibility suggestion contract.

## Context

The assessment-to-learning-profile pipeline had fifteen audited defects. The load-bearing ones:

1. Every assessor role's answers synced to `POST /api/assessments/parent`; teacher/therapist submissions were 403'd and silently dropped, caregiver attribution was lost at the endpoint boundary.
2. Nothing ever set `learner_assessments.submitted = true`; sync was best-effort, silent, and unobservable.
3. `learner_adaptive_profiles` revisions were composed from baseline evidence only; adult evidence never reached the canonical profile, and clone provenance stored assessment IDs without ever reading their contents.
4. `functioningLevel` was three different things: a communication/access proxy (level-router), a baseline-accuracy grade (`functioningLevelFromBaseline`, which produced `ADVANCED` — a value that does not exist in the DB enum), and a global ability label consumed by pedagogy/tutor gating.
5. Parent-reported diagnoses became `iep_profile.disabilityCategories` in the brain clone, and the AI "eligibility suggestion" returned `eligible_likely` + IDEA disability categories + confidence.
6. Invalid inferences: hard-coded subject→modality "fit", accuracy&lt;40% treated as frustration, brain-clone confidence = (baseline present + any assessment present)/2.

## Decision

### 1. Evidence taxonomy

A canonical, append-only **`assessment_evidence`** ledger (packages/db, written by assessment-svc) is the unit of record for everything the profile asserts. Each row carries:

- **who**: `contributorId`, `contributorRole` (`parent | caregiver | teacher | therapist | learner | system | official`), `contributorRelationship` (free-form relationship to the learner; NEVER used to infer education-decision authority), `discipline` where applicable;
- **what**: `constructId` (shared construct registry), `domain`, `evidenceKind` — one of `self_report | informant_report | direct_observation | direct_task | standardized_record | official_iep_504`;
- **value**: typed `value` jsonb (scalar/array/narrative) + `scale`/`unit`, plus first-class knowledge states `not_observed | not_applicable | unsure` (these clear the value and are preserved as evidence of *declared missing data*, not coerced to guesses);
- **context**: `setting`, `observedFrom/observedTo`, `frequency`, `independenceLevel`, `promptsUsed`, `administrationLanguage`, `responseMode`, `instrumentName/instrumentVersion/itemId`, `validityFlags`, `sourceDocumentId`;
- **lineage**: `sourceAssessmentId`, `supersedesEvidenceId`, `createdAt`. Rows are never updated or deleted.

**`assessment_bundle_snapshots`** pin the exact evidence-row set (ids + content hash + selection rules) used by each synthesis run. Selection keeps the latest completed submission per contributor without deleting history, includes every relevant role (multiple parents/caregivers/teachers/therapists), the direct learner baseline, official records, and *declared* missing data. Recency is metadata (each evidence row keeps its dates); nothing is silently discarded.

### 2. Synthesis rules

`profile-synthesizer.ts` (assessment-svc, pure, versioned `SYNTHESIS_VERSION`) deterministically composes the next `learner_adaptive_profiles` revision from a bundle:

- **Rule A (direct learner performance only)** may move: subject placements (independent + supported, kept separate), mastery evidence, prerequisite-gap hypotheses, processing/response telemetry. Adult reports can NEVER alter theta, correctness, or independent placement.
- **Rule B (adult evidence)** feeds: strengths, interests/motivators, communication & access needs, response modes, attention/EF support needs, sensory/regulation supports, effective accommodations, contextual barriers, preferences, and *hypotheses requiring confirmation*.
- **Rule C (verified official records only)** feeds: required accommodations, assistive technology, verified services, formal disability categories, curriculum modifications. A parent-reported diagnosis stays `reported/unverified` forever until an official record or qualified team verifies it.
- **Contradictions are retained** (`contradictions[]` with both sides' evidence ids and settings) and published as ranges — never averaged, never last-write-wins, no role outranks another.
- **Every assertion cites evidence ids** (field-level `provenance` map). Absence of evidence is recorded as `missingEvidence` / `not_assessed`, never as "no need".
- **Confidence** per domain considers evidence kind (direct > observed > reported), number of independent contexts, recency, contradiction state, administration validity, and item coverage. The old `(baseline + anyAssessment)/2` coverage score is dead.
- LLMs are not in this path at all: synthesis is deterministic; AI may only summarize the structured output elsewhere.

Revisions append to `learner_adaptive_profiles` (`profileVersion + 1`) with `bundleSnapshotId`, `revisionReason`, `reviewStatus` (`pending_review → approved | superseded`) and the field-provenance/extension payloads. Human review (role-gated: SPED lead / district admin / platform admin) approves a revision before the brain consumes it.

### 3. Role-aware submission + durable sync (web)

- Explicit submission: `POST /api/assessments/:learnerId/submit` atomically sets `submitted/submittedAt`, validates role completeness (accepting `not_observed`/`not_applicable`/`unsure`), writes an **outbox row in the same transaction**, audits, and emits typed `assessment.submitted`.
- The outbox worker (`assessment/outbox.ts`) routes by actual role — parent/caregiver → `/api/assessments/parent` (with explicit `submitterRelationship`, no implied authority), teacher → `/api/assessments/teacher`, therapist → `/api/assessments/therapist` — with retry/backoff, idempotency via `clientAssessmentId` (unique server-side), and visible status: `draft | submitted | sync_pending | synced | sync_failed`. Failures are persisted and auditable, never swallowed.

### 4. functioningLevel deprecation

`determineFunctioningLevel` moves behind `legacy-functioning-level.ts`, an explicitly deprecated **access-compat adapter**: it still populates `learners.functioningLevel` for legacy consumers (stage say-guard, pedagogy choice caps) but is documented as a communication/access-mode proxy — not aptitude, not cognitive capacity — and nothing new may read it. Baseline accuracy no longer produces a functioning level at all (the `ADVANCED` producer is removed; the enum mismatch is resolved at the only source that emitted it). The canonical replacement is the profile's `accessProfile` + `communicationProfile` with per-dimension provenance.

### 5. Baseline cutover

The server-authoritative `/api/baseline/*` path is the only production baseline. The legacy client-authoritative routes (`/api/assessments/adaptive-baseline/*`, client-supplied bank + client-scored correctness) now return **410 Gone** unless `AIVO_FEATURE_LEGACY_CLIENT_BASELINE=1` re-enables them for migration windows. Invalid baseline inferences (domain→modality map, accuracy-as-frustration, attention-run-from-accuracy) are removed from `learning-profile.ts`; only explicit signals (surface telemetry, reported frustration events) survive. Supported-retest evidence remains separate from independent theta everywhere; access method never lowers placement.

### 6. Profile-to-brain integration

Brain creation/rebuild consumes an approved profile revision: `learningProfileRevisionId`, `profileVersion`, `bundleSnapshotId` are carried on the clone request (web `CreateBrainCloneInput`, brain-svc `BrainCloneRequest`), persisted on `brain_states` (both stacks), and stamped into snapshots. The clone folds the revision's access profile, accommodations, strengths/interests, and regulation supports — assessment *contents*, not just ids. Approving a new revision triggers a reviewed rebuild (regenerate → `pending_parent_review`). `_build_iep_profile` no longer converts reported diagnoses into disability categories; they travel as `reportedContext` with `verificationStatus: "unverified_parent_report"`.

### 7. Legal/product boundary (IDEA)

Instructional profiles are explicitly **not** eligibility records. The AI endpoint `POST /api/ai/eligibility-suggest` is **removed (410)**; its replacement `POST /api/ai/evaluation-evidence-summary` may return only: neutral evidence summary, missing assessment areas, contradictions, incomplete exclusionary-factor checks, questions for the team, a draft evidence matrix, and a parent-facing plain-language summary. It is structurally incapable of returning eligibility, category, probability, diagnosis, or placement (response model has no such fields; a guard strips/refuses them). The team decision workflow records participants + roles/qualifications, verified decision-maker, parent participation, assessments reviewed, exclusionary factors, concurrence/dissent, and an immutable report version. Formal IDEA categories are only written via that workflow or verified imported records.

## Consequences

- One profile system (extended `learner_adaptive_profiles`), not a parallel "brain profile"; the brain reads revisions.
- Web/mobile keep working offline-first: local save always succeeds; sync is durable and observable instead of silent.
- Legacy consumers keep functioning during migration via the compat adapter + feature flags; see `docs/assessment-pipeline-migration.md` for the operational plan and rollback.
