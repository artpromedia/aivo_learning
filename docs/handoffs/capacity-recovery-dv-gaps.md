---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# DV-1 / DV-2 contract gaps against SG-3 (Devin → Claude)

Source: `AIVO_Warm_Capacity_Claude_Devin_Guide_2026-10-30`, DV-1 (operator
capacity and cost console) and DV-2 (learner and staff recovery under load).
Baseline: `main` at `e6205cc61`, which already contains SG-0..SG-4 from
`claude/gallant-albattani-y64d93` (head `73d908234`, 0 commits ahead of main).

The guide says DV work starts "after SG-3 publishes real contracts" and must
"not invent endpoints or fabricate success". `docs/capacity-recovery-contract.md`
defines the envelope and the operator read models, but none of them reaches a
surface a frontend can call. This document lists each gap with its evidence
and the smallest contract that would unblock the frontend. The serving contract
stays owned by the backend; the frontend renders these states as unknown or
unavailable until they ship.

## G1 — The typed busy/no-capacity envelope is dropped before any learner route

The gateway produces it correctly:
`services/model-serving-svc/src/model_serving_svc/routes/invoke.py`
(`_runtime_saturation_envelope`) returns `503`/`504` with
`{"unavailable": {"state", "capabilityId", "reasonCodes", "fallback": "none",
"retryAfterSeconds"}}` and a `Retry-After` header.

Where it is lost:

1. `services/ai-svc/src/ai_svc/services/self_hosted_route.py:796` —
   `try_self_hosted()` reads `reasonCodes` from a 503 and then
   `_fall_back(..., plane_failure=not request_scoped)` and `return None`.
   `runtime-busy:*` / `runtime-no-capacity:*` are not in the request-scoped
   prefix list (`shared-capacity-`, `capacity-context-`, `admission:`,
   `rate-`, `quota-`). So **one ordinary busy reply counts as a plane failure**
   and trips the per-model breaker for every tenant. That contradicts the
   contract rule that busy is a load condition, not an outage. `retryAfterSeconds`
   is discarded.
2. The routed outcome then surfaces as `SelfHostedUnavailable`
   (`routing/errors.py`, `code: "self_hosted_unavailable"`) or as a fallback
   reply. The reason codes and the retry hint are gone.
3. `services/tutor-svc/src/routes/homework.ts:1747` —
   `if (!res.ok) throw new Error(\`ai-svc returned ${res.status}\`)`. The
   catch at `:1875` answers
   `503 {"error":"Homework chat failed","code":"homework_chat_unavailable","retryable":true,"detail":<message>}`.
4. `services/tutor-svc/src/routes/chat.ts:806` answers
   `503 {"error":"Tutor chat failed","detail":err.message}`.

Repro (any staging deploy with one warm pool saturated):

```
POST /api/tutors/homework/session/<id>/message  {"message":"help"}
→ 503 {"error":"Homework chat failed","code":"homework_chat_unavailable",
       "retryable":true,"detail":"ai-svc returned 503"}
# expected per docs/capacity-recovery-contract.md:
→ 503 {"error":{"code":"help_busy"|"help_unavailable", "retryable":bool,
                "retryAfterSeconds":<n>|null, "requestId":"<id>"}}
```

Requested contract (learner-safe, no GPU, provider, model or topology detail):

- ai-svc: treat `runtime-busy:*` as request-scoped (no breaker trip) and pass
  `{state: "busy"|"unavailable", retryAfterSeconds}` up to the caller instead of
  `None`. Keep `fallback: "none"` for mandatory reasoner work. No silent
  downgrade.
- tutor-svc homework/chat: forward a closed learner code
  (`help_busy` | `help_unavailable` | `help_deferred_review`), `retryable`,
  `retryAfterSeconds` (number or null) and the request id. Drop `detail`,
  because the raw upstream message is not learner-safe.
- Optional, needed for "completed but unacknowledged → recover after
  reconnect": accept an `Idempotency-Key` on the message POST and return the
  stored reply on a replay.

## G2 — No operator read model for capacity is reachable over HTTP

The contract names three read models. None of them has a model-serving-svc
route or a platform-admin BFF path:

