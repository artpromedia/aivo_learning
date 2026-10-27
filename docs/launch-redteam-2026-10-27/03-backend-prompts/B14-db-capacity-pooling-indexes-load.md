# [B14] Database capacity: connection pooler, pool budget, hot-table indexes, launch load test

## Gaps closed
- G-009 Connection ceiling 720 to 4,800 vs `max_connections=200`, no pooler (P0)
- G-031 Hottest session tables lack learner/tenant indexes (P1)
- G-042 (code half) No launch-scale load evidence (P1)
- G-075 (measure only) Global advisory lock on every audit append (P2)

## Prerequisites
None. Human input: the live production DB topology (G-010, D-02). Build for both cases below.

## Context
Every DB service creates a postgres.js pool via `packages/db/src/index.ts:42-57` (`PG_POOL_MAX` default 10). 24 services do this. Production helm values set `replicaCount: 3` and HPA 3 to 20 (`infra/helm/aivo-service/values-production.yaml:32,44-47`). The CNPG module sets `max_connections = "200"` (`infra/terraform/modules/postgres-cnpg/main.tf:90`). No PgBouncer or CNPG `Pooler` exists in `infra/`. `docs/devops/server-inventory.md` says production actually runs on a single Postgres host `db1` (10.0.0.1) rather than CNPG, so the live limit may differ; the math fails either way at HPA scale.
Indexes: `tutor_sessions` has only `tutor_sessions_curriculum_version_idx` while `services/tutor-svc/src/routes/chat.ts:865-866` filters `learner_id` ordered by `started_at desc`; `lesson_sessions` lacks `(learner_id)`; `audit_events` v1 has only `idx_audit_events_seq` (`packages/db/drizzle/0005_audit_immutability.sql:13`) but `services/audit-svc/src/routes/governance.ts:43,57,70` filters by `user_id`. The drizzle migrator runs in a transaction, so `CREATE INDEX CONCURRENTLY` cannot run inside a migration; `packages/db/drizzle/0231_district_overview_scale.sql:11-19` documents the pattern: pre-create CONCURRENTLY out of band, then a migration with `IF NOT EXISTS` that is a no-op.
Load: `e2e/load/k6-smoke.js` is 5 VUs for 45 s. `e2e/load/k6-model-concurrency.js` is an unbaselined GPU ladder.

## Files to read first
1. `packages/db/src/index.ts`
2. `infra/helm/aivo-service/values.yaml`, `values-production.yaml`, `values-staging.yaml` and per-service values files `infra/helm/aivo-service/values-*-<svc>.yaml` if present
3. `infra/terraform/modules/postgres-cnpg/main.tf`, `infra/terraform/envs/production/main.tf`
4. `docs/devops/server-inventory.md`, `docs/devops/production-deployment-runbook.md`
5. `packages/db/drizzle/0231_district_overview_scale.sql` and its runbook reference
6. `packages/db/src/schema/learning.ts:181-224`, `audit` schema files
7. `e2e/load/k6-smoke.js`, `e2e/load/ops-capacity.js`
8. `scripts/migrations/migration-preflight.sh`

## Required changes
1. Pooler. Case A (CNPG serves prod): add a CNPG `Pooler` resource (`pgbouncer`, `poolMode: transaction`, `default_pool_size` 40, `max_client_conn` 2000) to the production and staging terraform modules, and point service `DATABASE_URL`s at the pooler service. Case B (db1 single host): add a PgBouncer Deployment in `infra/k8s/base/` (2 replicas, PDB, readiness probe, config from ESO) in front of 10.0.0.1:5432, with the same settings. Implement both as separate files; the operator chooses which to apply (state which applies after D-02). Confirm postgres.js works with transaction pooling: set `prepare: false` in `createDb` when env `PG_POOLER=transaction`.
2. Pool budget. Add per-service `PG_POOL_MAX` in helm values so Σ(maxReplicas × PG_POOL_MAX) across services ≤ `max_client_conn` and the pooler's server pool ≤ 180. Default `PG_POOL_MAX=5` for most services; give learning, family, identity, tutor 8. Add `scripts/ci/check-db-connection-budget.mjs` that sums from the helm values and fails CI when the budget is exceeded; wire into `verify-static`.
3. Indexes. New migration `packages/db/drizzle/<next>_hot_table_learner_indexes.sql` with `CREATE INDEX IF NOT EXISTS tutor_sessions_tenant_learner_started_idx ON tutor_sessions (tenant_id, learner_id, started_at DESC)`, `lesson_sessions_tenant_learner_started_idx` likewise, `audit_events_user_id_idx ON audit_events (user_id)`, `audit_events_tenant_created_idx ON audit_events (tenant_id, created_at)`. Add the reviewed down file. Add `docs/devops/runbook-hot-indexes-2026-10.md` with the exact `CREATE INDEX CONCURRENTLY` statements to run before the migration, per the 0231 pattern. Confirm column names against the schema before writing.
4. Load test. Add `e2e/load/k6-launch.js` simulating the stated launch profile: 1,000 concurrent web sessions (60% learner lesson loop, 25% parent dashboard, 10% teacher, 5% admin), ramp 10 minutes, hold 20 minutes, plus 150 concurrent AI chat turns through the BFF (mock provider in staging via the existing LiteLLM mock if available, else real with a capped test tenant). Thresholds: p95 < 800 ms non-AI, error rate < 1%, zero `too many clients`. Export Postgres `pg_stat_activity` count and `pg_locks` waits on `hashtext('audit_events')` during the run (G-075). Add a dispatch-only workflow `.github/workflows/load-launch.yml` targeting staging.
5. Alerts: add a PrometheusRule `aivo-db-connections-high` (active connections > 80% of limit for 2 m, severity page) to `infra/prometheus/`.

## Constraints
- Migration must be safe on a populated table: `IF NOT EXISTS`, no locks beyond what the out-of-band CONCURRENTLY step leaves. Reversible with a reviewed down file. `pnpm db:check:down` must pass.
- Do not change application queries.
- No new npm dependencies; PgBouncer image pinned by digest.
- State any assumption about the live DB host in the report.

## Tests to write
- `scripts/ci/__tests__/check-db-connection-budget.test.mjs`: fixture values over budget → exit 1; current values after change → exit 0.
- Migration cycle passes in CI (`migrations.yml`).
- `packages/db/src/__tests__/create-db-pooler.test.ts`: `PG_POOLER=transaction` sets `prepare: false`.
- Record the k6 run summary in `docs/launch-redteam-2026-10-27/evidence/load-<date>.md`.

## Verification commands
```
pnpm --filter @aivo/db test
pnpm db:check:down
bash scripts/migrations/test-migration-reversibility.sh
node scripts/ci/check-db-connection-budget.mjs
pnpm ci:helm-validate
pnpm ci:k8s-validate
k6 run e2e/load/k6-launch.js -e BASE_URL=https://<staging-host>   # operator, staging
```
Then on staging: `EXPLAIN ANALYZE` the `chat.ts:865` query shows an index scan.

## Definition of done
- All verification commands pass; the load run on staging meets thresholds with zero connection errors, or the report states exactly which threshold failed and at what load.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B14`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. Include the measured peak connection count and audit lock wait time.
