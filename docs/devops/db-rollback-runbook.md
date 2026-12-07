# Database Rollback Runbook

Reviewed, reversible down migrations for EVERY migration system in the repo.
Every forward migration has a companion `.down.sql`:

| Forward | Down |
| --- | --- |
| `packages/db/drizzle/<tag>.sql` (journaled) | `packages/db/drizzle/down/<tag>.down.sql` |
| `packages/db/migrations/<name>.sql` (hand-written, out-of-band) | `packages/db/migrations/down/<name>.down.sql` |
| `apps/web/src/server/db/migrations/<tag>.sql` (the web app's OWN journal) | `apps/web/src/server/db/migrations/down/<tag>.down.sql` |
| `services/<svc>/src/db/migrations/<name>.sql` (service-local SQL) | `services/<svc>/src/db/migrations/down/<name>.down.sql` |

packages/db down files are produced by
`packages/db/scripts/generate-down-migrations.mjs` (a journal-order catalog
generator; hand-reviewed corrections live in its `OVERRIDES` map so
regeneration is deterministic); apps/web down files by
`packages/db/scripts/generate-web-down-migrations.mjs` (`WEB_OVERRIDES` map);
service-local down files are hand-written next to their forward files. All of
them are **reviewed SQL** — the deliverable, not raw generator output — and
all of them are **executed** (not merely existence-checked) by the blocking
`migration-cycle` CI job on every PR/push and nightly. See
`docs/devops/migration-testing.md` for the full cycle
(sanitized production-shaped snapshot → upgrade → data/constraint
verification → rollback → restored-schema verification → upgrade-again →
DB-backed suites).

## The rule for every NEW migration

**Every new migration ships with a reviewed `.down.sql` in the same PR.**

```bash
# after writing drizzle/00xx_my_migration.sql + journal entry:
pnpm --filter @aivo/db run db:generate:down   # regenerate (picks up the new file)
# review drizzle/down/00xx_my_migration.down.sql by hand — fix anything the
# generator could not reverse (data backfills, guarded legacy statements) by
# adding an entry to the OVERRIDES map in generate-down-migrations.mjs.
pnpm --filter @aivo/db run db:check:down      # CI gate: fails if any journal
                                              # entry lacks a non-empty down file
```

`db:check:down` (also `pnpm run db:check:down` at the repo root) is the
fail-closed CI check: it exits 1 listing every migration without a down file.

For the **apps/web journal** the equivalent commands are:

```bash
node packages/db/scripts/generate-web-down-migrations.mjs          # regenerate
node packages/db/scripts/generate-web-down-migrations.mjs --check  # CI gate
```

For **service-local SQL** (`services/<svc>/src/db/migrations/`), write the
`down/<name>.down.sql` by hand in the same PR — the `migration-cycle` job
(via `packages/db/scripts/verify-sql-migrations-cycle.mjs`) fails when it is
missing AND executes it to prove the chain's up → down → up round-trips.

## Rolling back in production

Always through the preflight wrapper — never `psql` by hand:

```bash
DATABASE_URL=...                                  # required
BACKUP_VERIFY_CMD='bash scripts/migrations/verify-backup-marker.sh' # or BACKUP_MARKER=... (fresh)
ROLLBACK_APPROVED=1                               # production only — record the
                                                  # approver in the change ticket
ROLLBACK_STEPS=2 \
scripts/migrations/migration-preflight.sh --env production --action rollback
```

The `rollback` action applies the same safety rails as `migrate`, in order:

1. `DATABASE_URL` present; connectivity probe.
2. **Backup proof** (production): `BACKUP_VERIFY_CMD` must succeed or
   `BACKUP_MARKER` must be fresh — refusal otherwise.
3. Drift check.
4. **`ROLLBACK_APPROVED=1`** required in production (fail closed).
5. `db:check:down` — refuses if any migration lacks a down file.
6. Advisory-lock probe (key `4242042042`, same as forward runs), then the
   runner acquires and **holds** the lock for the whole rollback.
7. One transaction per step with `statement_timeout` / `lock_timeout`
   (`STATEMENT_TIMEOUT_MS`, `LOCK_TIMEOUT_MS`); a failing statement aborts that
   step's transaction, leaving the database at the boundary of the last fully
   rolled-back migration with consistent bookkeeping.
8. JSON audit record in `migrations-audit/` for every attempt (success or not).

Command settings are whitespace-separated arguments, not shell expressions;
quoting, substitutions, pipes and redirections are rejected. The supplied
backup verifier checks `ops_backup_markers` for a marker newer than 26 hours.
The GitHub workflow uses this verifier by default; `MIGRATIONS_BACKUP_VERIFY_ARGV`
may override it with a whitespace-separated command. The old
`MIGRATIONS_BACKUP_VERIFY_CMD` shell expression is not evaluated.

### What the runner does (`packages/db/src/migrate-down.ts`)

`pnpm --filter @aivo/db run db:migrate:down -- --steps N [--dry-run] [--yes]`

* Maps `drizzle.__drizzle_migrations` rows onto journal entries (by
  `created_at` = journal `when`) and rolls back the last N **in reverse journal
  order** (the array order drizzle applies in — the journal's `idx` field is
  known-stale for 0093/0094 and is ignored, matching drizzle's own behavior).
* Applies `drizzle/down/<tag>.down.sql` inside a transaction per step, then
  deletes that step's bookkeeping row, so a later `db:migrate` re-applies
  cleanly.
* Refuses (before touching anything) when:
  * a down file is missing for **any** step in range;
  * the requested depth is not cleanly re-appliable. The journal has historical
    `when` inversions (`0062`/`0063` carry timestamps older than `0061`), so
    some depths would make `db:migrate` silently skip entries on re-apply
    (94–99 as of the 153-entry HEAD — but the runner recomputes the exact set
    from the LIVE journal on every invocation and prints the nearest safe
    depths, so trust its output, not this doc);
  * production without `ROLLBACK_APPROVED=1`;
  * another runner holds the advisory lock.
* `--dry-run` prints the plan and applies nothing. Without `--yes` an
  interactive TTY must type `rollback` to proceed.

### After a rollback

Deploy the application version that matches the rolled-back schema (see
`scripts/rollback/rollback-from-manifest.sh` for the deployment side), or run
`db:migrate` to re-apply forward once the incident is over.

## Verifying reversibility (CI / local)

The primary gate is the blocking `migration-cycle` job (every PR/push +
nightly; see `docs/devops/migration-testing.md`), which exercises the exact
release/rollback window with a sanitized production-shaped dataset and the
real rollback runner, for ALL migration systems:

```bash
DATABASE_URL=postgres://…/aivo_mig_cycle node packages/db/scripts/verify-migration-cycle.mjs --system packages-db
DATABASE_URL=postgres://…/aivo_mig_cycle_web node packages/db/scripts/verify-migration-cycle.mjs --system web
DATABASE_URL=postgres://…/aivo_mig_cycle node packages/db/scripts/verify-sql-migrations-cycle.mjs --auto
# or, with no local Postgres server: add --pglite to any of the above
```

The deeper K-step/full-depth harness remains for the packages/db chain:

```bash
pnpm run db:verify:reversibility            # root; K=5 by default
scripts/migrations/test-migration-reversibility.sh 20   # explicit K
FULL=1 SEED=0 scripts/migrations/test-migration-reversibility.sh  # full depth, schema-only
```

The harness (driver: `packages/db/scripts/verify-reversibility.mjs`) creates
throwaway databases (`aivo_mig_verify` + `aivo_mig_verify_ref`), then:
migrates to HEAD → seeds every seedable table (introspected; unseedable tables
are listed) → captures state A → rolls back K steps **through the real
runner** → diffs the rolled-back schema against a fresh database migrated to
HEAD−K (tables, columns, indexes, constraints, RLS policies, enum labels,
triggers, functions) → re-applies to HEAD → verifies state B == state A
(schema + row counts of preserved tables; rows in tables dropped in the window
or covered by an IRREVERSIBLE note are reported as expected-lost) → smoke
INSERT/SELECT after every stage.

Verified on 2026-07-15 against PostgreSQL 16: **K=5, K=20, K=54 seeded PASS**
(0 schema differences at both checkpoints, 0 unexpected row-count changes);
**K=151 and FULL (all 153) schema-only PASS** (full rollback leaves zero
public tables/enums/functions/policies; re-apply reproduces HEAD exactly).
Seeded full-depth rollback stops, by design, at `0094_admin_audit_actor_fk`
(see registry below): restoring the audit-actor FK fails closed when audit
rows reference non-user actors, and the 0005 append-only trigger forbids
"cleaning them up". That barrier is a property of the data, not of the down
files.

## Irreversible-migration registry

Generated with `node packages/db/scripts/generate-down-migrations.mjs
--registry` (re-run after adding migrations). Every down file that carries an
`-- IRREVERSIBLE:` note, with its restore path:

| Down file | Irreversible operation | Restore path |
| --- | --- | --- |
| `packages/db/drizzle/down/0004_mfa_phishing_resistant.down.sql` | forward migration hashed the plaintext OTP column "mfa_codes"."code" into "code_hash", dropped "code" and DELETEd unhashable rows; sha256 hashes cannot be converted back to plaintext | the column is restored by the down file and in-flight OTP rows are deleted — mfa_codes rows are short-lived login codes, so users simply request a new code; no backup restore is required for correctness |
| `packages/db/drizzle/down/0008_password_hygiene.down.sql` | forward migration ran a data UPDATE on "users"; pre-update values were not captured | restore affected rows from a backup taken before the forward migration |
| `packages/db/drizzle/down/0013_iep_authoring_cascade_fks.down.sql` | forward migration dropped constraint "iep_services_iep_profile_id_iep_profiles_id_fk" on "iep_services" which no journaled migration created | no-op on journal-managed databases; if the constraint existed out-of-band, re-add it manually |
| `packages/db/drizzle/down/0013_iep_authoring_cascade_fks.down.sql` | forward migration dropped constraint "iep_present_levels_iep_profile_id_iep_profiles_id_fk" on "iep_present_levels" which no journaled migration created | no-op on journal-managed databases; if the constraint existed out-of-band, re-add it manually |
| `packages/db/drizzle/down/0016_sped_lead_and_licensing.down.sql` | forward migration ran a data UPDATE on "tenants"; pre-update values were not captured | restore affected rows from a backup taken before the forward migration |
| `packages/db/drizzle/down/0030_billing_stripe_columns.down.sql` | forward migration ran a data UPDATE on "tutor_subscriptions" (soft-cancel of duplicate active rows before the partial unique index); pre-update values were not captured | restore affected rows from a backup taken before the forward migration |
| `packages/db/drizzle/down/0033_billing_plan_metadata_columns.down.sql` | forward migration ran a data UPDATE on "subscriptions" (plan backfill from legacy plan_id); pre-update values were not captured | restore affected rows from a backup taken before the forward migration |
| `packages/db/drizzle/down/0038_nces_districts_lookup.down.sql` | forward migration dropped legacy table "zip_district" and four legacy indexes never created by a journaled migration | no-op on journal-managed databases; on legacy environments restore from a backup |
| `packages/db/drizzle/down/0094_admin_audit_actor_fk.down.sql` | rows written after 0094 may reference non-user actors (SCIM tokens, service principals) in "admin_audit_log"."actor_id"; the validating FK restore fails closed on them and the 0005 append-only trigger forbids removing them | roll back only when `SELECT count(*) FROM admin_audit_log a LEFT JOIN users u ON u.id = a.actor_id WHERE u.id IS NULL` returns 0, or restore from a pre-0094 backup (adding the constraint NOT VALID would deviate from the historical schema and is intentionally not automatic) |
| `packages/db/drizzle/down/0094_admin_audit_actor_fk.down.sql` | forward migration also dropped the legacy-named constraint "admin_audit_log_actor_id_fkey", never created by a journaled migration | no-op on journal-managed databases; on legacy environments re-add manually if it existed |
| `packages/db/drizzle/down/0118_drop_users_plaintext_pin.down.sql` | forward migration dropped legacy column "users"."pin" which no journaled migration created | no-op on journal-managed databases; on legacy environments restore from a backup |
| `packages/db/drizzle/down/0129_canonical_schools_fk.down.sql` | forward migration NULLed dangling "users"."school_id" / "learners"."school_id" references; pre-update values were not captured | restore affected rows from a backup taken before the forward migration |
| `packages/db/drizzle/down/0132_curriculum_mode_canonical.down.sql` | forward migration ran a data UPDATE on "learners"; pre-update values were not captured | restore affected rows from a backup taken before the forward migration |
| `packages/db/drizzle/down/0135_learner_relationship_limits.down.sql` | forward migration normalized legacy status spellings (CANCELED→CANCELLED) on "learner_teachers"/"learner_therapists"/"learner_caregivers"; pre-update values were not captured | restore affected rows from a backup taken before the forward migration |
| `packages/db/drizzle/down/0297_p01_discovery_bundle_sessions.down.sql` | the forward migration marked every in-progress baseline session but each learner's most recently active one (newest `updated_at`, then `started_at`) `abandoned` (one in-progress bundle per learner); the rollback deliberately does not re-open them — that would hand the pre-0297 start route a stale resumable run. The rollback also REFUSES while bank items recorded as non-academic or non-English exist (pre-0297 selection would serve them as scored academic items). 0297 is also flagged unsafe for an `assessment-svc` image rollback (the author-time register in [`rollback-runbook.md`](./rollback-runbook.md)): a pre-0297 image runs only after this rollback | the affected sessions, each learner's kept session and the pre-update status / updated_at are in `adaptive_baseline_session_dedupes`, exported to JSONL (destructive-exports.json) before the table is dropped; delete the bank versions holding non-academic / non-English items (or restore them from a backup) before rolling back |
| `packages/db/migrations/down/0048_audit_events_v2.down.sql` | dropping the partitioned audit_events_v2 destroys all audit event rows in every monthly partition | restore from the WORM/object-lock archive or a database backup |

Notes on scope: rows in tables **created inside a rollback window** are always
lost when that window is rolled back (the table is dropped) — that is inherent
to rollback, reported explicitly by the harness, and not listed as a separate
registry entry per table.

## Hand-written migrations (`packages/db/migrations/`)

The hand-written files (0044… + `enterprise_*`) are applied out-of-band (not
journaled). Their down files in `packages/db/migrations/down/` are standalone
and are NOT driven by `db:migrate:down`. Most of their objects are ALSO owned
by the journaled backfill `drizzle/0062_backfill_pgtable_drift.sql` — on
journal-managed databases use the journal down files, not these. Apply a
hand-written down by hand only against databases that received the
hand-written forward file out-of-band. The `migration-cycle` job exercises
this chain on every PR (fresh database + minimal journal prefix for its
prerequisites, full up → down → up with every down file executed).

## Rolling back the apps/web journal

The web app keeps its OWN drizzle journal and database
(`apps/web/src/server/db/migrations`). Roll it back with the generic journal
runner and its reviewed down files:

```bash
DATABASE_URL=<web app database> node packages/db/scripts/run-journal-down.mjs \
  --journal-dir apps/web/src/server/db/migrations --steps N [--dry-run]
```

Same fail-closed semantics as the packages/db runner: refuses when any step
in range lacks a down file or when the bookkeeping rows don't line up; one
transaction per step; deletes the drizzle bookkeeping row so the app's
on-boot migrator re-applies cleanly.
