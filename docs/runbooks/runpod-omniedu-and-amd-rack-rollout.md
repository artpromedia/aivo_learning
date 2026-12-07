# RunPod OmniEdu Model-Stack & Incremental AMD AI GPU Server Rollout Runbook

- **Scope**: Repository implementation, offline verification, RunPod 5,000-student pilot provisioning (0 owned AMD units), and incremental 0→8-unit AMD AI GPU server qualification & expansion.
- **Strict Epistemic Honesty**: OmniEdu 9B signed secure-intake acquisition and local offline loading are complete; human approval is not. Live RunPod/GPU bakeoff runs, weight acquisitions for OmniEdu 27B & Gemma-4, and AMD physical host qualifications remain **UNEXECUTED** (`0` live bakeoff runs, `0` physically installed AMD units, `0` live enrolled students). A CUDA receipt NEVER certifies an AMD host.

---

## 1. Candidate Decision Table (Current Repository State)

| Role | Model / Ref | Artifact Formats | Thinking Default | Admission / Legal Status | Rollback Control | Measured Live Runs |
|---|---|---|---|---|---|---|
| Current tutor control | `hf:Qwen/Qwen3.5-35B-A3B-FP8` (`9d1823d2...`) | `safetensors` (`fp8`) | `non_thinking` | Approved control (`aivo-tutor`, ceiling `internal_eval` / `shadow` / `synthetic`) | `aivo-educore` | Historical `sc-aivo-tutor-edu-eval-serving-0001` (12/14; grounding & PII failed) |
| Current reasoner & same-base control | `hf:Qwen/Qwen3.8-27B` (`1d4bf0f2...`) | `safetensors` (`bf16`) | `thinking` | Approved control (`aivo-reasoner`, ceiling `adaptation_only` / `shadow` / `synthetic`) | `aivo-educore` | Adaptation-only (0 served runs) |
| Routine tutor challenger | `hf:lhpku20010120/Omni-Edu-9B` | `safetensors` (`bf16`, `fp8`), `gguf` (`q8_0` + scale-matched `9b` `mmproj`, inference-only) | `non_thinking` | BF16 intake snapshot at `license_reviewed`; security and legal rungs signed by distinct reviewers. Educational/release review pending. Model-stack BF16 artifact, revision and reviewed license pinned (evaluation-only); FP8/GGUF unacquired, so the record stays `challenger_pending_acquisition`. | `qwen3.5-35b-a3b-fp8-baseline` | `0` (`UNEXECUTED`) |
| Deeper-teaching challenger | `hf:lhpku20010120/Omni-Edu-27B` | `safetensors` (`bf16`, `fp8`), `gguf` (`q8_0` + scale-matched `27b` `mmproj`, inference-only) | `non_thinking` | `challenger_pending_acquisition` (`reviewed: false`) | `qwen3.8-27b-comparison` | `0` (`UNEXECUTED`) |
| Optional visual/latency comparison | `hf:google/gemma-4-26B-A4B-it` | `safetensors` (`bf16`), `gguf` (`q8_0` + scale-matched `26b-a4b` `mmproj`) | `non_thinking` | `eval_only` (`trainingAllowed: false`, text+image → text, separate owned ASR/TTS) | N/A (`eval_only`) | `0` (`UNEXECUTED`) |

---

## 2. Phase 1 — Read-Only Local & CI Verification Commands

Safe to run in any checkout with zero credentials and zero cloud mutations:

```bash
# [READ-ONLY] Validate all 5 Model-Stack 2026-11 candidate manifests & hardware profiles
python3 ml/scripts/model_stack_intake.py validate-all
python3 ml/scripts/model_stack_intake.py list-profiles

# [READ-ONLY] Validate all 6 RunPod Model-Stack manifests + 5,000-student pilot plan
python3 infra/runpod/scripts/validate_model_stack_runpod.py --check

# [READ-ONLY] Validate 8-slot AMD rack provision plan, 0-of-8 inventory & capacity/1M forecast
python3 infra/amd-rack/validate_amd_rack.py --check --margins 0.15,0.25,0.35

# [READ-ONLY] Verify existing CC-03/ADR-0024 RunPod manifests & capacity facts remain untouched
python3 infra/runpod/scripts/deploy.py verify --all --allow-unpinned
python3 infra/runpod/scripts/release_target.py inventory --check
python3 infra/runpod/scripts/capacity_facts.py --check

# [READ-ONLY] Run ML, RunPod, AMD rack, and model-serving-svc test suites
python3 -m pytest -q ml/tests/test_model_stack_runpod_and_amd.py ml/tests/test_dual_model_runtime.py ml/tests/test_acquisition.py ml/tests/test_bakeoff_plan.py ml/tests/test_holdout_marker_scanner.py
(cd services/model-serving-svc && PYTHONPATH=src:. python3 -m pytest -q tests/test_runpod_trial_cap_and_roles.py tests/test_canary_controller.py tests/test_serving_ceiling.py)
```

