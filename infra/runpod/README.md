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
| `infra/runpod/provision.mjs` over `fleet.json` | **name** only | REST v1 (retires 2026-11-15), flat bodies | **retired**: `apply` always refuses (P09 — the former `AIVO_RUNPOD_LEGACY_PROVISION` acknowledgement is an environment marker and no longer admits a paid create; its create code is removed); `gpus`/`plan`/`status` stay read-only and print "legacy lane (name-based reconciliation; not authoritative)" |

**Funded creation (P09).** Every paid create — `deploy.py create`,
`deploy.py sync --execute`, the orchestration's provision step and
`scripts/replace_training_pod.py --execute` — runs through ONE accountable
executor (`aivo_runpod/operations.py`) over a durable operation store owned
by a RESIDENT supervisor (`aivo_runpod/supervisor.py`,
`deploy.py supervisor run --state-dir <dir> --budget-ledger <ledger>` on a
separate operator host/process). The intent and budget reservation are
written before the POST, the supervisor acknowledges the exact operation and
its shutdown deadline, a create is sent once (a 5xx or lost response is
reconciled by name + tag over the provider's visibility window), the Pod must
be POSITIVELY observed (identity, data center, volume, price), and a Pod's
reservation stays held until its stop is verified, then is settled at the
accounted spend. Deadlines, spend caps and operator shutdowns are enforced
by the recorded Pod id even while the provider cannot be read, and even
while a dispatch executor still holds the operation (a live executor past a
fixed limit, or stalled in a provider call, is fenced and the supervisor
stops the Pod). An operation record the store cannot parse (or that has
gone missing while its reservation is held) is never skipped: it is a
critical alert, admission in that store is refused, and the supervisor
rebuilds it from its budget reservation and stops / reconciles and settles
it under that reservation. `supervisor alerts` re-evaluates the durable
state at read time (a dead owner, a stale alerts file, an unreadable record
or a held reservation without an open operation is exit 3, never "ok"). The orchestration's
resume adopts only a Pod whose operation is `running`. A watchdog lease file
never admits a create. Design,
operator procedure and the capped real-provider drill package:
`docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md`.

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

## Read-only snapshot inventory

The `model-snapshot-inventory` dispatch workflow compares the tutor and
reasoner objects under `snapshots/<candidateId>/<revision>/` (the governed
prefix every deployment template pins) with their committed snapshot manifests
using the inference read-only principal. Snapshot and approval signatures must verify against the
configured receipt keyring before an inventory can report `VERIFIED`.

Run with `hash_all=true` to download and hash every shard, and
`release_inputs=true` to collect release-target readbacks and unresolved
requirements. Exit 3 (`PRESENT_NOT_FULLY_VERIFIED`) means hashes or signature
verification remain incomplete; the workflow records a notice and preserves
that report, not deployment approval. Invalid signatures, missing objects,
size/hash mismatches and provider failures exit 2. Provider failures report
the provider error code only, never its response message. Neither a successful
inventory nor its reported approval state authorizes serving or starts a
worker; activation still requires the separate release approvals.

## Publishing acquired snapshots into the governed layout

Acquisition lands upstream files in the volume's Hugging Face cache
(`model-cache/models/huggingface/<repo>/<revision>/`), which the weights cache
refuses. The `model-snapshot-publish` dispatch workflow (main only) copies just
the signed-manifest files into `snapshots/<candidateId>/<revision>/` with the
training principal. The signed ladder must verify first, and every file is
downloaded and sha256-checked against the manifest before upload. `apply=false`
(default) only reports the plan. A destination object of the wrong size refuses
unless `replace=true`. Follow it with the inventory (`hash_all=true`).
Publication and inventory use the S3 client's managed downloads, which retry
interrupted shard reads. Each download is staged in a temporary file before
hashing; only one shard per snapshot is retained locally at a time.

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
                    (gpus / plan / status read-only; apply always refused, P09)
  aivo_runpod/      the canonical Python lane: config.py (typed templates),
                    storage_bindings.py, restv2.py (+ restv2_schema.json),
                    lifecycle.py, operations.py + supervisor.py (P09: durable,
                    supervised funded operations), budget.py, watchdog.py,
                    sync.py (complete-identity reconciliation),
                    release_target.py (compiler), inventory.py
  scripts/          deploy.py (plan/verify/sync/create/drain/terminate +
                    watchdog/budget/supervisor + inventory/compile/check-target),
                    watchdog.py, release_target.py
  drills/           P09 capped real-provider drill plan (never executed by CI)
  deployments/      the typed templates (source examples; never edited by tooling)
  release-targets/  generated aivo.release-target/1 outputs (git-ignored)
  serving/          RETIRED (C08/C09): the path-secret adapter lane; start.sh
                    and adapter.py exit 2 and point at the canonical image
                    (serving/README.md). The supported Pod entrypoint is
                    docker/Dockerfile.ali-inference → ml/runtime/supervisor.py
                    (static gate → sealed cache → vLLM on loopback →
                    authenticated ingress on 9090 → live probes → readiness)
  balancer/
    balancer.py     in-cluster least-inflight balancer + failover for ONE
                    pool's replicas; asserts the pool's expected identity on
                    every probe and response (quarantine), token on both hops,
                    /admin/upstreams/<name>/drain|resume, /replica/<name>
                    passthrough for shadow
    Dockerfile      python-slim image
    k8s.yaml        Deployment + Service + NetworkPolicy + ExternalSecret
  scripts/verify_bridge.py   read-only Hetzner→RunPod bridge verification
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

## The runtime contract on a RunPod pod (C08/C09)

The gateway posts the Aivo request (`messages`/`prompt`, bounds,
`responseSchema`, `images`, `runtimeOptions.thinking`) to
`AIVO_MODEL_RUNTIME_<ID>_URL` + `/invoke` and expects `{"text", "modelId",
"modelVersion", "artifactDigest", "bundleDigest", "deploymentId", "stage",
"finishReason", "reasoningRedacted", "thinkingMode", "usage", "attribution"}`;
`GET /healthz` is the aligned identity DTO (`modelId`, `modelVersion`,
`artifactDigest`, `bundleDigest`, `deploymentId`, `stage`, `pool`,
`modalities`, `limits`, `loadedRuntime`, `readiness{static,live,ready}`,
`checks[]`). vLLM speaks OpenAI routes, not this contract, so each pod runs
the **canonical signed image** (`docker/Dockerfile.ali-inference`) whose
CMD is `python3 -m supervisor --release-target /etc/aivo/release-target.json`
(`ml/runtime/supervisor.py`): the static startup gate, the sealed-cache
check, vLLM on `127.0.0.1:8000`, then the authenticated ingress
(`ml/runtime/ingress.py`) on **9090** — the only exposed port — which
live-verifies through its own listener before it flips readiness. The
digests in `/healthz` and on every response are the ones the startup gate
**verified from bytes**, never echoed from env; the same values go on the
deployment binding, so provenance holds end to end.

**Auth on the public proxy.** RunPod's HTTP proxy
(`https://<podId>-9090.proxy.runpod.net`) is internet-reachable, so the
ingress requires the `x-aivo-runtime-token` header (the value the release
target's `endpoint.authRef` names — a RunPod secret injected as env;
comma-separated `current,next` during a rotation) or mutual TLS on a
public TCP port with ingress-terminated TLS. There is **no path secret and
no unauthenticated startup** (`ingress-auth-required`). What RunPod private
networking, UDP, projected tokens and NetworkPolicy do and do not provide,
and the read-only bridge verification, are in
`docs/aivo-model-program/RUNTIME_NETWORK_BRIDGE.md`.

## Gateway wiring — the balanced path (recommended)

`balancer/` runs in-cluster and IS the gateway's runtime URL. Because its
pods carry `app.aivo.dev/role: model-runtime` and its Service hostname
ends in `.svc.cluster.local`:

- the gateway's default-deny egress NetworkPolicy already permits the hop
  — **no amendment**;
- `egress.py`'s in-cluster default allows the URL — **no
  `AIVO_MODEL_EGRESS_ALLOWLIST` entry**;
- the balancer is the single, reviewable egress point to RunPod and the
  only holder of the upstream tokens (Vault-sourced via the ExternalSecret
  in `balancer/k8s.yaml`); it serves ONLY replicas whose `/healthz` names
  the pool's expected identity (the `-identity` ConfigMap) and quarantines
  the rest.

```
# Vault (seed once; rotate by editing — ESO + reloader do the rest). Upstreams
# are bare ORIGINS on the ingress port 9090 — a /t/<token> path is refused:
unset HISTFILE; set +o history
vault kv put secret/aivo-prod/model-plane \
  AIVO_BALANCER_UPSTREAMS="a=https://<pod-a>-9090.proxy.runpod.net,b=https://<pod-b>-9090.proxy.runpod.net" \
  AIVO_BALANCER_UPSTREAM_TOKEN_A=… AIVO_BALANCER_UPSTREAM_TOKEN_B=… \
  AIVO_BALANCER_INBOUND_TOKEN=… AIVO_BALANCER_ADMIN_TOKEN=…

# Verify the bridge (read-only, names/status only) before the gateway dials it:
python3 infra/runpod/scripts/verify_bridge.py --url https://<pod-a>-9090.proxy.runpod.net \
  --expected-artifact-digest sha256:… --expected-model-id aivo-educore --token-env AIVO_BALANCER_UPSTREAM_TOKEN_A

# Pre-apply gate FIRST (must exit 0). Today it refuses: the balancer image has no
# signed lane (the manifests pin a non-pullable HOLD marker) and the expected
# identity is <set-me:…> — docs/aivo-model-program/deployable-hold-register.json
# HM-10 / HM-15 / SH-02.
node scripts/ci/check-deployable-hold-markers.mjs --deployable runtime-balancer
kubectl apply -f infra/runpod/balancer/k8s.yaml

# Gateway env (the token is the balancer's inbound token, from the gateway's Secret):
AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL=http://aivo-runtime-balancer.aivo-prod.svc.cluster.local:9090
AIVO_MODEL_RUNTIME_AIVO_EDUCORE_TOKEN=…
AIVO_MODEL_SHADOW_RUNTIME_AIVO_EDUCORE_URL=http://aivo-runtime-balancer.aivo-prod.svc.cluster.local:9090/replica/b
```

Traffic spreads least-inflight across the eligible cards and fails over
between them (idempotent retry on connect failure / 5xx only; the caller's
`x-aivo-deadline-ms` is propagated and honoured; a disconnected client is
cancelled, not failed over); `/replica/a|b/…` addresses one card directly
(the shadow URL above, release verification, ops). `/healthz` reports the
aggregate `status` — `ok`, `degraded-redundancy` (one eligible of two),
`no-capacity`, `mixed-identity` — the top-level identity of the eligible
replicas only, and each replica's `eligibility` (`eligible`, `withdrawn`,
`quarantined:<reason>`, `unhealthy:<reason>`). `POST
/admin/upstreams/<name>/drain|resume` (`x-aivo-balancer-admin-token`) is the
drain lever C04 calls.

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
never co-located. Every pod pins `AIVO_VLLM_MODEL_REVISION` (a 40-hex commit)
and carries the pool's runtime bounds verbatim from
`ml/runtime/pool_profiles.py` (thinking modes, output ceiling, image
ceiling); the supervised entrypoint takes them from the compiled release
target. Their `AIVO_ARTIFACT_DIGEST` stays `<set-me:…>` until the acquisition
ladders are signed, so `provision.mjs apply` refuses them by design.

