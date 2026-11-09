# District overview at scale — operations runbook

Covers the rebuilt district overview read path (admin-svc): eight bounded
SQL aggregates, last-known-good (LKG) snapshots, the off-path read audit,
and the tenant compliance model. Companion to
`docs/runbooks/district-dashboard-outage.md` (the flag/deployment outage
playbook) and `docs/perf/district-overview-benchmark.md`.

Environment knobs (admin-svc):

| Env | Default | Meaning |
| --- | --- | --- |
| `DISTRICT_OVERVIEW_POOL_MAX` | 4 | dedicated read-pool size (per replica) |
| `DISTRICT_OVERVIEW_STATEMENT_TIMEOUT_MS` | 4000 | server-side cap per aggregate statement |
| `DISTRICT_OVERVIEW_READ_CONCURRENCY` | 4 | concurrent statements per overview request |
| `DISTRICT_OVERVIEW_FRESH_WINDOW_MS` | 15000 | coalescer reuse window for a fully-successful read |
| `DISTRICT_OVERVIEW_SNAPSHOT_MAX_STALE_MS` | 604800000 (7d) | oldest LKG snapshot the fallback may serve |

Key metrics (Prometheus, `/metrics` on admin-svc):

- `district_overview_source_read_seconds{source,outcome}` — per-aggregate latency
- `district_overview_source_read_failures_total{source,reason}` — reasons:
  `statement_timeout | db_unreachable | circuit_open | request_aborted | query_failed`
- `district_overview_snapshot_events_total{event}` — `saved | miss | stale_served | expired | refresh_failure | load_failure | tenant_purged`
- `district_overview_snapshot_served_age_seconds` — age of served snapshots
- `district_overview_coalesce_total{event}` — `miss | joined_inflight | served_fresh`
- `district_read_audit_events_total{event}` — `enqueued | written | retry | dead_letter | deduped | dropped_overflow`

---

## 1. Dashboard shows amber "Data from …" stamps (stale serves)

`state=stale` sections mean live aggregates are FAILING and verified
snapshots are covering. This is the system working — but the underlying
failure needs triage.

```bash
NS=aivo-prod
POD=$(kubectl -n $NS get pods -l app.kubernetes.io/name=admin-svc -o name | head -1)
# Which aggregates fail, and why?
kubectl -n $NS exec $POD -- wget -qO- http://localhost:3000/metrics \
  | grep district_overview_source_read_failures_total
```

| Dominant reason | Meaning | Action |
| --- | --- | --- |
| `statement_timeout` | aggregates exceed the 4s cap — bloated tables, lost index, plan flip | §2 |
| `db_unreachable` | connection failures | standard DB triage; snapshots keep serving inside max-stale |
| `circuit_open` | breaker latched after ≥5 consecutive dependency failures | fix the dependency; breaker half-opens after 15s cooldown on its own |
| `query_failed` | non-transient SQL error (logged `pg_class`/`pg_code`) | a 42xxx class = code/schema drift — page the owning team |

Stale serving is bounded: after `DISTRICT_OVERVIEW_SNAPSHOT_MAX_STALE_MS`
(7d default) sections turn honestly `unavailable`. If a long incident needs
a longer window, raise the env var deliberately (recorded change) — never
serve data older than the district can reasonably act on.

## 2. Statement timeouts on a big tenant

1. Confirm the indexes exist (the 0231 set):
   ```sql
   SELECT indexname FROM pg_indexes WHERE indexname IN
     ('idx_learners_tenant_school_created','idx_ic_tenant_type_status',
      'idx_district_admin_invites_active','idx_iep_profiles_learner_lifecycle',
      'idx_iep_goals_learner_status','idx_interventions_learner_status',
      'idx_caseload_tenant_status_school');
   ```
2. Check plans against the live tenant (queries in
   `docs/perf/district-overview-benchmark.md`); the learners aggregate must
   be an Index Only Scan on `idx_learners_tenant_school_created`.
3. `ANALYZE learners, iep_goals, iep_profiles, caseload_assignments,
   interventions;` after any bulk import.
