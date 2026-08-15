# AIVO EduCore — Serving Architecture

- **Audited base:** `3feaa4928fec` (see [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md))
- Companions: [GPU_ARCHITECTURE.md](GPU_ARCHITECTURE.md) (training-side GPU
  execution), [OPEN_WEIGHT_STRATEGY.md](OPEN_WEIGHT_STRATEGY.md) (base/candidate
  policy, hosted-fallback doctrine §10), [GAP_LEDGER.md](GAP_LEDGER.md) (EP rows
  cited below), [`subsystem-audits/model-serving.md`](subsystem-audits/model-serving.md)
  and [`subsystem-audits/ai-svc.md`](subsystem-audits/ai-svc.md) (evidence).
- This document specifies how AIVO EduCore artifacts are served. **At the
  audited base no production inference runtime exists** — no vLLM, no runtime
  container image, no k8s Deployment for the gateway or any runtime
  (CURRENT_STATE_AUDIT §3.5). Everything below not cited to code in the tree is
  **planned (this program)** or **blocked-external(...)**. Contract shapes that
  land with this program's branch are cited to
  `packages/aivo-intelligence-contracts/src/educore-production.ts`; the
  runtime/manifest machinery they describe does not exist yet and is never
  described in the present tense. Per rule 30, the CPU pipeline-proof runtime
  is never presented as production serving evidence.

## 1. Current state (executable evidence)

What serves today, verified in [`subsystem-audits/model-serving.md`](subsystem-audits/model-serving.md):

| Fact | Evidence |
|---|---|
| The gateway is `services/model-serving-svc` (FastAPI); it performs **no inference in-process** — it proxies `POST /api/model-serving/v1/{model_id}/invoke` to a per-model runtime URL from env (`AIVO_MODEL_RUNTIME_<ID>_URL`) with an httpx timeout (`AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS`, default 30 s) | `routes/invoke.py:95-141`; `model-serving.md` §BEHAVIOR "Serving path" |
| The only runtime implementation in the repo is `ml/src/aivo_ml/runtime.py`: stdlib `ThreadingHTTPServer` + CPU torch, greedy/temperature decoding, loads a verified export bundle from **local disk** (`torch.load(map_location="cpu")`, runtime.py:47). Its own docstring: "a production GPU runtime (vLLM et al.) replaces the process, not the contract" (runtime.py:10-14) | `model-serving.md` §BEHAVIOR "How models are served today" |
| **No vLLM/Triton/ONNX/GPU code exists anywhere** — those words appear only in docstrings, comments, and design docs; `ml/requirements.txt` pins the CPU torch wheel index | CURRENT_STATE_AUDIT §3.5; `model-serving.md` §RISKS (final bullet) |
| Every invoke response carries binding attribution `{modelId, deploymentId, modelVersion, artifactDigest, stage, latencyMs, output}` — but the fields come from the **DB row**, and the runtime's self-reported `output.artifactDigest`/`bundleDigest` (runtime.py:102-109) is **never cross-checked** against the binding. A runtime URL pointing at different weights mis-attributes silently | `invoke.py:143-151`; `model-serving.md` §RISKS "Metadata-only registry"; EP-25 |
| **No rollout split at the gateway**: invoke selects the single most-recently-activated active `canary\|production` binding (`ORDER BY activated_at DESC LIMIT 1`, invoke.py:103-104) — a canary activated after production takes 100 % of gateway traffic. Percentage/cohort rollout exists only upstream in ai-svc and only gates self-hosted-vs-hosted (`services/ai-svc/src/ai_svc/services/self_hosted_route.py:175-213`) | `model-serving.md` §GAPS 2; EP-26 |
| **Kill switch is env-only**: `AIVO_MODEL_KILL_SWITCH` comma list read per-request (invoke.py:50-52); flipping it requires an env change + restart; no API sets it | `model-serving.md` §GAPS 9; EP-30 |
| **No metrics**: zero Prometheus/OTel instrumentation in model-serving-svc; only per-response `latencyMs` and the `/health` JSON | `model-serving.md` §GAPS 5; EP-29 |
| **No k8s Deployment, probes, HPA, or PDB** for the gateway or any runtime; the only committed inference-plane manifests are the egress NetworkPolicy (`infra/k8s/base/model-serving-networkpolicy.yaml`) and a training Job that addresses a service with no Deployment (`infra/k8s/training-campaign-job.yaml:62`) | `model-serving.md` §INVENTORY, §GAPS 7 |
| **No image is ever built** for model-serving-svc or any runtime (absent from `ci/components.json`) | CURRENT_STATE_AUDIT §1 "CI protection"; EP-39 |
| **No artifact-fetch path**: no object-storage client anywhere in the service or aivo_ml; shard `storage_uri` is an opaque string; digest-vs-bytes verification happens only in `aivo_ml.export.load_bundle`, local dirs only | `model-serving.md` §BEHAVIOR "Artifact acquisition", §GAPS 6 |
| Self-hosted completions record **0 tokens / 0 cost** in ai-svc's budget ledger (`llm_gateway.py:284-288`) | `ai-svc.md` §GAPS 5; EP-31 |

