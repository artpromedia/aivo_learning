# Command results — RunPod Secure Serving & GPU Qualification (Prompt 03)

Starting commit: 7d87eca992fc0f45376d78a5ea6926c421f908cf
Branch: claude/aivo-ali-redteam-foundation-qjhdob
Date: 2026-08-28T20:30:00Z

**Environment truthfulness.** This environment has no RunPod credentials, no
object-storage credentials, no DNS or certificate authority, and no GPU. Every
result below is either a real local execution or an explicit
`BLOCKED_REAL_ENV`. No deployment ID, GPU benchmark, latency figure, cost
number, screenshot or production model digest is reported, because none was
measured.

## Test suites

| Suite | Result |
| --- | --- |
| `ml/` full (`python -m pytest tests -q`) | 366 passed, 6 skipped |
| `ml/tests/test_runtime_and_runpod.py` | 45 passed |
| `services/model-serving-svc/` full | 140 passed, 38 skipped |
| `tests/test_internal_context.py` | 14 passed |
| `tests/test_serving_isolation.py` | 35 passed |
| `tests/test_redteam_contracts.py` (Prompt-01 invariants) | 23 passed |
| `packages/aivo-intelligence-contracts` (`vitest run`) | 213 passed, 12 files |

The 38 skips in model-serving-svc are the pre-existing live-dependency tests
(no database / no runtime endpoint here), not new skips.

## Lint and types

```
ruff check ml/                        All checks passed!
ruff check services/model-serving-svc/ All checks passed!
ruff check infra/runpod load-tests    All checks passed!
(cd ml && python -m mypy)             Success: no issues found in 54 source files
(cd services/model-serving-svc && python -m mypy) Success: no issues found in 17 source files
```

`ml/pyproject.toml` now typechecks `runtime/` alongside `src/` — the serving
layer ships to the inference Pod, so it belongs inside the gate rather than
outside it.

## Repository gates

```
node scripts/ci/check-model-program-truth.mjs
  check-model-program-truth — self-test passed
  PASS: total=0

node scripts/ci/check-model-serving-manifests.mjs
  check-model-serving-manifests — self-test passed; 19 manifests
  PASS: total=0

pnpm audit:model-serving-manifests:selftest
  self-test PASS

bash scripts/ci/validate-workflows.sh
  PASS: 1  SKIP: 6  FAIL: 0   (actionlint/shellcheck/yamllint/hadolint/helm/
                               kubeconform not installed here)
```

`scripts/ci/k8s-validate.sh` — **BLOCKED_REAL_ENV**: `kustomize` is not
installed in this environment. The three new manifests were parse-validated
instead (`yaml.safe_load_all`): `inference-replicas.yaml` (7 docs),
`model-cache.yaml` (5 docs), `networkpolicy.yaml` (4 docs), plus
`.github/workflows/model-runtime-qualification.yml` (1 doc). Schema validation
against live CRDs is a real-cluster step and has not been performed.

## Offline serving smoke (local fakes only — no credentials, no GPU, no spend)

```json
{
  "vllmPosture": {
    "issues": [],
    "apiKeyIsSoleControl": false,
    "trustRemoteCodeEmitted": false,
    "boundHost": "127.0.0.1"
  },
  "startup": { "ready": false, "steps": 15, "blockers": 11 },
  "adapter": {
    "endpoint": "/v1/chat/completions",
    "payloadKeys": ["max_tokens","messages","model","stream","temperature","top_p","user"],
    "identityKeysDropped": ["learnerId","tenantId","email"]
  },
  "deployConfig": {
    "issues": [],
    "digest": "sha256:3698e87fe12eb5bdf86b26bfa975177d9bebe552b1f3fa9f73bc8987d6bf7183"
  },
  "plan": { "outcome": "ok", "detail": "dry-run plan", "specRenderedOffline": true },
  "communityCloudRefused": [
    "cloud-type-not-approved:COMMUNITY_CLOUD: Community Cloud is never used for learner traffic"
  ],
  "realCreateWithoutCredentials": {
    "outcome": "blocked_real_env",
    "detail": "the official `runpod` SDK is not installed in this environment",
    "operatorCommandOffered": true
  },
  "admission": { "admitted": false, "reason": "input-tokens-exceeded" },
  "rollout": { "stages": [1,5,25,50,100], "advanceGates": 11, "rollbackTriggers": 7 },
  "costModel": "BLOCKED_REAL_ENV: 0 sample(s) < minimum 100"
}
```

What each line proves:

* **`startup.ready === false` with 11 blockers.** With no snapshot, no image
  digest, no runtime endpoint and no signing key, the readiness gate withholds
  READY. An unverifiable step never passes — there is no "warn and serve".
* **`identityKeysDropped`.** `learnerId`, `tenantId` and `email` were present
  in the gateway request body and none reached the vLLM payload. The only
  correlation value sent downstream is `user`, which carries the
  HMAC-derived cache salt, not an identifier.
* **`realCreateWithoutCredentials.outcome === "blocked_real_env"`.** The real
  SDK path refuses and hands the operator the command to run themselves. No
  deployment was created and no spend occurred.
* **`costModel`.** The selection metric refuses to compute from fewer than 100
  real samples rather than emitting a plausible-looking number.

## What is NOT evidenced here

The following remain **BLOCKED_REAL_ENV** and are the gating work for
production qualification:

1. GPU qualification runs on RTX 6000 Ada / L40S / A100 PCIe 80GB — no GPU.
2. Measured cost per successful learner interaction — needs ≥100 real samples
   from a qualified run.
3. RunPod Secure Cloud Pod creation, deployment IDs, and Pod-level receipts.
4. Object-storage bucket policy applied against a live store.
5. Image build and its production digest; cosign signature and SBOM
   attestation against a real registry.
6. `kustomize`/`kubeconform` validation against live CRDs.
7. Shadow-traffic comparison records and canary stage evidence.
8. TLS/DNS: certificate issuance and the proxy's live posture.

Because 1–8 are unmeasured, the release decision for Prompt 03 is **HOLD**.
No production alias, deployment binding, DNS record, RunPod resource or
traffic configuration was changed by this work.
