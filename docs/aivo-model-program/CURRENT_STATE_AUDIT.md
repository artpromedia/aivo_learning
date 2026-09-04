# AIVO Model Program — Current State Audit

> **STALE SNAPSHOT — pinned at an old base.** This document was verified
> against `2d6779f` and is retained as a dated snapshot. Several statements
> below are now false at `main` HEAD: the receipt gate IS wired
> (`packages/db/drizzle/0215_binding_receipt_gate.sql`,
> `routes/deployments.py`), and a TOY CPU artifact now exists
> (`ml/artifacts/aivo-educore-v0.1.0/`). For the current, machine-checked
> state see
> [`MODEL_PROGRAM_TRUTH.json`](./MODEL_PROGRAM_TRUTH.json) and
> [`REDTEAM_READINESS_AUDIT.md`](./REDTEAM_READINESS_AUDIT.md).

- **Audited base:** `2d6779f1a07f58be52f8748c617fc2eede5392ad`
  (head of `claude/global-curriculum-authority-sync-fs5s27`, CI-green).
- **Dependency note (flagged, not hidden):** the program brief says to begin
  only after the Global Curriculum Authority Synchronization work is merged
  into `main`. At the time of this audit `main` is at `39a0a5b` and the sync
  work is NOT merged. This program branches from the sync branch head instead,
  because the training-data rights model depends on the sync contract's
  `modelTrainingUseAllowed` / `trainingUseBlockers` semantics. If the sync
  branch changes materially before merge, this branch must rebase.

Every statement below was verified against source at the audited base. This
document records what EXISTS; `GAP_LEDGER.md` records what does not.

## 1. What exists and is real

### 1.1 `ml/` — the `aivo-ml` Python package (pipeline code, NOT a model)

Thirteen modules, five test files (119 collected tests / 110 test functions).
**No model has ever been trained with it. No artifact, no signed receipt from a
real run, no scorecard exists anywhere.** The package README says this in its
own status table and it is true.

| Area | Module | Verified capability |
|---|---|---|
| Corpus manifest | `corpus/manifest.py` | `CorpusManifest`/`CorpusSource`/`CorpusShard`; `TRAINING_LICENSE_ALLOWLIST` (CC0, CC-BY-4.0, CC-BY-SA-4.0, Apache-2.0, MIT, BSD-3-Clause, public-domain, commercial-grant); `data_origin()` (`real`/`synthetic`/`mixed`), `production_blockers()`, content `digest()`, shard hash `verify_shards()` |
| Dedup | `corpus/dedup.py` | exact + near-dup (shingle/minhash-style) document dedup with reports |
| Contamination | `corpus/contamination.py` | eval-set n-gram overlap scanning with reports |
| Tokenizer | `tokenizer/bpe.py` | byte-level BPE train/encode/decode, serialized vocab |
| Model | `training/model.py` | decoder-only transformer (from-scratch, torch) |
| Pretrain | `training/pretrain.py` | DDP-capable loop, checkpointing; **`TokenDataset` holds the whole token stream in memory** (documented limitation) |
| Distillation | `training/distill.py` | teacher-logit distillation loop |
| Config | `training/config.py` | `ModelConfig`/`OptimizerConfig`/`TrainingConfig`; `track` = `track-a` (from approved base) iff `base_model` set, else `track-b` (from scratch); **`APPROVED_BASE_MODELS: dict[str, str] = {}` — intentionally empty; nothing is approved** |
| Receipts | `receipts.py` | `TrainingReceipt` (inputs digests, run stats, code SHA), HMAC-SHA256 `sign_receipt` over env keyring `AIVO_TRAINING_RECEIPT_KEY_V<N>` (fails closed on missing key; refuses non-`completed` runs), `verify_receipt` (issue list), **`evaluate_promotion(receipt, stage, keyring)`** — staging+ requires `data_origin == "real"`, traffic stages require a contamination scan |

### 1.2 `services/model-serving-svc` — FastAPI gateway (registry + invoke)