What already works and is **preserved unchanged** by this program:

- **Receipt-gated registration + promotion ladder**: registration requires a
  verified signed `TrainingReceipt`; stage N requires a `receipt_status='verified'`
  predecessor at N−1; `unverified_legacy` never justifies promotion; one-call
  rollback with fail-closed 409s (`deployments.py:110-171, 228-306`;
  tested `test_receipt_gate.py`).
- **Egress fences, both halves**: unconditional hosted-provider suffix denylist
  + default-deny allowlist in code (`egress.py:85-117`, tested
  `test_egress.py:22-31`) and default-deny egress NetworkPolicy
  (`infra/k8s/base/model-serving-networkpolicy.yaml` — DNS + postgres + pods
  labeled `app.aivo.dev/role: model-runtime`:8000 only). AIVO-family ids never
  reach vendor SDKs (`ai-svc` `llm_gateway.py:311-319`).
- **Truthful unavailability**: every degraded path returns the
  `UnavailableStateEnvelope` `{state, capabilityId, reasonCodes, fallback:"none"}`;
  no mock inference exists anywhere in the service (`model-serving.md`
  §BEHAVIOR "Serving path").
- **Shadow invoke** (dark-launch comparison, never caller-affecting;
  `invoke.py:198-255`).

## 2. Target runtime: vLLM pods — planned (this program — EP-24)

Target module `services/model-serving-svc/runtime-vllm/` (does not exist at the
audited base). One runtime Deployment per (model id, deployment binding). The
runtime replaces `aivo_ml/runtime.py`'s **process**, not its **contract**: the
identity-stamped response shape and `/invoke` + `/healthz` surface carry over
(runtime.py:12-14 states this as the design intent; this program makes it
true). Requirements, each fail-closed:

1. **Verified bundle loading.** The runtime loads only a production export
   bundle (`AivoEduCoreArtifact`, `educore-production.ts:635`) fetched from
   `s3://aivo-models/educore/` (bucket is EP-37;
   blocked-external(infra dispatch)). Per-file digests are recomputed and
   compared against the bundle manifest before any weight reaches memory —
   the same refuse-tampered-bytes discipline `aivo_ml.export.load_bundle`
   applies to local dirs today, extended to object storage. A digest mismatch
   is a startup failure, never a warning.
2. **Artifact-digest verification before readiness.** The pod does not report
   ready until the loaded bundle's recomputed `artifactDigest` equals the
   digest in the deployment binding it was launched for. The binding digest is
   injected as an env/flag pin; "loaded *something*" is not ready.
3. **Base-lineage verification.** The bundle's `AivoModelLineage`
   (`educore-production.ts:547`) must name an `approved_base` registry row
   whose approval is unexpired and unrevoked; a bundle with absent or
   unverifiable lineage refuses to serve (`validateAivoModelLineage` blockers
   are startup errors).