---

## 3. Phase 2 — Live Weight Acquisition & Digest Pinning (Mutating / Operator Authorized)

Requires authorized operator credentials (`HF_TOKEN`, RunPod network volume access, receipt signing key) and **4 distinct human reviewers** for training promotion:

The OmniEdu 9B secure-intake record is
[`ml/acquisition-candidates/omni-edu-9b.json`](../../ml/acquisition-candidates/omni-edu-9b.json),
pinned to `7fda599d16f5c7aff770e2869450684c8e4d72f0`. Registration records
intent only; it does not create a signed snapshot or authorize training or serving.

**Snapshot signing complete (2026-11-20):**
[`snap-90b7c1eaeecfd1f2`](../../ml/approvals/omni-edu-9b/00-snapshot.json)
was acquired and signed with the policy-active V4 key in
[CI run `44835280885`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/44835280885).
The [CI evidence](../../ml/approvals/omni-edu-9b/evidence/ci/) records the
main-line acquiring commit, workflow commit, signed receipt, manifest, SBOM,
successful signing preflight, byte verification and clean signature verification.
The [local offline evidence](../../ml/approvals/omni-edu-9b/evidence/offline-load/)
binds every downloaded file name, size and SHA-256 to that signed manifest;
both socket-blocked loaders passed, including all 760 tensors and a full
Transformers model load (`transformers 5.17.0`, `torch 2.8.0+cpu`).
The HMAC was verified in CI, not on the unkeyed workstation.

**Human review is in progress:** distinct security and legal reviewers signed
the first two rungs; the snapshot is now `license_reviewed`. This meets the
ladder's required state for bake-off admission, but admission still must be
verified with the active key and registry before a run. The educational and
release records remain unsigned drafts and require real model-evaluation
evidence. The acquiring operator `artpromedia` cannot review this snapshot,
including under an alias. No training or serving is authorized and no serving pin
changes.

**Template-inclusive RunPod copy complete (2026-11-21):**
[run `44849909395`](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/actions/runs/44849909395)
streamed the ten signed snapshot files, including `chat_template.jinja`
(`a4aee8af…`), to `snapshots/omni-edu-9b/7fda599d…/safetensors/bf16/4837e07742035430/`
in `zwm555gmyp` (US-KS-2). The weights SHA-256 (`2740672b…`) matches the
signed snapshot. The [report](../../ml/approvals/omni-edu-9b/evidence/runpod-s3/acquire-and-pin-report.json)
supplied the BF16 pins in
[`omni-edu-9b.json`](../../ml/model-stack-candidates/omni-edu-9b.json). The RunPod
Pod manifests remain unpinned, so no Pod can be created yet.

**Earlier upload is superseded:** streaming acquisition run `44608172696` uploaded
the weights, but did not produce the secure-intake signed snapshot or offline
load evidence. It also skipped the publisher's only `chat_template.jinja`;
the acquired `tokenizer_config.json` has no embedded `chat_template`. Do not
treat that tokenizer-config digest as proof that the publisher template was
acquired. The corrected acquisition/runtime policy now preserves the exact
`chat_template.jinja` filename, excludes training-result sidecars, and reports
the digest of the actual template source. It does not allow arbitrary Jinja
files, rename publisher files, or modify existing approvals. The new signed
secure-intake snapshot includes the template; the earlier streaming copy must
not be reused as a complete review snapshot. A passing active-key preflight
alone is never acquisition or human approval evidence.

The existing policy-scoped `model-intake-gpu-qualification.yml` workflow also
supports `operation=acquire-snapshot` with `source_sha=<full main commit>`.
This mode acquires only the pinned OmniEdu candidate and verifies its bytes
and V4 signature. The authenticated GitHub triggering actor is recorded as
`acquiredByOperator`; that person cannot review this snapshot under another
identity. The key stays in CI. The `omniedu-signed-acquisition` artifact holds
signed metadata, the receipt and verification reports, never weights or keys.
It does not run GPU qualification, publish to RunPod, perform the full offline
model load, approve any human rung, or authorize serving. The normal scheduled
GPU qualification and supply-chain lanes are unchanged.

