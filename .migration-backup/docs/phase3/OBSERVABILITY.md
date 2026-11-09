# AIVO Phase 3 — Observability & Ops (PROMPT 6)

## Instrumentation (implemented)

- **Correlation IDs** — `core/observability.newCorrelationId()`; every route response carries
  `x-correlation-id` (set in `core/http.guard`). Logs are tagged with it for request tracing.
- **Structured logs** — `logEvent({level, msg, correlationId, …})` emits JSON lines (greppable,
  shippable to any log backend). Subscriber failures and handler errors log at `error`.
- **Metrics** — `core/observability` registry: request count, count-by-status, total/avg latency,
  error count + rate. Recorded for every request in `guard()`. Proven in `__tests__/observability.test.ts`.
- **Health/readiness** — `GET /api/health` (unauthenticated): checks DB connectivity (`select 1`),
  uptime, and returns the metrics snapshot. Drives synthetic monitors + load-balancer probes.

In production these instrumentation points feed OpenTelemetry/Prometheus; the points are real and
the registry is queryable today.

## Dashboards (to provision on the metrics above)

- **Critical journeys** — tutor turn, IEP proposal→agreement, roster sync, login: request rate, p95
  latency, error rate (from `byStatus`/`avgLatencyMs`).
- **Safety/escalation** — `guardrail.triggered` / `safety.crisis.detected` event counts; open
  `guardrail_reviews` queue depth (already surfaced as a Trust KPI).

## Alerting (rules to wire)

| Alert | Condition | Source |
|---|---|---|
| SLO breach — latency | p95 > 300ms 5m | metrics |
| SLO breach — errors | errorRate > 1% 5m | metrics `errorRate` |
| Safety escalation | any `safety.crisis.detected` | event spine |
| Sync failure | `sync_runs.status = failed` | integrations |
| Health down | `/api/health` != 200 for 2m | synthetic monitor |
| IEP-proposal stall | proposal open > SLA | `iep_proposals` |

## Runbooks (index — author per alert in `ops/`)

- **Safety escalation** → verify guardian/counselor notified (`guardrail_reviews`), confirm the
  learner-bound text was blocked, review the crisis audit entry.
- **Health down** → check DB reachability (`DATABASE_URL`), recent deploy, roll back per `RELEASE.md`.
- **Sync failure** → inspect `sync_runs.errors`, re-run `POST /api/integrations/[id]/sync`.

Synthetic monitors: hit `/api/health` (liveness), a signed-in `GET /api/trust` (authZ + DB), and a
roster sync ping on a schedule.