- `contracts.py`: `AIVO_MODEL_FAMILY` = 10 ids (`aivo-educore`, `aivo-embed`,
  `aivo-rerank`, `aivo-safety`, `aivo-kt`, `aivo-policy`, `aivo-formative`,
  `aivo-vision`, `aivo-asr`, `aivo-tts`); `DEPLOYMENT_STAGES` ladder
  `offline → shadow → staging → canary → production`;
  `TRAFFIC_STAGES = (canary, production)`; `validate_binding` issue-list
  validator; `required_predecessor_stage` (ladder is enforced).
- `routes/deployments.py`: `POST /internal/deployments` — validates the
  binding, enforces the stage ladder, persists to
  `model_deployment_bindings`. **It never looks at a training receipt.**
  `evaluate_promotion` is exported by `aivo-ml` and consumed by NOTHING.
  This is the central integrity gap (MTO-7).
- `routes/invoke.py`: `POST /v1/{model_id}/invoke` serves only the active
  canary/production binding; `shadow-invoke` mirrors to a shadow binding;
  kill switch `AIVO_MODEL_KILL_SWITCH`; runtime resolution via
  `AIVO_MODEL_RUNTIME_<ID>_URL`; egress checked against `egress.py` denylist.
- Twin-literal parity test (`test_contract_parity.py`) keeps the Python
  contract aligned with the TS side.

### 1.3 Database (main DB, drizzle)

- `0201_model_deployment_bindings.sql`: `model_deployment_bindings`
  (deployment_id PK, model_id, model_version, artifact_digest, stage,
  scorecard jsonb, gateway_route, activated_at, rollback_deployment_id,
  active). **Scorecard is a free jsonb blob — no schema, no receipt digest,
  no dataset-manifest binding.**
- `adaptive.ts` schema: `adaptive_next_action_decisions` (candidates jsonb,
  selection reason codes, planner version) and `adaptive_policy_outcomes`
  (decision id, reward signals, outcome kind, policy version) — the
  designated, already-populated training source for the `aivo-policy` ranker.
- Latest migration is `0213`; this program's schema work starts at `0214`.

### 1.4 `services/ai-svc` — routing (the constraint that already holds)

- `self_hosted_route.py`: self-hosted-first (`AIVO_SELF_HOSTED_FIRST`,
  `AIVO_SELF_HOSTED_MODELS`, `AIVO_MODEL_GATEWAY_URL`), per-model circuit
  breaker (`AIVO_SELF_HOSTED_RETRY_SECONDS`), counters.
- `llm_gateway.py` (both completion paths): after a self-hosted fallback, an
  `is_aivo_model` id is **skipped, never handed to the hosted LiteLLM SDK**;
  with self-hosted routing unconfigured, AIVO ids are skipped with
  `skipped_self_hosted_unconfigured`. The brief's "never send an AIVO-family
  id to a hosted provider SDK" constraint is ALREADY enforced and tested —
  the program must not regress it.
- Hosted fallback is live and remains the production path (nothing servable
  exists self-hosted).

### 1.5 Adaptive planner + shadow ranker (Phase 9 substrate)

- `services/learning-svc/src/services/shadow-ranker.ts`:
  `RANKER_VERSION = "shadow-ranker-heuristic/1.0.0"` — a hand-weighted
  heuristic prior (`WEIGHTS`), shadow-only, logged alongside the
  deterministic planner's decision. It is NOT trained and does not gate
  anything. The deterministic planner remains the only decision-maker.

### 1.6 Per-student LoRA surfaces (Phase 10 subject)

All opt-in and env-gated today, but present in the canonical web app path:

- `infra/lora/` — trainer (FastAPI + PEFT SFT) and serving (LoRAX/vLLM)
  scaffold, per-student adapter ids (`lora-<tenant>-<learner>`), shared
  adapters volume. Isolated deps; runs on operator GPU hosts.
- `apps/web/src/server/brain/llm.ts` — **Tier 1 of generation routing is the
  per-student adapter** (when a `ready` adapter exists and
  `LORA_SERVING_URL` is set), falling back to Claude then deterministic.