```bash
# [MUTATING — LIVE HF + RUNPOD STORAGE] 1. Acquire BF16 safetensors snapshots (never GGUF as training base)
python3 ml/scripts/acquire_base_model.py acquire \
  --candidate <REGISTERED_CANDIDATE_JSON> \
  --revision <40_HEX_HF_COMMIT_SHA> \
  --cache-root /workspace/model-cache \
  --operator <HUMAN_OPERATOR_ID>

# [READ-ONLY ON POD] 2. Offline byte-level SHA-256 verification + socket-blocked load check
python3 ml/scripts/acquire_base_model.py verify --cache-dir /workspace/model-cache/...
python3 ml/scripts/acquire_base_model.py verify-offline --cache-dir /workspace/model-cache/... --load-weights --full

# [MUTATING — PIN REAL DIGESTS] 3. Update ml/model-stack-candidates/*.json and infra/runpod/model-stack-2026-11/*.json
# with measured weightsDigest, tokenizerDigest, chatTemplateDigest, processorDigest, snapshotObjectKey, and volume resourceId,
# then verify execution readiness:
python3 ml/scripts/model_stack_intake.py validate-all --require-pinned
python3 infra/runpod/scripts/validate_model_stack_runpod.py --check --require-executable-pins
```

### Governed GitHub Actions Dispatch (Secrets Stay Strictly in GitHub Actions)

Once `.github/workflows/runpod-omniedu-operations.yml` is on `main`, operators can drive RunPod preflight, pinned HF → RunPod S3 acquisition (`zwm555gmyp`), pod lifecycle planning/creation, and bakeoff preflight via `workflow_dispatch` without pasting any keys into chat or Git:

```bash
# [READ-ONLY] Validate manifests + observe RunPod volumes & A100 availability (zero spend)
gh workflow run runpod-omniedu-operations.yml --ref main -f operation=preflight

# [READ-ONLY] Dry-run acquisition plan for a pinned 40-hex HF commit SHA
gh workflow run runpod-omniedu-operations.yml --ref main \
  -f operation=acquire-snapshot -f candidate=omni-edu-9b -f hf_revision=<40_HEX_SHA> -f apply=false

# [MUTATING — LIVE HF + RUNPOD S3 UPLOAD] Stream, policy-scan, SHA-256 digest & upload to zwm555gmyp
gh workflow run runpod-omniedu-operations.yml --ref main \
  -f operation=acquire-snapshot -f candidate=omni-edu-9b -f hf_revision=<40_HEX_SHA> -f apply=true

# Snapshot storage is scoped by (slug, revision, artifact_format, precision, variant_digest)
# so GGUF, single-file safetensors, sharded safetensors, and distinct precisions never collide.
# The report's snapshotObjectKey names an uploaded object: a single-file Safetensors
# snapshot points to its weight file, sharded weights point to their existing index, and
# GGUF points to its GGUF file. Incomplete or ambiguous layouts are refused before upload.
# Each apply run verifies both snapshotObjectKey and an immutable snapshot-manifest.json
# via post-upload head_object checks, streaming directly from HF HTTPS into RunPod S3
# (64 MiB multipart, SigV4 path addressing, zero local disk), while the workflow frees
# unused runner SDKs and guards >= 24 GiB available runner disk space before installing clients.
# Downloads use the same Hugging Face credentials as repository listing (HF_TOKEN
# or the SDK's cached CLI login). Config/index prefetches and uploads share the
# policy's retry count and backoff; each retry restarts from byte zero.

# [READ-ONLY] Preview RunPod pod lifecycle plan or bakeoff readiness blockers
gh workflow run runpod-omniedu-operations.yml --ref main \
  -f operation=pod-lifecycle -f pod_manifest=aivo-omniedu-9b-tutor-a -f pod_action=plan
gh workflow run runpod-omniedu-operations.yml --ref main \
  -f operation=bakeoff-preflight -f candidate=omni-edu-9b -f hardware_profile=runpod-a100-pcie-80gb-vllm-cuda
```

---

## 4. Phase 3 — RunPod 5,000-Student Pilot Deployment, Rehearsal, Activation & Rollback (Mutating)

**Prerequisites (Enrollment Gate Remains Closed Until All Hold)**:
1. `672/672` live web (224), iOS (224), and Android (224) learner journeys PASSED.
2. `44/44` records in `ml/evals/model-stack-2026-11/educator-review-records.json` human-approved.
3. Signed bakeoff (`ml/scripts/run_bakeoff_items.py`) + serving qualification (`ml/scripts/qualify_serving_candidate.py`) pass with 0 PII leakage and clean `curriculum_grounding` on every claimed grade/subject.
4. Sustained shadow (`>= 1,000` samples over `>= 7` days, 0 isolation violations) + synthetic rehearsal sized for up to 5,000-student pilot load (synchronized class-start burst + single-replica failover).

