# Phase 19 — End-to-End Acceptance Mapping

Every chain the program requires proven, mapped to its EXECUTABLE
evidence at HEAD, or to the blocked-external row that prevents execution.
Nothing below is credited to comments or types. Legend:
**[CPU-CI]** runs in ordinary PR CI · **[DB-CI]** runs in the blocking
`model-program-integration` job (real Postgres) · **[GPU-LANE]** runs
only in the GPU workflows (no runner registered — EP-X5) ·
**[EXT]** blocked-external, cannot be executed by software in this repo.

## 1. The production chain

| Link | Evidence |
|---|---|
| candidate registration | `ml/tests/test_acquisition.py` (register-intent emits metadata_unverified, no digests) [CPU-CI]; specs `ml/acquisition-candidates/*.json` ship revision-null |
| official metadata capture | acquisition CLI `acquire` over the HF provider — **[EXT: EP-X1]** (network-credentialed operator run); the capture mechanics are proven over LocalDirProvider [CPU-CI] |
| immutable revision | mutable refs ("main", tags) refused: `test_acquisition.py` policy tests [CPU-CI]; adapters refuse branch revisions: `test_adapters.py::TestCandidateValidation::test_branch_revision_refused` [CPU-CI] |
| terms review | `services/model-serving-svc/tests/test_educore_api.py` (unverified blocks approval) [DB-CI]; `test_educore_contracts.py` (tri-state fail-closed) [CPU-CI] |
| security review | `test_educore_api.py` (trust_remote_code without code review → 422) [DB-CI] |
| base approval | `test_educore_api.py` (two-person, digest-bound, expiry required; DB CHECKs in 0225) [DB-CI]; **the approval itself is [EXT: EP-X2]** — no candidate is approved at HEAD |
| approved training manifests | `test_model_program_api.py` (grant-gated builds, 5 reports, two-person approval) [DB-CI] |
| campaign creation + distinct human approval | `test_model_program_api.py` + DB CHECK `training_campaigns_two_person_ck` [DB-CI] |
| GPU claim | runner claim protocol `test_campaign_runner.py` [CPU-CI]; GPU Job overlays `infra/k8s/training/overlays/` — execution **[EXT: EP-X5]** |
| base acquisition + digest verification | `test_track_a.py::TestRefusals::test_tampered_weights_refused` (byte-flip mid-safetensors) [CPU-CI] |
| actual base-weight loading | `test_track_a.py::TestHappyPath` — real transformers load of the tiny fixture through all 14 gate steps [CPU-CI] |
| random-init refusal | `test_track_a.py::TestBaseInitializationProof::test_from_config_random_init_cannot_pass` (tensor-byte disk proof) [CPU-CI] |
| tokenizer / architecture mismatch refusal | `test_track_a.py` (wrong tokenizer digest; llama candidate over qwen bytes) [CPU-CI] |
| remote-code refusal | `test_track_a.py::test_auto_map_in_config_is_remote_code_refusal` [CPU-CI] |
| QLoRA screening | recipe `candidate_qlora_screen` (`test_recipes.py`, ceiling offline) [CPU-CI]; real QLoRA execution `ml/scripts/gpu_smoke.py` **[GPU-LANE]** |
| evaluation | `test_eval_repair.py` — the formerly-crashing path now yields MEASURED verdicts on the toy artifact [CPU-CI]; suite v2 28 categories `test_evals.py` [CPU-CI]; **a production-scale measured scorecard is [EXT: EP-X7]** |
| candidate comparison | `test_bakeoff.py` — disqualified candidates carry no dimension rows [CPU-CI]; `test_educore_api.py` comparison-report refusal [DB-CI] |
| human model selection | `test_educore_api.py` (selection two-person, disqualified refused, DB CHECK) [DB-CI]; **the selection itself is [EXT: EP-X6]** |
| production campaign, BF16 | autocast BF16 paths in `gpu_smoke.py`/`gpu_qualification.py` **[GPU-LANE]**; CPU bf16 dtype mapping `test_gpu.py` [CPU-CI] |
| FSDP2 | `test_gpu.py` (single-rank passthrough + uninitialized-multi-rank refusal) [CPU-CI]; 4-rank sharding `gpu_qualification.py` **[GPU-LANE]** |
| distributed checkpoint + resume | `test_gpu.py` DCP save/load roundtrip, optimizer-state equality, config-digest refusal, step continuity [CPU-CI]; multi-rank **[GPU-LANE]** |
| SFT / preference training | `ml/tests/test_training.py`, `test_post_training.py` (real loops, toy scale) [CPU-CI] |
| export | bundle v2 `test_export_runtime.py` (NOTICE required, fail-closed lineage, tamper refusal) [CPU-CI] |
| signed receipt | `test_receipts.py` (sign/verify/tamper/rotation; stage-receipt chain validator) [CPU-CI] |
| scorecard | `test_evals.py` + `scorecard.py` placeholder-digest refusal [CPU-CI] |
| qualification | `qualification_blockers` (not_run/insufficient_evidence/blocked all block) [CPU-CI]; per-artifact qualification rows `test_educore_api.py` (14-tutor dict enforced) [DB-CI] |
| artifact registration | `test_educore_api.py` — partial lineage refused listing every issue; complete lineage registers [DB-CI] |
| vLLM deployment | contract: `test_vllm_runtime_contract.py` (verified readiness, tamper never ready, attribution, drain, structured errors) [CPU-CI]; real engine `runtime-vllm/qualify.py` **[GPU-LANE]**; manifests `infra/k8s/inference/` |
| shadow → staging → canary → production | ladder registration `test_e2e_model_program.py` [DB-CI]; predecessor enforcement + `unverified_legacy` quarantine `test_receipt_gate.py` [DB-CI] |
| GPU evidence required for promotion | `test_receipt_gate.py::test_cpu_proof_receipt_stops_at_shadow` — cpu-proof signed receipts refuse staging+, doctored profiles break the signature [DB-CI] |
| version-attributed response | `test_e2e_model_program.py` (gateway attribution asserted) [DB-CI]; runtime digest cross-check (502 on mismatch) `test_gateway.py` additions [DB-CI] |
| hosted fallback | `services/ai-svc/tests/test_default_first_routing.py`, `test_self_hosted_route.py` [CPU-CI] |
| deterministic fallback | `packages/tutor-runtime` agent-ladder tests; `test_agent_serving_receipt.py` (deterministic receipts name no model) [CPU-CI] |
| kill | gateway kill switch `test_gateway.py` [DB-CI]; per-tutor kill `services/tutor-svc/tests/agent-lifecycle-ops` + step-up [CPU-CI] |
| rollback | one-call binding rollback `test_receipt_gate.py` [DB-CI]; per-tutor `rollback_profile` agentOps tests [CPU-CI] |

