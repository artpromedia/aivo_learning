# Architecture Ownership Map — Model & Adaptive-Intelligence Plane

- **Starting commit:** `22a45266b1bfbb93537ec2dbd99dae5425be44bf` (branched from
  `origin/main`).
- **Purpose:** the authoritative map of which service owns which authority in
  the model / adaptive-intelligence plane, and where each ownership boundary is
  actually enforced in code. Every row was verified against source at the
  starting commit. "Enforced" means a code path refuses the violation;
  "convention" means only documentation or review protects it.

## 1. Ownership boundaries (no duplicate authority)

| Authority | Owner | Enforcement (verified) |
|---|---|---|
| Assessment evidence + assessment-derived profile | `assessment-svc` | Sole writer of assessment evidence/score; model-serving-svc carries no assessment write client (`test_redteam_contracts.py::test_model_serving_has_no_mastery_or_assessment_write_client`). |
| Mastery state + progression | `mastery-svc` | Local BKT/DKT writer; model output has no path to a mastery write route (same contract test). |
| Governed Brain representation + adaptive learner context | `brain-svc` | Owns the governed Brain; not a second learner-state DB or mastery writer. |
| Safe candidate learning activities | `learning-svc` | Proposes candidates; deterministic planner remains the decision-maker (shadow ranker is shadow-only). |
| Prompt orchestration + response-quality workflows | `ai-svc` | Orchestrates; does **not** select external providers independently — routes self-hosted-first to the gateway, hosted cascade only as a logged fallback (`self_hosted_route.py`). |
| **The only** model-inference boundary | `model-serving-svc` | `POST /api/model-serving/v1/{model_id}/invoke` is the single gateway; no other service defines a model `/invoke` route (`test_no_other_service_defines_a_model_invoke_gateway`). |
| Approved curriculum content | curriculum / content services | Curriculum sync ships `modelTrainingUseAllowed=false`; retrieval ≠ training data. |
| Safety / policy authority | safety / policy services | Authoritative; unchanged by the model plane. |
| Tenant identity | existing tenant identity system | No second tenant identity system is introduced. |

## 2. Model output is a proposal, never a writer

Model outputs may **propose** explanations, hints, examples, activities, and
structured candidates. They may **not** directly write official mastery,
assessment, diagnosis, IEP, authorization, entitlement, or billing state.

- The invoke gateway returns a **receipted proposal**: `{modelId, deploymentId,
  modelVersion, artifactDigest, stage, output}` — the model output plus its
  version attribution. It performs no write of learner state
  (`invoke.py`; `test_invoke_response_is_a_receipted_proposal_not_a_write`).
- The write authorities (mastery, assessment, IEP, entitlement, billing) live
  behind their owning services' own authorization; the gateway holds no client
  to any of them.

## 3. Single shared portfolio + one control plane (no proliferation)

The charter prohibits: a second model gateway; another learner-state DB;
another mastery writer; another curriculum API; another safety service; another
tenant identity system; one model per tutor; one adapter per learner / family /
school / district / tenant.

Verified holds:

- **One gateway.** `model-serving-svc` is the only inference boundary
  (§1, contract tests).
- **Family-level artifacts only.** The deployment binding contract
  (`model-plane.ts`, `.strict()` Zod schema; Python twin `contracts.py`) has
  **no** learner / tenant / adapter dimension; `modelId` is constrained to the
  10-member `AIVO_MODEL_FAMILY` enum. A binding carrying `learnerId`/`tenantId`/
  `adapterId` is rejected (`redteam-foundation.test.ts`).
- **No per-learner weights on the canonical path.** The web brain's per-student
  LoRA is retired to a logged `legacy-opt-in` and returns null by default
  (`PER_STUDENT_LORA_MIGRATION.md`). The production config validator refuses any
  per-learner/per-tenant adapter registration
  (`config_validator.py` → `PER-LEARNER-ADAPTER`).
- **14 tutor experiences are configurations, not models.** Tutors are
  capability-pack configurations over the shared governed portfolio and the one
  adaptive control plane; there is no per-tutor model.

## 4. The model-inference call graph

```
learner request
   → ai-svc (prompt orchestration, response quality)
        → self_hosted_route: should_try_self_hosted(model, tenant)?
             yes → model-serving-svc  POST /v1/{model_id}/invoke   [the ONE boundary]
                        → internal-token auth (P0: migrating to workload identity)
                        → model-family membership + kill-switch
                        → active canary/production binding (real scorecard + rollback + verified receipt)
                        → egress check (denylist always wins; default-deny allowlist)
                        → runtime (vLLM/ONNX) via AIVO_MODEL_RUNTIME_<M>_URL
                        ← receipted proposal {output, deploymentId, artifactDigest, stage}
             no / unavailable / halted → hosted cascade (LiteLLM), AIVO-family ids never sent to a vendor SDK
   → proposal is adjudicated by the governed services; model never writes official state
```

## 5. Enforcement surfaces (where the boundaries live in code)

| Boundary | File |
|---|---|
| Single inference gateway + receipted proposal | `services/model-serving-svc/src/model_serving_svc/routes/invoke.py` |
| Deployment registration: receipt gate + stage ladder + real+rollback | `services/model-serving-svc/src/model_serving_svc/routes/deployments.py`, `contracts.py` |
| No hosted egress on the self-hosted plane | `services/model-serving-svc/src/model_serving_svc/egress.py` |
| Fail-closed production config (hosted endpoint, unpinned rev, remote code, dynamic LoRA, per-learner adapter, rollback, synthetic) | `services/model-serving-svc/src/model_serving_svc/config_validator.py` |
| Self-hosted-first routing, no independent provider selection | `services/ai-svc/src/ai_svc/services/self_hosted_route.py` |
| Family-level binding contract (no learner/tenant dimension) | `packages/aivo-intelligence-contracts/src/model-plane.ts`, `schema.ts` |
| Per-student weights retired from the canonical path | `docs/aivo-model-program/PER_STUDENT_LORA_MIGRATION.md`, `apps/web/src/server/services/brain/personalization.ts` |
| Machine-readable truth + CI contradiction gate | `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`, `scripts/ci/check-model-program-truth.mjs` |