4. **Immutable runtime image.** The runtime image is digest-pinned
   (`@sha256:`), built by CI (EP-39), cosign-signed; the deploy surface
   already rejects non-digest refs repo-wide (CURRENT_STATE_AUDIT §1 "Release
   gates") and inference manifests inherit that rule. The image digest is
   reported in every response and in `/healthz`.
5. **Precision.** BF16 weights by default; AWQ-int4 or INT8 only from a
   quantized bundle with a passing `AivoQuantizationReport`
   (`educore-production.ts:697`) — an unvalidated quantization cannot be
   served. Precision is part of the bundle metadata, not a runtime flag.
6. **Continuous batching + paged KV cache** (vLLM native), with
   `gpu_memory_utilization`, max KV blocks, and max batch size fixed in the
   per-profile manifest, never auto-tuned in production.
7. **Warmup before ready**: a fixed warmup prompt set must complete
   successfully (compilation, cache allocation) before the readiness probe
   passes.
8. **Hard limits**: max context length and max output tokens pinned per model
   version (from the model card); per-request timeout; per-model concurrency
   cap; over-limit requests get structured 4xx errors, not truncation.
9. **Graceful drain**: SIGTERM stops admission, finishes in-flight requests up
   to the drain deadline, then exits; `terminationGracePeriodSeconds` in the
   manifest matches.
10. **Liveness ≠ readiness**: liveness is process health only; readiness is
    bundle-verified + warmup-complete + not-draining.
11. **Runtime identity endpoint**: `/healthz` returns
    `{modelId, modelVersion, artifactDigest, bundleDigest, runtimeImageDigest,
    precision}` — the GPU analogue of `runtime.py:99-109`'s `identity()`.
12. **Metrics**: Prometheus `/metrics` (vLLM's exporter + program-specific
    series, §8).
13. **Structured errors**: every failure is a typed JSON error with a reason
    code; the gateway maps runtime failures to `UnavailableStateEnvelope`
    reason codes as it does today (`invoke.py:118-141`).

Running any of this is **blocked-external(GPU hardware + cluster)** — EP-X5,
EP-X8.

## 3. Gateway contract (preserved, extended)

The model-serving-svc gateway remains the only path to a runtime; ai-svc calls
it with `x-service-token` (`self_hosted_route.py:412-417`) and nothing else in
the platform talks to runtime pods directly (NetworkPolicy-enforced). The
current response contract (`invoke.py:143-151`) is preserved and extended —
planned (this program) — so every gateway response carries:

| Field | Source | Today |
|---|---|---|
| `modelId` (AIVO model id) | binding row | present (`invoke.py:145`) |
| `modelVersion` | binding row | present |
| `artifactDigest` | binding row, **cross-checked** (§4) | present, un-cross-checked |
| `bundleDigest` | runtime response, verified against bundle manifest | inside `output` only (runtime.py:108) |
| `deploymentId` | binding row | present |
| `runtimeImageDigest` | runtime `/healthz` identity | absent (EP-46: never a placeholder string) |
| `servingMode` | gateway (`aivo_self_hosted` on this path) | absent; ai-svc derives it today (`agent/loop.py:86-103`) |
| `usage` `{promptTokens, completionTokens}` | runtime response | inside `output` only; ai-svc bills 0 (EP-31) |
| `latencyMs` | gateway-measured | present (`invoke.py:149`) |
| `stage` | binding row | present |

`usage` propagation closes EP-31: ai-svc's budget ledger records real
self-hosted token counts instead of `0/0` (`llm_gateway.py:284-288`).

## 4. Digest cross-check fix — planned (this program — EP-25)

The audit's top serving risk: attribution is stamped from the DB row and never
verified against what the runtime actually loaded (`model-serving.md` §RISKS
"Metadata-only registry"). The fix, in the invoke path:

- After a 200 from the runtime, the gateway compares `output.artifactDigest`
  (and `output.bundleDigest` when present) against the binding row.
- Mismatch → **502** with reason code `attribution-mismatch:<binding-digest>`;
  the response is discarded, never returned, never attributed. A
  mis-attributed answer is treated as a wrong answer.
- A runtime response **missing** the self-reported digest is a mismatch
  (fail-closed), not a pass.
- Shadow invoke applies the same check to the shadow runtime's output before
  computing `agrees` — closing the parallel drift risk
  (`AIVO_MODEL_SHADOW_RUNTIME_*` env is not binding-bound today,
  `model-serving.md` §RISKS).
- Mismatches increment a dedicated metric and alert (§8) — a firing
  `attribution-mismatch` is an incident, not noise.

This is a gateway-side check; it composes with (not replaces) the runtime-side
readiness verification in §2.2, so both ends of the hop verify independently.

## 5. Kubernetes inference manifests — planned (this program — EP-24)

Target `infra/k8s/inference/` (does not exist at the audited base; the only
inference-adjacent manifest today is the NetworkPolicy). Per runtime
Deployment:

- **GPU scheduling**: `nvidia.com/gpu` requests=limits, GPU-pool
  `nodeSelector` + tolerations per profile (L40S / H100 pools; pools
  themselves blocked-external(EP-X9) — zero GPU terraform today,
  `infra-ci.md` §GAPS 1).
- **Pods labeled `app.aivo.dev/role: model-runtime`** — the label the
  committed NetworkPolicy already selects on
  (`model-serving-networkpolicy.yaml`, "ASSUMPTION" comment); the manifests
  make the assumption true instead of documented.
- **≥2 replicas at pilot** with pod anti-affinity across nodes; a
  single-replica inference deployment is not a production configuration.
- **Autoscaling**: HPA on concurrency/queue-depth custom metrics (never raw
  CPU), bounded min/max; scale-up before scale-out limits is capacity work
  (§6).
- **PodDisruptionBudget** `minAvailable: 1` at pilot so voluntary disruptions
  never take the model fully down.
- **Graceful rollout**: `RollingUpdate` `maxUnavailable: 0`, readiness gates
  (§2.10) ensure a new revision serves only after bundle verification +
  warmup; combined with drain (§2.9) no request is dropped on redeploy.
- **Secrets**: object-store credentials and the internal service token from
  the existing external-secrets path (`infra/k8s/external-secrets/`); nothing
  in-manifest.
- **Object-store access + model cache**: an ephemeral or PVC-backed cache
  volume for the fetched bundle; the **digest-verifier init container**
  fetches the bundle from `s3://aivo-models/educore/`, recomputes per-file
  digests against the manifest, and exits non-zero on any mismatch — the
  runtime container never starts on unverified bytes. (Runtime re-verifies at
  load, §2.1: two independent checks.)
- **Egress**: runtime pods get their own default-deny NetworkPolicy — DNS +
  object storage only; a runtime pod can never reach a hosted provider.
- **Monitoring**: Prometheus scrape annotations on runtime and gateway pods;
  DCGM exporter DaemonSet on GPU nodes; alert rules shipped as
  `infra/k8s/inference/alerts.yaml` (§8).
- **Gateway Deployment**: model-serving-svc itself finally gets a Deployment
  with liveness/readiness wired to `/health` (closing `model-serving.md`
  §GAPS 7) and an image built by CI (EP-39).

Applying any of this is **blocked-external(cluster access + GPU node pools)**.

## 6. Pilot sizing — guidance, not capacity claims

Pinned program decision: pilot inference is **2× L40S-48GB serving a
validated-quantized 7–8B bundle (AWQ-int4/INT8)** or **2× H100-80GB (BF16)**.
Two replicas is an availability floor, not a throughput statement. **Replica
counts, batch limits, and concurrency caps are benchmark-driven and never
final**: they are set from measured `ModelCapacitySnapshot` inference reads
(TTFT, inter-token latency, tokens/sec, KV-cache utilization, queue depth —
`educore-production.ts:868, 884-896`) under representative tutor-turn traffic,
re-measured per model version and per quantization. No throughput number
appears in this document because none has been measured — every capacity
metric today is `null`-honest by contract (null = not instrumented, never
zero). Benchmarking is blocked-external(EP-X5, EP-X8).

## 7. Routing and fallback

**Routing is server-controlled — already true, preserved.** No HTTP route in
ai-svc accepts a client model id (`ai-svc.md` §BEHAVIOR "Server-controlled:
yes"); chains are built from server code and env only
(`llm_gateway.py:237-253`). The hosted cascade
(opus-5 → opus-4-8 → sonnet-4-6 → haiku-4-5 → gemini-3.0-pro → gpt-5.5,
`llm_gateway.py:55-62`) and the deterministic plane (planner authority, agent
ladder, canned safety floors — CURRENT_STATE_AUDIT §2.8) are operational today
and stay configured after production reaches PRODUCTION; removing the hosted
fallback is a separate future decision, out of scope here.

**Default path (pinned decision):**

1. Every task class for a tutor whose per-tutor certification passed →
   `aivo-educore`.
2. Tutor not yet qualified (per-tutor certification not passed at the bound
   stage) → hosted cascade, exactly as today.
3. Self-hosted failure of any kind (runtime error, timeout, attribution
   mismatch, kill switch, rollout-ineligible, SLO halt) → hosted cascade —
   the existing `try_self_hosted → None` machinery
   (`self_hosted_route.py:373-439`; outcome `self_hosted_fell_back`).
4. Hosted failure (chain exhausted, breaker, budget) → deterministic fallback
   (`agent/loop.py` fallback edges; `chat_safety.py` floors) — always
   operational, zero LLM calls.

**Optional specialists.** `aivo-math` (Nova hard math, Forge quantitative
sub-tasks) and `aivo-code` (Pixel) are reserved family ids
(`model-plane.ts:32-33`), separately qualified, **never required** — a missing
or unqualified specialist falls through to `aivo-educore`, never to an error.
**IEP Agent task classes never route to any specialist** — structurally
enforced: `validateModelRoutingPolicy` rejects a specialist ref on an IEP task
class (`educore-production.ts:1025-1032`; task classes
`educore-production.ts:745-756`).

**Routing-policy store — planned (this program — EP-27).** Versioned
`ModelRoutingPolicy` rows (`educore-production.ts:805`), immutable once
`applied`; rules bind task class × tutor scope × primary/specialist deployment
refs × ordered fallback chain that **must end in `deterministic_fallback`**
(validator, `educore-production.ts:1034-1040`).

**Routing inputs — closed allowlist.** A predicate may test only
`tenant_id, rollout_cohort, runtime_health, latency_budget_ms, token_budget,
deployment_readiness` (`educore-production.ts:764-771`). Sensitive attributes
(disability, diagnosis, race, ethnicity, religion, gender, socioeconomic
status, …) are structurally unrepresentable, and unknown attribute strings
fail closed (`educore-production.ts:1013-1021`). Model choice must never
encode a judgment about a learner.

**Per-route receipts — planned (this program — EP-28).** ai-svc already emits
a routing receipt on every served completion (`routing_receipts.py:55-134`)
and a typed `TurnServing` attribution on agent turns (`agent/loop.py:86-103`);
the program extends emission to the full `ModelRoutingReceipt`
(`educore-production.ts:821`): task class, family member, base-model ref,
artifact digest, deployment id, rollout cohort, attempted fallback chain +
reason, **policy version**, usage, latency, correlation id. `aivo_self_hosted`
claims require the artifact identity fields — same honesty rule ai-svc
enforces today (`ai-svc.md` §CONVENTIONS "Honest attribution").

**Gateway rollout — planned (this program — EP-26).** Stage-aware selection
with rollout-percent columns and deterministic cohort admission at the
gateway, replacing `activated_at DESC LIMIT 1`, so canary means a bounded
cohort instead of 100 % cutover. Cohort hashing follows the existing
deterministic sha256 scheme (`self_hosted_route.py:175-200`). The DB-backed
kill switch (EP-30) lands on the same path: a bindings-level kill flag checked
per-request with the env var retained as override, ending restart-to-halt.

## 8. Observability — Phase 15 (planned — EP-29; live telemetry blocked-external(deployed runtime))

Today model-serving-svc exposes zero metrics (`model-serving.md` §GAPS 5) and
ai-svc's rollout counters are in-process, per-replica, reset on restart —
"not a substitute for real telemetry" by their own comment
(`self_hosted_route.py:60-69`). Phase 15 lands `/metrics` on gateway and
runtime, `ModelCapacitySnapshot` reads for the consoles, and
`infra/k8s/inference/alerts.yaml`.

**Inference metric list** (Prometheus; labels `model_id, model_version,
deployment_id, stage` unless noted — never tenant or learner labels):

| Metric | Type | Source |
|---|---|---|
| `aivo_inference_requests_total{outcome}` (served / unavailable / timeout / error / attribution_mismatch / kill_switch / rollout_ineligible) | counter | gateway |
| `aivo_inference_latency_seconds` (gateway-measured, per hop) | histogram | gateway |
| `aivo_inference_time_to_first_token_seconds` | histogram | runtime |
| `aivo_inference_inter_token_latency_seconds` | histogram | runtime |
| `aivo_inference_tokens_total{direction=prompt\|completion}` | counter | runtime |
| `aivo_inference_tokens_per_second` | gauge | runtime |
| `aivo_inference_concurrent_requests` / `aivo_inference_queue_depth` | gauge | runtime |
| `aivo_inference_batch_size` | histogram | runtime |
| `aivo_inference_kv_cache_utilization_ratio` | gauge | runtime |
| `aivo_inference_attribution_mismatch_total` | counter | gateway (§4) |
| `aivo_inference_kill_switch_active` | gauge | gateway |
| `aivo_inference_rollout_percent` / `aivo_inference_cohort_admitted_total` | gauge / counter | gateway (EP-26) |
| `aivo_routing_fallback_total{from_mode,to_mode,reason}` | counter | ai-svc (replaces `_counters`) |
| `aivo_routing_receipts_durable_total{durable}` | counter | ai-svc (log-only receipts become visible) |
| `aivo_selfhosted_cost_usd_total` / token counters from real usage | counter | ai-svc (EP-31) |
| GPU utilization, memory, temperature, power, XID errors | — | DCGM exporter (node-level) |
| Runtime process: `up`, restarts, readiness state, drain state | — | kubelet/Prometheus |

These series are the feed for `ModelCapacitySnapshot.inference`
(`educore-production.ts:884-896`); a failed read stays `null`, never zero.

**Alert rules** (`infra/k8s/inference/alerts.yaml` — thresholds are initial
values, revised only from measured baselines):

1. `AivoInferenceRuntimeDown` — no ready replica for a bound
   canary/production model (page).
2. `AivoInferenceSingleReplica` — ready replicas < 2 at pilot for > 10 min
   (page: no failover capacity).
3. `AivoAttributionMismatch` — `attribution_mismatch_total` increase > 0 over
   5 min (page; incident, per §4).
4. `AivoInferenceErrorRate` — non-served outcome ratio > 5 % over 10 min.
5. `AivoInferenceTTFTHigh` / `AivoInferenceLatencyHigh` — p95 above the
   profile's budget for 10 min.
6. `AivoInferenceQueueSaturated` — queue depth above cap or KV-cache
   utilization > 90 % for 5 min.
7. `AivoInferenceFallbackSpike` — self-hosted→hosted fallback ratio above the
   canary-halt threshold fleet-wide (the per-replica in-process halt,
   `self_hosted_route.py:292-325`, stops being the only detector).
8. `AivoInferenceGpuUnhealthy` — DCGM XID errors, thermal throttling, or
   memory > 95 %.
9. `AivoInferenceKillSwitchActive` — kill switch on for > 1 h (ticket:
   deliberate halts must not become permanent silently).
10. `AivoInferenceReadinessFlapping` — readiness transitions > 3 in 15 min
    (bundle-verification or warmup instability).
11. `AivoSelfHostedUsageZero` — served self-hosted completions with zero
    recorded tokens (regression guard on EP-31).

Alert routing targets the existing ops-alerts path
(`infra/k8s/ops-alerts-external-monitor.yaml` precedent). Console surfacing
(model-ops capacity/incident views) is EP-32 and renders truthful
unavailable states until the telemetry exists — per rule 30, no dashboard
shows a number that was never measured.
