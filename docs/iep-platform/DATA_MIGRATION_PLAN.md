# Data migration plan — legacy IEP stores → canonical `sped_*` plane

- Audited starting SHA: `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- Canonical target: `@aivo/db` `sped_*` tables, written ONLY by `services/iep-svc`
- Tooling: `sped_migration_runs` / `sped_migration_conflicts` /
  `sped_id_mappings` / `sped_migration_receipts` + iep-svc migration APIs

## Legacy store inventory (migration sources)

| # | Store | Physical DB | Shape | Disposition |
| --- | --- | --- | --- | --- |
| 1 | apps/web Living IEP (`iep_*` + `iep_lifecycle` tables, ~33 tables) | web BFF's own DB (PGlite dev / dedicated Postgres 16; explicitly separate from packages/db) | authoritative today for authoring/compliance (ADR 0007/0010) | **primary migration source** → canonical; then read-adapter, then retire writes |
| 2 | `@aivo/db` legacy `iep_profiles`, `iep_goals`, `iep_documents`, `iep_evaluations`, `iep_drafts`, `iep_amendments`, `iep_present_levels`, `iep_progress_notes`, `iep_progress_reports`, `iep_revisions`, `iep_services`, `iep_comments` | platform Postgres | microservices-stack IEP family (assessment-svc evaluation/authoring, family-svc reads) | migrate evaluation workflow refs + any authored content; mark read-only; retire writers |
| 3 | assessment-svc IEP evaluation rows | platform Postgres (via @aivo/db) | evaluation/eligibility workflow (IDEA team-decision boundary, ADR 0009 §7) | assessment-svc REMAINS owner of assessments/evaluation evidence; IEP-shaped rows (drafts/authoring) migrate; evaluation links become canonical references |
| 4 | family-svc IEP reads + progress reports | platform Postgres | read composite (ADR 0007), not truth | repoint to canonical read APIs; no data migration beyond verification |
| 5 | brain-svc `iep_progress_sync` job state | brain-svc storage | derived sync state | replaced by durable observation ingestion; job retired after cutover |
| 6 | admin-svc IEP oversight rows | platform Postgres | oversight aggregates | rebuilt from canonical read models; no truth to migrate |
| 7 | identity-svc `iep_records` compliance mirror | identity storage | mirror, no writers since ADR 0010 | verify empty-writer status; freeze; retire after audit export |
| 8 | Legacy `iep_proposals` / `iep_proposal_votes` (web DB) | web BFF DB | historical rows, no writers | import as historical decision records with provenance; never as open proposals |
| 9 | Recommendation + decision tables (web `iep_recommendations`, `iep_decisions`, sagas) | web BFF DB | current governed pipeline | migrate with full lineage (open recommendations re-validated against canonical base versions) |
| 10 | Mobile/web API contracts | n/a | wire shapes | regenerate against iep-svc OpenAPI; compatibility adapters during window |

## Invariants (no-data-loss rules)

1. Preserve original ids in `sped_id_mappings` (deterministic: one source id →
   one canonical id, stable across re-runs; re-running a dry run never remints).
2. Preserve evidence snapshots byte-for-byte (content hashes must re-verify),
   document hashes, signatures (including voided ones), decisions, comments,
   source documents, and the full audit/lifecycle transition history.
3. Signed/hashed artifacts migrate as **opaque immutable blobs + metadata**;
   nothing re-normalizes a signed document.
4. Unsigned legacy IEPs land as `historical` versions, never `active`.
5. Legacy progress percentages (`iep_goal_progress` 0–100 blended values) are
   migrated as **legacy observations** with `metricType: percent_correct`,
   `quality: low`, flagged `legacy_blended: true` in provenance — they are
   NEVER replayed into the measurement-grade engine as decision-rule inputs.
   Goals without a team-approved measurement plan surface as
   `measurement_plan_invalid` until a human approves a plan (Phase 4 rule).

## Pipeline (per tenant)

```
inventory → id-mapping (deterministic) → dry-run backfill → conflict queue
  → human reconciliation → reconciliation report → dual-read comparison
  → cutover flag flip → drift watch → legacy write retirement (410)
  → compatibility-read window → retire
