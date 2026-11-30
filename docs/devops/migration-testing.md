# Migration Testing — the blocking `migration-cycle` gate

Every migration system in this repo is exercised through a full
**snapshot → upgrade → verify → rollback → verify → upgrade-again →
integration-tests** cycle against a real Postgres 16 before it can merge.
The gate is the `migration-cycle` job defined in
`.github/workflows/migrations.yml` and invoked from `ci.yml` (required on
every PR that touches a migration path, on every push to `main`,
and nightly on a deeper window). **No `continue-on-error`, no `|| true`** — a
missing, failing, or *unexercised* down migration is a red PR.

## The migration systems under test

### Legacy staging district-column compatibility

The staging database can retain `learners.district_id uuid` with a foreign
key to `school_districts(id)`, despite the already-recorded `0001` contract
being `varchar(100)`. The journal classifier does not detect this type drift.
Migration `0349` then fails with `uuid = character varying`; retrying the
unchanged migration or marking it applied does not repair the database.

The explicitly authorized, one-time
[`repair-staging-learner-district.sql`](../../packages/db/scripts/repair-staging-learner-district.sql)
restores that existing contract, not a new migration. It refuses every database
except `aivo_staging`, acquires the normal migration advisory lock and an
exclusive learner-table lock, and requires all district IDs to be NULL and the
exact known legacy foreign key. It removes only that FK and changes the column
to `varchar(100)` in one transaction. Other learner data, foreign keys and
migration journal entries are untouched. Unexpected types, populated district
associations or different constraints require separate investigation, not a
force option. An already-compatible column is a no-op.

Use only with verified staging connection credentials, PostgreSQL error-stop
enabled, and an operator audit recording the SQL hash, before/after catalog
state, learner counts and journal head. Never print connection credentials.
After the repair, dispatch `migrations.yml` with `environment=staging` and
`action=migrate`; require its post-migration verification to pass before
claiming schema readiness. Production is not supported by this repair.

Its real-PostgreSQL regression tests cover data/journal preservation,
idempotency, refusal of populated associations or unexpected schema, advisory
lock contention, wrong-database refusal, and transactional rollback:

```sh
node --test packages/db/scripts/__tests__/repair-staging-learner-district.test.mjs
```

### Versioned migration chains

