# Dual-Model Inference Routing — Repository Assessment and Implementation Plan (CC-38)

- **Starting commit:** `17f82dff` (`origin/main` head at branch time)
- **Branch:** `claude/aivo-dual-model-routing-uuqtyl`
- **Scope:** governed routing between a default tutoring pool
  (`Qwen/Qwen3.5-35B-A3B`, family id `aivo-tutor`) and an advanced reasoning /
  multimodal / assessment / verification pool (`Qwen/Qwen3.8-27B`, family id
  `aivo-reasoner`), extending — never replacing — the existing model plane.
- **Status vocabulary:** the program's (`PASS`, `FAIL`, `HOLD`,
  `BLOCKED_REAL_ENV`, `NOT_APPLICABLE`). Nothing in this document claims a
  deployed or approved model. Both candidates are `metadata_unverified` in the
  acquisition registry; the approval ladder (security → legal → educational →
  release, four distinct human reviewers) is untouched and unsigned.

- **Implementation status (2026-09-08):** every phase of the brief is
  implemented on this branch and inert by default
  (`AIVO_FEATURE_DUAL_MODEL_ROUTING=false`, `AIVO_DUAL_MODEL_ROLLOUT_STAGE=disabled`).
  Verification evidence: `docs/aivo-model-program/evidence/cc-38/verification.md`.
  Offline routing/validation evaluation:
  `docs/aivo-model-program/evidence/cc-38/routing-evaluation.json`
  (`offlineVerdict: PASS`; live pool quality `BLOCKED_REAL_ENV` — no approved
  deployment exists to measure). Decision record: `docs/adr/0024-dual-model-tutoring-routing.md`;
  operations: `docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md`.

## 1. Discovered architecture (Phase 1)

### 1.1 The one inference boundary and the one orchestration boundary

| Concern | Owner | Verified location |
|---|---|---|
| Hosted-provider egress (LiteLLM cascade: Anthropic → Gemini → OpenAI; vision chain) | `ai-svc` | `services/ai-svc/src/ai_svc/services/llm_gateway.py` (`generate_completion`, `generate_chat_completion`, `MODEL_PRIORITY`, `VISION_MODEL_PRIORITY`) |
| Self-hosted-first routing switch, rollout %, tenant cohorts, SLO halt, breaker, shadow fan-out | `ai-svc` | `services/ai-svc/src/ai_svc/services/self_hosted_route.py` — the ONLY sanctioned caller of the gateway invoke route (`scripts/check-no-hosted-sdk-imports.mjs`, `MODEL-RUNTIME-URL`) |
| The single self-hosted inference gateway (bindings, receipt gate, scorecard authority, admission bounds, kill switch, egress denylist, runtime identity guard) | `model-serving-svc` | `services/model-serving-svc/src/model_serving_svc/routes/invoke.py`, `routes/deployments.py`, `scorecard_authority.py`, `admission.py`, `egress.py`, `runtime_identity.py`, `config_validator.py` |
| Model family contract (twin literals + frozen JSON Schema + PostgreSQL CHECK) | contracts / db | `packages/aivo-intelligence-contracts/src/model-plane.ts`, `schemas/ModelDeploymentBinding.schema.json`, `schemas/golden/binding-invariants.json`, `services/model-serving-svc/src/model_serving_svc/contracts.py`, `packages/db/drizzle/0248_model_binding_invariants.sql` |
| Runtime layer (vLLM, hardened argv/env, startup gate, request adapter) | `ml/runtime` | `ml/runtime/vllm_config.py`, `ml/runtime/startup_validation.py`, `ml/runtime/adapter.py`; RunPod pod adapter `infra/runpod/serving/adapter.py` |
| Acquisition registry + approval ladder | `ml` | `ml/acquisition-candidates/*.json`, `ml/approvals/<slug>/`, `ml/src/aivo_ml/acquisition/{candidate_registry,approvals,upstream_recheck,policy,weights_validation}.py`, `ml/scripts/acquire_base_model.py` |
| Truth gate | CI | `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json` + `scripts/ci/check-model-program-truth.mjs` |

