# AIVO EduCore — GPU Architecture

- **Audited base:** `3feaa4928fec` (see [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md))
- Companions: [OPEN_WEIGHT_STRATEGY.md](OPEN_WEIGHT_STRATEGY.md) (base/candidate
  policy), [GAP_LEDGER.md](GAP_LEDGER.md) (EP rows cited below),
  [`subsystem-audits/ml-python.md`](subsystem-audits/ml-python.md) and
  [`subsystem-audits/infra-ci.md`](subsystem-audits/infra-ci.md) (evidence).
- This document specifies the program's GPU execution architecture. **At the
  audited base there is zero GPU execution of any kind, anywhere, ever —
  including CI** (CURRENT_STATE_AUDIT §1 "GPU support", §3.4). Every mechanism
  below that is not cited to code in the tree is **planned (this program)** or
  **blocked-external(...)**. Type/contract shapes that land with this program's
  branch are cited to `packages/aivo-intelligence-contracts/src/educore-production.ts`;
  the Python execution machinery they describe does not exist yet and is never
  described here in the present tense.

## 1. Current state: zero GPU (verified absences)

| Claim | Evidence |
|---|---|
| No model, tensor, mask, or loss is ever placed on a device — no `.to(device)` or `.cuda()` anywhere in `ml/src` | `ml-python.md` §BEHAVIOR(2); grep confirmed during audit |
| FP32 only; no AMP/autocast, no bf16/fp16, no GradScaler | `ml-python.md` §BEHAVIOR(2) |
| No FSDP (any version), no distributed checkpointing, no NCCL health checks | CURRENT_STATE_AUDIT §3.4; GAP_LEDGER EP-12 |
| DDP wiring exists but is CPU-bound: `distributed_context` (`ml/src/aivo_ml/training/pretrain.py:94-114`) inits gloo, upgrades to nccl only if `torch.cuda.is_available()` (`pretrain.py:105-107`), calls `torch.cuda.set_device` (`pretrain.py:111`), wraps in DDP (`pretrain.py:364`) — but the model is never moved to a device, so GPU execution would not occur even under nccl; unexercised above world_size 1 | `ml-python.md` §BEHAVIOR(2) |
| The only k8s GPU touchpoint is a commented-out line: `# nvidia.com/gpu: "1"` (`infra/k8s/training-campaign-job.yaml:77`); the Job image is a mutable tag (`:latest`, line 51) built by no workflow | `infra-ci.md` §INVENTORY, §GAPS 3 |
| No GPU terraform (grep `gpu` over `infra/terraform/**` = zero hits), no device plugin, no RuntimeClass, no GPU nodeSelector/toleration anywhere | `infra-ci.md` §GAPS 1 |
| Zero GPU CI lanes: every ML lane pins the CPU torch wheel index (`.github/workflows/ci.yml:322-323`); the model-program E2E is explicitly CPU (`ci.yml:385`); the only self-hosted runner label in the repo is `aosp-build`, not GPU | `infra-ci.md` §GAPS 6 |
| `infra/lora/` is an out-of-cluster docker-compose scaffold on a hand-provisioned host, self-declared scaffold, unrelated to the model program and ungated by CI | `infra-ci.md` §INVENTORY; CURRENT_STATE_AUDIT §1 |
| Post-training precision work is limited to dynamic int8 via the deprecated `torch.ao.quantization.quantize_dynamic` (`ml/src/aivo_ml/training/quantize.py`) | `ml-python.md` §BEHAVIOR(2), §RISKS |

The committed artifact `ml/artifacts/aivo-educore-v0.1.0/` was trained on CPU in
84 s at ~1.4 M params (`ml-python.md` §BEHAVIOR(3)). Per rule 30 it is a
pipeline proof; it is not GPU evidence and is never production evidence.

## 2. Device-plan contract — planned (this program — EP-11)

