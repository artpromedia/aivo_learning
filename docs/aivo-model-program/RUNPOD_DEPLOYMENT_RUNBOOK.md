# RunPod Deployment Runbook

- **Starting commit (Prompt 03 branch base):** `40a4a45b2e4608006a5083b8aedecae150ab0a2d`
- **Code:** `infra/runpod/` (typed config, official-SDK client + local fake,
  fail-closed lifecycle, cache synchronizer), `infra/k8s/model-serving/`
- **Status:** implemented and proven against local fakes (45 tests). **No
  RunPod resource has been created** — no API key, no object-store
  credentials, no GPU in this environment (`BLOCKED_REAL_ENV`).

## 1. Product decision (enforced in types, not prose)

| Cloud type | Use |
|---|---|
| **Secure Cloud Pods** | **The only approved type** for learner traffic, the initial 8–9B inference deployment, and single-GPU training experiments. |
| Community Cloud | Refused for learner traffic. |
| Instant Clusters | Refused for the initial 8–9B inference deployment. Revisit only when a measured workload requires multi-node distributed training or a model that cannot fit one supported GPU. |
| Reserved Clusters | Refused before measured sustained demand. |

`DeploymentConfig.validate()` returns `cloud-type-not-approved:<type>` with
the reason for anything but `SECURE_CLOUD` — a non-approved deployment
cannot even be planned.

## 2. GPU profiles — qualified, none permanent

Qualified: `rtx-6000-ada-48gb`, `l40s-48gb`, `a100-pcie-80gb` (extend
`GPU_PROFILES` for another approved Secure Cloud SKU).

**Hypotheses, recorded as unproven** (`DEPLOYMENT_HYPOTHESES`,
`proven: false`):
- inference — *two independent 48GB inference Pods*;
- training — *one temporary A100 PCIe 80GB Pod*.

The production GPU is selected by **cost per successful learner
interaction** (`load-tests/model-serving/cost_model.py`), never by raw
tokens/second and never by assumption.

## 3. Independent replicas

`aivo-ali-inference-a` and `aivo-ali-inference-b` are separate Pods /
Deployments with independent health, identity, image digest, snapshot
digest, adapter digests, startup verification, readiness + liveness
probes, draining (`preStop` + 120s grace), bounded queue, max concurrency,
admission control and rolling deployment. `gpu_count > 1` on an inference
workload is **refused** (`multi-gpu-inference-pod`): one multi-GPU process
must never simulate high availability.

## 4. Commands

```bash
# Dry-run plan (pure; never touches the control plane)
python3 infra/runpod/scripts/deploy.py plan \
  --config infra/runpod/deployments/aivo-ali-inference-a.json

# Create (idempotent by idempotencyKey; cost ceiling + replica cap enforced first)
export AIVO_RUNPOD_API_KEY=…            # never committed, never logged
python3 infra/runpod/scripts/deploy.py create   --config …/aivo-ali-inference-a.json
python3 infra/runpod/scripts/deploy.py inspect  --config …/aivo-ali-inference-a.json --pod-id <id>
python3 infra/runpod/scripts/deploy.py drain    --config …/aivo-ali-inference-a.json --pod-id <id>
python3 infra/runpod/scripts/deploy.py terminate --config …/aivo-ali-inference-a.json --pod-id <id>

# Rehearse the whole lifecycle with the in-memory control plane
python3 infra/runpod/scripts/deploy.py create --config … --fake

# Model cache: sync (the ONE writer) and verify (every hash from bytes)
python3 infra/runpod/scripts/sync_model_cache.py sync \
  --snapshot snapshots/aivo-educore/<40-hex> --cache-volume /models \
  --expected-digest sha256:… --region us
python3 infra/runpod/scripts/sync_model_cache.py verify \
  --cache-dir /models/<entry> --expected-digest sha256:…
```

Exit codes: `0` ok · `1` refused/failed · `2` `BLOCKED_REAL_ENV` (with the
exact operator command in the output).

## 5. Secrets (names only — never values)

`AIVO_RUNPOD_API_KEY` · `AIVO_MODEL_OBJECT_STORE_ACCESS_KEY` ·
`AIVO_MODEL_OBJECT_STORE_SECRET_KEY` · `AIVO_RUNTIME_PROXY_TOKEN` ·
`AIVO_SERVICE_ASSERTION_KEY_V1` · `AIVO_CACHE_SALT_SECRET` ·
`AIVO_TRAINING_RECEIPT_KEY_V1`.

A config carrying a secret VALUE is refused (`secret-value-in-env`), every
returned control-plane record is scrubbed of key-shaped material, and no
receipt or evidence file may contain a credential.

## 6. Storage

Authoritative artifacts live in the approved object store (versioning,
retention, SSE, content-addressed paths, immutable manifests, signed
receipts, access logging, **separate training and serving identities** —
`infra/k8s/model-serving/object-storage-policy.json`). RunPod network
storage / the `aivo-model-cache` PVC is a **serving cache only**: one
controlled synchronizer writes it, replicas mount it read-only, every
replica revalidates hashes before loading, a corrupt entry blocks
readiness, and the restore path is outside RunPod.

## 7. BLOCKED_REAL_ENV

No Pod created, no image built, no GPU measured. To unblock:
`gh secret set AIVO_RUNPOD_API_KEY`, `gh secret set
AIVO_MODEL_OBJECT_STORE_ACCESS_KEY` / `_SECRET_KEY`, `gh variable set
AIVO_GPU_RUNNER_AVAILABLE --body true`, then run the plan/create commands
above and the qualification workflow.
