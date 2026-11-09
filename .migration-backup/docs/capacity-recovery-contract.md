# Capacity, admission and recovery — the shared contract (SG-3)

The one contract the operator console (DV-1) and the learner/staff
recovery states (DV-2) build against. Everything here is implemented and
tested in this repository; nothing is a mock, and no state below may be
invented by a frontend.

## Where capacity decisions happen

```
app (ai-svc routing) → model-serving gateway (/v1/{model}/invoke)
                     → per-pool runtime balancer (SG-1, mixed warm+overflow)
                     → verified runtime replicas
```

- One **end-to-end monotonic deadline**: ai-svc's routing decision carries
  a latency budget; the gateway admits under its remaining total deadline
  and forwards the remaining budget as `x-aivo-deadline-ms` on the runtime
  hop; the balancer subtracts its own elapsed time and fails over only
  inside the original budget. An exhausted deadline is a clean 504
  (`deadline-exceeded`), never a late retry.
- **Shared fair admission** (`shared_capacity.py`): one bounded queue per
  pool in the shared database — never multiplied per gateway replica —
  with separate interactive/background slots and per-tenant bounds, so a
  class burst cannot monopolize all capacity.
- **Workload class is decided by TASK** (`taxonomy.capacity_class_for_task`,
  signed into the capacity context by ai-svc; the gateway verifies the
  signature and ignores anything the body claims):
  - interactive — every turn a person is waiting on, reasoner work
    included: `visual_homework`, `complex_stem`, `verification`,
    `document_understanding`, `assessment_review`, all tutoring turns;
  - background — the pipelines: `practice_generation`,
    `assessment_generation`, `learning_path_decision`, `iep_adaptation`;
  - unknown task → the verified role default stands.
  A reasoner request is never background merely because it runs on the
  reasoner — and background class never weakens the no-downgrade rule.

## The availability envelope (what DV-2 renders)

Every non-served outcome of `POST /v1/{model_id}/invoke` is the truthful
`UnavailableStateEnvelope`:

```json
{"unavailable": {"state": "unavailable",
                 "capabilityId": "model-serving.invoke.<model>",
                 "reasonCodes": ["…"],
                 "fallback": "none",
                 "retryAfterSeconds": 1.0}}
```

`reasonCodes` vocabulary relevant to capacity recovery (plus HTTP status
and the `Retry-After` header, always consistent with `retryAfterSeconds`):

| reasonCodes | HTTP | Meaning | Honest UI recovery |
| --- | --- | --- | --- |
| `runtime-busy:no-headroom` / `runtime-busy:queue-full` / `runtime-busy:queue-wait` | 503 | Ready, identity-verified capacity exists; its measured headroom is spent right now. `retryAfterSeconds` is the upstream's own hint (default 1). | Short factual busy state; retry after the hint; PRESERVE the learner's work. Never show a progress bar. |
| `runtime-no-capacity:no-capacity` / `runtime-no-capacity:mixed-identity` | 503 | No eligible worker at all (default hint 5 s). | Bounded unavailable state: continue current work, save/resume, adult help. |
| `deadline-exceeded` | 504 | The total budget elapsed (queue, retries and runtime included). | Same as unavailable; the attempt is over, the work is preserved. |
| `queue-full` / `queue-wait` / rate-limit codes from admission | 429/503 | Shed BEFORE any GPU work. | Retry after the hint. |
| anything else (`runtime-error:http_*`, `runtime-unreachable:*`, binding/ceiling blockers) | varies | A real failure or a governance hold — not a load condition. | Unavailable state; no retry-spam. |

Rules the backend enforces and the frontend must not undo:

- **No queued state without a durable job.** This route is synchronous:
  "queued" may only be shown for an actual durable server job elsewhere;
  a 503 here is busy/unavailable, not queued.
- **No learner-triggered cold wait.** A saturated or cold plane answers
  immediately (the balancer never routes into a cold start; qualification's
  120 s warm path is unreachable by learner traffic).
- **No silent downgrade.** A mandatory reasoner task that cannot be served
  returns through ai-svc as `review_queued` / `unavailable`
  (routing/orchestrator.py) — never a tutor-pool answer in its place.
- **No streaming.** Responses are complete, safety-validated bodies;
  measure/display full-response latency, never fabricate token progress.
- **Nothing internal leaks.** Envelopes carry no GPU, provider, topology
  or private-reasoning detail; learner payloads stay minimized.

## Operator read models (what DV-1 renders)

- Balancer `GET /healthz` (per pool): per-upstream `phase`
  (standby → unobserved → validating-model → loading → ready →
  draining/drained, plus unreachable / process-alive / unhealthy /
  quarantined), `transport`, `activation`, `inflight`, `abandonedLeases`,
  `maxInflight`, `headroom`, identity, `observationAgeSeconds` on
  serverless transports. A `desired`/`loading`/`standby` worker is never
  available capacity; stale observations read `stale-observation`.
  Contract: `infra/runpod/balancer/mixed-upstreams.md`.
- Reconciler status + plans (SG-2, `capacity_policy_reconciler.py`):
  leader term, per-pool supply backoffs, unknown-cost workers, decision
  blockers quoting the signed-ceiling lift conditions, and
  `providerCapGuaranteed: false` always. A dry-run plan carries zero
  provider mutations; estimated vs reserved vs observed vs reconciled
  cost states come from the reconciler's worker records and the SG-0 cost
  worksheet — never describe an estimate as a guaranteed cap.
- Capacity telemetry (`capacity_metrics.py`): closed-label aggregate
  queue-wait histograms and admission states; it structurally refuses
  tenant/learner labels. Missing telemetry is UNKNOWN, not zero.

## Provisional latency targets (validation targets, not claims)

From `capacity-policy.v1.json → queueDeadlineBudgets`, marked
`provisional: true`: interactive queue-wait p95 ≤ 1 s, first safe
learner-visible result p95 ≤ 3 s, short tutor response p95 ≤ 8 s /
p99 ≤ 15 s, no admitted interactive request waiting on a cold load.
SG-4 measures feasibility; changing a target is an explicit product
decision, never a silently weaker threshold.

Verified by `services/model-serving-svc/tests/test_runtime_busy_envelope.py`,
`services/ai-svc/tests/test_capacity_task_class.py`, the shared-capacity,
overload/cancellation and orchestrator suites, and
`ml/tests/test_balancer_mixed_upstreams.py`.
