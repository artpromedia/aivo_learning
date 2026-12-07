# Video worker review template

This is preparation, not a provisioned pool. Follow the [pinned RunPod handoff](https://github.com/artpromedia/aivo_learning/blob/7069afc7f12a19ccfbf607044b0dc5f2e59be9f3/docs/release/lesson-video-fix/RUNPOD-HANDOFF.md). Keep provider IDs, keys, receipts and resolved templates outside the checkout. Templates here are deliberately excluded from the default text deployment set.

`video-worker.json` selects `runtimeKind: video`, the separate video image and the bounded funded-operation lifecycle. Existing text templates retain their startup and config digests. The text release-target compiler explicitly refuses video rather than selecting vLLM. The template uses A100 SXM 80 GB, which is listed for both A14B bases and the LightX2V pair in `ml/model-stack-candidates/video/wan-video.json` and was in stock in US-KS-2 on 2026-12-06, when H100 PCIe was not. H100 PCIe 80 GB remains an alternative SKU. Neither is measured qualification or guaranteed availability.

## Image review

`docker/Dockerfile.video-worker` requires a reviewed `pytorch/pytorch@sha256:<digest>` CUDA runtime base and the hashed `ml/runtime/requirements-video.lock`. The proposed base is `pytorch/pytorch:2.8.0-cuda12.8-cudnn9-runtime` at `sha256:417bd75df6365104c283ea4c1651fb3530d9eb5a4c2fafa51943cff2a94e6385` (Python 3.11.13, torch 2.8.0+cu128). `ml/runtime/compile-video-lock.sh` regenerates the lock from `requirements-video.in`. It pins the base image's torch, triton and NVIDIA wheels, so the hashed install reuses that CUDA stack. Direct pins are Diffusers 0.43.0 (Wan 2.2 A14B `load_into_transformer_2`), plus Transformers 5.17.0, Accelerate 1.15.0, PEFT 0.20.0 and safetensors 0.8.0 from `ml/requirements-adaptation.txt`, together with SentencePiece, ftfy, Pillow, FastAPI, Uvicorn and Prometheus client. FFmpeg and FFprobe come from the base's Ubuntu 22.04 packages. A local build passed the hashed install, `pip check`, the Wan pipeline imports and the FFmpeg checks, and it loaded the signing policy. The lock and base still need review in the supply-chain workflow.

```bash
docker build -f docker/Dockerfile.video-worker \
  --build-arg VIDEO_BASE_IMAGE="$REVIEWED_VIDEO_BASE_IMAGE" \
  --build-arg GIT_COMMIT="$(git rev-parse HEAD)" \
  -t ghcr.io/artpromedia/aivo-video-worker:review .
```

The image runs as UID 10001, checks that every mounted snapshot entry is non-writable and non-symlinked, then verifies the base and both adapters' signed ladder and measured digests before loading the GPU worker. It carries no weights or secrets. Build/SBOM/scan/signature/provenance evidence must come from a reviewed video supply-chain workflow before its digest is approved for provisioning. No video supply-chain workflow or approved image digest exists yet.

## Private operator copy

Resolve the image digest, base snapshot object key, immutable model version, base and ordered high/low adapter digests, exact snapshot directories and signed documents. Add the reviewed serving verification-key reference; it is intentionally omitted in the template. Do **not** substitute a different serving key for the acquisition HMAC key and claim signature verification: different bytes cannot verify those signatures. Resolve the verification/exposure design with the signing-policy reviewer before launch; never deliver the acquisition signing material to a serving pod merely to bypass the gate.

The owner's existing-model volume was read back in US-KS-2, 750 GB, mounted at `/workspace`. This does not prove free space, snapshot integrity or capacity for replication. Use a dedicated video namespace, preserve all existing models and verify free space plus the actual mount before any fetch. Never recreate, resize, delete or reseal the shared volume as part of this task. No IDs are committed.

The template's four-hour, $20 per-operation reservation and $4/hour quote ceiling are conservative review defaults, not a provider quote. Keep the existing **$100 total compute-plus-storage cap** unchanged and account for concurrent workloads and storage costs. No new storage is authorized by this template.

```bash
python3 infra/runpod/scripts/deploy.py verify --config "$PRIVATE_VIDEO_TEMPLATE"
python3 infra/runpod/scripts/deploy.py supervisor status \
  --state-dir "$FUNDED_STATE" --budget-ledger "$BUDGET_LEDGER"
python3 infra/runpod/scripts/deploy.py create --config "$PRIVATE_VIDEO_TEMPLATE" \
  --state-dir "$FUNDED_STATE" --budget-ledger "$BUDGET_LEDGER" \
  --receipts-dir "$PRIVATE_RECEIPTS"
```

Only run the create after review, the current price/storage checks and the resident supervisor's acknowledgement. It uses the existing durable funded executor; there is no alternate paid-create path. Cleanup uses the same supervisor and verified stop/settlement. Existing resident code must be reviewed and updated to support `runtimeKind` before this template is dispatched.

## Hidden-input acquisition session

On an approved **CPU fetch host** with the intended volume mounted, run:

```bash
python3 infra/runpod/scripts/video_acquire_session.py -- \
  --candidate "$CANONICAL_CANDIDATE" --revision "$PINNED_REVISION" \
  --cache-root "$VIDEO_CACHE_ROOT" --approvals-dir "$PRIVATE_APPROVALS" \
  --operator "$ACQUISITION_OPERATOR_ID" --max-total-bytes "$ACQUISITION_BYTE_CAP"
```

It prompts locally with echo disabled for `HF_TOKEN` and the policy-active acquisition receipt key unless already supplied by the approved secret store. It refuses a terminal that cannot hide input, validates the signing policy, passes credentials only to the acquisition subprocess, drops the RunPod control-plane key and propagates acquisition failure. Do not paste keys into chat or arguments. Capture and verify the signed acquisition result as described in the handoff.

The CPU fetch provisioning lane, CUDA lock/image review, real GPU qualification, clip storage, detector services, signed human rungs, rollback choice and gateway bindings remain blocked. No production values are changed. The fetched integration already routes Tutor shot proposals and Reasoner reviews before video jobs; a running video pool alone does not activate that route. Learner clips still need the signed scorecard, 14-day production shadow, rollback drill and written go.
