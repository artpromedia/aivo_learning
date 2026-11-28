---
status: current
owner: model-program
last_verified: 2026-11-27
---

# ADR 0024 — Dual-model tutoring inference: a default pool and an advanced pool with deterministic routing

- **Status:** accepted — `AIVO_FEATURE_DUAL_MODEL_ROUTING: "true"` is configured at `stage: "internal_eval"`, `percent: "0"` with zero live learner traffic (`activeTrafficBindings: 0` in `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`); three base models (`hf:Qwen/Qwen2.5-7B-Instruct`, `hf:Qwen/Qwen3.8-27B`, `hf:Qwen/Qwen3.5-35B-A3B-FP8`) are listed in `APPROVED_BASE_MODELS`, `infra/runpod/fleet.json` has been retired in favor of `infra/runpod/deployments/dual-model/*.json`, and serving promotion remains `BLOCKED_REAL_ENV`
- **Date:** 2026-09-08
- **Owners:** model program / ai-svc platform / platform infrastructure

## Context

AIVO serves 14 tutors across web, iOS, Android and AIVO OS for school, homeschool,
parent-led and enterprise journeys. Until now every learner request that the
self-hosted plane could not answer went to the hosted cascade in `ai-svc`
(`llm_gateway.py`), and the self-hosted plane (`model-serving-svc` → vLLM) was
sized around a single 7B-class family member (`aivo-educore`, ADR 0023).

Two things that a single model cannot do well at once now matter:

* **throughput and latency** for everyday tutoring turns (conversation, hints,
  encouragement, lesson delivery) across thousands of concurrent classroom
  sessions;
* **reasoning, multimodal understanding and verification** for the tasks where a
  wrong answer has consequences: visual homework and documents, complex STEM,
  formal assessments, item generation and review, mastery / learning-path
  changes, unresolved curriculum conflicts and high-impact IEP decisions.

The charter constraints stay in force: no external proprietary model in the
production path, tenant isolation and RBAC preserved, a model never writes
mastery, private reasoning never reaches a learner, log or metric, and NO base
model enters serving without the signed human acquisition ladder
(`ml/approvals`, ADR 0018 / 0023).

## Decision

1. **Two independently scalable vLLM pools, one gateway, one routing authority.**
   * `default-tutoring` → family id **`aivo-tutor`**, upstream
     `Qwen/Qwen3.5-35B-A3B` served from the official FP8 checkpoint
     (`Qwen/Qwen3.5-35B-A3B-FP8`, revision pinned in
     `ml/acquisition-candidates/qwen3.5-35b-a3b-fp8.json`), 32K serving context,
     32 sequences per replica, non-thinking by default.
   * `advanced-reasoning` → family id **`aivo-reasoner`**, upstream
     `Qwen/Qwen3.8-27B` in bf16 (revision pinned in
     `ml/acquisition-candidates/qwen3.8-27b.json`; the official FP8 checkpoint is
     registered as the parity reference), 64K serving context, 16 sequences per
     replica, thinking mode for reasoning tasks.
   * Both pools run on the 80 GB A100 class, two replicas each on distinct
     hosts, and are **never co-located on one accelerator**
     (`infra/k8s/model-serving/dual-model-pools.yaml`: required pod
     anti-affinity on `aivo.dev/pool`; RunPod: one card per Pod,
     `infra/runpod/deployments/dual-model/`, `infra/runpod/fleet.json`).
   * The existing gateway (`model-serving-svc`, `POST /v1/{model_id}/invoke`)
     is the only path to either pool; `ai-svc` reaches it only through the
     existing `self_hosted_route.try_self_hosted` seam. No second inference
     system was built.
2. **A governed model registry** (`ml/model-registry/<model>.json`, validated by
   `aivo_ml.model_registry`): immutable ids, pinned 40-hex revisions equal to the
   acquisition records, LFS-pinned weight digests, architecture and parameter
   facts read from upstream metadata, modalities, context limits,
   quantization, tokenizer/processor, license provenance, capabilities,
   evaluation suite versions, rollback model (`aivo-educore`), activation /
   deprecation state and a serving profile. **Readiness is derived** from the
   acquisition registry and the signed ladder — a record cannot assert it —
   and health is never written to a file. The family contract twins
   (`model-plane.ts`, `contracts.py`, the SFT twin, the JSON schemas, the golden
   corpus and migration 0263) all carry the two new ids; the runtime startup
   gate refuses a replica whose snapshot digest, manifest digest or approval
   state do not match.
