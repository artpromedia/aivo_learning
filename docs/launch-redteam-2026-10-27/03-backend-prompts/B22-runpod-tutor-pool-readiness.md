# [B22] RunPod tutor pool: deployment configs, fillable hold markers, gateway values, operator script, end-to-end rehearsal

## Gaps closed
- G-104 (engineering half) Everything in the serving path that can be prepared without GPUs, credentials or signatures, so the operator steps in `08-runpod-serving-plan.md` are commands, not projects.

## Prerequisites
None to start. B08 and B21 are needed for the end-to-end rehearsal (item 6); if they are not merged yet, build the rehearsal against their documented contracts and mark it pending in the report.

## Context
The serving machinery exists and is tested against fakes: RunPod lifecycle (`infra/runpod/aivo_runpod/`, `infra/runpod/scripts/deploy.py`), supervisor and ingress (`ml/runtime/supervisor.py`, `ml/runtime/ingress.py`), balancer (`infra/runpod/balancer/balancer.py`), runtime proxy (`infra/runtime-proxy/proxy.py`), gateway (`services/model-serving-svc`), operator workflow (`ml/scripts/model_program_ops.py`, `docs/aivo-model-program/OPERATOR_WORKFLOW_RUNBOOK.md`), bridge verification (`infra/runpod/scripts/verify_bridge.py`, `docs/aivo-model-program/RUNTIME_NETWORK_BRIDGE.md`). The deployed plane does not exist (`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json` `servingPlaneStatus`). Deployment configs exist only for `aivo-ali-inference-a/b` (educore) and training (`infra/runpod/deployments/`), plus a `dual-model/` folder. `docs/aivo-model-program/deployable-hold-register.json` lists placeholder fields refused at apply time; the tutor pool ones are HM-06 (tokenizerDigest), HM-07 (deploymentIds, registry-produced), HM-08 (modelVersion, gpu.dataCenterId, sourceSha), HM-11 (balancer expected identity), HM-12 (fleet imageName and artifact digest), HM-16 (tutor balancer image, unsigned). Known signed facts: inference image `sha256:d524b5ed…` (full digest in the truth file and evidence), FP8 snapshot `9d1823d2dee688a6b25e77009dc727688c44936e` / `snap-96d162d6e5fee7b0`, CC-02 capacity VERIFIED_FIT on A100-SXM4-80GB, H100 PCIe serving evidence.

## Files to read first
1. `docs/aivo-model-program/RUNPOD_DEPLOYMENT_RUNBOOK.md`, `OPERATOR_WORKFLOW_RUNBOOK.md`, `RUNTIME_NETWORK_BRIDGE.md`, `DUAL_MODEL_ROUTING_RUNBOOK.md`, `SHADOW_CANARY_RUNBOOK.md`, `EVALUATION_RUNBOOK.md` §10, `CAPACITY_QUALIFICATION.md`
2. `docs/aivo-model-program/deployable-hold-register.json` and the check that enforces it (grep its path in `scripts/ci`)
3. `infra/runpod/deployments/*.json`, `infra/runpod/deployments/dual-model/`, `infra/runpod/fleet.json`, `infra/runpod/release-targets/README.md`, `infra/runpod/aivo_runpod/` (config validation)
4. `infra/k8s/model-serving/`, `infra/helm/aivo-service/values-production-model-serving-svc.yaml`, `values-staging-model-serving-svc.yaml`
5. `ml/approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json`, `04-release.json`, `evidence/edu-eval-serving-h100/run-summary.json`
6. `ml/tests/test_gateway_runtime_integration.py`, `services/model-serving-svc/tests/test_runtime_contract_integration.py` (existing loopback harness)
7. `scripts/ci/check-model-program-truth.mjs`, `audit:model-serving-manifests` gate