```

1. **Inventory**: count every row family per store; emit per-tenant inventory
   report (row counts + digests) into the run record.
2. **Dry run** (default): full transform to canonical shapes in a shadow
   transaction; write nothing outside run tables; produce transformation +
   rejected-row reports.
3. **Conflict detection** (queued to `sped_migration_conflicts`):
   conflicting active plans (two actives for one learner/period), duplicate
   goals, mismatched versions, orphaned progress rows, inconsistent
   lifecycle states, duplicate learner mappings, missing references,
   unmapped fields. Conflicts block apply at any count > 0.
4. **Human reconciliation queue**: each conflict resolved with a recorded
   choice + reason; both source values retained.
5. **Apply**: transactional backfill; provenance columns
   (`source_system/source_table/source_id/migration_run_id/source_digest`)
   on every migrated row; signed receipt required
   (district administrator, typed name).
6. **Dual-read comparison**: for a defined window, legacy read paths and
   canonical read APIs serve shadow comparisons; divergences are logged as
   drift findings (`migration.drift` metric), not auto-fixed.
7. **Cutover**: per-tenant feature flag (`iep_canonical_cutover`) flips
   clients to iep-svc. Dual authoritative writes are structurally prevented:
   the flag simultaneously turns legacy write routes into typed `410`
   responses naming the canonical replacement route.
8. **Retirement**: legacy write code paths removed from apps/web, family-svc,
   brain-svc, assessment-svc, admin-svc; compatibility READ adapters remain
   only for the defined migration window, then retire.
9. **Rollback**: pre-apply snapshot anchor (`rollbackRef`) restores the
   canonical tables to their pre-run state with a rollback receipt; the flag
   flips back; legacy stores were never mutated by the migration (sources are
   read-only inputs), so rollback is complete by construction.

## Drift measurement

While any tenant is pre-cutover, a scheduled comparator samples
learner-level reads across both planes and records divergence counts per
entity family. Cutover requires N consecutive clean windows (default 3) per
tenant. Post-cutover, the comparator inverts: legacy stores are checked for
unexpected writes (must be zero — any write is a P0 finding).

## Order of operations (per district)

1. Roster/identity verified (identity-svc is the people/org source).
2. Historical documents + signed artifacts (store 1, 8).
3. Plans/versions/goals/supports/services (store 1, 2).
4. Meetings/notices/consents/signatures (store 1).
5. Recommendations/decisions/sagas (store 9) — open items re-validated.
6. Observations/progress (store 1 `iep_goal_progress` as legacy evidence).
7. Read-model rebuild + dual-read window.
8. Cutover + retirement.

## Proving rollback

The E2E suite (Phase 12 scenario 30) restores a prior release against a
migrated dataset and verifies: no canonical rows corrupted, receipts intact,
flags reverted, legacy 410s lifted, and the dual-read comparator green on
the restored plane.

## Implementation status

The adapter for stores #1 and #2 (plans, present levels, goals,
accommodations / modifications, assistive technology), the conflict queue,
transactional apply with provenance, on-demand parity, the cutover-readiness
check and guarded rollback are implemented in `services/iep-svc`
(`domain/migration-backfill.ts`, `lib/migration-backfill.ts`,
`routes/migration.ts`) and rehearsed on scratch data. Two points differ from
the invariants above, by decision:

- **Invariant 4 is stricter in the implementation.** No migrated version is
  ever `active`, signed or not: canonical activation requires signatures on
  the exact canonical content and assigned implementers, which legacy evidence
  cannot supply. In-force legacy IEPs are adopted through the canonical gates.
- **Invariant 5 is deferred.** Legacy blended percentages are inventoried and
  summarised for the team but not written as observations yet.

Procedure, conflict resolutions, rollback rules and what is still not covered:
`runbooks/cutover-rehearsal.md`.
