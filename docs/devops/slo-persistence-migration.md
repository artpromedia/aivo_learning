# alerts-proxy-svc SLO persistence migration (0054 / drizzle 0160)

alerts-proxy-svc's SLO state moved from the whole-store
`service_runtime_state` JSONB snapshot (plus an in-memory Map store) to
normalized Postgres tables behind a transaction-safe repository
(`services/alerts-proxy-svc/src/slo/repository.ts`):

| Table | Purpose |
| --- | --- |
| `slo_definitions` | One row per SLO; `version` column = optimistic locking (PUT → 409 on conflict) |
| `slo_objectives` | Append-only target/window history; current objective = latest `effective_from` |
| `slo_observation_events` | Append-only good/bad delta ledger (`POST /api/alerts/observations`) |
| `slo_observed_windows` | Rolling aggregate per (service, tenant_key); atomic `ON CONFLICT` increments |

`tenant_id` / `tenant_key` are TEXT external keys (e.g. `tenant-springfield`),
NOT `tenants.id` uuids — deliberately no FK.

When the service has no database handle, the SLO/budget/tenant-health/
observation routes fail closed with `503 { "error": "persistence unavailable" }`.
There is no in-memory fallback; production refuses to boot without
`DATABASE_URL`.

## Forward migration

The migration exists in two idempotent copies (safe in either order):

- `packages/db/drizzle/0160_slo_normalized.sql` — journaled; applied by the
  normal `pnpm --filter @aivo/db run db:migrate`.
- `packages/db/migrations/0054_slo_normalized.sql` — hand-numbered copy for
  operators applying out-of-band environments.

It creates the four tables, then data-migrates:

1. the `service_runtime_state` row `service = 'alerts-proxy-svc'`
   (`state->'slos'`, `state->'observed'`), then
2. the legacy service-local `slos` / `slo_observations` tables if they exist
   (guarded with `to_regclass` + dynamic `EXECUTE`),

with `ON CONFLICT DO NOTHING` / `NOT EXISTS` guards throughout, and finally
DELETEs the `alerts-proxy-svc` runtime-state row.

## Verification queries

```sql
-- All three populated, snapshot row gone:
SELECT count(*) FROM slo_definitions;
SELECT count(*) FROM slo_objectives;
SELECT count(*) FROM slo_observed_windows;
SELECT count(*) FROM service_runtime_state WHERE service = 'alerts-proxy-svc';  -- expect 0

-- Every definition has a current objective:
SELECT d.id FROM slo_definitions d
LEFT JOIN slo_objectives o ON o.slo_id = d.id
GROUP BY d.id HAVING count(o.id) = 0;  -- expect no rows

-- Window counters vs ledger (windows may exceed the ledger only by
-- pre-migration snapshot counts):
SELECT service, tenant_key, good_events, bad_events FROM slo_observed_windows;
```

Service-level check: `GET /api/alerts/slos` returns the definitions with a
`version` field; `POST /api/alerts/observations` (with `x-service-token`)
returns the incremented window.

## Rollback

Through the standard runner (never psql by hand in prod — see
`docs/devops/db-rollback-runbook.md`):

```bash
DATABASE_URL=... ROLLBACK_APPROVED=1 ROLLBACK_STEPS=1 \
  scripts/migrations/migration-preflight.sh --env production --action rollback
```

The reviewed down migration
(`packages/db/drizzle/down/0160_slo_normalized.down.sql`, hand copy
`packages/db/migrations/down/0054_slo_normalized.down.sql`) re-serializes
definitions + current objectives + observed windows back into a
`service_runtime_state` JSONB row for `alerts-proxy-svc` BEFORE dropping the
tables, so a rolled-back (pre-migration) service build boots with its state
intact. Only the `slo_observation_events` delta ledger is dropped — the
pre-migration build never stored it (flagged IRREVERSIBLE in the down file).

Note: the rolled-back service build is the one that still contains
`src/slo/store.ts` / `src/slo/persistence.ts`; the current build has no
snapshot code path.

## Reconcile tool

`services/alerts-proxy-svc/scripts/reconcile-slo.mjs` compares residual
legacy state (snapshot row + legacy tables) against the normalized tables:

```bash
cd services/alerts-proxy-svc
DATABASE_URL=... node scripts/reconcile-slo.mjs                     # drift report (exit 1 on drift)
DATABASE_URL=... node scripts/reconcile-slo.mjs --apply             # import missing rows (idempotent)
DATABASE_URL=... node scripts/reconcile-slo.mjs --export-snapshot slo-snapshot.json
```

`--export-snapshot` writes the normalized state in the legacy serialized JSON
shape (`{ slos: [...], observed: [...] }`) as an operator rollback aid — e.g.
to eyeball what the down migration would reconstruct, or to re-insert a
snapshot row manually in a break-glass scenario.

## Tests

`services/alerts-proxy-svc/src/slo/__tests__/` runs the REAL 0054 forward +
down SQL against in-memory PGlite: repository CRUD/locking/concurrency,
route behavior (including 503-without-db and 409-on-stale-version), restart
durability across server instances, and the snapshot→tables→snapshot round
trip. `cd services/alerts-proxy-svc && npx vitest run`.
