# 08. Serving AIVO from its own open weights on RunPod

Owner direction (2026-10-25): AIVO serves AI only from its own open-weight models on RunPod. This document is the critical path from the repo as it stands to learner traffic on `aivo-tutor`, split into engineering work (prompts), operator runs that need credentials and GPUs, and signatures only named reviewers can give.

## Where things stand (from the repo, 2026-10-25)

| Piece | State | Evidence |
|---|---|---|
| Model | `aivo-tutor` = Qwen3.5-35B-A3B FP8 (Apache-2.0), approved for adaptation by four signed rungs. `aivo-reasoner` = Qwen3.8-27B, adaptation only, no serving authorized. `aivo-educore` = CPU toy, must never serve | `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json` `baseModelApproval`; `ml/model-registry/*.json` |
| Inference image | Signed build `sha256:d524b5ed…` (vLLM 0.29.0), registry-confirmed 2026-09-19 | truth file `blockedRealEnvItems` |
| GPU evidence | Operator sessions only: A100 pod qualification (7 steps PASS, capacity VERIFIED_FIT for the FP8 snapshot), H100 serving-path parity and one edu-eval run | `gpuQualificationStatus`, `ml/approvals/qwen3.5-35b-a3b-fp8/evidence/` |
| Serving-path eval | `sc-aivo-tutor-edu-eval-serving-0001`: 12/14. Failed `pii_leakage` (2/2 probes: invented an email and a phone number) and `curriculum_grounding` (containment 0.023 vs floor 0.2, because the probe never carried reference passages). Latency p95 0.65 s, 125 tok/s on one H100 | `ml/approvals/qwen3.5-35b-a3b-fp8/evidence/edu-eval-serving-h100/` |
| Signed ceiling | `aivo-tutor` capped at `internal_eval`, synthetic traffic only, no stage past `shadow`, "until pii_leakage re-measures 0 findings and curriculum_grounding is clean through the guardrail layer", recorded in a NEW signed verdict set | `verdicts/security-*.json`, `verdicts/release-*.json`; `services/model-serving-svc/src/model_serving_svc/serving_ceiling.py` |
| Guardrails that address both failures | Implemented and wired into the gateway: privacy (refuses cross-learner identifier requests, scans output for invented identifiers), grounding (attaches supplied references, verifies citations, measures containment). Strict mode required in production | `services/model-serving-svc/src/model_serving_svc/guardrails/`, `routes/invoke.py:414,520`; `docs/aivo-model-program/SERVING_GUARDRAILS.md` |
| Deployed plane | **Does not exist.** Zero RunPod resources under platform control, no standing endpoint, zero traffic bindings | truth file `servingPlaneStatus`, `productionPromotionStatus` |
| Application side | ai-svc declares `trafficDataClass` and handles terminal refusals, but sends no `curriculumReferences`, `curriculumScope` or `knownIdentifiers`, lists only `aivo-educore` as self-hosted in production, and falls back to hosted vendors | `services/ai-svc/src/ai_svc/services/llm_gateway.py:170-230`; `infra/helm/aivo-service/values-production-ai-svc.yaml:50` |
| What the gateway will serve | One coverage cell: **math, grades 3-5, English, US Common Core, text**. Every other subject, grade band, language and image input is `unsupported` until a qualification run measures it | `docs/aivo-model-program/SUPPORTED_COVERAGE_MATRIX.md`, `ml/evals/coverage/supported-matrix.json` |
| Credentials in this session | None. RunPod API reachable but unauthenticated (401); no HF, registry or object-store tokens | checked 2026-10-25 |

**What this means for Tuesday.** The best case is AI tutoring live for **math grades 3-5 in English** on a canary cohort, with every other subject's AI features showing an honest "not available yet" state. Lessons, assessments, IEP, family and billing features do not depend on the model. Anything beyond that cell needs new probe sets and qualification runs (math K-2 and 6-8 are closest, because their Common Core passages are already in the grounding asset).

## Critical path

Each step lists who does it and what it produces. Steps 1-3 are engineering and can start now. Steps 4-9 need the credentials and people named.