One balancer per pool fronts each pair (`infra/runpod/balancer/k8s-dual-model.yaml`),
on the plane's 9090 convention (helm values carry these already):

```
AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL=http://aivo-runtime-balancer-tutor.aivo-prod.svc.cluster.local:9090
AIVO_MODEL_RUNTIME_AIVO_REASONER_URL=http://aivo-runtime-balancer-reasoner.aivo-prod.svc.cluster.local:9090
AIVO_MODEL_SHADOW_RUNTIME_AIVO_TUTOR_URL=http://aivo-runtime-balancer-tutor.aivo-prod.svc.cluster.local:9090/replica/b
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

### Tutor and reasoner serverless qualification (opt-in, no automatic provisioning)

Each model can be prepared for qualification on its own RunPod **load-balancing** endpoint
with custom HTTP routes, not a queue-based `/run` or `/runsync` worker.
The checked-in [tutor profile](serverless/tutor-qualification.json) and
[reasoner profile](serverless/reasoner-qualification.json) fix each model
to its own pool, `shadow`, synthetic requests, zero minimum workers,
one maximum worker and one A100 80GB GPU per endpoint. Model/pool mismatches
are refused by the planner, balancer and supervisor. Runtime bounds come
from each model's verified release target, not from the other model's
profile: reasoner uses bf16 and thinking by default, while tutor uses FP8
and non-thinking by default. Do not co-locate the models on one worker.
No endpoint, paid worker or release authorization is created by this code.
Reasoner's signed approval remains `adaptation_only`; preparation does
not lift that ceiling or either gateway kill switch.

The manual `model-runtime-qualification` workflow's `runpod_access_preflight`
also reads Serverless endpoint inventory and the existing snapshot volume's
identity, size and expected `US-KS-2` data center. The Serverless probe uses
the documented `https://api.runpod.io/v2` control plane; it does not change
the Pod adapter's API contract. Only GET requests are permitted, endpoint
inventory pagination is followed with bounded limits, and redirects are refused.
Reports contain counts and allowlisted volume metadata, never endpoint
environments or provider error bodies. Both access reports are uploaded even
when a read fails. This proves neither endpoint write authority, cache bytes,
shutdown behavior nor GPU readiness. A rejected key is a blocker, not a reason
to activate a worker or fall back to legacy inference.
The probe identifies itself with `User-Agent: aivo-runpod-serverless-preflight/1`.
On 2026-10-29, the default Python urllib user agent received Cloudflare error
1010 (HTTP 403) before API authentication. Explicit client identification avoids
that rejection; valid credentials and successful metadata reads are still required.