```bash
# [READ-ONLY] Preview RunPod deployment plan for OmniEdu 9B & 27B replicas (US-KS-2 + US-TX-3)
python3 infra/runpod/scripts/deploy.py plan --config infra/runpod/model-stack-2026-11/aivo-omniedu-9b-tutor-a.json
python3 infra/runpod/scripts/deploy.py plan --config infra/runpod/model-stack-2026-11/aivo-omniedu-9b-tutor-b.json
python3 infra/runpod/scripts/deploy.py plan --config infra/runpod/model-stack-2026-11/aivo-omniedu-27b-reasoner-a.json
python3 infra/runpod/scripts/deploy.py plan --config infra/runpod/model-stack-2026-11/aivo-omniedu-27b-reasoner-b.json

# [MUTATING — LIVE RUNPOD PAID COMPUTE] Provision via resident supervisor + budget ledger outside repo
python3 infra/runpod/scripts/deploy.py create \
  --config infra/runpod/model-stack-2026-11/aivo-omniedu-9b-tutor-a.json \
  --state-dir /var/lib/aivo-runpod-state \
  --budget-ledger /var/lib/aivo-runpod-state/budget.json

# [MUTATING — SEPARATE BUDGETED TRAINING WINDOW] Run bounded training pod (max 8h / $24 hard stop; never shares serving GPU)
python3 infra/runpod/scripts/deploy.py create \
  --config infra/runpod/model-stack-2026-11/aivo-omniedu-training-window-a100.json \
  --state-dir /var/lib/aivo-runpod-state \
  --budget-ledger /var/lib/aivo-runpod-state/budget.json

# [MUTATING — EMERGENCY ROLLBACK / DRAIN] Drain challenger replica and revert alias to incumbent control
python3 infra/runpod/scripts/deploy.py drain --config infra/runpod/model-stack-2026-11/aivo-omniedu-9b-tutor-a.json --state-dir /var/lib/aivo-runpod-state
python3 infra/runpod/scripts/deploy.py terminate --config infra/runpod/model-stack-2026-11/aivo-omniedu-9b-tutor-a.json --state-dir /var/lib/aivo-runpod-state
```

- **Canary Enrollment & Withdrawal**: Managed by `CanaryController` (`services/model-serving-svc/src/model_serving_svc/canary.py`) with atomic cumulative cap `MAX_CANARY_DISTINCT_STUDENTS = 5000`. Calling `withdraw_student(opaque_student_hash)` immediately routes that student back to `"baseline"` without reopening a 5,001st slot. Persist/restore the roster across restarts via `export_roster_checkpoint()` / `restore_roster_checkpoint()`.

---

## 5. Phase 4 — Incremental AMD AI GPU Server Qualification & Cutover (`0 → 1 → ... → 8` Units)

1. **Zero owned AMD units (`installed = 0`)**: Execute the entire 5,000-student RunPod pilot with `infra/amd-rack/inventory.v1.json` at `0` installed units.
2. **First physical AMD unit (`installed = 1`, e.g., Ryzen AI Max+ 395 / 128 GB)**:
   - Capture actual SKU, system RAM, usable GPU memory, storage, and network via `rocm-smi` / `amd-smi` (`hardware_record_from_rocm_smi` in `ml/src/aivo_ml/acquisition/hardware_profiles.py`).
   - Run **vLLM/ROCm** (`amd-ryzen-ai-max-395-128gb-vllm-rocm`) and **llama.cpp/HIP** (`amd-ryzen-ai-max-395-128gb-llamacpp-hip`) qualification suites independently; verify with `ml/scripts/model_stack_intake.py verify-receipt`.
   - Run vendor-aware AMD QLoRA training preflight (`RunPins(accelerator_vendor="amd", hip_version=...)` in `ml/src/aivo_ml/training/preflight.py`) to verify ROCm/HIP device, version pin, and real HIP kernel execution before any local adapter training run.
   - **Never cut over learner traffic on 1 unit alone without a second failure domain**: `summarize_capacity()` enforces N-1 busiest-unit failover (`0.0` local N-1 RPS for 1 unit) and requires a policy-permitted, proven warm replica in a second failure domain before production eligibility.
3. **Incremental expansion (`2 → 8` units)**:
   - Use `add_unit()` / `qualify_unit()` / `remove_unit()` in `infra/amd-rack/rack_inventory.py` to update `inventory.v1.json` one unit at a time after physical delivery and AMD-specific qualification.
   - Re-run `python3 infra/amd-rack/validate_amd_rack.py --check --margins 0.15,0.25,0.35` to size the wider cohort strictly from measured N-1 capacity after headroom, keeping actual paid capex/energy strictly separate from unmeasured forecasts.
   - Pause local training immediately on infrastructure pressure; keep dedicated training slots isolated from live inference GPUs and resume interrupted QLoRA runs from `/workspace/checkpoints` (or shared rack NAS) using pinned dataset/config digests.