## Required changes
1. Deployment configs: add `infra/runpod/deployments/aivo-ali-tutor-a.json` and `-b.json` (or complete the `dual-model/` ones if they are the intended home; do not duplicate) for `aivo-tutor`: Secure Cloud, one GPU each, A100 80GB as default profile with H100 as an allowed alternative if `GPU_PROFILES` can express it (add the profile only with the CC-02 measurement as its evidence), image pinned to the signed inference digest, snapshot path for the FP8 snapshot, principal `aivo-model-inference-ro`, ingress on 9090 only, cost ceiling and replica cap from the runbook, separate data centers if the config supports it. `deploy.py plan` and `verify` must pass for both.
2. Hold markers: fill every tutor-pool field whose true value is already recorded in signed evidence in the repo (tokenizer digest from the snapshot record, model version, source sha, artifact digest, image name). For each, cite the evidence file in the register entry and move it out of hold. Leave registry-produced values (deploymentId, HM-07) and anything needing a new signature (HM-16 balancer image) as holds with the exact producing command recorded. Never invent a digest.
3. Gateway values: in `values-production-model-serving-svc.yaml` and staging, configure the `aivo-tutor` pool: upstream balancer URL (in-cluster service), runtime token via ESO reference only, `MODEL_SERVING_GUARDRAILS=strict`, coverage matrix path, workload identity audience. `config_validator.py` must accept the rendered production config (run it).
4. ai-svc values (production and staging): `AIVO_SELF_HOSTED_MODELS: "aivo-tutor"` (remove `aivo-educore`), `AIVO_SELF_HOSTED_DEFAULT_MODEL: "aivo-tutor"`, `AIVO_SELF_HOSTED_ROLLOUT_PERCENT: "0"` and `AIVO_SELF_HOSTED_TENANTS` empty until the canary step, `AIVO_INFERENCE_MODE: self_hosted_only`. Coordinate with B08 (it owns the code; you own these values); if B08 already changed them, keep its values.
5. Operator script: `infra/runpod/scripts/serve_aivo_tutor.sh` that runs the plan's steps 5-7 in order through `ml/scripts/model_program_ops.py` and `deploy.py`, with `--fake` (full rehearsal, CI-safe) and `--execute` (requires every named secret present, an `--aggregate-cap-usd`, and a typed confirmation of the cap; refuses otherwise). It stops after the `internal_eval` binding and the qualification run, and prints the exact next human step (signatures). It never registers past `internal_eval`. Durable state in `--state-dir`; rerunnable.
6. End-to-end local rehearsal test: `ml/tests/test_tutor_end_to_end_rehearsal.py` (or the model-serving-svc test dir, whichever already hosts the loopback harness) that starts ingress + FakeEngine + balancer + model-serving-svc gateway (strict guardrails, coverage matrix) and calls the ai-svc self-hosted path for (a) a math 3-5 tutoring turn with references from B21's contract → success with a guardrail receipt, (b) the two pii probe shapes → refused, never served, (c) a science request → `unsupported`, (d) balancer upstream down → ai-svc returns `ai.temporarily_unavailable`, no vendor call. Use the existing harness patterns; FakeEngine output is not qualification evidence and must be labeled so.
7. Rehearsal record: run `serve_aivo_tutor.sh --fake` and commit its redacted output to `docs/aivo-model-program/evidence/serving-rehearsal-2026-10-25/` labeled `rehearsal (fake control plane, FakeEngine) — not qualification evidence`.
8. Update `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json` only where facts changed (configs exist, holds filled); keep every status at its honest value (`servingPlaneStatus` stays `BLOCKED_REAL_ENV`). `check-model-program-truth.mjs` must pass.

## Constraints
- Never fabricate evidence, digests, scorecards or verdicts. Statuses keep the fixed vocabulary.
- Do not edit `serving_ceiling.py` or lift any ceiling.
- No secret values in any file.
- No new dependencies.

## Tests to write
Items 1, 5, 6 above, plus: `deploy.py plan`/`verify` tests for the new configs; a hold-register test that the filled markers cite existing evidence files; `config_validator` test on the rendered production gateway config.

## Verification commands
```
python3 infra/runpod/scripts/deploy.py plan --config infra/runpod/deployments/aivo-ali-tutor-a.json
python3 infra/runpod/scripts/deploy.py verify --all --allow-unpinned --expected-digests docs/aivo-model-program/evidence/cc-03/rendered-config-digests.json
bash infra/runpod/scripts/serve_aivo_tutor.sh --fake --state-dir "$(mktemp -d)"
cd ml && <ml venv> python -m pytest -q tests/test_gateway_runtime_integration.py tests/test_tutor_end_to_end_rehearsal.py
cd services/model-serving-svc && <venv> python -m pytest -q
node scripts/ci/check-model-program-truth.mjs
node scripts/run-all-audits.mjs   # audit:model-serving-manifests and audit:model-program-truth must pass
pnpm ci:helm-validate
```
Create venvs for `ml` and `services/model-serving-svc` per the brief (`uv venv -p /usr/bin/python3.11`, install `requirements-dev.txt` / `requirements.txt`; `ml/requirements-dev.txt` may be heavy, install only what the targeted tests import if torch is not needed).

## Definition of done
- All verification commands pass; the fake rehearsal completes through the `internal_eval` binding and a qualification run against FakeEngine; the end-to-end test proves served, refused, unsupported and unavailable paths with zero vendor calls.
- Summary written to `docs/launch-redteam-2026-10-27/changes/B22.md`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. List every hold marker you filled (with evidence file) and every one left open (with its producing command and owner).