The existing gateway still calls the corresponding in-cluster pool balancer. With
`AIVO_BALANCER_UPSTREAM_MODE=runpod-serverless`, that balancer:

- admits exactly one `https://<endpoint-id>.api.runpod.ai` origin;
- requires an inbound token and a separate endpoint-scoped RunPod inference
  key, `AIVO_BALANCER_RUNPOD_API_KEY`; the latter is sent as `Authorization:
  Bearer ...` only to RunPod, never to the worker environment;
- preserves `x-aivo-runtime-token` authentication and the expected signed
  identity at the AIVO ingress;
- refuses non-synthetic requests and disables `/replica/*`;
- does not run periodic upstream probes. `/ping` is local liveness;
  `/healthz` reports only cached observations and becomes unverified when
  they expire. These reads never wake a worker;
- probes identity on an authenticated synthetic invoke, with at most three
  bounded GET attempts during cold start. It sends the generation POST
  **once**, never retries it after an ambiguous failure, and charges queue
  wait and cold start against the caller's remaining deadline.

**The balancer's Kubernetes readiness probe must use `/ping` in this mode.**
Using upstream `/healthz` as Service readiness would remove the balancer at
scale-to-zero, preventing the first request from ever reaching it.
The gateway's model-readiness surface remains honest: idle is not a
verified, running model.

