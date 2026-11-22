# ADR 0019 — Canonical IEP platform: one data plane, one writer, a governed IEP Agent

- Status: accepted
- Date: 2026-08-13
- Owners: IEP platform
- Relates to: [ADR 0007](./0007-canonical-iep-and-therapist-data.md),
  [ADR 0009](./0009-assessment-evidence-ledger-and-profile-synthesis.md),
  [ADR 0010](./0010-automated-iep-lifecycle.md)
- Supersedes: ADR 0010 §1's split-ownership reconciliation (web BFF as
  canonical IEP persistence; assessment-svc stack "physically separated");
  the brain-svc `iep_progress_sync` write path; identity-svc `iep_records`
  as a written mirror; generic percentage goal progress
  (`iep_goal_progress` blending) as a legal progress representation.
- Source of truth: `docs/iep-platform/` (audit, ownership, migration,
  compliance, security, interoperability, release, report).
- Audited base: `8d468f61836ed76ebf967c225015595e24aca939`.

## Context

The verified current state (docs/iep-platform/CURRENT_STATE_AUDIT.md) holds
three parallel IEP-shaped systems plus two mirrors, with three incompatible
status vocabularies, tenant-unscoped core tables in `@aivo/db`, a headless
second authoring stack, substring goal matching, universal 50/80% status
bands, tutor mastery written directly into legal goal progress over a
non-durable subscriber, and a fabricated per-minute Medicaid figure. ADR
0010's governance mechanics (15-state lifecycle, immutable hash-addressed
versions, evidence snapshots, idempotent generation, typed patches, apply
sagas, version-bound signatures, activation gates) are real, tested, and
worth preserving — but they live inside the web BFF's private database and
cannot serve districts, providers, or interoperability as a system of
record.

## Decision

1. **One data plane, one writer.** The canonical IEP legal record lives in
   `@aivo/db` `sped_*` tables (migration 0217; full
   tenant→district→school→learner scope chain, audit fields, lineage,
   classification, retention, migration provenance). `services/iep-svc` is
   the sole writer. Every other service is an evidence producer, projection
   consumer, or frozen legacy store awaiting the migration plan's cutover
   (`docs/iep-platform/DATA_MIGRATION_PLAN.md`): per-tenant flag flips
   clients and turns legacy write routes into typed `410`s atomically.
   `scripts/check-iep-canonical-plane.mjs` (CI-blocking) enforces the
   writer boundary and pins the legacy defect list as a burn-down that must
   never grow.
2. **Frozen wire contracts.** `@aivo/iep-contracts` V1 is the shared
   vocabulary (38 domain entities, closed agent mode/action/tool/refusal
   vocabularies, 23-kind typed patch union (24 since 2026-11-22: the
   additive `set_effective_start`, so an amendment can take effect on a
   later date) in which placement and
   eligibility are structurally absent, issue-list validators, golden
   fixtures, generated JSON Schemas with a drift gate). Additive-only;
   breaking changes are a V2 with adapters.
3. **ADR 0010 mechanics are PORTED, not rebuilt**: the 15-state vocabulary
   verbatim, immutable content-addressed versions, version-hash-bound
   signatures voided on change, evidence-snapshot idempotency, typed-patch
   recommendations, and a journaled compensating apply saga.
4. **A governed IEP Agent, not a chat wrapper.** iep-svc owns sessions,
   permissions, a closed receipted tool registry executed under the
   requesting user's authority, request/output policy gates (refusal codes
   naming the deciding body), citation validation against tool receipts,
   audience projections, and turn records storing reason codes + receipts +
   verdicts — the turn store structurally has no scratchpad column. ai-svc
   owns exactly one stateless route (`POST /api/ai/iep-agent/turn`) over
   purpose-scoped extracts fenced as untrusted data. Model outage or tenant
   kill switch degrades to labeled deterministic output; drafting modes
   refuse honestly. AI never determines eligibility, diagnosis, placement,
   entitlement, or compliance, and cannot apply a material change: the only
   write scope is drafts, tasks, and recommendation proposals.
5. **Measurement-grade progress.** Every goal carries a team-approved,
   versioned, metric-typed measurement plan; observations bind by exact
   plan id + version through explicit goal-skill links (substring matching
   is banned by CI); independent and supported channels never merge;
   statuses come only from the plan's decision rule with
   `insufficient_data` blocking trend claims; engagement proxies are banned
   from progress paths by CI.
6. **Compliance as versioned data.** Federal baseline + tighten-only state/
   district overlays as immutable pack versions with conformance suites and
   a human-typed legal-review gate; timelines are pack rules over discrete
   IDEA events; PWN is typed facts with empty-field blocking and reviewer
   countersign. A screen or schema existing is never represented as legal
   compliance.
7. **Service fidelity ≠ billing.** Prescribed-vs-delivered monitoring is
   core; claim values exist only in the optional billing subsystem under a
   configured payer/jurisdiction/fee schedule. Fixed reimbursement
   constants are banned by CI (the legacy `$4.13/min` KPI is already
   replaced by honest minutes).

## Consequences

- District/school/provider/parent/student surfaces consume iep-svc read
  models; mobile follows automatically through the web data-layer choke
  point (`apps/mobile/src/shared.ts`).
- The rollout is staged (docs/iep-platform/RELEASE_PLAN.md): district
  replacement requires a district-approved pack, receipted migration, UAT,
  and a controlled pilot — the platform's recommendation stays HOLD until
  then, per the implementation report.
- Legacy stores stop accreting truth at cutover and retire after the
  compatibility window; until then the burn-down list is the visible debt.
