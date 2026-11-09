# ADR 0010 — The automated IEP lifecycle: one canonical state machine, evidence-gated AI drafting, policy-gated activation

- Status: accepted
- Date: 2026-07-24
- Owners: IEP platform
- Relates to: [ADR 0007](./0007-canonical-iep-and-therapist-data.md) (Living IEP canonical, family-svc composes, one access resolver), [ADR 0009](./0009-assessment-evidence-ledger-and-profile-synthesis.md) (evidence ledger, deterministic synthesis, IDEA boundary)
- Supersedes: the N-of-M auto-apply proposal engine (`apps/web/src/server/services/iep/engine.ts` v1), the ungated `promoteToActive` path, profile-bound signatures.

## Context

The Living IEP (ADR 0007) had a complete authoring surface but no governed
lifecycle: `iep_profiles.status` was a three-value text column, `promoteToActive`
required only `iep:write` + a learner relationship (any caseload teacher could
make an IEP legally active alone, and could resurrect an archived profile),
signatures bound to the mutable profile rather than a version, and the only
"living" automation was a CBM-probe rule whose N-of-M vote AUTO-APPLIED a goal
target to the active document with no consent, notice, or re-signature. The
AI drafter existed only as an unreached module in ai-svc; nothing generated an
IEP from completed assessments; parents structurally could not sign.