The canonical supervisor gains an opt-in `--serverless-health-port 9091`.
Set worker `PORT=9090`, `PORT_HEALTH=9091`, `HEALTH_CHECK_PATH=/ping`, and
`AIVO_RUNTIME_IMAGE_DIGEST=<release target image digest>`; without the digest
the static preflight's `container_identity` step blocks and the worker exits
before `/ping` ever returns 200. The governed snapshot directory must also hold
the `acquisition_manifest.json` sidecar that `snapshot_publish.py` rebuilds from
the signed snapshot document; without it `model_snapshot_hashes` and
`safetensors` fail.
Port 9091 exposes only status: 204 during initialization, 200 after the
existing static/cache/live checks and authenticated ingress health pass,
and 503 on draining or failed child health. The inference port retains its
token gate; the raw vLLM port stays on loopback. No existing pod startup
behavior changes without the flag.

Render the operator configuration from a supervisor-format release target:

Use the runtime document from the approved deployment artifacts, validated
by `ml/runtime/ingress.py::load_release_target`. The infra compiler's nested
inventory target uses the same `kind` but a different shape; it is **not**
accepted as this runtime document. Missing runtime artifacts are a release
blocker, not permission to fabricate identities or reuse test fixtures.

```bash
python3 infra/runpod/scripts/serverless_qualification.py \
  --release-target /secure/evidence/tutor-runtime-release-target.json \
  --endpoint-id <observed-endpoint-id>

python3 infra/runpod/scripts/serverless_qualification.py \
  --release-target /secure/evidence/reasoner-runtime-release-target.json \
  --endpoint-id <observed-reasoner-endpoint-id>
```