- `apps/web/src/server/services/brain/personalization.ts` — `loraReadiness`
  (default 200-sample threshold), `exportLoraDataset` (SFT JSONL from
  `learner_interactions`), `triggerLoraTraining` (POST to
  `LORA_TRAINER_URL`), `adapterIdFor`, `learner_adapters` table upserts.
- `apps/web` migration `0040_lora_eval_before_serve.sql` + tests
  (`lora-lifecycle.test.ts`, `personalization.test.ts`, `llm-trace.test.ts`).

The brief's constraint — learner personalization via governed learner state
and minimized runtime context, **not per-student weights**, and no
per-student LoRA in the canonical self-hosted gateway — conflicts with the
Tier-1 position of this path. `model-serving-svc` itself has no LoRA
support (true today); the web app's brain path is the surface to migrate.

### 1.7 Curriculum sync (the rights boundary this program builds on)

`@aivo/curriculum-source-contract` carries `modelTrainingUseAllowed` and
`trainingUseBlockers(license, now)` — **consumed by nothing in the sync
pipeline, by design**. Every launch source ships
`modelTrainingUseAllowed=false`. Synchronized curriculum is never training
data automatically; the separate training-use question is asked (and today
always answered "no") by gates this program will consume.

## 2. What does NOT exist (verified absences)

1. **No trained model** — no artifact, digest, receipt from a real run,
   scorecard, or deployment binding anywhere (grep-verified; `ml/README.md`
   agrees).
2. No durable dataset-governance domain (no tables for source approvals,
   license snapshots, training-use grants, manifests/versions, shards,
   reports, revocations, approvals).
3. No base-model evaluation/approval registry beyond the empty dict.
4. No training-campaign domain (no state machine, no CLI, no service API, no
   K8s Job runner). Nothing prevents ad-hoc training except the absence of
   any caller.
5. No streaming/mmap dataset; no tokenizer-from-manifest provenance binding;
   no quantization; no SFT stage; no preference post-training; no export
   bundle format; no runtime packaging.
6. No education evaluation suites, no versioned suite registry, no scorecard
   schema binding model/dataset/receipt/eval-suite/code-SHA/runtime-digest.
7. Registration does not consult `evaluate_promotion` (fail-open on
   receipts); no legacy-binding migration policy exists.
8. No routing controls: no rollout percentage, tenant eligibility, canary
   cohorts, fallback-rate telemetry, SLO-based canary halt, or rollback
   automation in `ai-svc`/`model-serving-svc`.
9. No ranker trainer over `adaptive_policy_outcomes` (temporal splits,
   calibration, OPE) — only the heuristic shadow ranker.
10. No CI lane for the model program beyond the existing `ml/` unit tests;
    no reproducible E2E from approved manifest to version-attributed
    response.

## 3. Constraint compliance snapshot

| Brief constraint | Status at base |
|---|---|
| Curriculum retrieval and training remain separate | ✅ holds (sync consumes no training right) |
| Synchronized curriculum ≠ training data | ✅ holds (nothing feeds it anywhere) |
| Training eligibility requires grant + verification + license + agreement + human approval | ❌ no machinery exists to represent any of it |
| Personalization not via per-student weights | ⚠️ violated in spirit: web brain Tier-1 is a per-student adapter (env-gated) |
| No per-student LoRA in canonical self-hosted gateway | ✅ model-serving-svc has none; ⚠️ web path must be migrated, not grandfathered |
| Production promotion fails closed | ❌ registration ignores receipts entirely |
| Hosted fallback remains until gates pass | ✅ hosted is the only working path today |
| No training inside API request processes | ✅ nothing trains at all; must stay true as APIs are added |
| No AIVO id to hosted SDK | ✅ enforced in `llm_gateway.py` both paths |
| Planner not replaced alongside trainer | ✅ planner untouched; ranker is shadow-only |
| Never claim a model is trained without artifact+digest+receipt+scorecard+binding | ✅ this audit claims none |
