# Runbook: hot-table learner and audit indexes (migration 0409)

`packages/db/drizzle/0409_hot_table_learner_indexes.sql` adds five indexes
(B14 / G-031):

| Index | Table | Columns | Serves |
|---|---|---|---|
| `tutor_sessions_learner_started_idx` | `tutor_sessions` | `learner_id, started_at DESC` | tutor-svc `GET /api/tutor/sessions/:learnerId` |
| `lesson_sessions_learner_started_idx` | `lesson_sessions` | `learner_id, started_at DESC` | learning-svc learner history reads |
| `audit_events_user_id_idx` | `audit_events` | `user_id` | audit-svc governance (DSAR) reads |
| `audit_events_on_behalf_of_id_idx` | `audit_events` | `on_behalf_of_id` | the same reads (`user_id OR on_behalf_of_id`) |
| `audit_events_tenant_created_idx` | `audit_events` | `tenant_id, created_at` | tenant-scoped review reads |

The same indexes are declared in `packages/db/src/schema/learning.ts`
(`lessonSessions`, `tutorSessions`) and `packages/db/src/schema/audit.ts`
(`auditEvents`).

## Locking

The drizzle migrator runs each migration inside a transaction, so it cannot
use `CREATE INDEX CONCURRENTLY`. The repository's precedent for indexes on
large tables (`0231_district_overview_scale`, `0371_ws2_console_read_indexes`)
is a plain `CREATE INDEX IF NOT EXISTS` in the migration, plus an out-of-band
`CONCURRENTLY` build that an operator can run first. 0409 follows that
precedent.

A plain `CREATE INDEX` takes a `SHARE` lock on its table for the whole build:

- reads continue;
- `INSERT`, `UPDATE` and `DELETE` wait until the build finishes. For these
  tables that means every audit append (`audit_events`) and every tutor or
  lesson session write.

The build time grows with table size. The three tables in the migrator's
transaction are built one after another, and every lock is held until the
transaction commits. On staging, CI and fresh installs the tables are small,
so let the migration build the indexes. Check the table sizes before a
production deploy:

```sql
SELECT relname, pg_size_pretty(pg_total_relation_size(oid)) AS size, reltuples::bigint AS approx_rows
FROM pg_class
WHERE relname IN ('tutor_sessions', 'lesson_sessions', 'audit_events');
```

## Pre-creating the indexes concurrently

Each statement in 0409 is `IF NOT EXISTS`. If the indexes already exist under
the same names, the migration does nothing and takes no build lock.

### When pre-creation is safe

The Database Migrations workflow checks schema evidence before it migrates
(`backfill-drizzle-journal.mjs --gate`). Pre-created indexes count as evidence
that 0409 was applied. Every journal entry before 0409 is then placed as if it
ran before 0409:

- an unrecorded entry with probeable objects is moved to *heal*;
- an unrecorded data-only entry has no evidence of its own, so the backfill
  **refuses** (`UNPROVEN DATA-ONLY`, exit 1, nothing recorded or executed)
  unless the operator names it with `--assume-applied-through <tag>`.
  `0405_weekly_plan_objective_ids` and `0408_shadowed_constraint_reassert`
  are data-only entries. (Before D4 the backfill assumed such entries applied
  and recorded them without running them.)

So pre-create **only on a database whose journal is recorded through
`0408_shadowed_constraint_reassert`**, where 0409 is the only pending entry.
Check this with `action=dry-run` before you start. The plan must read
`migrator tail=1 [0409_hot_table_learner_indexes]`, with 0 rows and 0 heal.

If 0409 ships in the same deploy as earlier unrecorded entries (as in the
integration release that brings 0395–0409), choose one of these:

1. let the migrator build the indexes, if the size check above shows that a
   write pause for the build is acceptable; or
2. migrate the earlier entries first, from a main commit that does not have
   0409 yet. Then pre-create the indexes and deploy 0409.

### 1. Build (operator, primary, direct connection)

Connect directly to the primary, **not** through PgBouncer in transaction
mode. Run each statement on its own in autocommit (`psql` default).
`CONCURRENTLY` refuses to run inside a transaction block.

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

`CONCURRENTLY` takes only a `SHARE UPDATE EXCLUSIVE` lock, so writes
continue. It waits for transactions that are already open, and it scans the
table twice.

### 2. Check that every index is valid

A failed concurrent build leaves an `INVALID` index behind. `IF NOT EXISTS`
then skips over it, and the planner never uses it.