Serving platform: **vLLM only**. `sglang` appears nowhere in the repository
(case-insensitive grep over every source, manifest and doc). Every serving
artifact pins vLLM: `infra/runpod/serving/Dockerfile` (`FROM vllm/vllm-openai`),
`infra/runpod/fleet.json` (`aivo-runtime-vllm:v0.8.5-aivo.1@sha256:…`),
`docker/Dockerfile.ali-inference`, `ml/runtime/vllm_config.py` (the only
approved argv/env generator), and the manifest gate
(`MANIFEST-RUNTIME-NOT-LOOPBACK` hard-codes the vLLM posture). vLLM is therefore
the production standard for both pools.

### 1.2 Approved-model registry and governance (what exists, what is not approved)

- `APPROVED_BASE_MODELS` (`ml/src/aivo_ml/training/config.py:32`) contains exactly
  `hf:Qwen/Qwen2.5-7B-Instruct` (ADAPTATION approval, CC-29, four signed rungs).
- `ml/acquisition-candidates/` held 4 records (Qwen3.5-9B base + post-trained,
  Ministral 3 8B base + instruct). Neither `Qwen/Qwen3.5-35B-A3B` nor
  `Qwen/Qwen3.8-27B` was registered.
- `ml/approvals/` carries signed ladders for `qwen2.5-7b-instruct` (complete),
  `qwen3.5-9b-base` (security + legal), `ministral-3-8b-base-2512` (security +
  legal). **No approval exists for either dual-model candidate.** Acquisition
  code cannot advance a rung (`approvals.py`, test-pinned); this work signs
  nothing and approves nothing.
- Serving identity for open weights: the `approved_stock` binding identity kind
  (`contracts.validate_stock_acquisition`) or the `imported` receipt track
  (`ml/src/aivo_ml/import_base.py`, ADR 0023). Both climb the same
  offline → shadow → staging → canary → production ladder; traffic stages need a
  verified REAL-data scorecard and a rollback target (invariant 19, ADR 0018).
- The currently approved inference path for learners is the **hosted cascade**
  (no active traffic binding exists anywhere: `productionPromotionStatus: HOLD`,
  `activeTrafficBindings: 0`). `aivo-educore` (Qwen2.5-7B-Instruct on the
  RunPod pair) is the declared self-hosted rollback path once bound.

### 1.3 Learner-message trace (three paths, one UI)

| Step | Path A — agentic turn | Path B — legacy chat | Path C — web-embedded brain |
|---|---|---|---|
| Client | `apps/web/src/lib/api/index.ts:783 tutorTurn`, mobile reuses it via `apps/mobile/src/shared.ts` | same clients (tutor-svc `/api/tutor/session/:id/message`) | web `ChatDrawer`, mobile `LessonChat` → `POST /api/brain/:learnerId/turn` |
| Auth | web BFF session cookie / bearer → `mintServiceToken` (RS256, `aivo:identity-svc`); tutor-svc `registerAuthHook`; ai-svc `X-Internal-Auth` (`INTERNAL_AI_TOKEN`) | same | ai-svc `auth.require_internal_service` + `resolve_service_learner_scope` (learner ∈ tenant against `learners`) |
| Tenant | tutor-svc `loadAuthorizedLearner`, session row `tenant_id`; ai-svc budget attribution | same | header/body tenant consistency + authoritative lookup |
| Tutor selection | `TUTOR_CATALOG` (14 keys, `packages/billing-entitlements/src/tutors.ts`), tutor-svc registries, ai-svc `TUTOR_PERSONAS` keyed by SKU | same | `model_family` (AIVO ids only) |
| Curriculum | tutor-svc → brain-svc `/curriculum-context` → `brain_context.curriculum_focus`; `curriculum_client.py` is baseline-only | same | governed context prefix |
| Learner context | brain-svc profile → `prompt_builder.build_tutor_system_prompt` (accommodations, sensory, IEP goals, access plan, DAPE, language) | same | `governed_context` |
| Inference | `agent/loop.py` → `generate_completion(model_chain=tier_chain(...))` | `routes/generate.py tutor_chat` → `generate_chat_completion` | `routes/brain_generate.py` → `generate_completion(preferred_model=model_family)` |
| Safety | strict reply schema + `quality_gate` (safety, PII, readability, compliance) + `SessionMachine` guard | quality gate + `safe_chat_fallback` + RAI warn | web guardrails + quality gate |
| Persistence | tutor-svc `tutor_decision_traces` (`model_id`, `serving_mode`, `fallback_reason`, `deployment_id`, `artifact_digest`), `tutor_sessions`; ai-svc `ai_routing_receipts` (migration 0204) | `tutor_sessions`, audit `TUTOR_MESSAGE_SENT` | web `event_log`, brain trace |
| Analytics | Prometheus `agent_turns_total{tutor,rung,outcome}`, structured `tutor_agent.turn` trace, audit events; no tutor-turn bus event | same | `MASTERY_UPDATED` only when mastery moved |

