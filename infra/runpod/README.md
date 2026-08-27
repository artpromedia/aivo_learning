# infra/runpod — Runpod GPU serving fleet for the AIVO model plane

Runpod is where AIVO rents the GPUs for the self-hosted model plane's
production inference. **Renting a GPU is not egressing to a hosted LLM
provider**: the pods below run AIVO's own runtime contract
(`ml/src/aivo_ml/runtime.py` — "a production GPU runtime (vLLM et al.)
replaces the process, not the contract"), fronted by the ONE gateway
(`services/model-serving-svc`). Charter invariant 13 stays intact; the
egress wiring it requires is spelled out in [Gateway wiring](#gateway-wiring)
below.

Decision record: [ADR 0023](../../docs/adr/0023-runpod-gpu-serving-topology.md).

## Topology (what `fleet.json` declares)

```
                model-serving-svc (the ONE gateway)
                POST /api/model-serving/v1/{modelId}/invoke
                           │
              ┌────────────┴────────────┐
              │                         │
              ▼                         ▼
   RTX 6000 Ada Replica A     RTX 6000 Ada Replica B
   aivo-general-a             aivo-general-b
   48GB Secure Cloud Pod      48GB Secure Cloud Pod
   vLLM + /invoke adapter     vLLM + /invoke adapter
   (serves aivo-educore)      (canary/shadow, then swap)
              │                         │
              └────────────┬────────────┘
                           │
Overflow                   │
└── aivo-general-overflow  │  48GB Serverless Flex, same model,
    workersMin 0, max 2 ───┘  absorbs bursts; cold-start caveat below

Specialist endpoints (Serverless Flex, scale-to-zero):
aivo-math   └── 24GB worker  Qwen/Qwen2.5-Math-7B-Instruct
aivo-code   └── 24GB worker  Qwen/Qwen2.5-Coder-7B-Instruct

Shared: 100GB network volume (model weights cache, HF snapshots)
```

Both always-on replicas run the SAME general model. Do not dedicate one
GPU to math and the other to ELA — that would eliminate the redundancy
that justifies running two.

## Why 2× RTX 6000 Ada (and not one bigger GPU)

Full analysis in ADR 0023. The operative numbers, at the Runpod Secure
Cloud rates current when this was decided (2026-08, 730 h/month):

| Configuration             | $/hr      | ~$/month 24/7 | Character |
| ------------------------- | --------: | ------------: | --------- |
| 1× RTX 6000 Ada           |     $0.84 |       $613.20 | Economical; one replica, thin concurrency headroom |
| 1× A100 PCIe 80GB         |     $1.39 |     $1,014.70 | Strongest single GPU |
| **2× RTX 6000 Ada**       | **$1.68** | **$1,226.40** | **Chosen starting configuration** |
| 1× A100 + 1× RTX 6000 Ada |     $2.23 |     $1,627.90 | Higher-assurance launch option |
| 2× A100 PCIe              |     $2.78 |     $2,029.40 | Premature for a 7B–8B stack |

An 8B model in BF16 serving 50 concurrent ~4k-token requests needs
roughly 16GB weights + 25GB KV cache + ~6GB runtime ≈ **47GB** — a single
48GB card sits at its limit before uneven prompt lengths or safety margin.
Two replicas split that load (~25 requests each), give a second failure
domain, and make rolling releases possible (below). The fleet's 96GB is
**aggregate capacity, not pooled memory** — every invocation must fit in
one 48GB GPU, which is fine for the current 7B–8B models and is the
revisit trigger if larger models qualify.

Naming care: the $0.84 card is the **RTX 6000 Ada** (48GB ECC GDDR6,
960GB/s, native FP8). Runpod also lists the **RTX PRO 6000 Blackwell**
(96GB, $2.09/hr ≈ $1,525.70/mo) — newer, but costs more than both Adas
combined and is still one failure domain. Benchmark it later; don't start
on it. Single-GPU alternative and higher-assurance A100 configurations
are kept, costed, in the ADR.

## Layout

```
infra/runpod/
  fleet.json        single source of truth: pods, serverless endpoints, volume
  provision.mjs     idempotent provisioner over the Runpod REST API
                    (plan / apply / status / gpus; RUNPOD_API_KEY from env)
  serving/
    Dockerfile      vLLM base + the AIVO runtime-contract adapter
    adapter.py      stdlib-only /invoke ⇄ vLLM translator (contract below)
    start.sh        boots vLLM (127.0.0.1:8001) then the adapter (:8000)
```

Load test: [`e2e/load/k6-model-concurrency.js`](../../e2e/load/k6-model-concurrency.js)
(the 25/50/100/200/300 concurrent-generation ladder).
Network half of the egress change: [`infra/k8s/base/model-serving-networkpolicy-runpod.yaml`](../k8s/base/model-serving-networkpolicy-runpod.yaml)
(opt-in, applied explicitly — see Gateway wiring).

## The runtime contract on a Runpod pod

The gateway posts `{"prompt", "maxNewTokens"?, "temperature"?}` to
`AIVO_MODEL_RUNTIME_<ID>_URL` + `/invoke` and expects
`{"text", "modelId", "modelVersion", "artifactDigest", "bundleDigest",
"usage"}` (see `ml/src/aivo_ml/runtime.py`). vLLM speaks OpenAI routes,
not this contract, so each pod runs `serving/adapter.py` in front of a
local vLLM: the adapter owns port 8000 (the only exposed port), translates
`/invoke` to the local `/v1/chat/completions`, and stamps the identity
fields from env. It **refuses to start** without `AIVO_MODEL_ID`,
`AIVO_MODEL_VERSION` and `AIVO_ARTIFACT_DIGEST` — attribution is never
fabricated (compute the digest of the exact model snapshot you serve, e.g.
`scripts/hash-model-snapshot` style `sha256:` over the safetensors set,
and pin it; the same digest goes on the deployment binding).

**Auth on the public proxy.** Runpod's HTTP proxy
(`https://<podId>-8000.proxy.runpod.net`) is reachable from the internet
and the gateway adds no auth header to runtime calls, so the adapter
requires a path secret when `AIVO_RUNTIME_TOKEN` is set:

```
AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL=https://<podId>-8000.proxy.runpod.net/t/<AIVO_RUNTIME_TOKEN>
```

The gateway appends `/invoke`; the adapter serves only under
`/t/<token>/…` (plus unauthenticated liveness at `/ping` for Runpod's own
health checks) and answers 404 elsewhere. Trade-off, stated plainly: a
path secret can appear in proxy access logs. It is the strongest option
that needs zero gateway code change; rotating it is editing the pod env +
gateway env. If/when the fleet grows, replace the proxy hop with WireGuard
into the cluster and point the runtime URL at the tunnel — the adapter
does not change.

## Gateway wiring

Both halves of the no-egress enforcement need a deliberate, reviewable
amendment — that is by design (they fail closed):

1. **Code half** — `services/model-serving-svc/egress.py` default-denies
   non-cluster hosts. Add the Runpod proxy suffix to the positive
   allowlist (suffix-matched, so every pod hostname under it is covered):

   ```
   AIVO_MODEL_EGRESS_ALLOWLIST=proxy.runpod.net
   ```

   The hosted-provider DENYLIST still wins — pointing a runtime URL at
   api.openai.com stays impossible. Set the runtime URLs per model id:

   ```
   AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL=https://<replica-a>-8000.proxy.runpod.net/t/<token>
   AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL=https://<replica-b>-8000.proxy.runpod.net/t/<token>
   ```

2. **Network half** — `infra/k8s/base/model-serving-networkpolicy.yaml`
   deliberately has no internet egress. The companion manifest
   `model-serving-networkpolicy-runpod.yaml` adds TCP 443 egress for the
   gateway pod. Vanilla NetworkPolicy cannot express "only
   *.proxy.runpod.net" (flannel has no FQDN policies), so the network half
   widens to 443 and the code-half allowlist stays the tight screen — the
   manifest says exactly this in its header and is **not** applied by any
   default kustomization; an operator applies it when Runpod runtimes go
   live (and moves to a `toFQDNs` rule if the CNI ever supports it).

**What the gateway will do before governance completes, honestly:** pods
up + env wired is NOT serving. `/invoke` answers the truthful
`UnavailableStateEnvelope` until an ACTIVE canary/production
`model_deployment_bindings` row exists for the model id, and ADR 0018
makes registration refuse anything without a verified signed training
receipt (base-model adaptation additionally requires the base in
`APPROVED_BASE_MODELS`, which is deliberately empty today). Standing up
this fleet is capacity work that does not — and cannot — bypass that gate.

## Rolling releases (why two replicas is the feature)

```
Replica A: current production model  ← AIVO_MODEL_RUNTIME_<ID>_URL
Replica B: new revision              ← AIVO_MODEL_SHADOW_RUNTIME_<ID>_URL
           (stage `shadow`, dark-launch comparison via /shadow-invoke)
Validated → register B's binding at canary/production (A's binding
deactivates in the same transaction and is the rollback pointer),
swap the runtime URLs, upgrade A. Tutoring never goes offline.
```

Kill switch (`AIVO_MODEL_KILL_SWITCH=aivo-educore`) and rollback
(re-activate the previous binding, point the URL back) are gateway
features, not Runpod features — nothing here changes them.

## Specialists and overflow

`aivo-math` and `aivo-code` (Qwen2.5-Math/Coder-7B-Instruct) stay
**scale-to-zero** Serverless Flex endpoints until utilization justifies
dedicated GPUs. Two honest caveats:

- **Contract family**: the frozen `AIVO_MODEL_FAMILY` has no
  `aivo-math`/`aivo-code` ids. The infrastructure can exist first, but
  routing them through the gateway needs a deliberate contracts change
  (`packages/aivo-intelligence-contracts` + the pinned Python twin) —
  tracked in ADR 0023's consequences, not smuggled in here.
- **Cold starts**: a min-0 flex worker pays boot + weight-load latency on
  first hit. If school-hours traffic makes that visible, schedule a warm
  window (min 1 during class hours) before reaching for a third always-on
  pod. The same applies to the overflow endpoint.

## Never mix training and live inference

Fine-tuning (LoRA jobs from `infra/lora`, campaign runs from
`ml/src/aivo_ml/campaign.py`) does NOT run on these pods. Training
saturates compute, VRAM, bandwidth and I/O that live learners are using.
Spin a separate ephemeral pod (A100 for anything beyond LoRA-on-7B),
train, export, terminate. `fleet.json` deliberately contains no training
pod — that absence is the policy.

## Provisioning runbook

```bash
export RUNPOD_API_KEY=…        # from Vault (aivo-<env>/runpod), never a file
node infra/runpod/provision.mjs gpus     # verify GPU type ids for your region
node infra/runpod/provision.mjs plan     # diff fleet.json against the account
node infra/runpod/provision.mjs apply    # create ONLY what plan listed as missing
node infra/runpod/provision.mjs status   # ids, proxy hostnames, worker counts
```

`plan` never mutates; `apply` creates missing resources by name and never
deletes or resizes (decommissioning is a human decision made in the Runpod
console, eyes open). Seed the API key alongside the other operator-seeded
secrets (`scripts/ops/vault-seed-paths.sh` pattern); it must never enter
tfvars, compose files, or CI logs.

After the fleet is up:

1. Build/push the runtime image: `docker build -t <registry>/aivo-runtime-vllm:<tag> infra/runpod/serving/` — the pods reference it from `fleet.json`.
2. Verify each replica end to end: `curl https://<pod>-8000.proxy.runpod.net/t/<token>/healthz` → identity JSON with the pinned digest.
3. Wire the gateway env + apply the NetworkPolicy amendment (above).
4. Run the concurrency ladder (`e2e/load/k6-model-concurrency.js`) against a staging binding before any learner traffic.
5. Register the deployment binding through `POST /api/model-serving/internal/deployments` with its receipt — the gate, not this directory, decides what serves.

## Load-test matrix

What matters for ~4,200 registered / ~1,500 active pilot users is
**simultaneous active generations** — classrooms burst when a teacher
starts the whole class at once. The ladder (encoded in the k6 script):

| Stage                   | Concurrent active generations |
| ----------------------- | ----------------------------: |
| Normal family traffic   |                            25 |
| Small multi-school peak |                            50 |
| Expected pilot peak     |                           100 |
| Classroom burst test    |                           200 |
| Failure/overflow test   |                           300 |

These are real generations held in flight (one per VU, no think-time),
not logged-in WebSockets or learners parked on a lesson page.

## Security & privacy

- **Secure Cloud only** (`cloudType: SECURE` in every spec) — learner
  prompts transit these pods; community cloud is not acceptable for them.
- Pods are stateless for learner data: prompts/completions are never
  written to the volume (weights cache only) and the adapter logs counts
  and latencies, never message contents — same rule as `infra/lora`.
- `HF_TOKEN` (weight pulls) and `AIVO_RUNTIME_TOKEN` ride pod env from the
  provisioner's environment at apply time; rotate by redeploying the pod.
- Region choice is a data-residency decision: pin `dataCenterIds` in
  `fleet.json` per deployment region before provisioning for a tenant
  with residency requirements.
