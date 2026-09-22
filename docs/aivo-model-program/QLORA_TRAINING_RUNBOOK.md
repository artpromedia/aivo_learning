# QLoRA Training Runbook — Governed Adaptation (SFT) + DPO Readiness

- **Starting commit (Prompt 02 branch base):** `344982ecf089735ac07a3485b12c46a147fbeb77`
- **Code:** `ml/src/aivo_ml/training/qlora.py` · CLI `ml/scripts/train_qlora.py` ·
  configs `ml/configs/sft/`, `ml/configs/dpo/` · pinned deps
  `ml/requirements-adaptation.txt`
- **Status:** governance implemented and proven (dry-run, refusal and
  blocked paths test-pinned). No real adapter has been trained —
  training requires an `approved_for_adaptation` snapshot (none exists;
  the registry is empty), a released dataset (none exists) and a real GPU
  (`BLOCKED_REAL_ENV` here).

## 1. What may be trained

SHARED task/domain adapters ONLY: `aivo-ali-<task>-v<semver>` with the task
in {pedagogy, ela, stem, parent-educator, safety}. Names carrying a
learner/student/tenant/family/school/district dimension are REFUSED by
`validate_adapter_name` — per-entity weights are prohibited platform-wide
(reinforcing the production config validator and the binding contract from
Prompt 01). The first release is ONE shared pedagogy adapter
(`aivo-ali-pedagogy-v0.1`); ela/stem/parent-educator remain PLANNED unless
baseline evidence proves domain separation is necessary
(`ml/configs/sft/README.md`, `MODEL_LINEAGE.md`).

### 1a. Multimodal candidates — the vision tower is FROZEN by default

Every candidate in the portfolio is a vision-language model
(`Qwen3_5ForConditionalGeneration`, `Mistral3ForConditionalGeneration`). Both
towers use the same projection names — `q_proj`, `k_proj`, `v_proj`, `o_proj`,
`gate_proj`, `up_proj`, `down_proj` — so a bare leaf-name target list matches
by suffix and attaches LoRA to the vision encoder as well as the language
model.

Two rules follow, both enforced in code rather than stated:

* `verify_target_modules()` returns **fully-qualified module paths**, never
  bare leaf names, and skips anything under a vision subtree
  (`VISION_SUBTREE_MARKERS`: `visual`, `vision_tower`, `vision_model`,
  `vision_encoder`, `image_encoder`, `multi_modal_projector`, `mm_projector`,
  `image_newline`).
* `QLoRAConfig.adapt_vision_tower` defaults to **False**. Adaptation teaches
  tutoring behaviour; it is not meant to re-train image understanding, which
  costs more and risks degrading a capability the checkpoint already ships.
  Opting in is explicit and lands in the run receipt as `visionTowerAdapted`
  alongside `visionModulesExcluded`, so the choice is auditable after the fact.

`architectureFamily` on a candidate record MUST equal the `model_type` the
checkpoint's own `config.json` declares — that string is the key this map is
looked up by. The records once carried an invented `ministral_3` that no
checkpoint declares; because the target-module map carried the same invented
name, the two agreed with each other and disagreed with reality, and a QLoRA
run against either Ministral candidate would have been refused as an unknown
architecture on the training host, after paying to move the weights there. Both
are now `mistral3`, each with `architectureFamilyProvenance` recording the
config the value was read from, and the test asserts the family is backed by a
`declaredModelType` rather than merely present in the map.

## 2. Dry run is the default

```bash
python3 ml/scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-v0.1.json \
  --snapshot <approved-snapshot-dir> --snapshot-doc snapshot.json \
  --dataset-receipt dataset-receipt.json
```

plans + validates + emits a SIGNED `dry_run` receipt. Nothing touches a GPU.

A REAL run requires ALL of:

1. `--execute --release-authority` (the explicit release-authority flag);
2. a dataset receipt that is SIGNED and `released` (the full WS2 gate bundle),
   digest-matching the config;
3. a base snapshot at `approved_for_adaptation` (the signed 4-rung ladder);
4. torch + peft + transformers + a CUDA device — absent any, the receipt says
   `blocked_real_env`, never a silent skip.

## 3. Run guarantees (receipted on every exit)

Deterministic seed · dataset digest · configuration digest · base snapshot
digest · adapter digest · code commit · container digest · environment + GPU
record · training/validation metrics · checkpoint recovery + cancellation
handling (`cancelled` receipts) · failure receipts · safetensors-only inputs
and outputs · **no automatic merge into base weights** — the adapter is stored
separately, and the receipt carries the merge policy line.

Target modules are VERIFIED against the loaded model's `named_modules()`
(`verify_target_modules`); a config-only candidate list is labeled unverified
and a real run refuses it. Nothing assumes a module list.

## 4. DPO (readiness only — nothing in the repo runs DPO)