Every training/eval process derives an explicit, validated **device plan**
before any tensor is created (target module `ml/src/aivo_ml/gpu/device_plan.py`;
CPU-provable tests, CUDA branches guarded). The plan is data, not behavior
sprinkled through the loop; its digest lands in the config digest and stage
receipt (`AivoTrainingStageReceipt.gpuProfileId`/`precision`,
`educore-production.ts:604-605`). Required elements:

1. **CUDA validation, fail-closed.** A profile that declares `gpuCount > 0`
   refuses to run when `torch.cuda.is_available()` is false or
   `torch.cuda.device_count()` is short — no silent CPU fallback. The inverse
   also holds: `cpu-proof` refuses to claim GPU fields. (The current code's
   failure mode — CUDA present but the model never moved — is exactly what this
   contract exists to make structurally impossible.)
2. **Placement discipline.** Model, input tensors, attention/loss masks, and
   loss computation are placed on the plan's device via one code path; a
   device-mismatch assert wraps the first forward. No implicit CPU↔GPU copies
   inside the step.
3. **Per-rank assignment.** `local_rank → cuda:<local_rank>` derived from the
   torchrun env already parsed by `distributed_info_from_env`
   (`pretrain.py:72-90`); one process per GPU; `torch.cuda.set_device` before
   process-group init, not after.
4. **Seeds.** CUDA RNG seeded per rank alongside the existing deterministic
   sha256-stream data ordering (`pretrain.py:190-195`); seed values recorded in
   the plan. Data order stays hash-derived (rank-count-independent); CUDA seeds
   govern only kernel-level stochasticity, and cuDNN determinism flags are
   recorded, not assumed.
5. **Identity capture.** GPU model name, count, driver version, CUDA runtime
   version, NCCL version, and torch build recorded at startup into the run
   header and stage receipt. A receipt that claims a GPU profile without these
   fields is invalid.
6. **Memory telemetry.** Allocated/reserved/peak per rank sampled on a fixed
   step cadence, emitted with the heartbeat (the campaign runner already
   heartbeats leases — `ml-python.md` §BEHAVIOR(10)) and summarized into the
   receipt; feeds `ModelCapacitySnapshot.pools[].gpuMemoryUsedPct`
   (`educore-production.ts:881`), where null means "not instrumented", never
   zero.
7. **OOM classification.** CUDA OOM is caught and classified (activation vs
   optimizer-state vs KV/eval batch), distinguished from host OOM and from NCCL
   failure; classification goes into the failure receipt's `failureReason`
   rather than a generic stack trace.
8. **Retry policy.** OOM and NCCL failures are campaign-state retries
   (attempt/max_attempts on the campaign row), never pod-level restarts — the
   Job template already sets `backoffLimit: 0` for exactly this reason
   (`infra/k8s/training-campaign-job.yaml:32`). A retry after OOM may only
   shrink micro-batch/sequence within the recipe's recorded bounds; it may
   never silently change precision or profile.
9. **Checkpoint recovery.** Resume goes through the existing
   config-digest-guarded path (`pretrain.py:247-271`) extended to sharded
   checkpoints (§4); a resume under a different device plan digest is refused.

## 3. Precision policy (pinned program decision)

Closed vocabulary `PRECISION_MODES = ["bf16", "fp16_grad_scaled", "fp32",
"fp8_experimental"]` (`educore-production.ts:301`). Policy:

- **BF16 is the default** on H100/H200 for all training recipes: no grad
  scaler, H100-native, and the numerics match what vLLM serves.
- **FP16 + grad scaler** only where a reviewed recipe requires it (e.g. a
  hardware class without bf16); the scaler state is checkpointed and its
  presence recorded.
- **FP32** is the reference mode: cpu-proof, numerical-debug reruns, and any
  divergence investigation. The current pipeline is fp32-only
  (`ml-python.md` §BEHAVIOR(2)), so cpu-proof continuity is free.
- **FP8 (`fp8_experimental`)** is never reachable from a standard recipe; it
  requires a separate reviewed recipe version and hardware validation.