The verified target's model ID selects the profile; there is no flag that
relabels a tutor target as a reasoner target.

Omit `--endpoint-id` until the endpoint exists. Exit **3 / HOLD** is
intentional even with valid input; exit 2 refuses invalid input. This is a
non-mutating configuration plan, **not a provider create request or signed
release evidence**. The endpoint must be explicitly created as
load-balancing, with the settings read back afterward. Do not use the old
signed image digest for code it does not contain: build/sign both the
updated inference image and balancer before compiling the release.

The inference image removes the unused LMCache/Mooncake KV-transfer add-ons
instead of downgrading gRPC to satisfy LMCache's optional integration. Its
dependency check reports the one exact, version-bound NCCL override documented
in [vLLM v0.31.0's Dockerfile](https://github.com/vllm-project/vllm/blob/v0.31.0/docker/Dockerfile#L913).
It refuses every other dependency conflict. This is not a vulnerability
exception: the unchanged critical scan and High-disposition release gates
still apply to the complete image.

The v0.31.0 base also carries an orphan
`opentelemetry-exporter-otlp-common==0.66b0` requiring SDK 1.45 beside its
SDK/exporters 1.40. The image removes only this unused helper, retaining
`opentelemetry-exporter-otlp-proto-common`, the SDK, and the gRPC/HTTP
exporters. The build imports both transports' trace, metric, and log
exporters and runs the same strict dependency check; telemetry conflicts
are not added to its exceptions.

The current inference security floor is vLLM 0.31.0. The candidate base
`vllm/vllm-openai:v0.31.0` was resolved and content-hash verified on 2026-10-27
as `sha256:c1c9f6fd5c109ba7f0546a59f5b2f15fb87f64c77782e90a27b648b42a8e67c3`.
Pass that digest explicitly to the signing workflow; it is not a model
approval or a deployable image digest. The image also removes vulnerable
Ubuntu Python copies before installing fixed pip packages, so the scanner
does not continue finding shadowed distro installations. A fresh scan of
the resulting image, not these pins alone, proves remediation.

Mount the existing approved volume at `/runpod-volume`; stage the validated
release target and approval under `aivo-serverless/tutor/` or
`aivo-serverless/reasoner/`, matching the plan, and preserve a
sealed read-only snapshot directory. Runtime verification must still pass
on the actual mounted bytes. The plan requires one matching read-only
volume binding and emits secret **names** only; provision the serving
verification keyring through the existing secret-reference path.

Apply the plan's local-probe configuration, identity and secret references
to the matching model's balancer through the canonical release path.
Never apply the tutor plan to the reasoner balancer or vice versa.
The gateway URL and network-policy boundary do not
change. Use `qualificationGatewayEnv` only in the controlled evaluation
environment; the 160-second total budget accommodates a 120-second cold
start within a 150-second runtime budget. Do not silently extend learner
request deadlines.

Before any paid activation, an operator must approve an aggregate spend
cap and deadline and enforce endpoint shutdown. If both endpoints are
used, the cap covers their combined spend. `workersMax=1` limits
concurrency, **not cumulative spend**. Existing funded-pod supervision does
not manage serverless endpoints; this planner deliberately has no `apply`.
Keep production model kill switches and signed serving ceilings unchanged.
Use the existing `qualify_serving_candidate.py` with synthetic data, a
signed current suite, permitted bindings and `--request-timeout 160`.

#### Reasoner activation gates (not satisfied by a rendered plan)

1. Obtain a signed decision permitting controlled reasoner evaluation;
   a code-review approval or image signature is not serving authorization.
2. Build/sign inference and balancer images containing these exact changes.
   An earlier signed image, including the image pinned by PR #308, does not
   contain the newly added reasoner serverless path.
3. Verify provider access, snapshot/cache bytes and seals, the runtime-format
   release target, registry binding, verification keyring and endpoint-scoped
   credentials. Do not substitute test fixtures for missing evidence.
4. Establish durable external Serverless spend accounting and deadline
   enforcement before creating or waking a paid worker. The pod supervisor
   is not an endpoint shutdown controller; this planner still has no `apply`.
5. In an authorized, synthetic-only evaluation environment, read back the
   endpoint settings and verify cold-start readiness and inference through
   the authenticated gateway. Record measured safety, quality, latency,
   cost and verified shutdown evidence. Offline/FakeEngine tests do not
   satisfy these gates.
6. Obtain the required signed serving verdicts before enabling learner
   traffic. Keep production holds in place throughout qualification.
Measure cold and warm requests separately, failure/overload behavior,
provider billed worker time and storage costs before considering a warm
worker or a larger worker cap. A local FakeEngine test is not GPU
qualification.

Provider references:
[load-balancing contract](https://docs.runpod.io/serverless/load-balancing/overview),
[endpoint settings](https://docs.runpod.io/serverless/endpoints/endpoint-configurations),
[billing](https://docs.runpod.io/serverless/pricing).

#### Shutdown-only Serverless controller (prepare and qualify before activation)

[`serverless_control.py`](scripts/serverless_control.py) runs outside the GPU
workers and CI, on the operator's `aivo-app1`. Its only provider mutation is
`PATCH /v2/serverless/{id}` with `{"workers":{"min":0,"max":0}}`. It never
creates or deletes resources, raises worker limits, invokes models, changes
credentials, or authorizes serving. The existing planner remains HOLD-only.

The private campaign JSON has these exact fields:

- `kind`: `aivo.serverless-control-plan/1`; `campaignId`: a unique bounded run name.
- `budgetUsd`: at most 100, aggregate across both enrolled endpoints.
- `maxRunSeconds`: at most 14400; `shutdownGraceSeconds`: at least 300 and less
  than the duration. The fixed deadline starts at **preparation, before paid
  activation**, conservatively earlier than four hours after first use.
- `incrementalStorageReserveUsd`: a reviewed allowance for incremental storage
  not included in the hourly ceilings. Existing volume capacity is not proof of
  free space or verified model bytes.
- `endpoints`: one or two records with `modelId` (`aivo-tutor` or `aivo-reasoner`),
  `endpointId`, `templateId`, `volumeId`, `dataCenterId` (`US-KS-2`), `gpuTypeId`
  (one of the two approved A100 80GB types), `image` (the signed immutable
  `ghcr.io/artpromedia/aivo-ali-inference@sha256:...` reference),
  `priceObservedAt` (timezone-bearing UTC, no older than five minutes when
  preparing), and `rateCeilingUsdPerHour` (reviewed compute + worker-storage
  ceiling, not a quoted Pod rate). Never put credentials or endpoint environments
  in this document. It does not replace signed model/release evidence.

Preparation requires matching provider metadata, both worker limits zero,
an explicitly empty worker list, and readable billing. It reserves the whole
campaign budget in a **dedicated Serverless ledger**, using the existing
`BudgetLedger` lock/durability implementation. Both models share that reservation.
Do not use a ledger owned by the Pod supervisor: that supervisor only understands
Pod operations. Do not initialize a second ledger to evade a held reservation.
The conservative estimate charges every enrolled slot continuously at its
ceiling, including cold-start/idle time, until shutdown is verified; reported
provider billing and higher observed worker prices can only increase accounting.
Hourly billing is delayed and must never be treated as a real-time hard cap.

On the operator host, install the reviewed source at `/opt/aivo-serverless` and
the [systemd unit](serverless/aivo-serverless-control.service). Provision a dedicated
`aivo-serverless` account, its mode-0700 `/var/lib/aivo-serverless` directory, a
root-owned/readable-by-service campaign file at `/etc/aivo-serverless/campaign.json`,
and the root-only provider credential at `/etc/aivo-serverless/runpod-api-key`.
The unit loads that credential with `LoadCredential`, never into a GPU worker.
Prepare as the service account with the credential securely injected, then start
the service promptly:

```bash
python3 infra/runpod/scripts/serverless_control.py prepare \
  --plan /etc/aivo-serverless/campaign.json \
  --state-dir /var/lib/aivo-serverless \
  --budget-ledger /var/lib/aivo-serverless/budget-ledger.json
# Exit 3 / PREPARED_NOT_SUPERVISED is intentional, not activation permission.
sudo systemctl start aivo-serverless-control
python3 infra/runpod/scripts/serverless_control.py status \
  --plan /etc/aivo-serverless/campaign.json \
  --state-dir /var/lib/aivo-serverless \
  --budget-ledger /var/lib/aivo-serverless/budget-ledger.json
```

`status` requires the resident process lock and a fresh heartbeat; a prepared
JSON file alone is never a live supervisor. `run` requires explicit
`--execute-shutdown` authority. SIGTERM requests shutdown and the process keeps
retrying until it verifies zero workers; the unit deliberately has no stop timeout.
Do not force-kill or reboot the operator host while any enrolled worker may run.

The controller starts shutdown at least the grace interval before the deadline,
or sooner for the combined spending threshold, metadata/price drift, billing/read
failure, heartbeat gap or clock reversal. It sends shutdown even if pre-reads
fail. Missing/corrupt state or ledger produces an ALERT and shutdown attempts,
never a reset deadline or a freed budget. Preserve both files for recovery;
restore verified backups instead of re-preparing a missing record.
Two matching zero-limit/empty-worker readbacks at least ten seconds apart are
required for `STOPPED_VERIFIED_BILLING_HELD`. Even then the reservation stays held
for explicit billing reconciliation; `measuredUsd` is not a final invoice.

**Remaining qualification boundary:** source tests and a systemd unit are not a
live-provider shutdown drill. Provider outages, operator-host loss, stale prices
and delayed billing can exceed software estimates; `providerCapGuaranteed=false`
and `activationAuthorized=false` are unconditional. Monitor the journal and
nonzero `status` exit codes externally, and verify recovery/shutdown on a
separately authorized bounded drill before trusting this lane for paid evaluation.
Keep the signed serving ceilings and production holds unchanged.

### Staging balancer preparation

The [staging shadow manifest](balancer/k8s-staging-serverless.yaml) uses the
verified balancer image from run 41140607706 and one load-balancing endpoint
per pinned model. Its separate deployment gate does not release the held
production balancer templates:

```bash
node scripts/ci/check-deployable-hold-markers.mjs --deployable runtime-balancer-staging
kubectl apply -f infra/runpod/balancer/k8s-staging-serverless.yaml
kubectl -n aivo-staging rollout status deployment/aivo-runtime-balancer-tutor
kubectl -n aivo-staging rollout status deployment/aivo-runtime-balancer-reasoner
```

Before applying, seed Vault `secret/aivo-staging/model-plane` with the
endpoint-scoped `AIVO_BALANCER_RUNPOD_API_KEY` and each model's
`AIVO_BALANCER_UPSTREAM_TOKEN_{TUTOR,REASONER}`,
`AIVO_BALANCER_INBOUND_TOKEN_{TUTOR,REASONER}` and
`AIVO_BALANCER_ADMIN_TOKEN_{TUTOR,REASONER}`. ExternalSecrets projects only
the four credentials needed by each front; no secret values are committed.
Probe `/ping` without waking GPU workers. A Ready balancer is not evidence
that a model is serving.
The manifest includes a supplemental gateway egress policy permitting only
these two same-namespace runtime fronts on port 9090. It does not replace
the Helm-managed gateway policy or widen unrelated egress.

Keep the gateway kill switches, Anthropic staging fallback and endpoint
worker limits unchanged during preparation. Before sending synthetic
qualification traffic, verify the signed authorization and sealed cache,
enroll both endpoints in the resident spend controller, wire the gateway's
inbound credentials and use the planner's 150-second runtime / 160-second
total deadline. Do not send learner traffic or use the disabled `/replica/b`
route in serverless mode. Certification must wait for a real successful
model invocation and serving measurements; a healthy container or fallback
response does not satisfy it.

For each real mounted cache, use the existing verifier with the signed weight
and sealed-manifest digest, not a metadata-only volume read:

```bash
python3 infra/runpod/scripts/sync_model_cache.py verify \
  --cache-dir /runpod-volume/<verified-cache-entry> \
  --expected-digest sha256:<signed-weights-digest> \
  --sealed-manifest-digest sha256:<sealed-manifest-digest>
```

If no existing read-only mount/authorized object-store path is available, cache
verification remains blocked. Never start an ungoverned GPU just to inspect it.

The retired REST v1 endpoint contract is not used. The controller reads the
current [REST v2 contract](https://api.runpod.io/v2/openapi.json): endpoint
configuration, active worker details, GPU catalog and serverless billing. It
resolves pool membership and exclusions to exact GPU types, refreshing the
catalog on every active read, and obtains the legacy template ID and pod rates
from GraphQL. It cross-checks the worker list with `/v2/{id}/health`; an
unobserved, unpriced, stale or mismatched worker triggers shutdown. The GraphQL
template ID must still be present and match the enrolled plan; an endpoint
without that identity is refused, not inferred from its image. Provider billing
windows can round out to whole hours and conservatively include earlier spend.

The account's REST quota is shared with other tools and can change. Inspect the
provider's `RateLimit-Policy` header and monitor for 429s; a read failure
triggers shutdown rather than proving that workers have stopped. Source tests
and read-only preflight do not replace the independently authorized live
shutdown drill described above.

The artifacts-publish workflow's `gpu_profile` input picks the declared profile
(`a100-pcie-80gb` or `a100-sxm-80gb`, both admitted by the tutor and reasoner
pools); choose the one RunPod has in stock in US-KS-2. Check stock with
`release_target.py observe --gpu-profile <profile> --data-center US-KS-2 --out gpu.json`
before a create.

Every inference and training image is private on `ghcr.io/artpromedia`. A
create needs the `ghcr-artpromedia-pull` registry credential (the spec's
`registryAuthId`, else `RUNPOD_REGISTRY_AUTH_ID`); the REST v2 client
refuses a private-image create without one before any request (see
`docs/aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md` §5, "Registry
credential").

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
   # P09: under a RESIDENT supervisor that owns "$STATE" (separate host/process)
   python3 infra/runpod/scripts/deploy.py sync --config infra/runpod/deployments/dual-model/<name>.json --execute \
     --state-dir "$STATE" --budget-ledger "$LEDGER"
   ```
5. **Wire the balancer + gateway** (the balanced path above): seed the
   Vault upstream map, run the pre-apply gate
   `node scripts/ci/check-deployable-hold-markers.mjs --deployable runtime-balancer`
   (it must exit 0; today it refuses, register HM-10 / HM-15 / SH-02), then
   `kubectl apply -f infra/runpod/balancer/k8s.yaml`, and set the two gateway env URLs. The gateway still answers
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
