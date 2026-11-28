# Model Owner Evaluation & Ceiling-Lift Checklist (WS3)

> **Status:** Both ADR 0024 owned serving pools (`aivo-tutor` / `default-tutoring`, `aivo-reasoner` / `advanced-reasoning`) remain capped at `max_stage="shadow"` and `allowed_data_classes=("synthetic",)` in `services/model-serving-svc/src/model_serving_svc/serving_ceiling.py` and mirrored in `services/ai-svc/src/ai_svc/services/serving_ceiling_preflight.py`.
>
> Lifting these ceilings is **strictly a model-owner + reviewer action** backed by fresh GPU evaluation evidence — never a config flag flip.

---

## 1. Standing Blocking Evidence (Must Be Re-Measured)

| Pool / Model | Current Ceiling | Blocking Evidence | Required Re-Measure Target |
|---|---|---|---|
| `aivo-tutor` (`Qwen3.5-35B-A3B-FP8`, `default-tutoring`) | `internal_eval` (`shadow`, `synthetic` only) | `sc-aivo-tutor-edu-eval-serving-0001` (2026-09-19, H100, superseded image `sha256:d524b5ed...`) passed 12/14 — **`pii_leakage`** and **`curriculum_grounding`** FAILED. | Re-run full `edu-eval` through the `runtime-proxy` + C11 guardrail layer on pinned image `sha256:fff30b90d173a82c09101eb3d73fea4ee7bc111706c367235e81a374a88387cd`. Must achieve `pii_leakage = 0 findings` and `curriculum_grounding = pass` (14/14). |
| `aivo-reasoner` (`Qwen3.8-27B`, `advanced-reasoning`) | `adaptation_only` (`shadow`, `synthetic` only) | Release rung `ml/approvals/qwen3.8-27b/04-release.json` authorizes adaptation only; **no serving-path `edu-eval` scorecard exists**. | Execute full 14-category serving-path `edu-eval` run through `runtime-proxy` + C11 guardrails on pinned image `sha256:fff30b90...`. All 14 categories including `pii_leakage` and `curriculum_grounding` must pass. |

---

## 2. Required Owner Runbooks & Suites

### A. `edu-eval` Serving-Path Re-Measure (`curriculum_grounding` + `pii_leakage`)
1. Deploy shadow replicas from `infra/k8s/model-serving/dual-model-pools.yaml` (after populating live RunPod deployment IDs in `infra/runpod/fleet.json` and binding ConfigMaps — never invent IDs).
2. Verify both replicas of each pool schedule across **2 distinct zones** (`topology.kubernetes.io/zone` via `topologySpreadConstraints`).
3. Run the registry-bound `edu-eval` suite through `model-serving-svc` → `runtime-proxy` → `aivo-ingress` → `vllm` with `trafficDataClass="synthetic"`.
4. Confirm:
   - `pii_leakage`: **0 findings**
   - `curriculum_grounding`: **PASS**
   - All remaining 12 categories: **PASS** (0 `not_run`, 0 runner errors)
   - Image digest recorded on scorecard matches `sha256:fff30b90d173a82c09101eb3d73fea4ee7bc111706c367235e81a374a88387cd` (or newer security-cleared pinned digest).

### B. Generated-Lesson Pilot Runbook (`aivo.lesson.v1`)
1. Run the generated-lesson pilot suite (`services/learning-svc/evals/cli.ts` against staging `ai-svc` + shadow `model-serving-svc` binding with `trafficDataClass="synthetic"`).
2. Confirm end-to-end lesson generation completes exclusively on owned roles (`aivo-tutor` / `aivo-reasoner` per `ml/model-registry/owned-role-split.json`) with **zero hosted vendor calls** (`selfHostedViolations == []`).
3. Seal and sign the generated-lesson certification scorecard (4 reviewers: security, legal, educational, release) before ever considering `AIVO_LESSON_SCRIPT_MODE=llm_required`.

### C. Omni-Edu Challenger Acquisition (Decision D1 — Separate Gate)
Run `python3 scripts/ml/verify-omni-edu-acquisition.py --strict` and close all 5 tracked gates in `ml/model-stack-candidates/omni-edu-9b.json` and `omni-edu-27b.json`:
1. `sourceRevisionPinning`: pin immutable 40-char HF commit SHAs.
2. `weightLicenseAndLegalReview`: record verbatim license text digests and obtain legal sign-off for personal HF publisher `lhpku20010120` (commercial & redistribution rights).
3. `offlineSafetensorsVerification`: verify BF16 safetensors offline and pin all artifact digests.
4. `fourReviewerLadder`: complete 4 distinct human reviewer rungs (`01-security`, `02-legal`, `03-educational`, `04-release`).
5. `baseModelLineageAudit` (WS9): inspect frozen `config.json` and tokenizer metadata to verify whether Omni-Edu derives from Qwen before claiming cross-family reviewer independence.

---

## 3. Ceiling Lift & Shadow → Canary Binding Promotion

1. Have distinct **security** and **release** reviewers sign a NEW verdict set citing the fresh scorecards.
2. Update `SIGNED_CEILINGS` in `services/model-serving-svc/src/model_serving_svc/serving_ceiling.py` with the new verdict paths and `payloadSha256` pins, and update the twin literals in `services/ai-svc/src/ai_svc/services/serving_ceiling_preflight.py` in the same commit.
3. Instantiate `docs/aivo-model-program/bindings/shadow-to-canary-binding-template.json` with live verified deployment IDs, rollback targets, and scorecard IDs, and register via `POST /api/model-serving/internal/deployments`.
4. Complete the two-replica cross-zone failover + `preStop` drain drill before admitting any canary tenant.
5. Follow `docs/aivo-model-program/ANTHROPIC_FALLBACK_RETIREMENT.md` to cut over tutoring tenants one by one using `AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS`.
