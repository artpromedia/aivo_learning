# ADR 0011 — The Main Brain closed loop: one owner per concern, durable evidence, governed change

- Status: accepted
- Date: 2026-07-25
- Owners: ML platform / learning science / security
- Relates to: [ADR 0007](./0007-canonical-iep-and-therapist-data.md) (one access resolver, Living IEP canonical),
  [ADR 0009](./0009-assessment-evidence-ledger-and-profile-synthesis.md) (evidence ledger, deterministic synthesis),
  [ADR 0010](./0010-automated-iep-lifecycle.md) (IEP lifecycle, typed-patch proposals)
- Supersedes: the fire-and-forget evidence emitters, the dual
  brain_recommendations / profile_recommendations_v2 writers, the
  platform_admin service-token mapping, and the process-local corroboration
  windows audited at `1d48fe3`.

## Context

The audit at `1d48fe3` found the closed loop severed at every hop: evidence
emitters called recommendation-svc unauthenticated and ignored responses
(every call 401'd silently), regression signals mapped nonexistent fields,
nothing continuously evaluated regression, candidate generation trusted any
JWT, decisions trusted a body-supplied `actorRole`, reads required only
same-tenant membership, `tenant_id` was NULL on every v2 row, ten of twelve
recommendation effects reported success while writing nothing, two
recommendation systems of record accumulated independently, and
corroboration/dedup state lived in per-replica Maps.

## Decision 1 — Canonical ownership map

| Concern | Authoritative owner | Notes |
| --- | --- | --- |
| Raw adaptive evidence | `assessment_evidence` (ADR 0009) + `adaptive_mastery_evidence` + `mastery_observations` + `lesson_shell_events` | append-only; rows carry profile/observed-state versions, support level, prompt level, hints, input mode, latency, barrier flags, source surface/service |
| Per-skill observed state | `learner_skill_mastery` (mastery-svc) | posterior + uncertainty + independent/supported counts + barrier count + trend + mastered_independently vs mastered_with_support + model/calibration versions |
| Per-session mastery classification | `adaptive_mastery_evidence` (learning-svc planner) | six-state outcomes; bridge skills never credit the standard |
| Governed learner profile | `learner_adaptive_profiles` | append-only revisions; changes ONLY via approval flows (`revisionReason`: baseline, evidence_synthesis, recommendation_effect); unique (learner, version) |
| Observed-state versions | `learner_observed_state_checkpoints` | immutable; cited by findings/recommendations via `baseObservedStateVersion` |
| Fast operational projection | `brain_states` | derived compatibility projection; the apply saga and mastery aggregate are its only adaptive writers |
| Adaptive explanation | `adaptive_explainability_events` + finding `explanation` jsonb | audience-keyed, deterministic templates; no chain-of-thought |
| Monitoring findings | `main_brain_findings` | the ONE versioned finding model; open-state dedup, auto-resolution on recovery |
| Recommendations | `profile_recommendations_v2` | the ONE system of record. `brain_recommendations` is a read-only mirror (migration 0177 migrated open rows; brain-svc's profile-shaped writers are gated off). `brain_upgrade` rows (master-template propagation consent) remain a distinct workflow |
| IEP-affecting recommendations | Living IEP lifecycle (ADR 0010) | v2 rows for IEP-shaped concerns are review TASKS (`teacher_review_request`); no direct IEP mutation, ever |
| Notifications & tasks | `notification_tasks` (+ comms-svc email outbox) | durable lifecycle: pending → delivered/failed → read/completed/suppressed/expired; delivery failure never erases the task |
| District/school aggregates | `district_adaptive_daily` | materialized daily posture; NULL = unavailable (never zero); small-cell suppression before serving |
| Corroboration windows | `observation_corroborations` | replaces process-local Maps; idempotent on (learner, observation, metric); expiring |
| Durable service events | `adaptive_event_outbox` | transactional outbox per producing service; fleet-safe drain, bounded retry, dead-letter, replay |
| Model promotion | `model_scorecards` | a production model/agent flag is valid only with a passing scorecard for the exact version+artifact+config |

## Decision 2 — The three learner-state axes stay distinct

1. **Observed learner state** (`learner_skill_mastery`,
   `learner_observed_state_checkpoints`, `brain_states.mastery_levels`) may
   move automatically from verified evidence. Access-barrier observations
   never move it. Supported and independent evidence are counted apart.
2. **Governed learner profile** (`learner_adaptive_profiles`: placements,
   access profile, accommodations, cognitive/tutor settings) changes only
   through the recommendation/approval saga or the ADR 0009 synthesis
   review. AI proposes; humans decide; every change is a new version.
3. **Effective lesson context** = latest approved governed profile + latest
   observed state + curriculum target + access plan + entitlements. Every
   lesson persists the exact profile version, observed-state version,
   planner/model version that shaped it (`adaptive_lesson_plans`,
   `adaptive_mastery_evidence`).

## Decision 3 — Service identity and evidence intake

One internal service contract (`@aivo/security`): senders use
`callInternalService` (service secret + service name + audience + tenant +
correlation/causation + idempotency + timeout + bounded retry + typed
response validation); receivers use `resolveServiceIdentity`
(constant-time compare, audience check) through the shared auth hook,
yielding a first-class `service` role — NEVER `platform_admin`. Candidate
generation accepts only allowlisted evidence-producing services, each
limited to its own evidence sources, with authoritative learner/tenant
validation and signal-timestamp policy. Browsers can never submit raw
signals. State-changing hops go through `adaptive_event_outbox` (TS and
Python producers) — fire-and-forget HTTP is banned and CI-gated.

## Decision 4 — Monitoring

The deterministic Main Brain monitor (recommendation-svc,
`monitor-rules.ts` + `main-brain-monitor.ts`) is the ONE continuous
evaluator: event-driven after evidence ingestion plus an hourly fleet-safe
reconciliation sweep (@aivo/scheduling). Classifications:
insufficient_evidence, not_assessed, progressing, mastered_with_support,
mastered_independent, plateau, volatile, access_barrier, prerequisite_gap,
sustained_regression, stale_evidence, rebaseline_due. Sustained regression
requires enough observations AND distinct sessions AND a declining trend
AND a drop beyond posterior uncertainty AND no dominant access-barrier
explanation — a single session can never fire. Thresholds are
subject/grade-band aware, config-controlled, and versioned
(`MONITOR_POLICY_VERSION`). brain-svc's `/regression-check` on-demand
evaluator is RETIRED (answers 410, writes nothing): it had no caller in the
repo or infra, and the monitor covers regression from lesson evidence, so it
would only ever have been a second, weaker detector. brain-svc keeps its
durable, field-correct regression-signal mapping (and its `regression_check`
source grant) for any future producer; the invariants gate still pins it.

Any agentic layer on top is bounded (scoped read tools + typed finding
proposals only), stays behind a kill-switched flag, and may not activate in
production without a passing `model_scorecards` row for the exact artifact.
The deterministic monitor is the availability floor.

## Decision 5 — Recommendation lifecycle

`CORROBORATING → READY_FOR_REVIEW → PENDING → (CHANGES_REQUESTED|DEFERRED)*
→ APPROVED|AMENDED → APPLYING → APPLIED | FAILED`, plus DECLINED, EXPIRED,
SUPERSEDED, WITHDRAWN — enforced transitions, DB CHECK, open-state dedup
key + cooldown. Decisions derive the actor from the verified context, need
the tenant approval policy AND a real matching relationship (canonical
resolver in `@aivo/db`), and re-check authority immediately before apply.
Application is one transaction: revalidate → base-version check → snapshot
→ new governed profile revision → projections → outbox events → typed
`AppliedReceipt`; anything less returns FAILED with no partial writes. The
effect switch is compiler-exhaustive; there is no default-success arm.

## Consequences

- A recommendation-svc outage delays candidates (visible backlog) instead
  of silently severing the loop.
- Every externally visible success corresponds to confirmed durable state;
  APPLIED without a receipt is a CI failure.
- Same-tenant membership no longer reads or decides anything learner-scoped.
- Model/threshold changes are visible version bumps, replayable in findings.
