# ADR 0025 — aivo-runtime-proxy: consolidate onto the canonical runtime-contract adapter, behind a fail-closed HOLD

- **Status:** accepted; **decision 1 (build FROM the RunPod adapter source) superseded at merge** — main had already shipped a dedicated signed sidecar before this branch merged: `infra/runtime-proxy/proxy.py` (stdlib-only, the manifests' declared contract, proven by `ml/tests/test_runtime_proxy.py`), built and keyless-cosign-signed by `.github/workflows/model-runtime-proxy-supply-chain.yml` run 35491353233 on the reviewed `python:3.11-slim` digest, pinned as `ghcr.io/artpromedia/aivo-runtime-proxy@sha256:36bd2076…` into all six sidecar containers and recorded in `supply-chain-record.json` `runtimeProxyImage`. The ADR's fail-closed demands stand satisfied in that path: signed lane only, no hand-written digests, the guardrail re-measure still owed through this one layer. Decisions 3–4 (placeholder refusal legs, deploymentId minting only via real ADR 0018 bindings) remain in force unchanged — the deploymentId placeholders are still held by all four legs.
- **Date:** 2026-09-20
- **Owners:** model program / platform infrastructure

## Context

`infra/k8s/model-serving/dual-model-pools.yaml` (ADR 0024) and
`infra/k8s/model-serving/inference-replicas.yaml` make a `runtime-proxy`
sidecar the SOLE ingress of every inference pod: the readiness/liveness
probes target its port 9090 and every Service targets only that port. The
signer review (`docs/aivo-model-program/SIGNER_REVIEW_2026-09-19_SERVING_SCORECARDS.md`)
makes that layer a traffic precondition: traffic past shadow requires "the
runtime-proxy signed build with real deploymentId bindings", and the
pii_leakage / curriculum_grounding re-measures must run THROUGH it.

But `ghcr.io/artpromedia/aivo-runtime-proxy` had **no source, Dockerfile,
CI lane or supply-chain record anywhere in the repository** (confirmed by
`docs/aivo-model-program/evidence/cc-39/verification.md`); the six manifest
references pin it to the all-zero digest, and the pool binding ConfigMaps
carry `PLACEHOLDER` deploymentIds. The audit's F02 finding: the resulting
fail-closed posture was an *accident* (the kubelet cannot pull an all-zero
digest), not a policy — the vLLM container beside it would pull and pass,
a placeholder deploymentId would be published inside a SIGNED deployment
receipt, and nothing in code refused any of it.

Meanwhile the repository already ships a real, reviewed implementation of
exactly this layer's duties on the RunPod plane:
`infra/runpod/serving/adapter.py` (+ `Dockerfile`, `start.sh`) — the
stdlib-only runtime-contract adapter that owns the pod's exposed port,
translates the ONE runtime contract (`ml/src/aivo_ml/runtime.py`:
`POST /invoke`, `GET /healthz` identity), enforces pool thinking modes /
image ceilings / output bounds from the same env keys the k8s
runtime-bounds ConfigMaps carry (`ml/runtime/pool_profiles.py`), REFUSES
what the pool does not allow (422, never a silent downgrade), drops
private reasoning before any byte leaves the pod, reports the pinned
artifact identity on every response, and logs counts/latencies only.
`ml/tests/test_dual_model_runtime.py` already pins its redaction parity
with `ml/runtime/adapter.py`.

## Decision

1. **Consolidate, do not fork.** `aivo-runtime-proxy` will be built FROM
   the canonical adapter source (`infra/runpod/serving/adapter.py` and its
   Dockerfile lineage), not from a new, second proxy codebase. One
   runtime-contract/guardrail implementation serves both planes: the RunPod
   pods run it as the pod's only exposed port today; the k8s pools run the
   SAME source as the `runtime-proxy` sidecar (port 9090, loopback vLLM
   upstream). Divergent duties (k8s probes, queue-depth env
   `AIVO_MAX_QUEUE_DEPTH`, path allowlist `AIVO_ALLOWED_PATHS`) are
   additive flags of that one source, covered by the existing parity tests
   (`ml/tests/test_dual_model_runtime.py`), never a copy.
2. **The image is pinned only by a signed build.** A new supply-chain lane
   patterned exactly on `.github/workflows/model-serving-image-supply-chain.yml`
   (build → scan → SBOM → sign → digest) publishes
   `ghcr.io/artpromedia/aivo-runtime-proxy@sha256:<real>` and adds a second
   `image` block to `infra/k8s/model-serving/supply-chain-record.json`.
   Until that lane has run, the manifests keep the all-zero digest — the
   deliberate HOLD marker. Nobody hand-writes a digest.
3. **deploymentIds are minted only by real ADR 0018 traffic-stage
   bindings.** The `PLACEHOLDER` ids in the binding ConfigMaps stay until a
   real registration (through C2's authority — never a hand-edited
   verified row) issues them.
4. **The HOLD is now fail-closed as POLICY, in four enforced legs** (F02,
   landed with this ADR):
   - `scripts/ci/check-model-serving-manifests.mjs --deployable`
     (`BINDING-PLACEHOLDER-HELD`) refuses the apply path while any
     all-zero image/binding digest or PLACEHOLDER deploymentId remains;
     the default audit lane stays green because the committed HOLD is
     intentional. Wired into the operator Apply comments
     (`infra/k8s/model-serving/kustomization.yaml`, both overlays) and
     `INFERENCE_SECURITY_RUNBOOK.md` §9 — mirroring the RunPod
     plan-vs-execute split (`aivo_runpod/config.py validate_for_execute`).
   - `ml/runtime/startup_validation.py` step 0 (`binding_pins_resolved`)
     withholds readiness on any binding whose deployment_id carries
     PLACEHOLDER or whose expected image/weights/manifest digest is the
     all-zero pin — closing the educore self-validation gap (env and
     `--image-digest` wired from the same ConfigMap key).
   - `model-serving-svc` registration refuses `artifact-digest-placeholder`
     / `deployment-id-placeholder` (contracts.py, mirrored across the Zod /
     JSON Schema / Python / PostgreSQL layers via the golden corpus;
     migration `0277_model_binding_placeholder_refusal`).
   - The database itself refuses placeholder rows on direct SQL writes
     (the 0277 CHECKs, 0248-style preflight/quarantine for legacy rows).

## What this ADR does NOT authorize

No deployment, no image build, no digest edit, and no deploymentId minting
happen as part of recording this decision. Producing the real digest
requires running the signed supply-chain lane; producing real
deploymentIds requires real ADR 0018 traffic-stage bindings through the
registration authority; and lifting the serving ceilings additionally
requires the guardrail-layer re-measures the signer review demands
(pii_leakage 0 findings, curriculum_grounding clean, a NEW signed verdict
set). `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`
(`dualModelRoutingStatus.remainingHumanGovernance`) tracks both as open
human-governed work.

## Consequences

- Exactly one runtime-contract/guardrail codebase to review, scan and
  re-measure through — the signers' precondition names one layer, and one
  layer exists.
- The four F02 legs make "HOLD" a machine-refused state on every path
  (apply, pod readiness, registration, direct SQL) instead of an accident
  of an unpullable image; removing a placeholder without the real signed
  artifact now fails four independent gates.
- The RunPod plane keeps serving with the adapter unchanged; the k8s lane
  gains it as a sidecar only when the signed build exists and is pinned by
  its real digest.