- Precision is not a runtime flag: it lives in the recipe
  (`ModelTrainingRecipe.precision`, `educore-production.ts:327`), the profile
  (`GpuExecutionProfile.precision`, `:371`), and therefore in config digests,
  stage receipts (`:605`), and scorecards. Changing precision changes the
  digest and produces a different, separately evaluated artifact.
- Master weights and optimizer state stay FP32 under mixed precision;
  reductions in FP32 (FSDP2 `reduce_dtype`, §4). Loss computation in FP32.

## 4. FSDP2 architecture — planned (this program — EP-12)

**FSDP2 (per-parameter-sharding `fully_shard`) is canonical** for any run that
shards; the audit confirms there is no existing ZeRO-3/DeepSpeed path to
migrate (CURRENT_STATE_AUDIT §3.4), so this is a green-field decision with no
compatibility debt. Contract vocabulary: `SHARDING_MODES = ["none", "fsdp2"]`
(`educore-production.ts:363`) — there is deliberately no third option. Target
modules `ml/src/aivo_ml/gpu/fsdp.py` + `ml/src/aivo_ml/gpu/dist_checkpoint.py`.

1. **Sharding.** Parameters, gradients, and optimizer state sharded
   per-parameter across the data-parallel group; transformer-block wrapping
   granularity; `reshard_after_forward` on for the 4-GPU profiles (memory over
   a second all-gather).
2. **Activation checkpointing** per transformer block, on for every multi-GPU
   training profile (`GpuExecutionProfile.activationCheckpointing`,
   `educore-production.ts:373`); recompute cost is accepted and shows up in the
   measured throughput, never hidden.
3. **Mixed precision.** FSDP2 MixedPrecisionPolicy: `param_dtype=bf16`,
   `reduce_dtype=fp32`; loss and any logit-level metrics computed in fp32.
4. **Gradient accumulation** rank-synchronized with `no_sync`-equivalent
   semantics on non-boundary micro-steps — fixing the known inefficiency where
   the current DDP loop syncs every micro-batch (`pretrain.py:381-389`,
   `ml-python.md` §RISKS). Effective batch = micro × accumulation × world_size
   is recorded in the receipt.
5. **Sharded checkpoints via PyTorch Distributed Checkpoint (DCP).** Every rank
   writes its shard; save is atomic (tmp-dir rename, extending the existing
   atomic-checkpoint idiom, `pretrain.py:247-271`); the manifest carries
   per-file sha256 and a checkpoint digest recorded in the stage receipt
   (`checkpointDigest`, `educore-production.ts:608`). **Rank-0 monolithic
   optimizer checkpoints are prohibited on the production path** (pinned
   decision): a 7–8B model's full-precision optimizer state does not fit one
   rank's host memory budget, and a rank-0 gather is a single point of loss.
   Monolithic *model-only* export happens exactly once, at bundle export, from
   a DCP checkpoint, off the training critical path.
6. **Rank-safe resume.** Resume loads the sharded checkpoint under the same
   config digest and device-plan digest; world-size changes across resume are
   supported only where DCP resharding is exercised by test, otherwise refused.
   Every rank validates its shard digests before the first step; one bad shard
   fails the whole resume (no partial resume).
7. **Multi-node.** The recommended finalist profile is single-node NVLink
   precisely to avoid multi-node for the first production campaign; the FSDP2
   path still keys process-group setup off torchrun env
   (`RANK/WORLD_SIZE/LOCAL_RANK`, already parsed at `pretrain.py:72-90`) so a
   reviewed multi-node profile is a `custom-reviewed` entry, not a code fork.
   HSDP (shard-within-node, replicate-across-node) is the designated multi-node
   layout if one is ever reviewed.
8. **NCCL health checks.** Before training: a bounded-timeout all-reduce
   barrier proves collective connectivity and records NCCL version + topology;
   `NCCL_TIMEOUT`/watchdog configured so a hung collective fails the job with a
   classified `nccl_failure` receipt instead of hanging the lease. Heartbeats
   stop → the existing SKIP-LOCKED lease machinery (CURRENT_STATE_AUDIT §2.2)
   makes the campaign reclaimable.