4. As a stop-gap, raising `DISTRICT_OVERVIEW_STATEMENT_TIMEOUT_MS` trades
   latency for fewer stale serves; the JS-side race and the request abort
   path stay in force.

### Index builds on very large fleets

Migration 0231 creates its indexes transactionally (repo migrator
convention — `CONCURRENTLY` is unavailable inside it). On a database where
the `learners` build would block writes too long, pre-create out-of-band,
then run the migration (its `IF NOT EXISTS` makes it a no-op):

```sql
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_learners_tenant_school_created
  ON learners (tenant_id, school_id, created_at);
```

## 3. Full database outage

LKG snapshots live in the SAME Postgres: a total outage takes them too —
by design (no second store to drift). What holds the line then:

- admin-svc `/ready` fails (`database` check) → rollouts stall, traffic
  drains to replicas that still answer;
- the web transport classifies the failure (`connection_refused` /
  `timeout`), retries once bounded, renders the ONE-incident banner; the
  IEP figure (separate service) stays live.

After recovery: the circuit breaker half-opens automatically; the first
successful read refreshes snapshots. Verify:
`district_overview_snapshot_events_total{event="saved"}` increasing and
stamps clearing from the dashboard.

## 4. Snapshot hygiene

- **Purge one tenant** (offboarding / data lifecycle): tenant-row deletion
  cascades; for an explicit purge:
  ```sql
  DELETE FROM district_overview_snapshots WHERE tenant_id = '<tenant>';
  ```
- **Age sweep** (optional): rows past max-stale never serve, but a periodic
  `DELETE ... WHERE saved_at < now() - interval '14 days'` keeps the table
  tidy (uses `idx_district_overview_snapshots_saved`).
- **Never** edit envelope JSON in place — the store only ever holds what a
  verified authorized read produced.

## 5. Compliance score wrong / needs recalculation

The score is computed live from ≤16 control rows + evidence aggregates;
snapshots record history. To force a recalculation + snapshot (e.g. after
a bulk evidence import or an expiry boundary you want recorded):

```bash
curl -X POST "$ADMIN_SVC/admin/districts/<tenantId>/compliance/recalculate" \
  -H "Authorization: Bearer <district-admin-token>"
```

Diagnosis order:
1. `GET /admin/districts/<id>/compliance` — the drawer shows every control,
   its effective status, and missing evidence (evidence-less "met" is
   deliberately demoted to partial; accepted-but-expired evidence stops
   counting at read time).
2. Score `null` is correct when nothing is measurable (all excluded /
   weight 0 / no controls declared) — never force a number.
3. Score history: `district_compliance_score_snapshots` (tenant-scoped,
   newest by `computed_at`) carries the included/excluded controls and
   weights behind every number.
4. The audit trail for every mutation is in `admin_audit_log`
   (`district_compliance.*` actions).

## 6. Read-audit backpressure

`district_read_audit_events_total{event="dead_letter"}` climbing = audit
writes failing repeatedly (each entry retries 5× first). The dashboard is
unaffected (by design); the trail is degrading:

1. Check DB health + the `admin_audit_log` advisory-lock contention
   (`pg_locks` on `hashtext('admin_audit_log')`).
2. Dead-lettered entries are logged (`district_read_audit_dead_letter`,
   with request ids) — replay by grepping the log window once the cause is
   fixed; entries dedupe by request id so replays cannot double-write.
3. `dropped_overflow` events mean sustained producer overrun (queue cap
   1000) — that is a capacity signal, not a blip; scale replicas or raise
   the cap consciously.

## 7. Perf regression checks

Reproduce the benchmark locally or in staging:

```bash
cd services/admin-svc
DATABASE_URL=... npx tsx scripts/perf/seed-district-scale.mts    # 500 schools / 260k learners
DATABASE_URL=... npx tsx scripts/perf/bench-district-overview.mts
```

The report (docs/perf/district-overview-benchmark.md) asserts: ≤8
statements per request, reconciliation against direct SQL controls, and
prints EXPLAIN ANALYZE for the two heaviest aggregates. Treat container
numbers as architecture sanity checks; production SLO claims require a
production-equivalent database profile.