3. **Deterministic, policy-versioned routing in ai-svc**
   (`ai_svc/routing`): typed `RoutingSignals` → `RoutingDecision`
   (`aivo-routing-policy/1.0.0`). The default pool is the default. The advanced
   pool is selected only by a named rule: mandatory task types (visual homework,
   document understanding, complex STEM, assessment generation / review,
   learning-path decisions, IEP adaptation, verification), images or documents
   present, a formal assessment, repeated failure (configurable threshold),
   a prior low-confidence validated response, an unresolved curriculum conflict,
   a high-impact IEP decision, an explicit thinking request, or an explainable
   complexity score over a configurable threshold. The decision carries reason
   codes, the complexity features, validation requirements, fallback and
   escalation eligibility, latency and token budgets, the experiment id and the
   configured 70–85 % default-share operational target. Learner clients never
   see pools, models, scores or reason codes (`assert_client_safe`).
4. **Educational validation and bounded escalation** (`routing/validation.py`,
   `routing/orchestrator.py`): every served output passes the 13-stage pipeline
   its decision requires (schema contract, curriculum grounding, deterministic
   arithmetic, citations, reading level, age appropriateness, policy,
   unsupported claims, hallucination indicators, answer leakage, accessibility,
   safety escalation, PII). A malformed contract gets ONE retry with feedback; any
   other failure or an unavailable pool escalates ONCE from the default pool to
   the advanced pool under one deadline (at most four model calls per request,
   no re-entry). A **high-impact task the advanced pool cannot serve is never
   downgraded**: it is queued for a human (`ai_routing_review_queue`, migration
   0264) and the caller receives a non-retryable `review-queued` envelope.
   Ordinary tasks fall back to the pre-existing configured chain, with the
   attempts recorded in the receipt.
5. **Prompt families as versioned contracts** (`routing/templates.py`): ten
   families, each a pydantic response model that is both the runtime's
   structured-output schema and the schema validation stage. No family asks
   for a confidence score, a mastery value or a learner identity; the
   learning-path family is a proposal that always requires human review.
6. **Private reasoning is dropped at three layers**: the vLLM reasoning parser
   separates it, the runtime adapters (`ml/runtime/adapter.py`,
   `infra/runpod/serving/adapter.py`) discard it and refuse to emit `<think>`
   content, and ai-svc re-applies the same rules. Only a token count survives.
7. **Attribution and observability**: every served answer carries an immutable
   model attribution (family id, binding version, artifact digest, deployment
   id, prompt family and version, thinking mode, pool) on the routing receipt
   (`ai_routing_receipts`, closed-key jsonb columns enforced by CHECKs);
   metrics use closed label vocabularies only (never tenant, learner, session
   or revision); the gateway exports `/metrics` with the registry's derived
   readiness; dashboards and alerts live in `infra/grafana/dual-model-routing.json`
   and `infra/prometheus/dual-model-routing-alerts.yaml`.
8. **Staged rollout behind a disabled flag**: `AIVO_FEATURE_DUAL_MODEL_ROUTING`
   (default false) with the ladder `disabled → internal_eval → shadow →
   staff_synthetic → pilot_tenants → percentage → ga` and the instant kill
   switch `AIVO_KILL_DUAL_MODEL_ROUTING`.

## Human governance still required

Nothing in this ADR approves a base model. Both `Qwen/Qwen3.5-35B-A3B` and
`Qwen/Qwen3.8-27B` (and their FP8 variants) are registered at
`metadata_unverified`; their acquisition ladders (security → license →
benchmark → approved_for_adaptation, four distinct human reviewers) are unsigned,
no snapshot has been acquired, and the serving manifests carry the all-zero
unresolved digests that the startup gate refuses. The registry, pools, routing
and validation are therefore live-tested against stubs only; the offline
routing evaluation (`docs/aivo-model-program/evidence/cc-38/routing-evaluation.json`)
measures routing and validation behaviour on a labeled corpus and reports live
pool quality as `BLOCKED_REAL_ENV`. FP8 is the preferred serving precision for
the default pool because the official FP8 checkpoint exists and the quota
forbids the bf16 listing by default; **parity with bf16 must be demonstrated on
the curriculum evaluation suite before an FP8 binding reaches a traffic stage.**

## Consequences

* One more governed family pair in every contract twin, one migration pair
  (0263 family ids, 0264 routing ledger + review queue), one new ai-svc package
  and one optional keyword argument on the two gateway functions; with the flag
  off every route behaves byte-for-byte as before (pinned by tests).
* Operators gain a reviewable, deterministic answer to "why did this model
  answer" for every request, and a human queue for the cases where the platform
  refused to guess.
* The default-share band is monitored and alerted, never enforced by
  downgrading; capacity planning therefore follows the traffic mix, not the
  other way round.
* Two GPU pools cost more than one; the offline suite's cost proxy shows the
  dual configuration at a fraction of "everything on the advanced pool"
  while keeping mandatory-advanced coverage at 100 %.
* Runbook: `docs/aivo-model-program/DUAL_MODEL_ROUTING_RUNBOOK.md`.