9. **Stale-job and preemption recovery.** A claimed-but-dead run (node
   reclaimed, pod evicted) is detected by lease expiry; the campaign returns to
   claimable state and the next runner resumes from the last complete DCP
   checkpoint — recovery is *checkpoint-aware by construction* because
   checkpoint cadence is recipe policy (`checkpointPolicy`,
   `educore-production.ts:332-340`), not operator discipline. Preemption
   (SIGTERM) triggers a final checkpoint attempt within the pod's
   `terminationGracePeriodSeconds`, then a `cancelled` receipt; every exit path
   writes a receipt, preserving the existing invariant
   (`ml-python.md` §CONVENTIONS).

## 5. GPU execution profiles (7, closed vocabulary)

`GPU_PROFILE_IDS` (`educore-production.ts:352-360`); shape
`GpuExecutionProfile` (`:366-379`). The profile id is recorded in every
candidate evaluation (`:411`), bake-off (`:473`), and stage receipt (`:604`).
Registry execution semantics are planned (this program — EP-13).

| Profile | Hardware | Precision | Sharding | Use |
|---|---|---|---|---|
| `cpu-proof` | none | fp32 | none | CI pipeline proof; never produces promotable evidence (rule 30) |
| `single-h100-qlora` | 1× H100-80GB | bf16 (NF4-quantized frozen base) | none | `candidate_qlora_screen` stage-A bake-off screens |
| `single-h200-qlora` | 1× H200-141GB | bf16 (NF4-quantized frozen base) | none | same, larger headroom |
| `single-gpu-eval` | 1× (H100/H200/L40S) | bf16 | none | `evaluation_only` runs, per-tutor certification passes |
| **`four-h100-sxm-80gb`** | 4× H100 SXM 80GB, NVLink, single node | **bf16** | **fsdp2** + activation ckpt + distributed ckpt | **recommended finalist profile** — `full_parameter_finalist`, `continued_pretraining`, SFT/DPO/distillation at 7–8B |
| `four-h200-141gb` | 4× H200 141GB, NVLink, single node | bf16 | fsdp2 + activation ckpt + distributed ckpt | approved alternative (more memory headroom, longer sequences) |
| `custom-reviewed` | anything else | per review | per review | requires a recorded SRE review reference (`reviewRef`, `:378`); no ad-hoc topologies |

Fit rationale for the finalist profile: an 8B model in bf16 is ~16 GB of
parameters; FSDP2 sharding across 4×80 GB leaves room for fp32 master weights +
AdamW moments (~96 GB sharded ≈ 24 GB/rank) plus activation-checkpointed
activations at production sequence lengths, on NVLink so `reshard_after_forward`
all-gathers are not the bottleneck. These numbers are planning arithmetic, not
measurements; the first measured memory/throughput report comes from the GPU
lanes in §9 (blocked-external — EP-X5).

## 6. Kubernetes training-job requirements (Phase 7)

The existing template `infra/k8s/training-campaign-job.yaml` already satisfies
part of this list on CPU; the overhaul (namespace, PVCs, NetworkPolicy,
per-profile overlays under `infra/k8s/training/`) is planned (this program —
EP-14); cluster application is blocked-external(cluster access). Requirements,
with current-state evidence where it exists:

1. **No training in API services** — training runs only as `batch/v1 Job`
   executing `python -m aivo_ml.campaign --once` (template line 50); no service
   process ever imports the training loop. Preserved invariant.
2. **GPU resource requests/limits** — `nvidia.com/gpu` set per profile (today:
   commented out, line 77 — the honest CPU-proof state).
3. **Node selectors + tolerations** — GPU pools are tainted
   (e.g. `aivo.dev/gpu=true:NoSchedule`); training Jobs carry the matching
   toleration and a nodeSelector naming the pool class, so nothing non-GPU
   lands on GPU nodes and vice versa. Planned; no selector exists today
   (`infra-ci.md` §GAPS 1).
4. **Topology** — 4-GPU profiles pin all GPUs on one node (single-node NVLink
   by profile definition); no multi-node scheduling until a `custom-reviewed`
   profile exists.
