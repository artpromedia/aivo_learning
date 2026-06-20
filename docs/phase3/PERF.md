# AIVO Phase 3 — Performance & Scale (PROMPT 5)

## SLOs (per critical path)

| Path | p95 latency | Error rate | Event lag |
|---|---|---|---|
| Route read (IEP/progress/trust/…) | < 300 ms | < 0.5% | — |
| Tutor turn (deterministic) | < 150 ms | < 0.5% | — |
| Event publish → subscriber fan-out | < 20 ms/event | < 0.1% | < 1 s |
| CBM probe → IEP proposal (end-to-end) | < 500 ms | < 0.5% | < 1 s |

Latency + error rate are observable live via `getMetrics()` (exposed at `/api/health`).

## Load test (in CI)

`__tests__/perf.test.ts` drives the **event spine** (the load-bearing path for IEP/progress/
analytics): 300 publishes with persistence + fan-out, asserting every event is delivered and durably
stored within the bound. This guards against pathological regressions (accidental N+1, sync stalls).
A full district-scale k6/Gatling profile (10k concurrent learners) is the infra-level step that runs
this same path against managed Postgres.

## Indexing (review of `db/schema/**`)

Hot read paths are indexed — every learner-scoped table carries a `(tenant_id, learner_id)` or
`(tenant_id, …)` btree:
`brain_state_learner_idx`, `trace_learner_idx`, `cbm_series_learner_idx`, `cbm_probe_series_idx`,
`alignment_learner_idx`, `iep_profile_learner_idx`, `iep_goal_profile_idx`, `consent_learner_idx`,
`guardrail_event_tenant_idx`, `lesson_tenant_idx`, `event_tenant_type_idx`, `event_subject_idx`,
`audit` is queried by `(tenant_id, seq)`. No unindexed full-table scan on a request path.

## Hotspot notes & remediations

- **No N+1 in the assemblers** — `getLivingIep`/`getContentStudio`/`getTrustSafety` batch-select each
  child table once and join in memory (maps keyed by id), not per-row queries.
- **Append-only audit** uses a per-tenant `max(seq)` + last-hash lookup in a transaction — indexed by
  `(tenant_id, seq)`; for very high write volume, shard the chain per tenant (already tenant-scoped).
- **Cache hot reads** — the standards graph + goal bank are tenant-static; a request-memo/Redis cache
  is the next step (documented, not yet needed at current scale).
- **Backpressure** — the in-process bus is synchronous; at scale, move fan-out to a queue
  (the legacy BullMQ/NATS transport) behind the same `publish()` API — callers don't change.
- **Degradation** — the brain degradation ladder (`full → deterministic`) keeps tutor turns within
  SLO under LLM latency/failure; the frontend renders loading/error states per the state contract.
