# infra/runpod — Runpod GPU serving fleet for the AIVO model plane

Runpod is where AIVO rents the GPUs for the self-hosted model plane's
production inference. **Renting a GPU is not egressing to a hosted LLM
provider**: the pods below run AIVO's own runtime contract
(`ml/src/aivo_ml/runtime.py` — "a production GPU runtime (vLLM et al.)
replaces the process, not the contract"), fronted by the ONE gateway
(`services/model-serving-svc`). Charter invariant 13 stays intact.

Decision record: [ADR 0023](../../docs/adr/0023-runpod-gpu-serving-topology.md).
The path from "provisioned" to "serving learners" is the
[go-live checklist](#go-live-checklist) at the bottom — every step has a
tool, and none of them bypasses a gate.

## Canonical path (C01): `deploy.py` / `release_target.py` — `provision.mjs` is a retired legacy lane

Two provisioning lanes used to coexist. Only one is canonical now:

| Lane | Identity | Provider API | Status |
| --- | --- | --- | --- |
| `infra/runpod/scripts/deploy.py` (`verify` / `plan` / `sync` / `create` / `drain` / `terminate`) over the typed templates in `infra/runpod/deployments/**.json`, plus `infra/runpod/scripts/release_target.py` (`inventory` / `compile` / `check` / `render` / `observe`) | **complete identity**: idempotency key + image digest + GPU + DC + network-volume id (`aivo_runpod/sync.py`) | REST **v2** (`aivo_runpod/restv2.py`, contract pinned in `restv2_schema.json`) | canonical |
| `infra/runpod/provision.mjs` over `fleet.json` | **name** only | REST v1 (retires 2026-11-15), flat bodies | **retired**: `apply` refuses unless `AIVO_RUNPOD_LEGACY_PROVISION=I-UNDERSTAND-THIS-LANE-IS-RETIRED`; `gpus`/`plan`/`status` stay read-only and print "legacy lane (name-based reconciliation; not authoritative)" |

`fleet.json` entries carrying `"provisioningLane": "retired-do-not-apply"`
(the four ADR 0024 pool pods and every specialist/overflow Serverless
endpoint) are listed by `plan` as skipped and never created; their
`<set-me:…>` values are **legacy examples**, not placeholders to fill — the
inventory classifies them `example-only-template`.

The release-target compiler turns ONE template plus the signed evidence and
the operator's REAL observations into one `aivo.release-target/1` document
(image repository + digest cross-checked against the supply-chain evidence,
model/version, weights/tokenizer/manifest/bundle digests from the signed
snapshot document, source SHA, startup command, allowed stage and rollback
from the registry readback, GPU/DC, storage resource ids, endpoint/auth
references by name, budget). Every missing input is listed under
`unresolved` with its producer and the exact command; `--deployable` refuses
anything short of resolved, mirroring the F02 lane of
`scripts/ci/check-model-serving-manifests.mjs`:

```bash
python3 infra/runpod/scripts/release_target.py inventory --check            # every unresolved executable field, with an owner
python3 infra/runpod/scripts/release_target.py check --all --allow-unpinned # default CI lane (unpinned inputs reported, not refused)
python3 infra/runpod/scripts/release_target.py check --all --deployable     # apply lane: refuses any unresolved field
python3 infra/runpod/scripts/release_target.py observe --gpu-profile a100-pcie-80gb --data-center US-KS-2 --out gpu.json   # read-only readbacks
python3 infra/runpod/scripts/release_target.py observe --volumes --out volumes.json
python3 infra/runpod/scripts/release_target.py compile \
  --template infra/runpod/deployments/dual-model/aivo-ali-inference-tutor-a.json --environment production \
  --registry-readback registry-readback.json --storage-observations volumes.json --gpu-observation gpu.json \
  --deployable --write                                                       # → infra/runpod/release-targets/<env>/<name>/ (git-ignored)
python3 infra/runpod/scripts/release_target.py render --target infra/runpod/release-targets/production/aivo-ali-inference-tutor-a/release-target.json --what k8s-binding --replica a
node scripts/ci/check-runpod-release-target.mjs [--deployable]             # the CI wrapper (pnpm audit:runpod-release-target)
```

A deployment id comes ONLY from the registry readback
(`GET /api/model-serving/deployments?modelId=<id>&active=true`), never from a
template, a flag or SQL. Generated targets are never committed; the source
examples in `deployments/` are never edited by the compiler.

## Topology (what `fleet.json` declares)

```
                model-serving-svc (the ONE gateway)
                POST /api/model-serving/v1/{modelId}/invoke
                           │  in-cluster, egress stays default-deny
                           ▼
              aivo-runtime-balancer  (balancer/, 2 replicas,
              labeled app.aivo.dev/role: model-runtime)
              least-inflight spread + failover; /replica/<n> passthrough
              ┌────────────┴────────────┐
              │ https (path-secret)     │
              ▼                         ▼
   RTX 6000 Ada Replica A     RTX 6000 Ada Replica B
   aivo-general-a             aivo-general-b
   48GB Secure Cloud Pod      48GB Secure Cloud Pod
   vLLM + /invoke adapter     vLLM + /invoke adapter
        └──────── both serve aivo-educore ────────┘
                 (Qwen2.5-7B-Instruct, Apache-2.0)

Overflow
└── aivo-general-overflow   48GB Serverless Flex, same model,
    workersMin 0, max 2 — burst absorber; not yet a gateway runtime

Specialist endpoints (Serverless Flex, scale-to-zero):
aivo-math   └── 24GB worker  Qwen/Qwen2.5-Math-7B-Instruct  (Apache-2.0)
aivo-code   └── 24GB worker  Qwen/Qwen2.5-Coder-7B-Instruct (Apache-2.0)
    (both ids are IN the frozen model family since ADR 0023; they route
     through the gateway once they get an /invoke-speaking runtime and a
     receipted binding of their own)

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
Two replicas behind the balancer split that load (~25 requests each), give
a second failure domain, and make rolling releases possible (below). The
fleet's 96GB is **aggregate capacity, not pooled memory** — every
invocation must fit in one 48GB GPU, which is fine for the current 7B–8B
models and is the revisit trigger if larger models qualify.

Naming care: the $0.84 card is the **RTX 6000 Ada** (48GB ECC GDDR6,
960GB/s, native FP8). Runpod also lists the **RTX PRO 6000 Blackwell**
(96GB, $2.09/hr ≈ $1,525.70/mo) — newer, but costs more than both Adas
combined and is still one failure domain. Benchmark it later; don't start
on it.

## Layout

```
infra/runpod/
  fleet.json        single source of truth: pods, serverless endpoints, volume
  provision.mjs     LEGACY lane (retired): name-based provisioner over REST v1
                    (gpus / plan / status read-only; apply refused without the
                    AIVO_RUNPOD_LEGACY_PROVISION acknowledgement)
  aivo_runpod/      the canonical Python lane: config.py (typed templates),
                    storage_bindings.py, restv2.py (+ restv2_schema.json),
                    lifecycle.py, sync.py (complete-identity reconciliation),
                    release_target.py (compiler), inventory.py
  scripts/          deploy.py (plan/verify/sync/create/drain/terminate +
                    inventory/compile/check-target), release_target.py
  deployments/      the typed templates (source examples; never edited by tooling)
  release-targets/  generated aivo.release-target/1 outputs (git-ignored)
  serving/
    Dockerfile      vLLM base + the AIVO runtime-contract adapter
    adapter.py      stdlib-only /invoke ⇄ vLLM translator, pinned identity,
                    path-secret auth on the public proxy
    start.sh        boots vLLM (127.0.0.1:8001) then the adapter (:8000)
  balancer/
    balancer.py     in-cluster least-inflight balancer + failover for the
                    replica pair; /replica/<name> passthrough for shadow
    Dockerfile      python-slim image
    k8s.yaml        Deployment + Service + NetworkPolicy + ExternalSecret
```

Related pieces elsewhere:

- `ml/src/aivo_ml/import_base.py` — receipts an open-weights snapshot
  (the `imported` track, `ml/src/aivo_ml/receipts.py`): content-addressed
  digest over the exact snapshot bytes + upstream identity + pinned
  revision + an approved serving license, signed under the training-receipt
  keyring. This is how a model AIVO did not train enters the deployment
  registry without weakening it.
- `e2e/load/k6-model-concurrency.js` — the 25/50/100/200(/300)
  concurrent-generation ladder.
- `infra/k8s/base/model-serving-networkpolicy-runpod.yaml` — ONLY for the
  direct-wiring fallback below; the balanced path does not need it.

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
fabricated. The digest is the one `aivo_ml.import_base` computed for the
exact snapshot being served; the same value goes on the deployment
binding, so provenance holds end to end.

**Auth on the public proxy.** Runpod's HTTP proxy
(`https://<podId>-8000.proxy.runpod.net`) is internet-reachable and
runtime calls carry no auth header, so the adapter requires a path secret
when `AIVO_RUNTIME_TOKEN` is set: it serves only under `/t/<token>/…`
(plus unauthenticated liveness at `/ping`) and answers 404 elsewhere.
Trade-off, stated plainly: a path secret can appear in proxy access logs;
it is the strongest option that needs zero gateway code change, the
tokens live only in Vault (below), and rotation is a pod-env + Vault
edit. If the fleet grows, replace the proxy hop with WireGuard and the
adapter does not change.

## Gateway wiring — the balanced path (recommended)

`balancer/` runs in-cluster and IS the gateway's runtime URL. Because its
pods carry `app.aivo.dev/role: model-runtime` and its Service hostname
ends in `.svc.cluster.local`:

- the gateway's default-deny egress NetworkPolicy already permits the hop
  — **no amendment**;
- `egress.py`'s in-cluster default allows the URL — **no
  `AIVO_MODEL_EGRESS_ALLOWLIST` entry**;
- the balancer is the single, reviewable egress point to Runpod and the
  only holder of the pod path secrets (Vault-sourced via the
  ExternalSecret in `balancer/k8s.yaml`).

```
# Vault (seed once; rotate by editing — ESO + reloader do the rest):
vault kv put secret/aivo-prod/model-plane \
  AIVO_BALANCER_UPSTREAMS="a=https://<pod-a>-8000.proxy.runpod.net/t/<tok>,b=https://<pod-b>-8000.proxy.runpod.net/t/<tok>"

kubectl apply -f infra/runpod/balancer/k8s.yaml

# Gateway env:
AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL=http://aivo-runtime-balancer.aivo-prod.svc.cluster.local:8000
AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL=http://aivo-runtime-balancer.aivo-prod.svc.cluster.local:8000/replica/b
```

Traffic spreads least-inflight across both cards and fails over between
them; `/replica/a|b/…` addresses one card directly (the shadow URL above,
release verification, ops). `/healthz` reports each replica's identity,
in-flight count and a `mixedArtifacts` flag — two replicas serving
different digests is a release in progress or a mistake, visible either
way.

**Direct-wiring fallback** (no cluster between gateway and Runpod, e.g. a
dev environment): point the runtime URL straight at a pod proxy URL, set
`AIVO_MODEL_EGRESS_ALLOWLIST=proxy.runpod.net` (suffix-matched; the
hosted-provider denylist still always wins) and apply
`infra/k8s/base/model-serving-networkpolicy-runpod.yaml`. You lose the
load spread, the failover and the single egress point — the balanced path
is the production shape.

## Dual-model pools (ADR 0024)

`fleet.json` also declares `aivo-tutor-a/b` (Qwen3.5-35B-A3B official FP8, the
default tutoring pool) and `aivo-reasoner-a/b` (Qwen3.8-27B bf16, the advanced
reasoning pool) on NVIDIA A100 80GB PCIe — one card per pod, one pod per model,
never co-located. Every pod pins `AIVO_VLLM_MODEL_REVISION` (a 40-hex commit;
`start.sh` refuses to boot without it) and carries the pool's runtime bounds
verbatim from `ml/runtime/pool_profiles.py` (thinking modes, output ceiling,
image ceiling). Their `AIVO_ARTIFACT_DIGEST` stays `<set-me:…>` until the
acquisition ladders are signed, so `provision.mjs apply` refuses them by design.

One balancer per pool fronts each pair (`infra/runpod/balancer/k8s-dual-model.yaml`):

```
AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL=http://aivo-runtime-balancer-tutor.aivo-prod.svc.cluster.local:8000
AIVO_MODEL_RUNTIME_AIVO_REASONER_URL=http://aivo-runtime-balancer-reasoner.aivo-prod.svc.cluster.local:8000
```

Runbook: `docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md`.

## Rolling releases (why two replicas is the feature)

```
1. Edit Vault: remove "b" from AIVO_BALANCER_UPSTREAMS  → all traffic on A
2. Deploy the new model/revision on pod B (new digest via import_base)
3. Point the gateway SHADOW url at /replica/b, register the new version's
   binding at stage `shadow` → /shadow-invoke dark-launches B against
   real traffic; its output is never served (GL-A8-5)
4. Validated → climb the ladder (staging → canary → production bindings;
   the previous production binding deactivates in the same transaction
   and is the rollback pointer)
5. Re-add "b" to the Vault upstream map → traffic spreads again
6. Upgrade A the same way. Tutoring never goes offline.
```

Kill switch (`AIVO_MODEL_KILL_SWITCH=aivo-educore`) and one-call rollback
(`POST /internal/deployments/{id}/rollback`) are gateway features —
nothing here changes them.

## Specialists and overflow

`aivo-math` and `aivo-code` are **in the frozen model family** (coordinated
contracts change under ADR 0023: `packages/aivo-intelligence-contracts`
+ the Python twin, parity-tested). Their endpoints stay **scale-to-zero**
Serverless Flex until utilization justifies dedicated capacity. What still
stands between a specialist endpoint and learner traffic, by design:

- a runtime speaking `/invoke` (the serverless vLLM worker speaks Runpod's
  queue protocol, not the runtime contract — when a specialist earns
  dedicated capacity, give it a pod + adapter like the general pair, or
  extend the balancer with a queue-protocol upstream);
- its own imported receipt (`import_base` per model) and receipted
  bindings up the ladder — same discipline as the general model.
- **Cold starts**: a min-0 flex worker pays boot + weight-load latency on
  first hit. If school-hours traffic makes that visible, schedule a warm
  window (min 1 during class hours) before a third always-on pod.

## Never mix training and live inference

Fine-tuning (LoRA jobs from `infra/lora`, campaign runs from
`ml/src/aivo_ml/campaign.py`) does NOT run on these pods. Training
saturates compute, VRAM, bandwidth and I/O that live learners are using.
Spin a separate ephemeral pod (A100 for anything beyond LoRA-on-7B),
train, export, terminate. `fleet.json` deliberately contains no training
pod — that absence is the policy.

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
| Failure/overflow test   |            300 (opt-in probe) |

These are real generations held in flight (one per VU, no think-time),
not logged-in WebSockets or learners parked on a lesson page.

## Go-live checklist

Zero to serving learners, in order. Every step has a tool; the gates in
steps 5–7 are the repo's own governance doing its job, not obstacles.

1. **Provision the fleet** — through the canonical lane (the steps below
   that mention `provision.mjs` / `fleet.json` describe the retired ADR 0023
   general-replica lane and are kept for history):
   ```bash
   python3 infra/runpod/scripts/release_target.py check --all --allow-unpinned
   python3 infra/runpod/scripts/release_target.py observe --gpu-profile a100-pcie-80gb --data-center US-KS-2 --out gpu.json
   python3 infra/runpod/scripts/release_target.py observe --volumes --out volumes.json
   ```
   (legacy, read-only: `node infra/runpod/provision.mjs gpus|plan|status`)
2. **Build and push the runtime images** (pin tags):
   ```bash
   docker build --build-arg VLLM_TAG=<pin> -t <reg>/aivo-runtime-vllm:<tag> infra/runpod/serving/
   docker build -t <reg>/aivo-runtime-balancer:<tag> infra/runpod/balancer/
   ```
   Put the vLLM image ref into `fleet.json` (`imageName`).
3. **Import-receipt the model.** Download the snapshot at a pinned
   revision, then:
   ```bash
   python -m aivo_ml.import_base \
     --snapshot /models/hf/Qwen2.5-7B-Instruct \
     --model-id aivo-educore --model-version 2.5.0+qwen2.5-7b-instruct \
     --upstream Qwen/Qwen2.5-7B-Instruct --revision <40-hex commit> \
     --license Apache-2.0 --signer "<operator>" --out educore.receipt.json
   ```
   It hashes every file, signs under `AIVO_TRAINING_RECEIPT_KEY_V<N>`
   (fails closed without it), self-verifies, and prints the
   `AIVO_ARTIFACT_DIGEST` → fill the `fleet.json` placeholder with it.
4. **Apply and verify the pods** — compile a resolved release target, then
   sync it (`provision.mjs apply` is retired; see the canonical-path section):
   ```bash
   python3 infra/runpod/scripts/release_target.py compile --template infra/runpod/deployments/dual-model/<name>.json \
     --environment production --registry-readback registry-readback.json --storage-observations volumes.json \
     --gpu-observation gpu.json --deployable --write
   python3 infra/runpod/scripts/deploy.py sync --config infra/runpod/deployments/dual-model/<name>.json --execute
   ```
5. **Wire the balancer + gateway** (the balanced path above): seed the
   Vault upstream map, `kubectl apply -f infra/runpod/balancer/k8s.yaml`,
   set the two gateway env URLs. The gateway still answers
   `UnavailableStateEnvelope` — capacity is not permission.
6. **Register bindings up the ladder** with the receipt from step 3
   (`POST /api/model-serving/internal/deployments`, service-token gated):
   offline → shadow → staging → canary → production. The gate verifies the
   signature, the license allowlist, the pinned revision, and that the
   receipt's digest equals the binding's; traffic stages additionally
   require a REAL-data scorecard for THIS model+version and a rollback
   target (invariant 19 — run the eval suite against the deployed
   replicas to earn it; synthetic evals stop at shadow).
7. **Load-test before learners**: run the k6 ladder against staging;
   calibrate thresholds per the repo convention (~1.5× measured p95).
8. **Serve.** `/invoke` now answers with version-attributed output. Watch
   `/healthz` on the balancer (`mixedArtifacts`, per-replica inflight) and
   the gateway `/readiness` matrix.

## Security & privacy

- **Secure Cloud only** (`cloudType: SECURE` in every spec) — learner
  prompts transit these pods; community cloud is not acceptable for them.
- Pods are stateless for learner data: prompts/completions are never
  written to the volume (weights cache only); the adapter and balancer log
  counts and latencies, never message contents — same rule as `infra/lora`.
- Secrets: `RUNPOD_API_KEY`, `HF_TOKEN`, `AIVO_RUNTIME_TOKEN` and the
  balancer upstream map live in Vault (`aivo-<env>/model-plane`), reach
  pods/deployments via provisioner env and ESO, and never enter this repo,
  tfvars, or CI logs.
- Region choice is a data-residency decision: pin `dataCenterIds` in
  `fleet.json` per deployment region before provisioning for a tenant
  with residency requirements.