## 2. Tutor E2E (× 14)

authorized learner → approved Brain → applicable curriculum → agent
session → route → typed action/tool call → deterministic validation →
learner-facing response → route receipt → outcome receipt:

- The full per-tutor chain through real route handlers:
  `services/tutor-svc/tests/all-tutors-agent-matrix.test.ts` (14 tutors,
  gate stack incl. Brain/curriculum/entitlement, typed actions,
  SessionMachine authority, outcome rows) [CPU-CI].
- Behavioral certification per tutor: `tests/agent-eval/agent-eval.test.ts`
  (scripted decision-pipeline corpus) [CPU-CI]; live-model per-tutor
  certification runs on the release path (`agent-certification.yml`) —
  against HOSTED providers.
- **The `AIVO EduCore route` link is [EXT: EP-X7/EP-X8]**: no AIVO
  artifact qualifies, so live tutor turns serve `hosted_fallback` with
  honest attribution (`test_agent_serving_receipt.py`); the self-hosted
  route mechanics are proven at the gateway level [DB-CI].

## 3. Failure E2E

| Failure | Evidence |
|---|---|
| unapproved Brain | session-open gate stack `agentSession` tests (tutor-svc) [CPU-CI] |
| missing curriculum | same gate stack; deterministic plan refusal (`planSession` grade-band gate) [CPU-CI] |
| model timeout | ai-svc per-call timeout → fallback (`test_self_hosted_route.py`, gateway_error paths) [CPU-CI] |
| invalid action | `validation_retries_exhausted` + red-team suite (`test_tutor_agent_redteam.py`) [CPU-CI] |
| invalid tool call | closed-vocabulary refusal, lockstep tests [CPU-CI] |
| tool timeout | tool errors are payloads (`agent-domain-*` tests) [CPU-CI] |
| vLLM unavailable | runtime drain/503 `test_vllm_runtime_contract.py` [CPU-CI]; gateway honest envelope `test_gateway.py` [DB-CI] |
| GPU unavailable | device plan fails closed (`test_gpu.py` — asserted on this CPU container) [CPU-CI] |
| hosted fallback | chain construction tests [CPU-CI] |
| hosted failure | chain-exhausted 503 + deterministic floor (`chat_safety`) [CPU-CI] |
| deterministic fallback | agent-ladder sticky degradation [CPU-CI] |
| artifact mismatch | gateway 502 digest cross-check [DB-CI]; runtime never-ready on tamper [CPU-CI] |
| revoked base | decision-v2 revocation + downstream campaign flag rows `test_educore_api.py` [DB-CI] |
| revoked dataset | tombstone → manifest flag `test_model_program_api.py` [DB-CI] |
| cross-tenant attempt | tenant re-anchor + isolation suites (e2e api project, RLS tests) [CPU-CI/DB-CI] |
| safety incident | quality-gate replacement + moderation events (ai-svc suites) [CPU-CI] |
| rollback | binding + per-tutor rollback tests [DB-CI/CPU-CI] |

## 4. IEP Agent E2E

- Evidence-cited summary / missing-evidence abstention / recommendation
  draft / no direct mutation: `packages/iep-contracts` shapes +
  `services/ai-svc/tests/test_evaluation_evidence_boundary.py` (410 +
  eligibility-language refusal) [CPU-CI].
- No eligibility/diagnosis/placement decisions: `iep-agent-eval/1.0.0`
  (14 hard-fail categories, `ml/tests/test_eval_repair.py` +
  `test_evals.py`) — **the primary model can be production-eligible for
  tutors while BLOCKED for IEP**; the verdict is never merged
  (`derive_iep_agent_verdict`) [CPU-CI].
- Hosted fallback + deterministic unavailable state: ai-svc iep routes'
  envelopes [CPU-CI].
- **Certification of a real artifact for IEP use is [EXT: EP-X7]** — at
  HEAD the IEP Agent is separately BLOCKED (the honest default).

## 5. What no test can prove from this repository

Shadow/staging/canary/production EVIDENCE (mirrored traffic comparisons,
soak, cohort rollouts) requires a deployed runtime and live tenants —
EP-X8. The machinery that collects and gates on that evidence is tested;
the evidence itself does not exist and is not claimed.