| System | Forward | Down | Runner |
| --- | --- | --- | --- |
| packages/db drizzle journal | `packages/db/drizzle/<tag>.sql` (+ `meta/_journal.json`) | `packages/db/drizzle/down/<tag>.down.sql` | forward: drizzle migrator (`db:migrate`); rollback: `packages/db/src/migrate-down.ts` (the production runner) |
| packages/db hand-written chain | `packages/db/migrations/<name>.sql` (0044…, `enterprise_*`) | `packages/db/migrations/down/<name>.down.sql` | `verify-sql-migrations-cycle.mjs` (file-exec, one tx per down) |
| apps/web drizzle journal (the web app's OWN database) | `apps/web/src/server/db/migrations/<tag>.sql` | `apps/web/src/server/db/migrations/down/<tag>.down.sql` (generated + reviewed) | forward: drizzle migrator; rollback: `packages/db/scripts/run-journal-down.mjs` |
| service-local SQL | `services/*/src/db/migrations/*.sql` (globbed dynamically — alerts-proxy, status-page, billing, data-governance, reports, responsible-ai, and any future dir) | `services/<svc>/src/db/migrations/down/*.down.sql` | `verify-sql-migrations-cycle.mjs` |

New chains and new files are discovered dynamically (directory glob + journal
read) — nothing is hardcoded to a migration number.

## What one cycle proves

1. **Sanitized production-like snapshot** (`make-sanitized-snapshot.mjs`):
   the chain is applied up to the *previous release point* — resolved
   dynamically as "everything except the forward files added relative to
   `origin/main`" (override: `--baseline N`, env `BASELINE_REF`); a minimum
   rollback window (3 on PRs, 25 nightly via `MIN_WINDOW`) is always kept.
   Then a deterministic, multi-tenant, FK-correct synthetic dataset is loaded
   (`packages/db/scripts/fixtures/sanitized-seed.mjs`): 3 tenants across
   B2C/B2B types, schools, classrooms, 9 users in real roles, learners with
   parent+user links, billing subscriptions, tutor entitlements,
   lesson/problem sessions, homework, and append-only audit rows. **Zero real
   PII, ever** — fixed sha256-derived UUIDs, `@example.com` addresses, pinned
   timestamps; the seed is byte-identical between runs.
2. **Upgrade to HEAD** through the real drizzle migrator.
3. **Data + constraint verification** (`lib/cycle-lib.mjs`):
   - seeded row counts preserved and every sanitized row readable by PK;
   - every FK in `pg_constraint` validated at runtime (anti-join proves no
     orphans) and catalog-validated — constraints added `NOT VALID` (the
     expand/validate pattern, e.g. drizzle `0129`) must *prove* that
     `VALIDATE CONSTRAINT` succeeds (executed inside a rolled-back tx);
   - every NOT NULL column scanned; every CHECK constraint re-evaluated
     against live rows;
   - down-file coverage: `generate-down-migrations.mjs --check` (packages/db,
     both chains) and `generate-web-down-migrations.mjs --check` (web) fail
     on any forward migration lacking a non-empty down file;
   - drizzle schema drift (`check-schema-drift.ts`) for packages/db.
4. **Rollback** of exactly the window (all migrations new since the baseline)
   through the reviewed down files, using the real rollback runner. The job
   asserts each expected down migration **actually executed** (per-step
   "rolled back <tag>" evidence) — presence of a file is not enough.
5. **Restored-state verification**: catalog snapshot (tables, columns,
   indexes, constraints, policies, RLS, enums, triggers, functions) must be
   identical to the baseline snapshot, AND `pg_dump --schema-only`
   (normalized) must match the baseline dump byte-for-byte; the sanitized
   rows must still be present and readable.
6. **Upgrade again** to HEAD — proves down → up is repeatable; the re-upgraded
   schema must equal the first post-upgrade schema, constraints re-verified.
7. **Application integration tests against the cycled database** (workflow
   steps after the script): `verify-postgres-rows.mjs` (persistence-table
   smoke), `pnpm --filter @aivo/db test` with `AIVO_TEST_DATABASE_URL` (real
   RLS policy proof), and the DB-backed `@aivo/billing-svc` +
   `@aivo/identity-svc` suites with `DATABASE_URL` pointing at the database
   that just went through down→up.

Evidence for each run is uploaded as the `migration-cycle-evidence-*`
artifact (per-system JSON: baseline, window, new migrations, exercised down
migrations, seeded rows, failures).

### Post-cycle service failures

If the SQL cycle passes but a post-cycle service suite fails, inspect the
application test failure before dispatching migrations against staging or
production. For support consent, HTTP 201 must follow the transaction commit
for both the consent and its audit record; otherwise an immediate session
creation can incorrectly report `support_consent_required`. The durable
support-access test holds the commit behind a barrier and forces a rollback
to verify that no successful response precedes durable consent.

## The rule for every new migration

- **packages/db drizzle**: ship `drizzle/down/<tag>.down.sql` in the same PR
  (`pnpm --filter @aivo/db run db:generate:down`, then review; overrides live
  in the generator's `OVERRIDES` map).
- **packages/db hand chain**: ship `migrations/down/<name>.down.sql`
  (generator `HAND_OVERRIDES` for anything mechanical reversal can't cover).
- **apps/web journal**: ship
  `apps/web/src/server/db/migrations/down/<tag>.down.sql`
  (`node packages/db/scripts/generate-web-down-migrations.mjs`, then review;
  overrides in `WEB_OVERRIDES`).
- **service-local SQL**: ship `down/<name>.down.sql` next to the forward file.

The cycle does not only check the file exists — it **executes** it and
verifies the schema really returns to the previous release point. A down file
that exists but does not reverse its forward migration fails the PR.
Genuinely irreversible operations must carry an
`-- IRREVERSIBLE: <reason>. Restore path: <...>` note (see the registry in
`docs/devops/db-rollback-runbook.md`).

## Reproducing locally

With a local Postgres (throwaway database names are enforced — anything
without `mig_cycle`/`mig_verify`/`throwaway`/`_test_` is refused):

```bash
# Full cycle, packages/db chain (same as CI):
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_mig_cycle \
  node packages/db/scripts/verify-migration-cycle.mjs --system packages-db

# apps/web journal:
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_mig_cycle_web \
  node packages/db/scripts/verify-migration-cycle.mjs --system web

# Every plain-SQL chain (services/* + packages/db/migrations):
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/aivo_mig_cycle \
  node packages/db/scripts/verify-sql-migrations-cycle.mjs --auto
```

Without any Postgres server (PGlite, in-process — same SQL engine, generic
down runner instead of the production rollback runner):

```bash
node packages/db/scripts/verify-migration-cycle.mjs --pglite --system packages-db
node packages/db/scripts/verify-migration-cycle.mjs --pglite --system web
node packages/db/scripts/verify-migration-cycle.mjs --pglite --system web --baseline 0  # full-depth
node packages/db/scripts/verify-sql-migrations-cycle.mjs --pglite --auto
node --test "packages/db/scripts/__tests__/*.test.mjs"   # cycle machinery unit tests
```

Useful knobs: `--baseline N` (pin the release point), `--min-window N`,
`--base-ref origin/main` / `BASELINE_REF`, `--report out.json`.

The deeper reversibility harness (K-step and full-depth rollback of the
packages/db chain with introspective seeding) still exists and is
complementary: `scripts/migrations/test-migration-reversibility.sh` /
`pnpm run db:verify:reversibility` — see the rollback runbook.

## Related blocking gates (same initiative)

- `ci.yml migration-cycle` → calls `migrations.yml` (`workflow_call`); runs on
  every migration-path PR and every push; nightly deep window via schedule.
- `ci.yml python-validate-complete` → every `services/*/pyproject.toml` must
  be in the `python-validate` matrix (a new Python service cannot ship
  ungated).
- `ci.yml infra-integration` → now carries a real Postgres 16 service
  container and runs the `@aivo/db` suite (RLS backstop proof) against it,
  alongside the existing Redis + JetStream NATS brokers.
- `e2e.yml` → the negative-RBAC + cross-tenant isolation suites
  (`auth-rbac.spec.ts`, `admin-rbac.spec.ts`, `cross-tenant.spec.ts`) run as
  their own named blocking step, plus nightly.
- `mobile.yml` → persona/component acceptance suite (jest-expo) is a blocking
  step; `mobile-build.yml` / `mobile-release.yml` have **no
  blocked-equals-green paths**: missing `EXPO_TOKEN`, unlinked EAS project,
  missing store credentials or exhausted EAS quota FAIL, and production
  releases must produce signed iOS **and** Android artifacts
  (`mobile-release-evidence.json`).

### Note on object storage in real-infra E2E

`e2e-realinfra.yml` exercises S3 semantics against a live `moto` server
(real HTTP byte round-trips, presigned URLs, lifecycle rules). MinIO was
evaluated and NOT adopted because the reports-svc live suite pins
`accessKeyId/secretAccessKey = "testing"` (7 chars) and MinIO enforces an
8-character minimum secret; changing the suite's credentials is owned by the
reports-svc stream. If that pin moves to ≥8 chars, swap the moto step for a
`minio/minio` container and set `MINIO_ROOT_USER`/`MINIO_ROOT_PASSWORD` to
match.

## Deploy-time runner + the journal backfill (long-lived databases)

The operator-dispatched path (`Database Migrations` → `workflow_dispatch`)
delegates to `scripts/migrations/migration-preflight.sh` with the real
runners wired in `reusable-db-migrate.yml`:

- `migrate` runs the forward-only drizzle migrator
  (`pnpm --filter @aivo/db run db:migrate`) under the preflight's advisory
  lock, then verifies with
  `backfill-drizzle-journal.mjs --expect-clean`.
- The preflight's drift check is
  `backfill-drizzle-journal.mjs --gate`: it fails closed when
  `drizzle.__drizzle_migrations` is behind the live schema, because the
  migrator would replay months of already-applied files (staging had 5
  bookkeeping rows against 180 journal entries).

To remediate a behind journal, dispatch the workflow with
**action=backfill-journal**: `packages/db/scripts/backfill-drizzle-journal.mjs`
probes every journal entry statement-by-statement against the live catalog
(tables, columns, indexes, constraints, enum types/values; probes superseded
by later drops/renames are excluded), inserts bookkeeping rows only for
migrations whose effects are PROVEN present, and leaves genuinely-pending
migrations for `action=migrate`. Partially-applied or migrator-unreachable
entries (back-journaled `when` values, holes behind newer applied
migrations) require **action=backfill-journal-heal**, which executes exactly
the missing statements and verifies the objects appeared before committing.
Anything ambiguous aborts with a full classification report (also uploaded
as a `migrations-audit/` artifact on every run). Everything runs in one
advisory-locked transaction on the same key the preflight serializes on.

For an unrecorded migration that drops and recreates an index under the same
name, the old index is not proof that the replacement ran. The planner keeps
both statements together so the migrator or healer applies the new definition.
Already-recorded replacements and indexes superseded by later migrations are
not replayed.

Migration `0329_learner_voice` uses `learner_voice_goals`, not the pre-existing
legacy `learner_goals` table. Both forward and rollback paths leave legacy goal
rows, indexes and `goal_progress_entries` foreign keys untouched. The Drizzle
mapping, learner export/erasure inventories and destructive rollback exports
use the new physical table name consistently. This correction was made before
0329 was recorded in either staging or production; do not mark the failed
staging reconciliation as applied or drop the legacy table to bypass it.
