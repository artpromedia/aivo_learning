---
status: current
owner: model-program
last_verified: 2026-11-27
---

# ADR 0023 — Runpod GPU serving topology: two RTX 6000 Ada replicas

- **Status:** superseded in part by [ADR 0024](./0024-dual-model-tutoring-routing.md) (`infra/runpod/fleet.json` has been retired in favor of `infra/runpod/deployments/dual-model/*.json`; current execution truth lives in `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`)
- **Date:** 2026-08-27
- **Owners:** model program / platform infrastructure

## Context

AIVO expects multiple school and family pilots to run at the same time
(~4,200 registered users, ~1,500 regularly active pilot users, a planned
~50-school U.S. pilot footprint, family trials, and potential Gulf-region
activity across time zones). The current model strategy is 7B–8B class
models. Production GPU capacity is rented from Runpod Secure Cloud.

The metric that sizes this fleet is **simultaneous active generations**,
not enrollment: classroom activity synchronizes bursts (a teacher starts
the whole class on an exercise at once). The load-test ladder that must
pass before learner traffic: 25 / 50 / 100 / 200 concurrent generations,
with 300 as a failure/overflow probe
(`e2e/load/k6-model-concurrency.js`).

An earlier working recommendation was a single RTX 5090 — attractive for
raw single-request speed, but wrong for a multi-tenant educational
production environment where VRAM headroom, batching, concurrent
sessions, ECC memory, predictable availability and redundancy matter
more. Runpod's own sizing example makes the memory reality concrete: a
Llama-3.1-8B-class model in BF16 serving 50 concurrent ~4,096-token
requests needs roughly 16GB weights + 25GB KV cache + ~6GB runtime ≈
**47GB** — a single 48GB card is at its limit before uneven prompt
lengths, vision requests, longer outputs, or any safety margin.

Prices in effect at decision time (Runpod Secure Cloud, 730 h/month):

| Configuration             | $/hr  | ~$/month 24/7 |
| ------------------------- | ----: | ------------: |
| 1× RTX 6000 Ada 48GB      | $0.84 |       $613.20 |
| 1× A100 PCIe 80GB         | $1.39 |     $1,014.70 |
| 2× RTX 6000 Ada           | $1.68 |     $1,226.40 |
| 1× A100 + 1× RTX 6000 Ada | $2.23 |     $1,627.90 |
| 2× A100 PCIe              | $2.78 |     $2,029.40 |
| 1× RTX PRO 6000 Blackwell 96GB | $2.09 | $1,525.70 |

Name care: the $0.84 card is the **RTX 6000 Ada** (48GB ECC GDDR6,
960GB/s, 4th-gen Tensor Cores, native FP8). The **RTX PRO 6000
Blackwell** (96GB GDDR7, ~1.6TB/s server edition) is a different, newer
product — worth benchmarking later, but it costs more than two Adas and
is still one failure domain.

## Decision

**Start production on 2× RTX 6000 Ada 48GB Secure Cloud pods
(≈$1,226/month), both running the SAME general model**, declared in
`infra/runpod/fleet.json` and provisioned by `infra/runpod/provision.mjs`.

For ~21% more than one A100 PCIe (+$211.70/month), two Adas buy what one
big GPU cannot:

- two independently deployable inference replicas — no complete outage
  when one GPU/pod fails;
- rolling model releases without taking tutoring offline (replica B
  carries the `shadow`/canary stage, is validated, then swaps to primary
  — the gateway's stage ladder and rollback pointer, ADR 0018/0201,
  already model exactly this);
- traffic distribution across simultaneous pilots and per-region routing
  headroom;
- 96GB aggregate VRAM — **aggregate, not pooled**: each invocation must
  fit one 48GB card, acceptable for 7B–8B models and a named revisit
  trigger below;
- native Ada FP8 inference (current vLLM guidance favors FP8 on Ada,
  W4A16/INT8 on Ampere) — quantization is enabled per model only after
  its quality is validated.

Supporting cast, also declared in `fleet.json`:

- **Specialists stay scale-to-zero**: `aivo-math`
  (Qwen2.5-Math-7B-Instruct) and `aivo-code` (Qwen2.5-Coder-7B-Instruct)
  as 24GB Serverless Flex endpoints, min workers 0, until utilization
  justifies dedicated GPUs.
- **Overflow**: a 48GB Serverless Flex endpoint on the same general
  model, min 0 / max 2, absorbing bursts past the always-on pair
  (cold-start caveat: schedule a warm window during school hours if
  first-hit latency shows).