5. **Pod security** — preserved from the template: `runAsNonRoot` uid 10001,
   seccomp RuntimeDefault (lines 42-47), **no SA token**
   (`automountServiceAccountToken: false`, line 42), **read-only root**
   (line 80), **drop ALL capabilities** (lines 78-82), emptyDir `/tmp`.
6. **Immutable digest** — the runner image is referenced only by `@sha256`
   digest; the current `:latest` (line 51) is a documented violation to be
   closed with the image build (EP-39) and the same digest-only enforcement the
   release path already has (`reusable-helm-deploy.yml` refuses non-digest
   refs, `infra-ci.md` §BEHAVIOR).
7. **Mounts** — read-only corpus PVC (`aivo-corpus-store` → `/corpora`), RW
   scratch PVC (`aivo-training-work` → `/work`) for DCP checkpoints (template
   lines 84-98); PVCs/namespace are referenced but defined nowhere today
   (`infra-ci.md` §GAPS 3) — definitions land with EP-14.
8. **Secret injection** — via `envFrom` secretRef only; **narrow runner
   credential**: the runner token can claim/heartbeat/complete campaigns and
   nothing else (human-only state edges are structurally unreachable with it —
   CURRENT_STATE_AUDIT §2.2). **Receipt-signing access** is the HMAC keyring
   env vars today (`receipts.py:54,72-82`); splitting signing away from the
   runner token's Secret (the two are co-located today — `infra-ci.md` §RISKS)
   follows the signer abstraction (EP-38), KMS-backed keys
   blocked-external(KMS provisioning).
9. **Deadlines** — `activeDeadlineSeconds` per recipe (campaign-recorded), plus
   `terminationGracePeriodSeconds` sized for a final checkpoint (§4.9).
10. **Campaign-controlled retry** — `backoffLimit: 0` stays (line 32); all
    retry is campaign state.
11. **Checkpoint-aware preemption** — SIGTERM → checkpoint → `cancelled`
    receipt → lease release (§4.9); the reclaiming runner resumes from the
    last complete DCP checkpoint.
12. **Egress restrictions** — a NetworkPolicy for the training namespace
    allowing DNS, the campaign service, and the artifact object store only.
    Today the template's "talks only to the campaign service" claim has **no
    enforcing NetworkPolicy** (`infra-ci.md` §GAPS 5); the policy manifest
    lands with EP-14 and follows the existing model-serving egress-deny pattern
    (`infra/k8s/base/model-serving-networkpolicy.yaml`).

## 7. Cloud-neutral profile approach

Profiles name **hardware classes, not providers**: `four-h100-sxm-80gb` is
satisfiable on any cluster offering 4× H100 SXM on one NVLink node —
hyperscaler, GPU cloud, or colo. Mechanism (planned — EP-14):

- One base training Job manifest; per-profile kustomize overlays add only GPU
  count, nodeSelector/toleration keys, and memory requests. Provider-specific
  labels (e.g. a managed cloud's accelerator label vs a self-managed
  `nvidia.com/gpu.product` label from GPU Feature Discovery) live in a single
  overlay patch per cluster, never in code or recipes.
- Receipts record the *profile id* plus the *measured* GPU identity (§2.5);
  provider identity is deliberately absent from the evidence chain — a
  campaign's validity does not depend on where it ran, only on what hardware,
  drivers, and digests it ran with.
- The same overlay approach covers the pilot inference deployments
  (2×L40S-48GB or 2×H100-80GB, OPEN_WEIGHT_STRATEGY-pinned; replica counts
  benchmark-driven, never final).

## 8. External prerequisites — all blocked-external

None of these can be closed by code in this repository (GAP_LEDGER §H):