`ml/configs/dpo/aivo-ali-pedagogy-dpo-v0.1.json` + `evaluate_dpo_readiness`.
A DPO run may start only when ALL six preconditions are evidenced:

1. SFT passed its complete evaluation gate;
2. preference data educator-reviewed;
3. preferred/rejected responses linked to task and rubric;
4. the preference dataset passed the SAME rights + privacy gates;
5. release-authority approval;
6. hardware probe confirmed capacity (`VERIFIED_FIT`).

DPO produces a SEPARATE receipt and a SEPARATE candidate artifact.

## 5. Promotion (existing ladder only)

`ml/src/aivo_ml/promotion.py` builds registrations for the EXISTING
model-serving registry: `offline` only — or `shadow` once every offline gate
row is `PASS`. Canary/production are structurally absent from this pipeline
(`REGISTRABLE_STAGES` is a closed 2-tuple; test-pinned). The registry's own
contract validation, ADR-0018 receipt gate, stage ladder and rollback rules
apply unchanged on top.

## 6. CC-30 — the first shared adapter run (`aivo-ali-pedagogy-v0.1`)

**Status after CC-30 (2026-09-02): BLOCKED_REAL_ENV.** The instrumented
run machinery is implemented and proven on CPU fixtures; NO adapter has
been trained. Every real-environment prerequisite is absent here (no GPU,
no RunPod Pod or credential, no object-store credential, no pinned training
image, no approved base model, no released SFT dataset, no signing key, no
human release authority). A CPU fixture run is never PASS for the GPU gate.

### 6.1 What was added (code, all fail-closed and test-pinned)