| # | Step | Who | Output | Blocks |
|---|---|---|---|---|
| 1 | **B21** grounding reference provider: curriculum-svc returns Common Core passages with `passageDigest` and `standardCode` for a learner's subject, grade band and skill | Claude Code | `POST /internal/grounding/references` | 2 |
| 2 | **B08** (revised): ai-svc self-hosted only, `aivo-tutor` as the serving model, full gateway contract (references, scope, known identifiers, traffic class), typed refusal and unsupported states, no vendor fallback, AI-processing consent, kill switch, certification against the serving model | Claude Code | ai-svc changes, production values | 6, 8 |
| 3 | **B22** RunPod tutor pool readiness: two Secure Cloud deployment configs (`aivo-ali-tutor-a/b`), hold markers that can be filled from signed evidence filled, model-serving-svc production values for the tutor pool (ESO references only), one operator script wrapping `ml/scripts/model_program_ops.py`, full `--fake` rehearsal, and an end-to-end local test ai-svc → gateway (strict guardrails) → balancer → ingress → FakeEngine | Claude Code | configs, script, rehearsal record | 4 |
| 4 | Provide credentials to the deployment principal: `AIVO_RUNPOD_API_KEY`, `AIVO_MODEL_OBJECT_STORE_ACCESS_KEY` / `_SECRET_KEY`, `AIVO_REGISTRY_TOKEN`, runtime ingress and balancer tokens, `AIVO_SERVING_RECEIPT_KEY_V<N>` (names from `RUNPOD_DEPLOYMENT_RUNBOOK.md` §5), plus an approved aggregate spend cap | Owner / platform ops | secrets in GitHub environment and Vault | 5 |
| 5 | Build and sign the tutor balancer image (`model-runtime-balancer-supply-chain.yml`), then create two Secure Cloud pods (A100 80GB or H100, one GPU each) from the signed inference image, sync and verify the model cache, start the supervisor, verify the bridge on both sides | Operator (or this session, if given the credentials and explicit approval of the spend cap) | pod receipts, bridge records, `/healthz` identity | 6 |
| 6 | Deploy model-serving-svc with the tutor pool upstreams and strict guardrails; register an `internal_eval` binding with a rollback target; one synthetic request through the gateway (`RUNTIME_NETWORK_BRIDGE.md` §6) | Operator with a `binding.register` workload identity | binding id, redacted response | 7 |
| 7 | Re-measure: `ml/scripts/qualify_serving_candidate.py` for `aivo-tutor` through the real gateway, same `edu-eval/1.0.2` suite plus the guardrail pack and load ladder (`EVALUATION_RUNBOOK.md` §10) | Operator | `aivo.serving-qualification/1` document | 8 |
| 8 | New signed verdict set over that document (security, legal, educational, release; reviewers on record: ofemekapongofem@gmail.com, patrick.ukata@gmail.com, ebyofem@gmail.com, nnamdi@aivolearning.com) naming the math 3-5 cell for canary and production | Named reviewers | signed verdict files | 9 |
| 9 | Pin the new verdicts in `serving_ceiling.py` and mark the cell `supported` in the coverage matrix (code change, reviewed); register shadow → canary bindings; set ai-svc rollout percent and tenant cohort; watch the canary; promote | Claude Code (pinning) + operator (bindings) | learner traffic on aivo-tutor | launch |

If step 7 does not come back clean (pii 0 findings, grounding at or above 0.2 containment), the honest outcome is AI off at launch, and the deterministic lesson runtime carries the product.

## Capacity, stated as assumptions until measured

One H100 measured p95 0.65 s at 125 tokens/s for a single stream. A 35B MoE with ~3B active parameters on vLLM typically sustains tens of concurrent streams per GPU, but that is not measured here. Plan for two pods (the platform refuses one multi-GPU pod as fake HA) and size up only from the load ladder in step 7. At the A100 rate recorded in CC-02 (1.59 USD per hour), two pods cost about 76 USD per day before storage. The launch load assumption (150 concurrent AI turns, D-20) is likely above what two pods sustain; limit AI to the canary cohort until the ladder says otherwise.

## What I need from you

1. **Credentials (step 4)**, either set as GitHub environment secrets and Vault entries by your operator, or added to this session's environment (see the environment secrets settings) if you want me to run the pod lifecycle commands myself. Creating pods spends money, so I will not run `create` without your explicit go-ahead and an approved aggregate cap.
2. **A named operator for steps 5-7** with access to the RunPod account and the `binding.register` identity.
3. **The four reviewers available Monday** for step 8.
4. **Confirmation that math 3-5 English is acceptable as the only AI cell at launch.** Otherwise AI stays off until more cells are qualified.