| Prerequisite | Status |
|---|---|
| GPU node pools (4× H100 SXM 80GB recommended; 4× H200 141GB alternative; L40S/H100 pilot inference) | blocked-external(cloud budget + infra dispatch) — EP-X5, EP-X9; zero terraform GPU resources today (`infra-ci.md` §GAPS 1) |
| NVIDIA drivers + container toolkit on nodes | blocked-external(node provisioning) |
| Device plugin / GPU Operator (device advertisement, GFD labels, DCGM) | blocked-external(cluster access); no manifest exists (`infra-ci.md` §GAPS 1) |
| Model-artifact + corpus buckets (`s3://aivo-models/educore/`, MinIO module extension) | terraform change is program work (EP-37); apply blocked-external(infra dispatch); no such bucket exists today (`infra-ci.md` §GAPS 11) |
| KMS/HSM keys for receipt/bundle signing | blocked-external(KMS provisioning) — EP-38/EP-X9; today HMAC keyring in a plain k8s Secret (`infra-ci.md` §BEHAVIOR "Signing") |
| Registry entries + image builds for `aivo-ml-runner` and model-serving/runtime images | Dockerfiles/components rows are program work (EP-39); GHCR package settings blocked-external(org admin) |
| Monitoring: DCGM exporter, Prometheus scrape for training/inference metrics, alert routing | manifests are program work (EP-29); live telemetry blocked-external(deployed runtime) |
| Quotas: namespace ResourceQuota for `nvidia.com/gpu`, cost guardrails feeding `ModelCapacitySnapshot` warnings (`cost_guard_exceeded`, `educore-production.ts:852-860`) | blocked-external(cluster access + budget policy) |
| Self-hosted GPU CI runners (registered label) | blocked-external(GPU runners) — EP-33/EP-X5 |

## 9. GPU CI lanes — three, and the promotion rule

Workflow definitions are program work (EP-33); **execution is
blocked-external(GPU runners)** — a defined-but-never-run lane is `not_run`,
and not_run blocks (the same fail-closed doctrine as `evals/suite.py:227-251`
and CI's "NOT RUN is not a pass" idiom, `infra-ci.md` §CONVENTIONS 3).

1. **`gpu-training-smoke.yml` — single-GPU scheduled smoke.** Scheduled +
   dispatch on a self-hosted single-GPU runner: device-plan validation on real
   CUDA, a bounded QLoRA/SFT step run on the tiny repo-owned fixture (EP-36),
   OOM-classification path, checkpoint save/load round-trip, bf16 numerics
   sanity vs fp32 reference. Purpose: catch CUDA-path rot continuously, not to
   qualify anything.
2. **`gpu-release-qualification.yml` — multi-GPU release qualification.**
   Dispatch-only on the 4-GPU profile: FSDP2 forward/backward parity vs
   single-device reference, DCP save → kill → rank-safe resume with digest
   verification, NCCL health-check behavior, grad-accumulation boundary
   semantics, preemption (SIGTERM) checkpoint drill, measured memory/throughput
   report attached as an artifact. Its passing run is the *release evidence*
   for the training stack at a given code SHA.
3. **`gpu-runtime-qualification.yml` — production runtime qualification.**
   Dispatch-only: boots the vLLM runtime image by digest on GPU, loads a
   verified bundle with digest check before readiness (EP-24), runs the serving
   conformance set (attribution stamping, digest cross-check, latency/TTFT
   measurement), producing the runtime half of deployment qualification.

**Promotion rule (pinned):** PR CI remains CPU-only by design — the blocking
`ml-validate` and `model-program-integration` lanes stay on the CPU torch wheel
(`ci.yml:322-323, 385`), fast and hermetic. But **no artifact passes QUALIFIED,
and no image reaches a traffic-bearing stage, without current GPU evidence**: a
passing `gpu-release-qualification` run for the training code SHA on the
campaign's profile, and a passing `gpu-runtime-qualification` run for the exact
runtime image digest. Absent, stale, or failed GPU-lane evidence is
`insufficient_evidence` — a traffic-blocking verdict by contract
(`TRAFFIC_BLOCKING_VERDICTS`, `educore-production.ts:394-399`). Until GPU
runners exist, this rule has the honest consequence that nothing can be
qualified — which is the correct description of the current state, not a
process failure.