```sql
SELECT c.relname, i.indisvalid
FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
WHERE c.relname IN (
  'tutor_sessions_learner_started_idx', 'lesson_sessions_learner_started_idx',
  'audit_events_user_id_idx', 'audit_events_on_behalf_of_id_idx', 'audit_events_tenant_created_idx'
);
-- for any indisvalid = false:
--   DROP INDEX CONCURRENTLY <name>;   then re-run its CREATE from step 1.
```

### 3. Record 0409 and deploy

Run `action=dry-run`. It must read `1 bookkeeping row(s); heal=0 [-];
migrator tail=0 [-]` and show no `NOTE:` line. Then run
`action=backfill-journal`, which records 0409 from the evidence. If you run
`action=migrate` first, the drift gate refuses it and nothing runs.
`action=migrate` afterwards ends with `clean`.

## Verification

```sql
EXPLAIN SELECT * FROM tutor_sessions
WHERE learner_id = '<learner uuid>' ORDER BY started_at DESC LIMIT 20;
-- expect: Index Scan using tutor_sessions_learner_started_idx, no Sort node
```

## Rollback

`packages/db/drizzle/down/0409_hot_table_learner_indexes.down.sql` drops the
five indexes by name with `DROP INDEX IF EXISTS`. No data is lost, and the
reads go back to sequential scans. Indexes that were pre-created concurrently
have the same names and are dropped the same way. Each drop holds `ACCESS
EXCLUSIVE` briefly and does not scan the table. To avoid even that, drop the
indexes out of band with `DROP INDEX CONCURRENTLY` first.

## Migration 0410: session paging and grace-expiry indexes

`packages/db/drizzle/0410_session_paging_grace_expiry_indexes.sql` adds two
more indexes (deferred items D1 and D14) under the same locking rules as 0409:

| Index | Table | Key | Serves |
|---|---|---|---|
| `lesson_sessions_learner_started_ms_id_idx` | `lesson_sessions` | `learner_id, date_trunc('milliseconds', started_at) DESC, id DESC` | family-svc `GET /api/family/learners/:learnerId/sessions` (cursor paging, `lib/session-page.ts`) |
| `tutor_subs_grace_expiry_idx` | `tutor_subscriptions` | `grace_ends_at` `WHERE status = 'grace_period'` | billing-svc daily add-on grace expiry (`jobs/addon-grace-expiry.ts`) |

`lesson_sessions.started_at` is `timestamp` without time zone, so
`date_trunc('milliseconds', started_at)` is `IMMUTABLE` and the index does not
depend on the session `TimeZone`. The build on `lesson_sessions` takes a
`SHARE` lock (session writes wait) for the build time; `tutor_subscriptions`
is small. Pre-create concurrently under the same conditions as 0409 (journal
recorded through 0409, `migrator tail=1 [0410_session_paging_grace_expiry_indexes]`):

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS lesson_sessions_learner_started_ms_id_idx
  ON lesson_sessions (learner_id, date_trunc('milliseconds', started_at) DESC, id DESC);

CREATE INDEX CONCURRENTLY IF NOT EXISTS tutor_subs_grace_expiry_idx
  ON tutor_subscriptions (grace_ends_at) WHERE status = 'grace_period';
```

then check `indisvalid` for both names as in step 2, and record 0410 with
`action=backfill-journal`.

Verification:

```sql
EXPLAIN SELECT * FROM lesson_sessions
WHERE learner_id = '<learner uuid>'
ORDER BY date_trunc('milliseconds', started_at) DESC, id DESC LIMIT 20;
-- expect: Limit -> Index Scan using lesson_sessions_learner_started_ms_id_idx, no Sort node
```

The partial index is chosen when the planner sees the literal
`'grace_period'` (a custom plan). Under `plan_cache_mode = force_generic_plan`
a parameterised `status = $1` cannot prove the index predicate and the job
scans the table; the default `auto` mode keeps the custom plan whenever the
generic one costs more, which a scan does.

Rollback: `drizzle/down/0410_session_paging_grace_expiry_indexes.down.sql`
drops both by name with `DROP INDEX IF EXISTS`.

## Not part of this migration

The WIP snapshot this was ported from (`origin/worktree-agent-ac964d1d83e4a4ceb`,
345704aa5 / 1f7f5d9f1) also carried a connection pooler, a connection-budget
gate and a load test. They are not ported here and are left for a reviewed
lane of their own.