| piece | where | behaviour |
|---|---|---|
| Pinned experiment config | `ml/configs/adapter-runs/aivo-ali-pedagogy-v0.1.run.json` | every reproducibility pin PRESENT; a null `value` carries `status` HOLD (a process/human resolves it) or BLOCKED_REAL_ENV (read from the qualified Pod / pinned image) and `resolvedBy`; bounded experiment first, then the hyperparameter matrix |
| Preflight | `ml/src/aivo_ml/training/preflight.py` (`run_preflight`) | thirteen checks, each PASS / FAIL / HOLD / BLOCKED_REAL_ENV with a precise reason; `mayExecute` only when ALL pass: (C05/C06) `materialized-inputs` — the sealed materialization descriptor names the pinned release and dataset manifest and the receipt's manifest digest; `recipe` — a closed recipe for this architecture whose every option the config agrees with and whose compatibility is VERIFIED by a signed probe receipt for these exact weights on this hardware profile; the `hyperparameters` check also refuses `campaign-request-drift:<field>` (steps, caps, stage, campaign, optimizer, recipe, inputs) and `release-authority` refuses an authority not bound to this campaign request digest; plus adapter policy (no per-entity dimension anywhere in the config), pins present and well-formed, CC-02/03 Pod qualification bundle signed PASS on `hostRole == pod`, CC-04 eval suite pin resolves + generation adapter self-test, CC-28 signed `released` receipt of the `aivo_educore_sft` family bound to its manifest and to the signed dataset receipt, CC-29 `training_admission` (full four-reviewer ladder, registry record not rejected) + weights/tokenizer digests pinned + `APPROVED_BASE_MODELS`, code SHA and container digest equal to the host's, torch/CUDA/dependency pins equal to the installed stack AND to `ml/requirements-adaptation.txt`, hyperparameters digest + seed + prompt/schema versions, a signed `adapter-release-authority/1` document bound to THIS config digest by a human principal, a CUDA device |
| Governed entry | `ml/src/aivo_ml/training/qlora.py` (`GovernedRunInputs`, `run_qlora(run_inputs=…)`) | a dry run embeds the preflight report and its failing checks as issues; a real run is refused while any check is not PASS; on a GPU host a real run without run inputs is refused; the real path runs the instrumented loop inside the existing envelope and receipts the run digest; EVERY envelope exit — dry_run, refused (preflight, drift, target modules, logits probe, separation), blocked_real_env (missing dependency, no CUDA), failed, cancelled, completed — carries the run-input fields (plan digest, preflight, pins, held-out groups) |
| Headed base model + logits probe | `qlora.load_headed_base_model` (`HEADED_MODEL_LOADERS`), `qlora.probe_model_logits` | the base is loaded through the HEADED auto-classes — `AutoModelForImageTextToText` for the `*ForConditionalGeneration` candidates, `AutoModelForCausalLM` for a text-only family (the receipt records `modelLoader`); `AutoModel` is never used because it returns the headless base (`last_hidden_state`, no `lm_head`) from which the loop can compute no loss. Before PEFT attachment and before the loop, one single-token forward (EOS, `no_grad`) goes through the SAME `logits_from_forward` path the loss uses: a model emitting no rank-3 logits is refused (`model-emits-no-logits:<error>`), a logits dimension smaller than the tokenizer's id range is refused (`model-vocab-smaller-than-tokenizer:<logits><<tokenizer>`); a LARGER dimension (padded output embeddings, normal for the Qwen family) is recorded (`logitsVocab`, `tokenizerVocab`), not refused |
| Instrumented loop | `ml/src/aivo_ml/training/adapter_run.py` (`train_adapter`) | trains ONLY parameters that `requires_grad` (base + vision + projector frozen; frozen-weights digest before/after on the receipt — raw storage bytes of every frozen tensor, any dtype (bf16 / fp16 / int8 / bitsandbytes uint8), hashed in bounded 64 MiB host chunks, no numpy dtype round-trip); batches are moved to the device the trainable parameters live on (CUDA on the Pod, CPU on the toy) and the loss is computed in fp32 from whatever dtype the model emits; `gradientAccumulation` is a pinned plan field — the optimizer steps once per `gradientAccumulation` micro-batches (micro-batch order is a pure function of seed, step and micro index), every telemetry record is one optimizer step, and a plan key the loop does not implement is refused (`unknown-plan-key:<k>`), never dropped; source/template/skill-separated validation enforced (`validation_separation_issues`); train/val loss, per-slice held-out loss before/after with deltas, token and example distribution by source/template/skill/tutor/slice, gradient norm, LR, host RSS / GPU memory, throughput, wall time, cost estimate, checkpoints; `TrainingSignals` (SIGINT/SIGTERM → `cancelled` receipt with a checkpoint); `resume_from` a digest-verified checkpoint of the SAME plan; every exit writes a signed `adapter-run-receipt/1` (completed / failed / cancelled / stopped / refused) with exact inputs and GPU evidence fields (null + BLOCKED_REAL_ENV without a GPU — never invented). The pre-loop held-out pass is inside the receipted path too: an exception there ends in `failed` (`pre-loop-validation-failed:<error>`), an OOM in `stopped` (classified, step 0), an interrupt in `cancelled` — never a bare traceback |
| Held-out "before" baseline on resume | `write_run_checkpoint(slice_validation_before=…)`, `load_run_checkpoint`, receipt `metrics.sliceValidation.{beforeBasis,preAdaptationBaseline}` | every checkpoint carries the held-out per-slice losses measured BEFORE step 0 of the original run; a resumed run restores that baseline (`beforeBasis: restored-from-checkpoint-step-N`, `preAdaptationBaseline: true`) instead of re-measuring against the step-N adapter, so its `deltas` equal the uninterrupted run's. A checkpoint without a stored baseline forces a measurement at the resume step, which the receipt labels `measured-at-resume-step-N` with `preAdaptationBaseline: false` — such a receipt supports NO "held-out slice improved" claim |
| Local run-directory immutability | `train_adapter` (`_existing_receipt_status`, `_supersede_receipt`) | a run directory that already holds `receipt.json` is never overwritten: the same run id again without `--resume-from` is refused (`run-dir-already-receipted:<runId>` — the one loop exit that writes no receipt into the directory, because writing it would be the overwrite; the envelope receipts the refusal); a resume into a directory holding a `completed` receipt is refused (`run-dir-already-completed:<runId>` — its adapter is final); a resume into a directory holding a `failed` / `cancelled` / `stopped` receipt moves that receipt aside as `receipt.prior-N.json` (recorded in `metrics.supersededReceipts` with its digest) before the new receipt is written. Immutability of the object store is separate (`upload_run_artifacts`, write-once) |
| Plan ↔ config agreement | `preflight.plan_config_drift_issues` (in the `hyperparameters` check) and `qlora._plan_config_drift` (at the envelope, on every receipt) | the plan the loop runs and the `QLoRAConfig` the receipt, the `hyperparametersDigest` pin and the release authority are bound to must agree on `gradientAccumulation`, `batchSize`, `sequenceLength`, `loraR`, `loraAlpha`, `loraDropout`, `seed` and `learningRate` (`plan-config-drift:<field>:<plan>!=<config>` → FAIL / refused). Consequence for the matrix: a grid point with another learning rate or rank needs its OWN resolved config and its own signed release authority — the pinned schedule on a receipt is always the schedule that ran |
| Config digest is path-free | `QLoRAConfig.pinned_dict()` / `digest()` | `outputDir` is a HOST LOCATION, not a training dimension: it is excluded from the config digest (so the hyperparameters pin and the release authority do not depend on the Pod's filesystem layout) and from the per-entity policy scan (a `/home/user/...` path does not refuse a run); adapter name, run/campaign ids, artifact keys and every other config field remain scanned |
| Stop / rollback | `ml/src/aivo_ml/training/stop_conditions.py` | divergence, NaN/Inf, OOM, quality collapse, contamination discovery, rights revocation, spend ceiling, wall-time ceiling, checkpoint corruption — each with a prescribed action (rollback to the last VERIFIED checkpoint / stop and checkpoint / stop and QUARANTINE); a quarantined run writes `QUARANTINE`, exports no adapter and uploads nothing |
| Checkpoints | `ml/src/aivo_ml/checkpoints.py` (the ONE loader; gap NEW-TORCH-LOAD-PICKLE) | atomic save + `.sha256` sidecar; load = digest verified BEFORE deserialization, `weights_only=True` always; a planted `__reduce__` payload is refused even with a matching digest; write-back verification after every checkpoint; every `torch.load` site in `runtime.py`, `training/{dpo,pretrain,quantize,sft}.py` and `run_tutor_engine_campaign.py` now goes through it |
| Output | `save_adapter_safetensors` | trainable state ONLY as `adapter_model.safetensors` + `adapter_config.json` (`mergedIntoBase: false`); on the Pod a PEFT-format copy is saved next to it with `safe_serialization=True`; nothing ever merges into base weights |
| Full automated suite | `evaluate_candidate` → CC-04 `run_suite` | runs after every candidate, bound to the run receipt digest and the adapter digest, signed; `qualification` is `HOLD` by construction — the registry's real-data scorecard gate decides |
| Immutable storage | `upload_run_artifacts` over `infra/runpod/aivo_runpod/storage.py` (`S3ArtifactStore`, principal `aivo-model-training-rw`) | content-addressed keys `adapters/{name}/{sha256}/…`, `checkpoints/{campaign}/{run}/step-{n}/{sha256}/…`, `receipts/adapter-run/{sha256}.json`; write-once; no credential → BLOCKED_REAL_ENV in the record |
| Matrix | `build_hyperparameter_matrix`, `matrix_admission_issues` | the controlled matrix may start only after the bounded run's signed `completed` receipt; every matrix plan pins its own digest |
| Promotion | unchanged (`ml/src/aivo_ml/promotion.py`) | `offline` only; shadow needs PASS offline gates; canary/production structurally absent |

### 6.2 Dry run / preflight here (what an operator sees on a non-Pod host)

```bash
cd ml && python3 scripts/train_qlora.py \
  --config configs/sft/aivo-ali-pedagogy-v0.1.json \
  --run-config configs/adapter-runs/aivo-ali-pedagogy-v0.1.run.json \
  --pod-qualification ../docs/aivo-model-program/evidence/cc-02/qualification-summary.json \
  --preflight-out ../docs/aivo-model-program/evidence/cc-30/preflight-dry-run.json --allow-unsigned
```

emits a `dry_run` receipt whose issues carry every failing preflight check
(`preflight:gpu:no-cuda-device`, `preflight:pod-qualification:…`, …) and
exit 1. Adding `--execute --release-authority` yields `refused` and writes
nothing. Without `AIVO_TRAINING_RECEIPT_KEY_V<N>` the receipt is UNSIGNED
and is not evidence.

The CPU toy evidence (`docs/aivo-model-program/evidence/cc-30/toy-cpu-run-proof.json`)
is regenerated by a committed script, with a synthetic signing key generated
in-process (any real key in the environment is ignored):

```bash
cd ml && python3 scripts/cc30_toy_run_proof.py --out ../docs/aivo-model-program/evidence/cc-30/toy-cpu-run-proof.json
```

Its status is `BLOCKED_REAL_ENV` by construction — a CPU fixture is never
PASS for the GPU gate.

### 6.3 Operator procedure on the qualified Pod (every step BLOCKED_REAL_ENV here)

1. Prerequisites (each is a separate mission's deliverable; preflight reads them):
   CC-02/03 `qualification-summary.json` with `decision: PASS`, `hostRole: pod`,
   signed; CC-28 `release-receipt.json` + `release-manifest.json` of the
   `aivo_educore_sft` family plus the signed `datasetReceipt.json`; CC-29
   `ml/approvals/<slug>/00-snapshot.json` at `approved_for_adaptation` (four
   distinct signed rungs) and the registry record; the winning `modelRef` in
   `APPROVED_BASE_MODELS` (same commit as `04-release.json`); the pinned training
   image digest (`infra/k8s/model-serving/supply-chain-record.json` trainingImage).
2. Resolve the pins in `ml/configs/adapter-runs/aivo-ali-pedagogy-v0.1.run.json`
   from those artifacts (never by hand-typing a digest that was not read from the
   artifact); `codeSha` = `git rev-parse HEAD` on the Pod; `torchVersion` /
   `cudaVersion` = what the pinned image reports.
3. A human release authority signs
   `{"kind":"adapter-release-authority/1","adapterName":…,"configDigest":<QLoRAConfig.digest()>,"approver":<human>,"decidedAt":…}`
   with `AIVO_TRAINING_RECEIPT_KEY_V<N>` (never a tool identity).
4. On the Pod, with the training principal's secrets from RunPod (never on a
   command line, never in Git; `unset HISTFILE; set +o history; umask 077`):
   ```bash
   cd /workspace/repo/ml && python3 scripts/train_qlora.py \
     --config configs/sft/aivo-ali-pedagogy-tutor-v0.1.json \
     --run-config configs/adapter-runs/aivo-ali-pedagogy-tutor-v0.1.run.json \
     --snapshot /models/current --snapshot-doc <00-snapshot.json> --registry-record <record.json> \
     --dataset-receipt <datasetReceipt.json> --release-receipt <release-receipt.json> --release-manifest <release-manifest.json> \
     --release-id aivo_educore_sft/aivo-educore-sft-distill/0.2.2 \
     --release-dir distill/releases/aivo-educore-sft-distill-0.2.2 \
     --release-source artifact-store --release-store-bucket <bucket> --release-store-endpoint <s3api-url> \
     --materialize-dir /workspace/materialized/0.2.2 --materialization-out <evidence>/materialization.json \
     --pod-qualification <qualification-summary.json> --pod-profile <environment-probe.redacted.json> \
     --release-authority-doc <authority.json> --campaign-request-out <evidence>/campaign-request.json \
     --output-dir /workspace/adapters --preflight-out <evidence>/preflight.json \
     --execute --release-authority --run-id bounded-01
   ```
   There is NO free JSONL input (C05): the training and validation examples
   are MATERIALIZED from the signed release — the declared shards fetched by
   their exact storage keys with the training principal, hashed before
   parsing, checked row by row against the split report and record index,
   screened for private-origin classes, converted through
   `sft-record-to-adapter-example/1` and SEALED under `--materialize-dir`
   (`materialization-descriptor.json`, `aivo.materialized-inputs/1`); the
   held-out groups are DERIVED from the release's split (never a file). The
   descriptor's digest is on every receipt (`materializedInputsDigest`) and
   the seal is re-hashed before any weight is opened and again before
   dataset construction. `--fixture-examples-jsonl` exists for a DRY RUN
   only and is refused with `--execute`. See §6.5 for the full sequence.
5. Cancel/resume drill (CC-02 §7 smoke): send SIGTERM after the first
   checkpoint → `cancelled` receipt + checkpoint; restart the Pod; re-run the
   same command with `--resume-from /workspace/adapters/aivo-ali-pedagogy-v0.1/bounded-01/checkpoints/step-<n>.pt`
   (the resume writes into the SAME run directory — the plan digest binds the
   run id — and moves the `cancelled` receipt aside as `receipt.prior-1.json`;
   the resumed receipt's `sliceValidation.before` is the original pre-step-0
   baseline restored from the checkpoint, `preAdaptationBaseline: true`);
   then `python3 -c 'from aivo_ml.training.adapter_run import verify_run_artifacts; print(verify_run_artifacts("<run dir>", None))'`
   with the key in the environment must print `[]`. Reproducibility: run
   `bounded-01` under a SECOND run id (`--run-id bounded-01-repro`) with the
   same seed and `compare_runs(receipt_a, receipt_b)` must be empty within
   `reproducibilityTolerance` — re-using `bounded-01` without `--resume-from`
   is refused (`run-dir-already-receipted`) and touches nothing.
6. After each candidate: the full automated suite (`evaluate_candidate` with
   the CC-04 assets), then `upload_run_artifacts(S3ArtifactStore("aivo-model-artifacts"), …)`.
   Training completion is not qualification; the result stays HOLD until the
   registry's real-data scorecard gate and human release authority decide.
7. Only after `bounded-01` has a signed `completed` receipt: the matrix
   (`--stage matrix --run-id bounded-01-mNN`), each run pinned and receipted.
   Each grid point that changes a bound hyperparameter (learning rate, rank,
   …) is run with its OWN resolved `QLoRAConfig` (a copy of
   `configs/sft/aivo-ali-pedagogy-v0.1.json` with that value) and its own
   signed release authority for that config digest — preflight and the
   envelope refuse a plan that drifts from the config it is receipted under.

### 6.4 Known limitations (honest)

- The loop's CPU-fixture adapter (`attach_low_rank_adapters`) is not PEFT;
  on the Pod the model handed to the loop is the PEFT model built in
  `qlora._execute_real_run`. That envelope's branches behind the CUDA gate
  (failed / cancelled / completed / drift-refused / headless-refused /
  target-module-refused receipts, the text-only loader fallback, the
  relative run dir, the PEFT-format safetensors copy, the run-directory
  refusal) are exercised here only with a TEST DOUBLE of the `peft` /
  `transformers` import surface handing the loop a bf16 toy
  (`ml/tests/test_adapter_training_envelope.py`). The double exposes the
  HEADED auto-classes only and no `AutoModel`, so a regression to the
  headless loader fails the tests rather than being masked; PEFT,
  bitsandbytes, CUDA and the real `transformers` auto-class dispatch have
  never executed here and remain BLOCKED_REAL_ENV. The logits probe is the
  Pod-side guard for exactly that: a model that does not emit logits is
  refused before anything is attached or written.
- On the Pod the frozen-weights digest copies the frozen base to the host
  once before and once after the run (chunked, bounded memory; a few
  seconds over PCIe for a 4-bit 9B base) — a deliberate cost for the
  "frozen weights unchanged" proof on the receipt.
- GPU memory/utilization fields are measured only on a CUDA device
  (utilization via `pynvml` when present); here they are null with status
  BLOCKED_REAL_ENV.
- The cost figure on the receipt is elapsed × the template hourly rate — an
  estimate; the RunPod billing export is the measurement (CC-02 §10).
- The checkpoint digest sidecar is an integrity check, not authentication;
  authentication is the signed receipt/manifest carrying the same digest.

### 6.5 C05/C06 — verified inputs, closed recipe, signed campaign scope (bounded real-GPU sequence)

**Status (2026-09-22): implemented and test-pinned on synthetic artifacts; NOTHING below has been
executed on a GPU.** Every measurement named here (peak VRAM, forward/backward, checkpoint/resume,
PEFT reload, frozen-base digest) is recorded ONLY when the command actually runs on the qualified
Pod; nothing is filled in beforehand. No adapter has been trained.

What changed (root causes from the C05/C06 review):

| gap | fix | where |
|---|---|---|
| the CLI verified release/snapshot metadata and then read arbitrary local JSONL + a held-out file | `--train-examples/--validation-examples/--heldout` are gone; a real run trains only on a sealed materialization of the signed release (`materialize.py`); `run_qlora` refuses `inputs-not-materialized`, `examples-not-from-materialization`, `materialized-input-modified:<file>` | `ml/src/aivo_ml/training/materialize.py`, `qlora._scope_issues` |
| the HF loader opened whatever `--snapshot` named | `snapshot_binding.verify_snapshot_binding` runs BEFORE any `from_pretrained`: every manifest file by exact sha256/size, no extra (executable) files, no traversal / symlink escapes, tokenizer/config files individually, `config.json.model_type` = admitted family, weights + signed ladder through the CC-10 validator | `ml/src/aivo_ml/training/snapshot_binding.py` |
| `gradientCheckpointing` in the SFT config was dropped by the dataclass wiring; NF4/bf16 was hard-coded; FP8→NF4 adaptation never measured | a CLOSED, versioned `TrainingRecipe` per family/precision/hardware (`ml/configs/recipes/`), applied and READ BACK (`apply_recipe`); an SFT option nothing implements is `config-option-ignored:<key>`; the FP8 recipe is `compatibility.status: unverified` and refuses a real run until a signed probe receipt exists | `ml/src/aivo_ml/training/recipe.py`, `ml/scripts/probe_adaptation_compatibility.py`, `ml/approvals/adaptation-compatibility/` |
| plan/config binding omitted steps, stage, campaign, spend/wall caps (a probe changed `maxSteps` 1,000→10,000,000 with no drift issue); the matrix helper was never called by the CLI | `ImmutableCampaignRequest` (`aivo.campaign-request/1`) digests the FULL scope (`sourceSha` recorded beside the digest, never inside it — no circular pin); the release authority carries `campaignRequestDigest` beside `configDigest`; preflight `hyperparameters` fails on `campaign-request-drift:<field>`, `release-authority` on a digest mismatch; `--stage matrix` and a direct `run_qlora(stage="matrix")` require the bounded run's signed completed receipt of the SAME lineage on the SAME hardware with only grid-authorized changes | `ml/src/aivo_ml/training/campaign_request.py`, `preflight._campaign_request_reasons`, `adapter_run.matrix_lineage_issues` |

Exact sequence on the qualified A100-80GB Pod (secrets from RunPod secrets, never on a command
line; `unset HISTFILE; set +o history; umask 077`). `<evidence>` is the private evidence directory
outside Git.

1. **Materialize the released inputs** (idempotent; a sealed directory of the same release is
   reused, anything else refused, never overwritten). The store transport is
   `aivo_runpod.storage.S3ArtifactStore` under `aivo-model-training-rw`; an unreachable store is
   `blocked_real_env`, a missing or mismatching object `failed` with `missingObjects` — never
   partial:
   ```bash
   cd /workspace/repo/ml && python3 scripts/train_qlora.py \
     --config configs/sft/aivo-ali-pedagogy-tutor-v0.1.json \
     --run-config configs/adapter-runs/aivo-ali-pedagogy-tutor-v0.1.run.json \
     --snapshot-doc approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json \
     --registry-record acquisition-candidates/qwen3.5-35b-a3b-fp8.json \
     --dataset-receipt distill/releases/aivo-educore-sft-distill-0.2.2/bundle/datasetReceipt.json \
     --release-receipt distill/releases/aivo-educore-sft-distill-0.2.2/release-receipt.json \
     --release-manifest distill/releases/aivo-educore-sft-distill-0.2.2/release-manifest.json \
     --release-id aivo_educore_sft/aivo-educore-sft-distill/0.2.2 \
     --release-dir distill/releases/aivo-educore-sft-distill-0.2.2 \
     --release-source artifact-store --release-store-bucket <bucket> --release-store-endpoint <s3api-url> \
     --materialize-dir /workspace/materialized/0.2.2 --materialization-out <evidence>/materialization.json \
     --pod-qualification <evidence>/qualification-summary.json --pod-profile <evidence>/environment-probe.redacted.json \
     --campaign-request-out <evidence>/campaign-request.json --preflight-out <evidence>/preflight.json
   ```
   Expected: `materialization.json` `outcome: materialized` with `liveSeeding: verified-from-store`,
   two shards (90 train / 5 validation rows), `rowHashListDigest`, no row text; `campaign-request.json`
   with every field resolved (`materializationDigest`, `containerDigest`, the measured Pod profile).
   `--release-source repository-package` is allowed only on explicit request: the committed package
   holds no shards, so it reports `missing-object:<key>` for each and can never claim live seeding.
   Note: the artifact store's `released-shards` key layout in `infra/runpod/aivo_runpod/config.py`
   must accept the family-prefixed release keys (`released-shards/aivo-educore-sft/<dataset>/…`) —
   until it does, the transport refuses the key (`store-refused:<key>:StorageRefused`) and the
   materialization fails honestly (C03 integrator item).
2. **Bind and sign the release authority** (human principal only, never a tool): copy
   `campaign-request.json`'s `digest` into `campaignRequestDigest` beside `configDigest`
   (`aivo_ml.training.campaign_request.bind_to_release_authority` does exactly that and leaves
   `signature: null`), review the preflight it came from, sign with
   `AIVO_TRAINING_RECEIPT_KEY_V<N>`. A changed step count, cap, stage, campaign, optimizer
   setting, recipe or input afterwards changes the digest and needs a NEW signature; an unchanged
   scope keeps the prior approval valid.
3. **Measure adaptation compatibility of the FP8 base under the closed recipe** (the ONLY
   producer of `aivo.adaptation-compatibility-receipt/1`; loads the exact snapshot under the
   recipe, applies every option and reads it back, attaches PEFT, one forward/backward on one
   synthetic batch, saves + reloads the PEFT adapter, hashes the frozen base before/after, records
   peak VRAM, signs):
   ```bash
   python3 scripts/probe_adaptation_compatibility.py \
     --recipe-file configs/recipes/qwen3_5_moe-fp8-a100-80gb.json \
     --snapshot /workspace/model-cache/models/huggingface/Qwen/Qwen3.5-35B-A3B-FP8/9d1823d2dee688a6b25e77009dc727688c44936e \
     --snapshot-doc approvals/qwen3.5-35b-a3b-fp8/00-snapshot.json \
     --out approvals/adaptation-compatibility/qwen3_5_moe-fp8-a100-80gb.json
   ```
   Exit 0 = `compatible` (then set `compatibility.status: verified` + `receiptRef` in the recipe,
   same commit as the receipt); exit 1 = `incompatible` (a signed receipt too — select a reviewed
   trainable snapshot instead; the bf16 parity snapshot's receipt does NOT transfer); exit 2 =
   `blocked_real_env` (an unsigned blocked record, never a measurement). Without this receipt every
   real run is refused with `recipe-compatibility-unverified`.
4. **Bounded run** — step 1's command plus `--release-authority-doc <authority.json>
   --output-dir /workspace/adapters --execute --release-authority --run-id bounded-01`. The
   envelope re-hashes the seal, binds the snapshot bytes, loads under the recipe, applies and reads
   back every option (`appliedRecipe` on the receipt), attaches PEFT on verified modules, trains on
   the materialization's examples only, and every receipt carries `materializedInputsDigest`,
   `campaignRequestDigest`, `recipeId`/`recipeVersion` and `snapshotBinding`.
5. **Cancel / resume drill** — as §6.3 step 5 (`--resume-from …` into the SAME run directory);
   the resumed run re-verifies the seal and the snapshot binding again before touching a weight.
6. **Matrix** — `--stage matrix --run-id bounded-01-mNN --bounded-receipt
   /workspace/adapters/<adapter>/bounded-01/receipt.json`: refused unless that receipt is signed,
   `completed`, not quarantined, for the same adapter / campaign / base weights digest / dataset
   manifest digest / recipe id, measured on the recipe's hardware profile, not older than the
   current base approval, and the matrix plan differs from the bounded plan ONLY in fields the run
   config's `hyperparameterMatrix.grid` names, at listed values. A direct
   `run_qlora(..., stage="matrix")` without the receipt is refused the same way.

Rollback: the previous CLI flags are gone by design (no compatible alias — they were the bypass);
`GovernedRunInputs` keeps every existing field and adds optional ones; the run configs gained a
`scope` block and the DRAFT authorities `campaignRequestDigest: null` (both unsigned drafts stay
unsigned). Reverting the four training modules restores the pre-C05 behaviour verbatim.

### 6.6 C07 — the recoverable `qlora-adaptation` campaign job (training → candidate export)

**Status (2026-09-22): implemented and test-pinned with fakes (`ml/tests/test_adaptation_campaign.py`,
`ml/tests/test_training_candidate.py`, `ml/tests/test_campaign_dispatch.py`,
`services/model-serving-svc/tests/test_campaign_job_kinds.py`); no adaptation campaign has run on a
GPU.** The §6.5 CLI sequence stays the operator's dry-run / preflight path; the campaign job is the
same envelope (`run_qlora`) driven by the campaign service's lease so a Pod recreate, a lost response
or a preemption never loses the run or duplicates it.

| what | where |
|---|---|
| a campaign row names its `job_kind` (`track-b-pretrain` = the unchanged Track-B pipeline; `qlora-adaptation` = this job); migration `0290_campaign_job_kind_progress` adds `job_kind` / `progress` / `candidate` (nullable, CHECKed, backfilled; down migration exports the rows it drops) | `packages/db/drizzle/0290_*`, `packages/db/src/schema/model-program.ts` |
| the runner claims by kind (`python -m aivo_ml.campaign --job-kinds qlora-adaptation --inputs-root <governed checkout> --work-dir <volume> --once`) and dispatches on `jobKind` | `ml/src/aivo_ml/campaign.py` |
| every phase (`admitted → materializing → running → training-completed → upload-pending → evaluating → candidate-ready / evaluation-failed`, `interrupted` on preemption) rides on the heartbeat as an `aivo.campaign-progress/1` document the service validates fail-closed (closed keys, closed phases, immutable object keys, credential-shaped text refused) | `aivo_ml.adaptation_campaign.Progress`, `model_program.validate_campaign_progress` |
| every checkpoint + sidecar manifest is persisted remotely with readback (`checkpoints/{campaign}/{run}/step-N/{sha}/…`) and the last VERIFIED one is the resume identity; a persistent store failure requests a clean cancel (→ suspend on the last checkpoint), never a silent local-only run | `RemoteCheckpointPersister`, `download_checkpoint` |
| SIGTERM → the loop's cancellation checkpoint → `suspend` with the checkpoint reference; the campaign becomes claimable and the next claim resumes from the REMOTE bytes (local files are never trusted after a recreate) | `_CampaignJob._suspend`, `_execute` |
| the completed run is exported as ONE immutable candidate bundle whose `adapter/` is the canonical PEFT pair the serving loader consumes; a missing PEFT config or a pair disagreeing with the receipt refuses; every object is uploaded and READ BACK before `candidate-ready` | `aivo_ml.training.candidate` |
| a lost `complete` response is reconciled on the next claim from the uploaded candidate document (same receipt + same candidate identity → the service answers the existing digest; a different candidate is refused); a failed evaluation stays `evaluation-failed` and can never become ready through a retry | `_reconcile_remote`, `model_program.adaptation_completion_issues`, `candidate_identity` |

Operator entry (on the qualified Pod, after §6.5 steps 1–3 produced the sealed materialization and
the signed campaign request; secrets via RunPod secret references, never on the command line):

```bash
cd /workspace/repo/ml && python3 -m aivo_ml.campaign \
  --job-kinds qlora-adaptation --once \
  --inputs-root /workspace/repo --work-dir /workspace \
  --corpus-root /workspace/corpora
```

The campaign row's `config` (`aivo.adaptation-campaign-config/1`) names every input document
RELATIVE to `--inputs-root` and every volume path relative to `--work-dir`; a path that escapes
either root, a missing pin (`campaignRequestDigest`, `materializationDigest`, `recipeId`,
`releaseId`) or a non-`sft` manifest is `adaptation-config-rejected` before anything runs. Without
torch/CUDA the job reports `blocked-real-env` through `fail` — never a pass. `completed` +
`progress.phase = candidate-ready` is an ELIGIBLE candidate, not qualification: `evaluating →
qualified / rejected` stay human decisions on the registry's scorecard gate (§5).