### 1.4 Assessment, mastery, IEP, homework/OCR, FOCUS

- Assessment generation (`/generate-baseline`, `/baseline/present-item`) goes
  through `generate_completion` with `response_format=json_object`; provenance
  is stored on `baseline_generated_items` (`model`, `provider`, `promptVersion`,
  `modelPolicyVersion`, `scorecardDigest`, `scoredEligible`). Production serves
  `reviewed_bank`; LLM presentation is certification-gated
  (`baseline-item-mode.ts`).
- Mastery: **no model output writes mastery** — `mastery-svc` BKT/DKT is the
  only writer; clients submit observations (`CLIENT_MASTERY_REJECTED`). This
  routing layer preserves that: model outputs remain proposals with evidence.
- IEP: `iep_drafter.py`, `routes/iep_agent.py`; accommodations reach prompts
  through `brain_context.active_accommodations` / `access_plan`.
- Homework/OCR: `routes/homework.py` (`/ocr`, `/adapt`, `/chat`),
  `vision/ocr_processor.py` (base64 data URLs to the hosted vision chain).
  **Gap found:** `OCRRequest` had no image size cap and no MIME allowlist
  (closed in this work).
- Deterministic solvers: `math-recognizer-svc` (`verifyEquivalence`,
  `verifyWork`, typed `unsupported`), `science-solver-svc` — HTTP, no LLM.
- AIVO FOCUS: device-lock add-on with **no inference surface**
  (`packages/focus-contract`); no routing work applies to it.

### 1.5 Pre-existing gaps that this work closes on the way

1. `llm_gateway` self-hosted branch forwarded only `{"prompt": …}` (system prompt,
   schema, images and bounds never reached a self-hosted deployment — documented
   HOLD in `routes/brain_generate.py`). Closed: the plane payload now carries
   messages, bounds, schema, images and runtime options.
2. The gateway's plane result `output` (a dict with `text`/`usage`) was
   stringified into the learner reply. Closed: structured output is parsed; a
   string output stays supported.
3. `packages/db/drizzle/0248` CHECK listed 10 family ids while the contract
   already carried 12 (`aivo-math`, `aivo-code`). Closed by migration 0263.
4. `example_contract.AIVO_MODEL_FAMILY` (SFT twin) was 10 ids. Closed.
5. No `/metrics` exporter on model-serving-svc (HOLD in
   `infra/prometheus/model-plane-egress-alerts.yaml`). Closed (bounded labels).
6. `OCRRequest` image bounds (above). Closed.

## 2. Implementation map (as built)

