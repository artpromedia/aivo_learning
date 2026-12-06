# RunPod handoff for lesson video

This runbook covers Devin’s DV6–DV9 work. The [coordination board](COORDINATION.md) records the current approvals, evidence and task ownership. The [Devin assignment](prompts/B-devin.txt) defines the deliverables. Codex handles deployment bindings, shared CI, production configuration changes and the learner rollout. The owner must explicitly approve spending before any paid pod or GPU work and must separately approve production changes.

## Get the source

Start with the local preflight and metadata recheck. Before any paid operation, record the approved spend limit and designated acquisition operator ID. The operator also needs the regional volume IDs and session-scoped Hugging Face and RunPod access through the existing secret store.

Fetch the integration branch for the canonical acquisition records and policy, and use Devin’s branch for changes in Devin’s owned paths.

```bash
git fetch origin claude/aivo-video-generation-model-frznbd fix/lesson-video-devin
git log -1 --oneline origin/claude/aivo-video-generation-model-frznbd
git log -1 --oneline origin/fix/lesson-video-devin
git merge-base --is-ancestor 4f1af6974 origin/claude/aivo-video-generation-model-frznbd
```

CX1 acquisition code is in `4f1af6974`. The [RunPod development tag](https://github.com/artpromedia/aivo_learning/tree/lesson-video-runpod-dev-2026-12-06) points to the verified source snapshot at `6c646e210d0add6aafbb0054952e45c622ab7e49`. It includes the CX6 worker, CX7 gateway and private clip path, and CX10 unsigned evaluation suite. Fetch it directly from GitHub in VS Code and create an isolated reference checkout.

```bash
git fetch origin tag lesson-video-runpod-dev-2026-12-06
test "$(git rev-parse 'refs/tags/lesson-video-runpod-dev-2026-12-06^{commit}')" = 6c646e210d0add6aafbb0054952e45c622ab7e49 && \
  git worktree add --detach ../aivo-video-runpod-dev lesson-video-runpod-dev-2026-12-06
```

Record its commit with any verification evidence. Send changes on `fix/lesson-video-devin` through Codex for integration. At handoff the video worker image, reviewed CUDA dependency lock, RunPod templates, staging and production video-worker values, and private clip buckets still need to be prepared.

## Read-only preflight

Run the checks from the repository root in the VS Code terminal. Keep provider reports and state in an operator-controlled directory outside the checkout. Obtain keys through the approved local secret store or RunPod secret references. Keep values out of chat, terminal recordings, Git, arguments and evidence files.

```bash
python3 infra/runpod/scripts/deploy.py verify --all --allow-unpinned
python3 infra/runpod/scripts/release_target.py inventory --check
node scripts/ci/check-runpod-release-target.mjs
python3 ml/scripts/acquire_base_model.py validate-registry
```

The template command checks renderability with unpinned fields permitted. The strict version, `verify --all`, refuses the existing unpinned templates. Release-target inventory checks report unresolved executable inputs for the operator to resolve. These commands make local checks.

With a restricted read-only `AIVO_RUNPOD_API_KEY`, confirm access to each intended volume. Use a datacenter other than `US-TX-4` and ensure the approved plan pairs each pod with its regional volume.

```bash
python3 infra/runpod/scripts/access_preflight.py \
  --volume-id "$AIVO_DV6_VOLUME_ID" \
  --out "$AIVO_DV6_PRIVATE_DIR/runpod-access.json"
```

`READ_ACCESS_VERIFIED` confirms the credential can list pods and read the named volume. A GPU, paid-create authorization and mounted snapshot integrity each require their own evidence. See [read-only session checks](../../ops/claude-code-runpod-session.md) and [RunPod credential separation](../../aivo-model-program/RUNPOD_IDENTITIES_AND_STORAGE.md).

| Surface | Credential names |
| --- | --- |
| RunPod operator host | `AIVO_RUNPOD_API_KEY` scoped to the operation. `RUNPOD_REGISTRY_AUTH_ID` if an approved private image requires a RunPod registry credential reference. |
| Acquisition process | `HF_TOKEN` for read access and the program-authorized acquisition receipt key `AIVO_TRAINING_RECEIPT_KEY_V<N>`. |
| Video worker | `AIVO_VIDEO_RUNTIME_TOKEN` for its private HTTP endpoints and a serving receipt verification key mapped to `AIVO_TRAINING_RECEIPT_KEY_V<N>` through the reviewed secret reference. |
| Model gateway | `AIVO_MODEL_RUNTIME_AIVO_VIDEO_TOKEN` and the shadow or canary token of the relevant lane, supplied through release configuration. |
| Clip storage | Environment-specific bucket via `AIVO_VIDEO_CLIP_BUCKET` and the approved private storage workload identity. |

The RunPod control-plane key stays on the operator host. The Hugging Face token is limited to acquisition. Follow the [deployment credential matrix](../../aivo-model-program/RUNPOD_DEPLOYMENT_RUNBOOK.md) for other existing infrastructure identities.

## DV6 — Pin and acquire

Metadata recheck can run without a paid pod. The canonical records start with null pins. Run the following for each slug, with a private evidence directory established first. The CLI resolves the immutable revision and records metadata and LFS digests without downloading weights. Review the selected file sizes, immutable revision and license declaration before acquisition.

```bash
AIVO_DV6_CANDIDATE="ml/acquisition-candidates/${AIVO_DV6_SLUG}.json"
python3 ml/scripts/acquire_base_model.py recheck-upstream \
  --candidate "$AIVO_DV6_CANDIDATE" \
  --out "$AIVO_DV6_PRIVATE_DIR/${AIVO_DV6_SLUG}.recheck.json" --write
python3 ml/scripts/acquire_base_model.py validate-registry
```

| Order | Candidate slugs | Acquisition cap |
| --- | --- | --- |
| Wan bases | `wan-video`, `wan-video-t2v`, `wan-video-ti2v` | I2V and T2V each use `161061273600` bytes (150 GiB) if recheck fits. TI2V fits the default `68719476736` bytes (64 GiB). UMT5 and VAE ship inside each base. |
| Wan adapters | `wan-video-lora-i2v-high`, `wan-video-lora-i2v-low`, `wan-video-lora-t2v-high`, `wan-video-lora-t2v-low` | `68719476736` bytes. Write the signed acquisition document for the matching I2V or T2V base before running its two adapters. |
| Fallback | `longcat-video` | `118111600640` bytes (110 GiB) if recheck fits. The publisher’s native layout is approved for quarantine inspection. A reviewed compatible loader is needed for GPU execution. |

The December 6 metadata check passed for eight candidates and counted 374,821,082,562 declared bytes, about 375 GB (349 GiB), before working space and replication. Check provider capacity against the operator's current `declaredAcquirableBytes` totals and budget for filesystem headroom and copies. TI2V-5B has no reviewed compatible four-step adapter. Ming-3.0-tts-0.5B requires a reviewed offline loader and canonical acquisition registration. Narration continues on the local provider while Ming is held.

Start the acquisition fetch only once the owner has recorded the compute/volume spend limit and the reviewed operator lane is available. Use a CPU fetch pod with the intended network volume mounted. Verify the actual mount serving the cache root. Use the funded-operation supervisor for paid provider operations. The [funded-operation runbook](../../aivo-model-program/RUNPOD_FUNDED_OPERATIONS.md#5-operating-it) defines the resident supervisor, private state, budget ledger, shutdown and verified cleanup.

Use the canonical record as `--candidate`. The separate `register-intent --spec` command generates a generic descriptor with a different ID. Video acquisition requires the canonical slug recorded by recheck.

```bash
findmnt --target "$AIVO_DV6_CACHE_ROOT"
AIVO_DV6_REVISION="$(jq -er '.revision' "$AIVO_DV6_CANDIDATE")"
AIVO_DV6_RESULT="$AIVO_DV6_PRIVATE_DIR/${AIVO_DV6_SLUG}.acquire.json"
(
  set -euo pipefail
  set -o noclobbe
  python3 ml/scripts/acquire_base_model.py acquire \
    --candidate "$AIVO_DV6_CANDIDATE" --revision "$AIVO_DV6_REVISION" \
    --cache-root "$AIVO_DV6_CACHE_ROOT" --approvals-dir "$AIVO_DV6_APPROVALS_DIR" \
    --operator "$AIVO_DV6_OPERATOR_ID" --max-total-bytes "$AIVO_DV6_MAX_TOTAL_BYTES" \
    > "$AIVO_DV6_RESULT"
  jq -e '.outcome == "completed" and (.snapshot.signature | type == "object")' "$AIVO_DV6_RESULT" >/dev/null
  mkdir -p "$AIVO_DV6_APPROVALS_DIR/$AIVO_DV6_SLUG"
  jq -e '.snapshot' "$AIVO_DV6_RESULT" > "$AIVO_DV6_APPROVALS_DIR/$AIVO_DV6_SLUG/00-snapshot.json"
)
```

The standard mirror path is `<cache-root>/models/huggingface/<publisher>/<repo>/<revision>`. LightX2V inserts the adapter slug between the repository and the revision. Set `AIVO_DV6_SNAPSHOT_DIR` to that exact directory for each check.

```bash
python3 ml/scripts/acquire_base_model.py verify --cache-dir "$AIVO_DV6_SNAPSHOT_DIR"
python3 ml/scripts/acquire_base_model.py verify-offline --cache-dir "$AIVO_DV6_SNAPSHOT_DIR"
```

On the authorized GPU host with the reviewed dependency set, add `--load-weights` to the second command for the I2V base. The loader reports `BLOCKED_REAL_ENV` if CUDA is unavailable. The GPU worker self-check below separately exercises keyframe generation with the exact base and adapter set. Shut down the acquisition and qualification pods under their funded-operation cleanup procedures when their work ends.

Capture the publisher LICENSE and NOTICE where they exist. The Wan and LightX2V listings checked for CX1 satisfied the license role by declaring Apache-2.0 in their model cards. Capture the frozen card and canonical license text for counsel in that case. LongCat includes an MIT LICENSE. Preserve observed revisions, snapshot IDs and digests in the [acquisition ledger](COORDINATION.md#acquisition-ledger) and reviewed evidence under `docs/aivo-model-program/evidence/aivo-video-acquisition/`.

## DV7 and DV8 — Provision and qualify

The local review branch now includes a [video provisioning review template](../../../infra/runpod/templates/README.md), a separate video Dockerfile and a [hidden-input acquisition session script](../../../infra/runpod/scripts/video_acquire_session.py). These are preparation only: the reviewed CUDA lock, signed image, CPU fetch lane, verification-key exposure design and real GPU qualification remain blocked. No paid resources or production bindings have been created. Use the template's `runtimeKind: video` path rather than the text release-target compiler.

Local preparation verification on `fix/lesson-video-runpod-provisioning`, based on source tag `lesson-video-runpod-dev-2026-12-06` at `6c646e210d0add6aafbb0054952e45c622ab7e49`: all eight live metadata rechecks passed (374,821,082,562 declared bytes); 454 focused runtime, provider, storage, identity and funded-operation tests passed, with one FFmpeg-dependent case skipped. Python lint and five changed modules' type checks passed. The text compiler retains five type errors also reproduced on pristine source; no new compiler type errors were introduced. The default text release gate passed and unresolved video templates explicitly refused verification. The image has not been built or GPU-qualified. The resident supervisor and existing-model regional volume were checked read-only; no resources were created, stopped or deleted.

The [RunPod validator](../../../infra/runpod/aivo_runpod/config.py) now includes the review-only video runtime path and H100 PCIe 80 GB profile. The CPU fetch lane and built video image still need reviewed support. The [release compiler](../../../infra/runpod/aivo_runpod/release_target.py) refuses video explicitly; it remains the text inference compiler. Review the video-specific provisioning path, pinned image, regional persistent storage and startup command before requesting any paid create. Stage one video pool and prepare two production regions with read-only, digest-verified snapshot mounts, private ingress and independent scaling. The current Wan A14B runtime uses BF16 and CPU offload. Confirm GPU VRAM and host RAM on the measured configuration.

Pin CUDA, PyTorch and a compatible Diffusers Wan release alongside Accelerate, PEFT, Transformers, SentencePiece, safetensors, Pillow, FastAPI, Uvicorn, Prometheus client, FFmpeg and FFprobe. Package `aivo_ml`. Submit the image build, SBOM, signature and manifest changes through the normal release workflow. Use `deploy.py verify --config <reviewed-video-template>` without `--allow-unpinned` before any provider mutation. Capture the approved image digest, real per-region volume references, provider quote and supervising operation ID in private evidence.

Required worker configuration uses `AIVO_VIDEO_VARIANT` (`i2v-a14b` or `t2v-a14b`), `AIVO_VIDEO_MODEL_VERSION`, `AIVO_VIDEO_SNAPSHOT_DIR`, `AIVO_VIDEO_SNAPSHOT_DOCUMENT`, `AIVO_VIDEO_ARTIFACT_DIGEST` and `AIVO_VIDEO_LORA_{HIGH,LOW}_{DIR,DOCUMENT,DIGEST}`. The base and both LoRAs are separately pinned. Use `AIVO_VIDEO_RUNTIME_TOKEN` for authenticated probes and jobs, with worker port `AIVO_VIDEO_PORT` defaulting to 8092. The worker reports one variant and one combined adapter digest. DV8 needs an I2V and a T2V evaluation worker configuration. A released gateway serving both variants needs corresponding routing and digest configuration.

Use a security- and legal-signed snapshot for each of the three loaded artifacts in a loopback evaluation run. This permits DV8 measurement before the educational and release signers decide. Normal worker startup requires the full release rung.

The evaluation pod never receives a receipt key; `--evaluation-only` refuses to start if one is present. First verify the signatures on the Vault host with `ml/scripts/attest_video_ladders.py` (key on stdin only). Then set each printed document digest in `AIVO_VIDEO_SNAPSHOT_DOCUMENT_DIGEST` and `AIVO_VIDEO_LORA_{HIGH,LOW}_DOCUMENT_DIGEST`. The worker loads only those exact document bytes and still re-hashes every weight file.

```bash
PYTHONPATH=ml/src python3 ml/runtime/video_worker.py --evaluation-only --self-check
PYTHONPATH=ml/src python3 ml/runtime/video_worker.py --evaluation-only
python3 -m ml.evals.lesson_video.run plan > "$AIVO_DV8_PRIVATE_DIR/plan.json"
python3 -m ml.evals.lesson_video.run controls "$AIVO_DV8_PRIVATE_DIR/controls" \
  > "$AIVO_DV8_PRIVATE_DIR/controls.json"
```

Open `ml/evals/lesson_video/README.md` in the worker checkout after importing the bundle. Follow its DV8 instructions using the same acquired weights and LoRAs on staging and production qualification capacity. The CLI produces the plan, fixtures and score. The operator still needs an evaluation driver for bounded synthetic keyframes, worker jobs, real gates and independent evidence capture. Capture all case outcomes plus the 20 benchmark shots at each resolution, wall time, peak GPU memory and cost. The live frame safety, face detection, OCR and vision review services need their reviewed assets and model access. Keep the acquired clip bytes and case reports private. Send the measured digests, latency, gate results, capacity requirements and environment-specific clip bucket references to Codex.

```bash
python3 -m ml.evals.lesson_video.run score-gpu "$AIVO_DV8_PRIVATE_DIR/run.json" \
  "$AIVO_DV8_PRIVATE_DIR/controls.json" --pins "$AIVO_DV8_PRIVATE_DIR/expected-pins.json" \
  > "$AIVO_DV8_PRIVATE_DIR/unsigned-report.json"
```

## Signatures, DV9 and rollout

The acquisition document is signed by the acquisition tooling and begins at `metadata_unverified`. Four separate human reviewers sign the security, legal, educational and release rungs in sequence. The acquiring operator prepares the review packets. Counsel reviews use in the US, UK and EU. The owner signs the evaluation suite, and the educational reviewer checks the real DV8 report. Use the [acquisition approval runbook](../../aivo-model-program/ACQUISITION_APPROVAL_RUNBOOK.md) and the named reviewer’s signing environment.

```bash
python3 ml/scripts/sign_approval.py --record "$AIVO_DV6_REVIEW_DRAFT" \
  --snapshot "$AIVO_DV6_SNAPSHOT_DOCUMENT" --out "$AIVO_DV6_SIGNED_REVIEW"
python3 ml/scripts/acquire_base_model.py approve --snapshot "$AIVO_DV6_SNAPSHOT_DOCUMENT" \
  --record "$AIVO_DV6_SIGNED_REVIEW" --out "$AIVO_DV6_ADVANCED_SNAPSHOT"
python3 ml/scripts/acquire_base_model.py verify-ladder --snapshot "$AIVO_DV6_ADVANCED_SNAPSHOT" \
  --registry-record "$AIVO_DV6_CANDIDATE"
```

Read the reported verified rung and issue list. The text bake-off and QLoRA admission fields are separate from video release qualification.

After DV8 and the signed ladder, provide Codex the image and snapshot evidence for staging and production shadow bindings. Confirm the owner’s rollback choice on the board. For DV9, run `PYTHONPATH=ml/src python3 ml/runtime/video_worker.py --self-check` on every intended production worker, compare reported digests with the ledger, and capture authenticated `/healthz`, `/readyz`, `/livez` and `/metrics` evidence. Run the rollback drill with Codex and record the measured slideshow recovery time. Codex handles the production kill switch and binding. The [go-live gates](COORDINATION.md#go-live-gates) cover the signed canary/production scorecard, at least 14 days of real shadow evidence, the rollback drill and written owner go. Any production value change requires owner approval.

Return a handoff entry with the exact tested commit, provider status, approved spend reference, redacted evidence links, guard and GPU results, known failures and cleanup confirmation. Record unavailable stages as blocked. Leave credentials, resource identifiers and private endpoints in the operator environment.