- **Never mix training and live inference**: fine-tuning runs on a
  separate ephemeral pod (A100 class for anything beyond LoRA-on-7B) and
  terminates. `fleet.json` contains no training pod by design.
- Do **not** dedicate one replica to math and the other to ELA — that
  silently deletes the redundancy this topology exists to buy.

### Costed alternatives, kept on the shelf

- **Single-GPU budget (~$1,022/month)**: 1× A100 PCIe 80GB always-on +
  the same scale-to-zero overflow/specialists + 100GB network storage
  (~$7). The right shape when only one always-on GPU can be funded: 80GB
  HBM2e at >2TB/s is nearly the same cost per VRAM-GB as the Ada with
  over twice the bandwidth — strongest for BF16, long context, large
  batches, or an unvalidated quantization story. It remains ONE failure
  domain, one deployment bottleneck; overflow must already be configured
  or a pod failure takes the tutor platform's primary model down.
- **Higher-assurance (~$1,628/month)**: 1× A100 (large-memory primary) +
  1× RTX 6000 Ada (independent backup, canary, quantized-Ada lane).
  The conservative launch shape once multiple simultaneous pilots carry
  real reputational risk; modest relative to several pilots failing on a
  queued or OOM'd inference service.
- **Rejected as the start**: 1× RTX 5090 (single consumer-class failure
  domain, no ECC, no concurrency headroom); 1× RTX 6000 Ada alone (47GB
  of the 48GB budget consumed at the 50-generation stage); 2× A100
  (premature for a 7B–8B stack); 1× RTX PRO 6000 Blackwell (costs more
  than the chosen pair, one failure domain — benchmark later).

## Consequences

- **The gateway stays the gate.** Capacity is not permission: `/invoke`
  answers `UnavailableStateEnvelope` until an active canary/production
  binding exists, and ADR 0018 refuses bindings without a verified
  receipt. For open-weight models the sanctioned path is the `imported`
  receipt track (`aivo_ml/receipts.py` + `aivo_ml/import_base.py`, this
  ADR): a signed receipt binding the exact snapshot digest to the
  upstream identity, a pinned 40-hex revision and a license on the
  serving allowlist — it must NOT claim training inputs, cannot assert a
  corpus origin (invariant 19 is not satisfiable by assertion), and the
  binding-level bars (real-data scorecard + rollback target at traffic
  stages, the offline→…→production ladder) apply to it unreduced.
  `APPROVED_BASE_MODELS` still gates ADAPTING a base (Track A training)
  and stays empty until bases are benchmarked.
- **Traffic spreads through the runtime-side balancer.**
  `infra/runpod/balancer/` is the ONE runtime URL the gateway resolves:
  in-cluster, labeled `app.aivo.dev/role: model-runtime`, least-inflight
  across both cards with failover between them, and `/replica/<name>`
  passthrough as the shadow/canary address. This delivers the
  "~25 requests per GPU" split the sizing above depends on; a single
  replica alone clearing the 50-generation stage remains the degraded-mode
  requirement (one card down), which the 48GB sizing says it can, barely.
- **Specialists are in the family; routing them is runtime work.**
  `aivo-math` and `aivo-code` were added to `AIVO_MODEL_FAMILY` as a
  coordinated contracts change (model-plane.ts + regenerated schemas +
  the Python twin, parity-tested). What still stands before learner
  traffic: an `/invoke`-speaking runtime (the serverless vLLM worker
  speaks Runpod's queue protocol — a pod + adapter when utilization earns
  it), plus each specialist's own imported receipt and receipted
  bindings up the ladder.
- **Egress posture: the balancer is the single egress point.** On the
  balanced path the gateway's default-deny egress and empty allowlist are
  UNCHANGED (the balancer's Service is `.svc`-internal); only the
  balancer's own NetworkPolicy opens TCP 443 out, and only it holds the
  pod path secrets (Vault → ExternalSecret). The direct-wiring fallback
  (`AIVO_MODEL_EGRESS_ALLOWLIST=proxy.runpod.net` + the opt-in
  `model-serving-networkpolicy-runpod.yaml`) remains for environments
  with no cluster in the path. Runtime pods authenticate the
  internet-facing proxy hop with a path secret (`/t/<token>/…`); moving
  that hop onto WireGuard is the strengthening path if the fleet grows.
- **Revisit triggers**: a model above ~8B qualifying for production
  (→ A100/Blackwell class); sustained specialist utilization
  (→ dedicated pod + adapter); the ladder's 100-generation stage
  exceeding p95 bounds on the balanced pair (→ a third replica); Runpod
  price moves that invert the cost table above.