Three IEP-shaped models exist in the monorepo (apps/web Living IEP,
packages/db `iep_profiles` + assessment-svc's evaluation/authoring routes, and
identity-svc's `iep_records`), with three incompatible status vocabularies.

## Decision

### 1. Ownership map (the reconciliation)

| Responsibility | Authoritative owner |
| --- | --- |
| Assessment readiness | `apps/web` `services/iep/readiness.ts` (policy + idempotent evaluator) |
| Evidence aggregation | `apps/web` `services/iep/snapshot.ts` (immutable hashed snapshots) |
| AI drafting | `services/iep/drafter.ts` (3-tier: AI_SVC_URL → in-process LLM → grounded deterministic), contract shared with ai-svc `POST /api/ai/iep/draft` |
| Canonical IEP persistence | `apps/web` `iep_*` tables + immutable `iep_versions` |
| Review workflow | `services/iep/review.ts` (comments, suggested edits, change requests, marks) |
| Approval policy | `services/iep/approvals.ts` (tenant-configurable matrix, server-computed state) |
| Consent + signatures | `iep_decisions` (consent) + `iep_signatures` (version-hash-bound) |
| Activation | `services/iep/activation.ts` (the gate — the only draft→active path) |
| Recommendation generation | `services/iep/recommendations.ts` (Main Brain; typed-patch proposals only) |
| Learning-profile updates | `services/iep/patches.ts#applyProfileOps` over `brain_states` (+ snapshots) |
| IEP versioning | `services/iep/versions.ts` (append-only, hash-addressed, v0 preserved) |
| Notifications + tasks | `services/iep/notify.ts` (deduped outbox + retrying worker) |
| Read models / dashboards | `getLivingIep`, `services/iep/analytics.ts`, `compliance.ts` |

`family-svc` remains the mobile read composite (ADR 0007). assessment-svc's
`iep-*` routes remain the microservices-stack evaluation/eligibility workflow
(the IDEA team-decision boundary of ADR 0009 §7) on its own database; the two
stacks stay physically separated (the web client refuses a shared
DATABASE_URL) and this ADR does not merge them. identity-svc `iep_records`
stays a district-compliance mirror with no new writers.

### 2. Canonical lifecycle

`iep_profiles.lifecycleState` is the single vocabulary:
`evidence_collecting → ready_for_generation → generating → (generation_failed ⇄) → draft
→ team_review ⇄ changes_requested → approval_pending → signature_pending → approved
→ active → (amendment_proposed → amendment_review → active) → superseded → archived`.
Legal transitions live in ONE table (`services/iep/lifecycle.ts#LEGAL_TRANSITIONS`);
every move goes through `transitionLifecycle()` (optimistic concurrency,
append-only `iep_lifecycle_transitions` with tenant/learner/profile/version/
actor/reason/evidence-snapshot/correlation ids, `IEP_LIFECYCLE_TRANSITIONED`
event). The legacy `status` column is a DERIVED projection
(`statusForLifecycle`) — migration 0045 backfills it and no writer touches it
independently.

### 3. Readiness → snapshot → generation

A tenant-configurable readiness policy (`iep_readiness_policies`, code default
in `DEFAULT_READINESS_POLICY`) declares required evidence per type with
`always | if_assigned | optional` semantics — a therapist assessment blocks
only when a therapist is actually assigned. The evaluator is idempotent, runs
on ASSESSMENT_SUBMITTED / BASELINE_COMPLETED / IEP_INGESTED (durable
consumers) plus waivers and roster changes, and persists the checklist
(`iep_evidence_requirements`: status, waiver + who/why, staleness, responsible
party). Completion freezes an immutable `iep_evidence_snapshots` row — source
ids + versions, role inputs, baseline + domain scores, learning-profile
version, existing-IEP version, field provenance, missing/waived/stale
evidence, conflicts retained as ranges (never averaged), policy + prompt
versions, model config — hashed over a normalized payload. Exactly one durable
`IEP_EVIDENCE_READY` fires per evidence-set version (identical evidence reuses
the snapshot and emits nothing).

The orchestrator consumes it: the generation lock is a UNIQUE idempotency key
`sha256(profile:evidenceSetVersion:snapshotHash:promptVersion)` — a replayed
event can never create a second draft. Drafts validate against a strict zod
schema (evidence refs on every goal/service, worded sufficiency, structured
goals) and a quality gate that rejects dispositive determinations (eligibility
/ diagnosis / placement language) and unsurfaced conflicts; a rejected LLM
draft falls back to the deterministic grounded builder (templating over real
evidence only — it never invents services). v0 persists with AI authorship
separate from human edits; failures keep inputs, carry `GEN-XXXX-XX`
correlation refs, retry with backoff, and dead-letter into human-assistance
tasks.

### 4. Review, approval, activation

Team membership derives from ACTIVE relationships (guardianship split
parent/caregiver via the people directory, ACCEPTED teacher links, therapist
caseloads, named case manager, school admin) — never from role names alone;
revoked relationships deactivate the member and their authority. Authority is
explicit per member (`canReview/canApprove/canConsent/signatureRequired/advisory`);
consent is parent-only; caregivers are advisory (comment + acknowledge, no
blocking weight). Approval state is computed SERVER-side from append-only
`iep_decisions` + version-bound signatures with role-satisfaction semantics
(each required role needs ≥1 member acting; any decline or open change request
blocks; abstentions — e.g. the version author under the self-approval ban —
shrink the quorum pool).

Activation is a command (`activateIep`) whose gate enumerates every condition:
approved lifecycle state, actor authority, latest version, evidence
freshness, compliance validation (measurable goals, monitoring per goal
domain, future review date), recorded meeting, clean AI-risk result, resolved
blocking discussions, approvals + consent, and signatures whose
`version_hash` matches the exact version — a signature for an older version
never satisfies a newer one (content changes void open signatures, preserving
the records). Activation supersedes the prior active profile via its own
lifecycle transitions, freezes a signed HTML artifact on the version, rebuilds
the tutor access plan (`iep_access_plans` + the personalization profile card),
publishes `IEP_ACTIVATED`, notifies the team, and audits.

### 5. Recommendations, typed patches, atomic apply

The Main Brain engine consumes probe trends, tutor mastery movement, caregiver
observations, and reassessments on ACTIVE IEPs and emits `iep_recommendations`
— typed-patch PROPOSALS with rationale, evidence refs, worded sufficiency,
confidence, materiality, policy-resolved requirements (amendment / meeting /
consent / signature), expiry, and a replay-safe idempotency key. Patches are a
whitelisted discriminated union (goals, PLAAFP, accommodations, services,
monitoring, AT, behavior supports, transition, profile cells, access-plan
directives) — arbitrary field paths are structurally impossible — validated
against the exact base version (existence + optimistic `from` values).

Nothing mutates an active IEP: approval routes through `decideRecommendation`
(active team membership + approval/consent authority, computed chain:
staff approval, parent consent when the change class demands it, meeting
record when required) into the apply saga (`iep_apply_sagas`): journaled steps
— staleness check, before-state snapshot, amendment version, optional
signature wait, live-table projection, learning-profile ops (brain snapshot +
version bump), access-plan rebuild, events, notify — with resume-from-step and
COMPENSATION (amendment voided, tables re-projected, profile restored) so the
learning profile is never left updated while the IEP amendment is unapplied.

### 6. Tasks, notifications, analytics, worker

`iep_tasks` (deep-linked, deduped, server-resolved) and
`iep_notification_outbox` (in-app delivered immediately; email through a
configured relay seam with bounded retry — honest `pending` when no transport
exists) fan out on every lifecycle moment. `services/iep/worker.ts` runs the
queues (notification delivery, generation retries, recommendation expiry, saga
resume, the previously-unscheduled assessment sync outbox, review-overdue
sweeps) on a guarded interval registered at bootstrap. `analytics.ts` serves
admin oversight aggregates (lifecycle counts, readiness, generation health,
approval/signature completion, recommendation pipeline, workflow durations)
strictly tenant-scoped.

## Consequences

- The same completion event cannot generate duplicate IEPs (unique idempotency
  keys at snapshot + generation + recommendation layers).
- A draft cannot become active without policy-compliant review, approvals,
  parent consent, and version-bound signatures — proven by tests that walk the
  full chain (`__tests__/lifecycle-helpers.ts#driveToActive`) and by the
  gate-blocked legacy promote path.
- Recommendations can never silently mutate an active IEP; applying one
  produces an immutable amendment version + learning-profile update
  atomically or not at all.
- v0 AI drafts are preserved untouched forever; every human change is a new
  hash-addressed version.
- The legacy `iep_proposals`/`iep_proposal_votes` tables keep historical rows
  but have no writers; `agreeProposal` now records a policy-routed decision on
  the underlying recommendation.