| Phase | Deliverable | Files |
|---|---|---|
| 2 Registry | acquisition candidate records (tool-produced, pinned 40-hex revisions, LFS weight digests, bf16 + official FP8 for each model), `qwen3_5_moe` architecture allowlist, bf16/FP8 parity map, `--max-total-bytes` quota override | `ml/acquisition-candidates/qwen3.5-35b-a3b{,-fp8}.json`, `qwen3.8-27b{,-fp8}.json`; `ml/src/aivo_ml/acquisition/candidate_registry.py`; `ml/src/aivo_ml/training/qlora.py`; `ml/scripts/acquire_base_model.py`; `ml/tests/test_bakeoff_candidate_registry.py`; upstream evidence `docs/aivo-model-program/evidence/cc-38/upstream-recheck/*.recheck.json` |
| 2 Registry | governed model registry records (immutable ids, pinned digests, serving profiles, thinking modes, DERIVED readiness) + loader (`AIVO_MODEL_REGISTRY_DIR`) + gateway read model | `ml/model-registry/aivo-tutor.json`, `aivo-reasoner.json`; `ml/src/aivo_ml/model_registry.py`; `ml/tests/test_model_registry.py`; `services/model-serving-svc/src/model_serving_svc/routes/model_registry.py` (`GET /api/model-serving/model-registry`, read-scoped) |
| 2 Contracts | family ids `aivo-tutor`, `aivo-reasoner` in every twin + multimodal readiness entries | `packages/aivo-intelligence-contracts/src/model-plane.ts`, regenerated `schemas/*.schema.json`, `schemas/golden/binding-invariants.json`, `schemas/golden/aivo-tutor-training-example.cases.json`; `services/model-serving-svc/src/model_serving_svc/contracts.py`, `routes/readiness.py`, `tests/test_readiness.py`; `ml/src/aivo_ml/corpus/sft_corpus/example_contract.py` |
| 2 DB | family CHECK widened (0263), routing ledger columns with closed-key CHECKs + `ai_routing_review_queue` (0264), down migrations, journal, destructive-export manifest, shared SQL splitter | `packages/db/drizzle/0263_model_family_dual_pools.sql`, `0264_dual_model_routing_ledger.sql`, `drizzle/down/0263_model_family_dual_pools.down.sql`, `0264_dual_model_routing_ledger.down.sql`, `drizzle/meta/_journal.json`, `drizzle/down/destructive-exports.json`; `packages/db/src/sql-statements.ts`, `src/migrate-down.ts`, `src/__tests__/binding-invariants.db.test.ts` |
| 3 Serving | runtime adapter contract (messages / images / schema / thinking modes, private-reasoning stripping, env-bounded pool contract), pinned-revision vLLM argv, pool profiles derived from the registry | `ml/runtime/adapter.py`, `ml/runtime/vllm_config.py`, `ml/runtime/pool_profiles.py`; `infra/runpod/serving/adapter.py`, `infra/runpod/serving/start.sh`; `docker/Dockerfile.ali-inference` |
| 3 Serving | two independently scalable pools (k8s + RunPod), one GPU class per pool, egress allowlist | `infra/k8s/model-serving/dual-model-pools.yaml`, `infra/k8s/model-serving/kustomization.yaml`; `infra/runpod/deployments/dual-model/aivo-ali-inference-{tutor,reasoner}-{a,b}.json`, `infra/runpod/fleet.json`, `infra/runpod/balancer/k8s-dual-model.yaml`; `infra/helm/aivo-service/values-{production,staging}-model-serving-svc.yaml`; `scripts/ci/check-model-serving-manifests.mjs` |
| 3 Gateway | Prometheus `/metrics` exporter, serving-state gauges, closed label vocabulary (`pool`, `thinking_mode`, `readiness_status`) | `services/model-serving-svc/src/model_serving_svc/main.py`, `metrics.py`, `observability.py`; `tests/test_dual_model_registry_and_metrics.py` |
| 4–7 Routing | typed taxonomy + `RoutingDecision`, deterministic policy (`aivo-routing-policy/1.0.0`), flag/rollout-stage resolution, escalation/fallback orchestrator, 13 validation stages, 10 versioned prompt families, durable review queue, signal builders per call site, bounded metrics, structured errors, private-reasoning redaction | `services/ai-svc/src/ai_svc/routing/{__init__,taxonomy,flags,policy,router,metrics,errors,redaction,validation,templates,review_queue,orchestrator,signals,evaluation}.py`; `prompts/versions.py`; `services/routing_receipts.py`; `services/llm_gateway.py` (legacy path byte-identical when `routing=None`); call sites `routes/generate.py`, `routes/homework.py`, `routes/brain_generate.py`, `agent/loop.py`, `vision/ocr_processor.py`; upload validation `vision/upload_validation.py`; admin surface `routes/routing_admin.py` + `main.py` |
| 8 Governance | feature flags + configmap + env docs, log-redaction allowlist for the closed routing vocabulary | `packages/feature-flags/src/enterprise-flags.ts`, `src/__tests__/enterprise-flags.test.ts`; `infra/k8s/base/enterprise/feature-flags-configmap.yaml`; `.env.example`; `services/ai-svc/src/ai_svc/log_redaction.py` |
| 9 Observability | dashboard + alert rules (bounded-cardinality labels only) | `infra/grafana/dual-model-routing.json`, `infra/grafana/README.md`; `infra/prometheus/dual-model-routing-alerts.yaml` |
| 10 Evaluation | four-configuration routing/validation evaluation suite, labeled corpus, machine-readable report | `services/ai-svc/src/ai_svc/routing/evaluation.py`; `services/ai-svc/tests/fixtures/dual_model_eval_corpus.json`; `docs/aivo-model-program/evidence/cc-38/routing-evaluation.json` |
| 11 Tests | unit / property / contract / identity / multimodal / timeout-breaker / fallback / malformed-output / tenant-isolation / privacy / safety / assessment-protection / load-matrix / e2e suites + CI mock-inference guard | `services/ai-svc/tests/test_dual_model_{routing_policy,routing_properties,validation,orchestrator,gateway,e2e,evaluation}.py`, `tests/test_tenant_budget_call_sites.py`, `requirements-dev.txt`; `ml/tests/test_dual_model_runtime.py`, `ml/tests/test_startup_gate_deploy_wiring.py`, `ml/tests/test_bakeoff_plan.py`; `load-tests/model-serving/dual_model_matrix.py`; `scripts/ci/check-no-mock-inference.mjs`, `scripts/__tests__/check-no-mock-inference.test.mjs`, `.github/workflows/ci.yml` |
| 12 Rollout / docs | staged rollout ladder + instant rollback, ADR, runbook, program docs, truth file | `services/ai-svc/src/ai_svc/routing/flags.py`; `docs/adr/0024-dual-model-tutoring-routing.md`; `docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md`, `MODEL_FAMILY_PLAN.md`, `GAP_LEDGER.md`, `MODEL_PROGRAM_TRUTH.json`; `infra/runpod/README.md`; `docs/aivo-model-program/evidence/cc-38/verification.md` |

## 3. Remaining human-governance requirements (not performed here)

1. Sign the four ladder rungs for each candidate that will serve
   (`ml/scripts/acquire_base_model.py acquire` → `approve` × 4, four distinct
   reviewers, `AIVO_TRAINING_RECEIPT_KEY_V<N>` on the reviewer host).
2. Acquire the snapshots into the immutable mirror (`acquire` with the pinned
   revisions recorded in the candidate records; the bf16 35B snapshot is
   66.97 GiB and needs the explicit `--max-total-bytes` override, the FP8
   variants fit the default quota).
3. Build and digest-pin the inference image; run the RunPod/Kubernetes
   qualification (`model-runtime-qualification.yml`, `run_pod_qualification.sh`).
4. Register bindings up the ladder (`POST /internal/deployments`, identity kind
   `approved_stock` with the `stockAcquisition` record, or the `imported`
   receipt); earn a REAL-data scorecard before canary.
5. Flip `AIVO_FEATURE_DUAL_MODEL_ROUTING` and advance
   `AIVO_DUAL_MODEL_ROLLOUT_STAGE` per the runbook. Until then the routing
   layer is inert and every client contract is byte-identical.