| Read model | Where it exists today | HTTP surface |
|---|---|---|
| Balancer per-upstream health (phase, transport, activation, inflight, maxInflight, headroom, abandoned leases, identity, observation age) | `infra/runpod/balancer/balancer.py:796` `healthz()` inside the balancer pod (`/healthz`, `/replica/<name>/healthz`) | in-cluster only, no model-serving-svc projection |
| Reconciler status/plans (leader term, supply backoffs, unknown-cost workers, decision blockers, `providerCapGuaranteed:false`) | `infra/runpod/aivo_runpod/capacity_policy_reconciler.py:733` `plan()`, `:768` `status()` | none (library/CLI) |
| Capacity telemetry (queue-wait histograms, admission states) | Prometheus series | not in the generation-health metric families the console reads |

What *is* reachable today, and what the console uses now:
`GET /api/model-serving/readiness` (servable, reason codes, active traffic
stage, signed `ceiling {name, maxStage}`) and
`GET /api/model-serving/serving-gate?pools=…` (binding, runtime identity
status, ceiling, kill switch).

Requested contract — one read-only, versioned document behind `model-serving:read`:

```
GET /api/model-serving/capacity/status
{
  "kind": "aivo.model-serving.capacity-status/1",
  "observedAt": "…Z",
  "pools": [{
    "modelId": "…",
    "regime": "qualification|pilot-exception|production",
    "reducedRedundancy": bool,           # approved single-replica exception
    "warm": {"desired": n, "observed": n, "ready": n, "starting": n,
             "draining": n, "unhealthy": n},           # null when unknown
    "overflow": {"ready": n, "starting": n, "paused": bool} | null,
    "admittedHeadroom": n | null,
    "queueWaitP95Seconds": n | null,
    "learnerAvailability": "available|busy|blocked|unknown",
    "learnerBlockers": ["synthetic-only", "serving-ceiling-active", …],
    "telemetryAgeSeconds": n | null, "stale": bool,
    "lastReconciliationAt": "…Z" | null,
    "leaderTerm": n | null,
    "supplyFailures": [{"at": "…Z", "reason": "…"}],
    "prewarmWindows": [{"schoolTz": "…", "start": "HH:MM", "end": "HH:MM",
                         "measuredLeadSeconds": n | null}],
    "cost": {"estimatedUsd": n|null, "reservedUsd": n|null,
             "observedUsd": n|null, "reconciledUsd": n|null,
             "baselineBudgetUsd": n|null, "overflowBudgetUsd": n|null,
             "providerCapGuaranteed": false}
  }]
}
```

The rule is `null` means unknown, never 0. Desired and starting workers are
never counted in `ready`.

## G3 — No server route for any DV-1 operator action

Dry-run plan, approved prewarm, bounded policy update, pause overflow, drain,
rollback (capacity) and emergency stop have no HTTP operation. The reconciler
`plan()` defaults to `apply_enabled=False` and is not exposed. The guide
requires capabilities, step-up, idempotency, versions and receipts, so the
console shows these actions as unavailable and renders no buttons.

Requested contract: follow the existing operation pattern the console already
consumes (`generation-health` serve-mode actions). That means
`POST /api/model-serving/capacity/operations` with `{action, modelId,
expectedVersion, idempotencyKey, dryRun}`, returning a receipt
`{operationId, state: submitted|queued|running|confirmed|failed|uncertain,
version}`, plus `GET …/operations/{id}` for reconciliation. Also add one
capability id per action to the console capability bag.

## What the frontend ships now (this PR)

- Learner homework chat (web and native): a failed help turn keeps the
  learner's question in the composer and states plainly that help can't answer
  right now. It offers *Try again* and *Keep working*, and shows no progress,
  queue or "busy" claim, because G1 doesn't let it tell busy from unavailable.
- Platform-admin model readiness: a capacity section per pool. It separates
  serving permission and the signed ceiling (real, from `/readiness`) from
  warm/overflow counts, learner availability and cost, which render as
  *Unknown — not published (G2)*. All DV-1 actions are listed as unavailable,
  with no controls (G3).
