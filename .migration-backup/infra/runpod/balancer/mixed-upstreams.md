# Mixed warm + serverless upstreams — balancer contract (SG-1)

One balancer process still fronts ONE pool's binding and is still the one
runtime URL the gateway resolves. `AIVO_BALANCER_UPSTREAM_MODE` now has
three values:

| Mode | Purpose | Shape |
| --- | --- | --- |
| `pods` (default) | warm Pod replica set | unchanged ADR 0023/C09 contract |
| `runpod-serverless` | synthetic QUALIFICATION only | unchanged: one endpoint, shadow stage, declared-synthetic bodies, no background prober, bounded on-demand cold start (`warm_for_request`, ≤120 s) |
| `mixed` | warm Pod baseline + approved Serverless overflow for the SAME binding | this document |

Nothing in `mixed` mode changes what may be served: the gateway's signed
serving ceilings (`serving_ceiling.py`) and the capacity policy
(`infra/runpod/capacity/capacity-policy.v1.json`) still decide traffic
classes and stages. This contract is transport and readiness only.

## Environment contract (mixed mode)

- `AIVO_BALANCER_UPSTREAMS=name=origin,…` — unchanged (origins, never
  path secrets).
- `AIVO_BALANCER_UPSTREAM_TRANSPORT_<NAME>` = `pod` (default) |
  `runpod-serverless`. At least one `pod` upstream is REQUIRED: overflow
  is a bounded addition to the warm baseline, never the only capacity.
  A serverless transport outside `mixed`/`runpod-serverless` modes
  refuses to start.
- `AIVO_BALANCER_UPSTREAM_MAX_INFLIGHT[_<NAME>]` — REQUIRED (≥1) for
  every upstream in mixed mode: the upstream's MEASURED safe concurrency
  (SG-4 supplies measurements; `maxNumSeqs` is an engine bound, not a
  measurement). A ready upstream with no free headroom is counted but
  never selected; when every ready upstream is saturated the balancer
  answers `503 {"reason": "no-headroom"}` with `retry-after: 1` instead
  of pretending capacity.
- `AIVO_BALANCER_RUNPOD_API_KEY` — required when any serverless upstream
  exists; sent as `Authorization: Bearer` ONLY to serverless transports.
- `AIVO_BALANCER_ABANDON_GRACE_SECONDS` (default 30) — see leases below.
- Serverless upstream origins must be `https://<id>.api.runpod.ai`;
  queue-based (`/run`/`/runsync`) RunPod endpoints speak a different
  protocol and are NOT accepted by this contract — only load-balancing
  endpoints that expose the ingress's own `/healthz` + `/invoke`.

## Activation: probing a serverless endpoint is a billing decision

A serverless upstream starts in **standby**: never probed, never routed
to, because an HTTP probe against an idle Serverless endpoint can wake
and bill a worker. The out-of-band scaling authority (SG-2) — the thing
that actually created/warmed the workers — flips it:

```
POST /admin/upstreams/<name>/activate   (x-aivo-balancer-admin-token)
POST /admin/upstreams/<name>/standby
```

`activate` consents to probing; eligibility still requires the probe to
prove identity and readiness. `standby` forgets the last observation, so
re-activation must prove readiness afresh. The routes answer 409 for a
pod upstream. An ACTIVE serverless observation decays: if the last probe
is older than 3× the probe interval the upstream reads
`stale-observation` and is not selected.

Learner-path requests NEVER wait for a cold start in mixed mode: the
qualification `warm_for_request` path does not exist here, and a standby
or cold upstream is simply not a candidate. Prewarming is out of band
(the authenticated `/replica/<name>/healthz` operator lane, or SG-2).

## Readiness phases

Each upstream's honest lifecycle, derived from the replica's OWN healthz
claims (`readiness{static,live,ready}` + `status`) and balancer state —
an HTTP answer alone is never inference readiness, on any transport:

```
standby → unobserved → unreachable | process-alive
        → validating-model   (readiness.static not yet true: weights/signature verification open)
        → loading            (static true, live not yet true: engine load + bounded permitted synthetic warmup open)
        → ready              (readiness.ready true: verified identity, engine loaded, warmup complete)
        → draining | drained (admission withdrawn; in-flight completing vs none left)
        → unhealthy | quarantined
```

`GET /healthz` reports per upstream: `phase`, `transport`, `activation`,
`eligibility`, `admission`, `inflight`, `abandonedLeases`, `maxInflight`,
`headroom`, `identity`, and `observationAgeSeconds` for serverless
transports. Traffic eligibility is UNCHANGED in strictness: probe `ok`
(which now requires `readiness.ready === true` from every transport),
open admission, no quarantine, fresh observation, free headroom.

## Identity, canary lanes, failover, accounting

- Exact model/version/artifact/bundle/stage/pool checks run on every
  worker's probe and on every response, per upstream. On a serverless
  transport the response must CLAIM every expected identity field
  (strict mode) because the provider's routing layer sits between the
  balancer and the worker. A wrong-identity response still quarantines
  stickily and fails over inside the original deadline.
- Canary/old-new artifacts stay in explicit lanes: one balancer = one
  expected binding; a second binding is a second balancer deployment,
  never a relaxed identity check. `/replica/<name>/…` remains the
  per-replica operator lane (and works for serverless upstreams as the
  deliberate, authenticated warm/inspect path).
- Failover tries each eligible upstream at most once within the caller's
  original deadline; a failed generation has no side effects, and a 4xx
  is the caller's error (no retry).
- **Abandoned leases** (conservative accounting under uncertainty): when
  a forward times out or the caller disconnects mid-call, the runtime
  may still be generating. The upstream's headroom slot stays held for
  `AIVO_BALANCER_ABANDON_GRACE_SECONDS` (`abandonedLeases` in healthz,
  `abandoned_lease` counter) — capacity is never resold while completion
  is unknown.
- Drain: `POST /admin/upstreams/<name>/drain` withdraws admission; the
  response and healthz report `draining` while in-flight work completes
  (bounded by the forward timeout) and `drained` after; `resume`
  reopens. No new admission while withdrawn.

## What this contract does NOT provide

- **No token streaming.** The balancer buffers the complete upstream
  response before answering (safety validation happens on full
  responses). Do not promise TTFT semantics on this path.
- **No scaling.** Activation is consent, not creation; worker counts
  and endpoint lifecycles belong to SG-2's governed reconciler.
- **No permission.** Synthetic-only ceilings and stage gates live in the
  gateway and the signed verdicts; a warm, ready, identity-matched
  worker is still not permission.

Verified by `ml/tests/test_balancer_mixed_upstreams.py` (this contract),
`ml/tests/test_balancer_identity.py` (pods contract, unchanged) and
`ml/tests/test_serverless_qualification.py` (qualification contract,
unchanged).
