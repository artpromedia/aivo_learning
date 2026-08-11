# AIVO Model Program — Gap Ledger

- **Audited base:** `2d6779f1a07f58be52f8748c617fc2eede5392ad`
- Companion: `CURRENT_STATE_AUDIT.md` (what already exists and is NOT
  reimplemented). Status values: `open`, `closed@<work>`, `blocked-external`.
- Every row was verified against source at the audited base. Rows are
  closed only by landed, tested code — never by documentation.

| id | Verified gap | Phase | Status |
|---|---|---|---|
| MTO-1 | No trained model exists — no artifact, digest, signed receipt from a real run, scorecard, or binding anywhere; `ml/` is pipeline code only | 11 (E2E proves the pipeline; a REAL model remains an operational undertaking) | open |
| MTO-2 | No durable dataset-governance domain: nothing represents source approval, license snapshot, training-use grant, manifest version, immutable shard, dedup/contamination/quality/PII report, distribution stats, source weighting, revocation, or human approval | 2 | closed — migration 0214 (12 tables, reviewed down, up→down→up exercised on PG16) + model-serving-svc `/internal/model-program` APIs (fail-closed issue lists, two-person approvals binding the digests the approver saw, revocation → tombstone → manifest flagging; 11 DB-backed lifecycle tests) |
| MTO-3 | `TokenDataset` holds the entire token stream in memory; no content-addressed shard store; no streaming/mmap path | 2/5 | closed — `ml/corpus/shards.py`: content-addressed immutable token shards (`ShardImmutabilityError` on tamper) + `MemmapTokenDataset`, sequence-for-sequence equivalence with `TokenDataset` pinned by test; the campaign runner trains through it |
| MTO-4 | `APPROVED_BASE_MODELS` is empty with no registry, evaluation record, or approval machinery behind it (correctly empty — the gap is the missing machinery, not the emptiness) | 3 | closed (machinery) — `base_model_registry` candidate→evaluating→approved/rejected with recorded evaluation + weights digest + two-person approval; track-a campaigns refuse an unapproved base. The literal stays EMPTY until a real base passes this process |
| MTO-5 | No training-campaign domain: no state machine, no service API, no CLI, no K8s Job runner; nothing binds a run to pinned manifests/config/code | 4 | closed — closed transition map (twin TS/Python literals + pinned digest), campaign APIs with human-only edges token-separated from the runner protocol (claim/heartbeat/suspend/complete/fail, SKIP LOCKED leases, attempt caps), service-side signed-receipt verification at completion, `aivo-ml-campaign` runner CLI + `infra/k8s/training-campaign-job.yaml` |
| MTO-6 | Toolchain incomplete: no tokenizer-from-manifest provenance binding, no quantization, no SFT stage, no preference post-training (DPO), no distillation-campaign wiring, no export bundle format, no runtime packaging | 5 | open |
| MTO-7 | `evaluate_promotion` / `verify_receipt` consumed by NOTHING: `POST /internal/deployments` registers bindings without any receipt or scorecard verification (fail-open) | 7 | open |
| MTO-8 | No legacy-binding policy: rows predating the receipt gate would be indistinguishable from verified ones (none exist in any deployed DB today, which makes the explicit `unverified_legacy` ADR cheap NOW) | 7 | open |
| MTO-9 | No versioned education eval suites (curriculum grounding, factual correctness, grade appropriateness, readability, misconception avoidance, IEP/504 safety, prompt injection, PII leakage, memorization, membership inference, model inversion, poisoning, hallucinated standards codes, latency/throughput/cost) and no scorecard schema binding artifact+receipt+suite+code+runtime | 6 | open |
| MTO-10 | `model_deployment_bindings.scorecard` is schemaless jsonb with no digest binding | 6/7 | open |
| MTO-11 | No routing controls in ai-svc/model-serving-svc: no rollout %, tenant eligibility, canary cohorts, fallback-rate telemetry, SLO-based automatic canary halt, or rollback automation | 8 | open |
| MTO-12 | No ranker trainer over `adaptive_policy_outcomes`: shadow ranker is a hand-weighted heuristic; no temporal splits, calibration, OPE, artifact versioning, or kill switch | 9 | open |
| MTO-13 | Per-student LoRA adapter path sits at Tier 1 of the web app's canonical generation routing (`brain/llm.ts`), with trainer/serving scaffold (`infra/lora/`) and lifecycle (`personalization.ts`) — conflicts with the governed-learner-state constraint; needs controlled migration + privacy impact doc, not silent deletion | 10 | open |
| MTO-14 | No blocking CI lane for the model program; no reproducible E2E (approved manifest → tokenizer → bounded training → signed receipt → scorecard → registration → shadow → invoke → ai-svc routing → version-attributed response) | 11 | open |
| MTO-15 | Synthetic-data provenance (generating model, prompt version, source curriculum version, reviewer state, license basis, safety verdict) has no schema anywhere | 2 | closed — item-level fields validated fail-closed at build (`ml/corpus/provenance.py`, all six fields mandatory, `require_reviewed` bar for approved manifests) + batch-level `synthetic_generation_runs` table (0214) |
| MTO-16 | No source of training-eligible curriculum: every sync source ships `modelTrainingUseAllowed=false` / `rights-not-established` | — | blocked-external (a negotiated training-use agreement with an authority; the Phase 2 machinery must be ready for the day one exists) |
| MTO-17 | `model-serving-svc` invoke path has no real runtime behind it in any environment (`AIVO_MODEL_RUNTIME_<ID>_URL` points at nothing) | 5/11 | open |
| MTO-18 | GPU training infrastructure (cluster, queue capacity, artifact store buckets) is not provisioned in this repository's IaC | — | blocked-external (ops provisioning; the K8s Job template + docs land in Phase 4) |

## Already-true constraints to protect (regression tripwires, not gaps)

| Constraint | Where it holds | CI protection |
|---|---|---|
| AIVO ids never reach the hosted SDK | `llm_gateway.py` both paths | existing tests; Phase 11 adds an explicit tripwire test |
| Stage ladder enforced | `contracts.required_predecessor_stage` | existing model-serving tests |
| Receipt signing fails closed | `receipts.sign_receipt` | existing `test_receipts.py` |
| Training-license allowlist fails closed | `corpus/manifest.py` | existing `test_corpus.py` |
| Sync never feeds training | `trainingUseBlockers` consumed by no sync code | existing contract tests |
| Planner remains deterministic decision-maker | `shadow-ranker.ts` logs only | Phase 9 keeps it; tests assert shadow-only |
