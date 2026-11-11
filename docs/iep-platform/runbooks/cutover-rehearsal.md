# Cohort cutover and rollback — rehearsal and procedure

Scope: moving one district (tenant) from a legacy IEP store to the canonical
`sped_*` record owned by `services/iep-svc`, and moving it back. This is the
procedure the automated rehearsal exercises; run it against a synthetic
district in staging before any real one. Nothing here prints learner data:
every check below reads counts, states and digests.

## What the rehearsal proves, and where

| Step | Proven by |
| --- | --- |
| Web Living IEP store → snapshot (read-only, deterministic, no typed names) | `apps/web/src/server/services/iep/__tests__/legacy-export.test.ts` |
| Snapshot → canonical plan: ids, conflicts, gaps kept as gaps, parity | `services/iep-svc/src/domain/migration-backfill.test.ts` |
| Dry run writes nothing canonical; apply gate; a moved source is refused; rows carry provenance; never an active version; adoption on the migrated record; drift reported; rollback refused when people built on it | `services/iep-svc/src/routes/__tests__/cutover-rehearsal.test.ts` (real Postgres, two districts) |
| Flag on → legacy writer answers 410 on the next request; flag off → restored; only an AIVO operator can flip it | `services/identity-svc/tests/iep-cutover.test.ts` ("cutover rehearsal") |
| The other legacy writers honour the same flag | `services/family-svc/test/iep-cutover.test.ts`, `services/assessment-svc/test/iep-legacy-write-gate.test.ts`, `apps/web/src/server/services/iep/__tests__/cutover.test.ts` |

These run on scratch databases with synthetic people. **A staging run with a
synthetic district, and any production cohort, are still to be done by an
operator** — the steps are below.

## Sources

| `sourceSystem` | Store | How it is read |
| --- | --- | --- |
| `aivo_platform_legacy_iep` | platform Postgres `iep_profiles` family (plan store #2) | iep-svc reads it itself: `source: { "kind": "platform_legacy" }` |
| `aivo_web_living_iep` | web BFF Living IEP database (plan store #1) | exported by `apps/web/scripts/export-legacy-iep-snapshot.ts`, handed over as `source: { "kind": "snapshot", "snapshot": … }` |

The web store keys tenants and learners by its own ids. The export takes the
platform tenant uuid and an optional web-learner-id → platform-learner-uuid
map. A learner the platform roster does not know is exported as-is and becomes
a `missing_reference` conflict.

## What migration writes — and deliberately does not

- One canonical plan per legacy IEP, with one `historical` version (reason
  `migration`) holding present levels, goals, accommodations, modifications and
  assistive technology. Every row carries `source_system / source_table /
  source_id / migration_run_id / source_digest`; every source id has a
  deterministic `sped_id_mappings` entry (the same id on every run).
- **No version is ever activated by migration.** An IEP that was in force at the
  source lands on a plan in `draft` and needs **adoption**: the case manager
  opens a draft (`POST /api/iep/learners/:learnerId/draft`), which starts from
  the migrated record, and takes it through team review, signatures and the
  activation gate. Legacy signatures are listed for the team; they do not sign
  canonical content. Until then the in-force document is the legacy one, which
  legacy reads keep serving.
- A legacy IEP that was not in force lands on an `archived` plan.
- Gaps stay gaps: a goal with no baseline lands with an empty baseline, and the
  draft's submit check names it.
- **Service lines are not converted.** A canonical prescription needs session
  count, session length, group size and dates the legacy stores never held.
  Each plan gets a `migration_review` task for the case manager listing the
  legacy service lines verbatim for structured entry.
- **Legacy blended progress percentages are not written as observations.** They
  are inventoried (counts and digests in the receipt), summarised in the review
  task, and stay in the read-only legacy store. Writing them as goal-linked
  observations would have them announced to downstream consumers as
  measurements; that needs a migration-aware announcer first.
- The legacy store is never written.

## Procedure (per tenant; all routes under `/api/iep/migration`, district admin)

1. `POST /runs { sourceSystem }`.
2. `POST /runs/:id/dry-run { source }` — inventory digests in `sourceFiles`,
   conflicts queued, a report of rejected rows and manual-entry items. Nothing
   canonical is written. Re-run it whenever the source or the queue changes.
3. Resolve every conflict: `POST /runs/:id/conflicts/:cid/resolve
   { resolution, reason }`. Each conflict lists the resolutions it accepts:

   | Conflict | Meaning | Resolutions |
   | --- | --- | --- |
   | `conflicting_active_plans` | two in-force legacy IEPs for one learner | `migrate_alongside` (this is the live one), `migrate_as_closed`, `skip_source` |
   | `version_mismatch` | the learner already has an open canonical plan | `attach_to_existing_plan` (only when that plan head is empty), `migrate_as_closed`, `skip_source` |
   | `missing_reference` | learner not on the tenant roster / no school; or a row whose parent is gone | `skip_source` |
   | `orphaned_progress` | progress for a goal the source no longer has | `skip_source` |
   | `duplicate_goal` | a goal repeats another on the same IEP | `migrate_alongside`, `skip_source` |

4. `POST /runs/:id/apply { signedByName, source }` — a human district admin.
   Refused with `source_changed` if the source's digests differ from the dry
   run, and with `not_ready` if conflicts are open or reappeared.
5. `POST /runs/:id/parity { source }` — must return `clean: true`.
6. Adopt every in-force IEP (see above). Case managers see the
   `migration_review` tasks.
7. `GET /cutover-readiness` — must return `ready: true`. Blockers:
   `no_applied_migration_run`, `migration_run_in_progress`,
   `parity_not_run:<run>`, `parity_drift:<run>`, `adoption_required:<n>`.
8. **Cut over** (AIVO operator): `PATCH /api/admin/tenants/:tenantId/flags/iepCanonicalCutover
   { "enabled": true }` on identity-svc. Every legacy IEP write route answers a
   typed `410 iep-legacy-write-retired` from the next request.
9. Drift watch: re-run step 5 on a schedule. After cutover any
   `source_changed_since_apply` finding means a legacy write got through —
   treat it as an incident.

The readiness check is the gate for step 8, and it is a procedural one: the
flag route does not consult it. Do not flip the flag on a tenant whose
readiness is not `ready: true`.

## Rollback

Order matters, and the service enforces it:

1. Turn the flag off: `PATCH …/flags/iepCanonicalCutover { "enabled": null }`.
   Legacy writers are restored on the next request.
2. `POST /runs/:id/rollback { reason }` (district admin). Removes exactly the
   rows the run wrote (by `migration_run_id`), its review tasks and its id
   mappings, and records a `rolled_back` receipt next to the `applied` one.

Rollback is refused, with nothing removed:

| Code | Why | What to do |
| --- | --- | --- |
| `cutover_flag_on` | legacy writers are still retired; removing the canonical record would leave the tenant with no writable IEP store | step 1 first |
| `rollback_blocked` | a version was created on a migrated plan after the migration (an adoption draft, an amendment), or another record references a migrated row | the canonical work stays. Roll back the **flag only**; the migrated records remain as history |
| `not_applied` | the run is not in `applied` | nothing to roll back |

After a rollback the same source can be migrated again by a new run; it lands
on the same canonical ids.

## Not covered

- No staging or production run has been performed from this repository.
- Stores 5–9 of the migration plan (brain-svc sync state, oversight aggregates,
  identity mirror, proposals, recommendations/sagas) and legacy meetings,
  notices and consents are not migrated by this adapter.
- The scheduled drift comparator of the plan is not built; parity is on demand.
