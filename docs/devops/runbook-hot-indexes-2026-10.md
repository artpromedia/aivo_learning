# Runbook — hot-table learner/audit indexes (migration 0342, 2026-10)

Migration `packages/db/drizzle/0342_hot_table_learner_indexes.sql` adds the
B14 (G-031) indexes on `tutor_sessions`, `lesson_sessions` and `audit_events`.
The drizzle migrator runs every migration inside a transaction, so it cannot
use `CREATE INDEX CONCURRENTLY`; a plain `CREATE INDEX` takes a `SHARE` lock
(reads continue, **writes block for the build duration**). On small databases
(staging, fresh installs, CI) that is fine — let the migration build them.

On **production-sized tables** run the statements below out of band FIRST,
per the 0231 pattern (`packages/db/drizzle/0231_district_overview_scale.sql` /
`docs/runbooks/district-overview-scale.md`): every statement in 0342 is
`IF NOT EXISTS`, so the migration then no-ops over the pre-built indexes.

## 1. Pre-create concurrently (operator, before deploying 0342)

Run each statement on the primary with a direct connection (NOT through
PgBouncer in transaction mode — `CREATE INDEX CONCURRENTLY` cannot run inside
a transaction, and the pooler's implicit transactions break it). Statements
are intentionally separate: `CONCURRENTLY` refuses to run in a multi-statement
transaction block, so issue them one at a time (`psql` autocommit).

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS tutor_sessions_learner_started_idx
  ON tutor_sessions (learner_id, started_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS lesson_sessions_learner_started_idx
  ON lesson_sessions (learner_id, started_at DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS audit_events_user_id_idx
  ON audit_events (user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS audit_events_on_behalf_of_id_idx
  ON audit_events (on_behalf_of_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS audit_events_tenant_created_idx
  ON audit_events (tenant_id, created_at);
```

## 2. Verify before deploying the migration

A failed `CONCURRENTLY` build leaves an `INVALID` index behind; the migration
would then "succeed" (`IF NOT EXISTS` no-ops on the invalid index) while the
planner ignores it. Check, and rebuild any invalid one:

```sql
SELECT n.nspname, c.relname, i.indisvalid
FROM pg_index i
JOIN pg_class c ON c.oid = i.indexrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relname IN (
  'tutor_sessions_learner_started_idx',
  'lesson_sessions_learner_started_idx',
  'audit_events_user_id_idx',
  'audit_events_on_behalf_of_id_idx',
  'audit_events_tenant_created_idx'
);
-- any indisvalid = false:
--   DROP INDEX CONCURRENTLY <name>;  then re-run its CREATE from step 1.
```

## 3. Post-deploy verification (definition of done, B14)

On staging/production, the hot read must plan as an index scan:

```sql
EXPLAIN ANALYZE
SELECT * FROM tutor_sessions
WHERE learner_id = '<real learner uuid>'
ORDER BY started_at DESC
LIMIT 20;
-- expect: Index Scan using tutor_sessions_learner_started_idx (no Sort node:
-- the DESC key serves the ordering directly)
```

## 4. Rollback

`packages/db/drizzle/down/0342_hot_table_learner_indexes.down.sql` drops the
five indexes by name (pure `DROP INDEX IF EXISTS`; no data loss — plans revert
to the pre-0342 seq scans). It drops pre-created CONCURRENTLY indexes equally,
since names are identical.

## Note on column order (deviation from the B14 prompt text)

The prompt sketched `(tenant_id, learner_id, started_at DESC)`. The hot query
(`services/tutor-svc/src/routes/chat.ts` GET `/api/tutor/sessions/:learnerId`)
filters `learner_id` **without** `tenant_id`, and Postgres 16 has no skip
scan, so a tenant-leading composite could never serve it. `learner_id` leads
instead; a learner belongs to exactly one tenant, so queries that filter both
columns (learning-svc) are served identically.
