# Model Acquisition Runbook — Secure Intake & Immutable Mirror

- **Starting commit (Prompt 02 branch base):** `344982ecf089735ac07a3485b12c46a147fbeb77`
- **Code:** `ml/src/aivo_ml/acquisition/` · CLI `ml/scripts/acquire_base_model.py`
- **Status:** machinery implemented and proven on synthetic fixtures (54 tests).
  No real candidate has been acquired — real acquisition needs the immutable
  upstream revision pins and runs on an operator host (`BLOCKED_REAL_ENV` here).

## 1. Threat model (what the pipeline defends against)

| Threat | Control |
|---|---|
| Mutable upstream ref (repo re-tagged, branch moved) | Only a FULL 40-hex commit sha is accepted (`policy.check_revision`); `main`/`master`/`latest`, tags, short shas refused before any byte moves. |
| Pickle-family code execution (`*.bin/*.pt/*.pth/*.pkl/*.pickle/*.ckpt/*.joblib`) | Forbidden formats TAINT the whole acquisition — the repo is refused, not partially trusted. |
| Archive smuggling (`*.zip/*.tar*`), double extensions (`model.safetensors.zip`) | Every suffix in the chain is checked; archives always refused. |
| Executable/custom code (`*.py/*.sh/*.so/*.dll/…`) | Presence taints the acquisition unless the exact path is in the reviewed-files allowlist (empty by default). |
| Remote-code requirements (`auto_map`, `trust_remote_code`, `custom_pipelines`, missing `model_type`, unreviewed tokenizer classes) | Metadata inspection refuses (`inspection.py`). `trust_remote_code` is a module CONSTANT `False` — no field, no CLI flag, no environment variable can flip it (test-pinned). |
| Path traversal / absolute paths / drive letters / NUL | `check_listed_path` refuses per listing entry. |
| Symlinks, hard links, devices, special files | Refused at the SOURCE (listing) and re-checked on every written DESTINATION (`reject_special_file`). |
| Oversize/zip-bomb style resource abuse | File-count, per-file-size, total-size and per-JSON-size quotas — enforced against the DECLARED listing before fetching and again on real bytes (stream stops BEFORE the limit is exceeded). |
| Malformed/hostile weight files | MANDATORY safetensors parse of every weight file. Inability to validate (library or backend missing) is a BLOCKER, never a warning. |
| Shared-cache poisoning | Hub downloads land in an ISOLATED temp dir (`local_dir`); the shared Hugging Face cache is never written through, deleted from, or mutated — including on refusal. |
| Credential leakage | HF token read from `$HF_TOKEN` at call time only; never stored, never in errors. Source URLs reduced to scheme+host; every receipt is scanned for token-shaped material and refuses to persist on a hit. |
| Tampering after acquisition | Streamed sha256 during write; manifest re-verified FROM BYTES immediately after copy and offline at any later time (`verify_cache`); mirror frozen read-only (0444/0555); re-acquisition producing different bytes is a NEW revision directory, never an update. |
| Fabricated provenance | Snapshot carries provider, modelRef, immutableRevision, upstreamCommit, per-role digests, file-manifest digest, SBOM digest, policy digest, capture time, acquiring build SHA, container digest — and is SIGNED with the shared HMAC keyring (fail-closed without a key). |
| Self-approval | Acquisition writes `metadata_unverified` and nothing in the package can assign `approved_for_adaptation` (test-pinned). Approvals are distinct, dated, attributable, SIGNED records advancing one rung at a time (`approvals.py`). |

## 2. Procedure

```bash
# 1. Register intent (no network; no revision invented)
python3 ml/scripts/acquire_base_model.py register-intent \
  --spec ml/acquisition-candidates/qwen3.5-9b-base.json --out /tmp/cand.json

# 2. Pin the immutable revision (operator resolves the FULL upstream commit
#    sha out-of-band and supplies it explicitly)
python3 ml/scripts/acquire_base_model.py acquire \
  --candidate /tmp/cand.json --revision <full-40-hex-sha> \
  --cache-root /srv/aivo/model-intake

# 3. Re-verify offline (hashes recomputed from bytes; no network)
python3 ml/scripts/acquire_base_model.py verify --cache-dir <snapshot-dir>

# 4. Offline load verification (subprocess with sockets disabled)
python3 ml/scripts/acquire_base_model.py verify-offline --cache-dir <snapshot-dir> --load-weights

# 5. Approvals: security → legal → educational (benchmark) → release,
#    each a signed JSON record applied one rung at a time
python3 ml/scripts/acquire_base_model.py approve \
  --snapshot snapshot.json --record security-review.json --out snapshot.json
```

The authoritative store for approved snapshots is the platform object store;
the local content-addressed mirror (`<cache-root>/models/...`, read-only) is a
cache of it. `APPROVED_BASE_MODELS` in `ml/src/aivo_ml/training/config.py`
stays EMPTY until a valid `approved_for_adaptation` record exists.

## 3. Approval ladder

`metadata_unverified → security_reviewed → license_reviewed →
benchmark_qualified → approved_for_adaptation` — one rung per signed record;
review kinds are distinct (security/legal/educational/release) and not
interchangeable; each record binds to the snapshotId AND weightsDigest, so an
approval cannot be re-pointed at different bytes. A license string in upstream
metadata approves nothing.

## 4. CI

`.github/workflows/model-intake.yml` runs the acquisition-policy suite,
the offline synthetic smoke (localdir acquisition → offline verify → dry-run
training plan), schema validation and receipt verification on every ml/ change
— no network, no GPUs, synthetic fixtures only.

## 5. CC-29 — registry re-check, separation of duties, rejection, admission (2026-09-02)

Code: `ml/src/aivo_ml/acquisition/{candidate_registry,upstream_recheck,legal_review,bakeoff_plan}.py`,
additive extensions of `approvals.py` / `service.py` / `offline_load.py` / `policy.py` / `inspection.py`;
CLI `ml/scripts/acquire_base_model.py` (new subcommands) and `ml/scripts/bakeoff_plan.py`;
tests `ml/tests/test_bakeoff_*.py`; evidence `docs/aivo-model-program/evidence/cc-29/`.

### 5.1 Re-check the CURRENT upstream repository — metadata only, never weights

```bash
# HEAD vs pinned revision, listing with the LFS sha256 of every weight shard, small metadata /
# licence files hashed here, config/tokenizer/index facts, drift against the record, cross-check
# against the acquired snapshot. --write merges the `upstreamRecheck` block into the record.
python3 ml/scripts/acquire_base_model.py recheck-upstream --all \
  --out docs/aivo-model-program/evidence/cc-29/upstream-recheck --write
python3 ml/scripts/acquire_base_model.py validate-registry        # closed allowlists, provenance, pairing
```

The client refuses `*.safetensors` (and any pickle/archive/executable shape) structurally — there is no
code path that downloads a weight file. A moved upstream HEAD is RECORDED as drift, never followed: the
pin changes only by a reviewed edit of the record. `validate-registry` refuses an invented
`architectureFamily` (must be a `model_type` on `MODEL_TYPE_ARCHITECTURES`, traceable to a config.json
read at the pinned revision), an unsupported architecture class, a target module outside
`LORA_TARGET_MODULE_ALLOWLIST` (parity with the training map is test-pinned), a record that asserts a
snapshot id / weights digest / reviewed licence, a mutable revision, a non-reciprocal pairing, and
`adaptVisionTower: true` (the vision tower is frozen by default everywhere).

Target-module coverage is computed from the checkpoint's OWN tensor names in the safetensors index
(metadata). Finding recorded on the Qwen3.5-9B records: only 8 of 32 language-model layers carry
`q/k/v/o_proj`; 24 are Gated DeltaNet linear-attention blocks a bare-name target list never touches.

### 5.2 Separation of duties on the ladder

`approve` is now the GOVERNED path (`apply_approval_governed`): the reviewer may not be acquisition
tooling (`cli:`/`bot:`/`agent:`/`svc:`/`ml/…` identities), the human who ran the acquisition
(`--operator`, recorded as `acquiredByOperator` inside the signed snapshot), the snapshot signer, or a
reviewer who already signed another rung of the same snapshot. Every consumer (bake-off planner,
training admission, `verify-ladder`) RECOMPUTES the ladder with `verify_ladder`: a ladder assembled
through the mechanical `apply_approval` with one reviewer on two rungs is stopped at the duplicate, a
document that declares a state its valid chain does not reach is reported, and without the program key
the honest state is `BLOCKED_REAL_ENV` (never trusted).

```bash
python3 ml/scripts/acquire_base_model.py acquire … --operator <your id>      # recorded; you may not approve it
python3 ml/scripts/sign_approval.py --record ml/approvals/<slug>/02-legal.json --snapshot ml/approvals/<slug>/00-snapshot.json
python3 ml/scripts/acquire_base_model.py approve --snapshot … --record … --out …   # governed
python3 ml/scripts/acquire_base_model.py verify-ladder --snapshot ml/approvals/<slug>/00-snapshot.json \
  --registry-record ml/acquisition-candidates/<slug>.json
```

A signed REJECTION (`toState: rejected`, any of the four review kinds, from any rung) is terminal: nothing
advances from it, the registry record may carry `approvalState: rejected`, and `acquire` refuses a
rejected candidate BEFORE any byte moves (a listing is never requested); the bake-off planner excludes
it; training admission refuses it whatever a snapshot document claims.

**How `acquire` resolves the candidate (review fix, 2026-09-02).** The shipped CLI resolves the candidate
document against EVERY committed registry record by `candidateSlug` AND by `modelRef` AND by the upstream
repository name at any revision, case-insensitively (`candidate_registry.resolve_registry_record`). A
rejected record reached any of those ways refuses (`candidate-rejected:<slug>:matched-by-slug|modelRef|repository`)
— re-submitting a rejected candidate under a fresh slug, a fresh revision or `hf:acme/tiny` instead of
`hf:Acme/Tiny` changes nothing. A candidate that matches NO record is refused
(`candidate-not-in-registry`): an unregistered candidate is never acquired. An existing
`ml/approvals/<slug>/00-snapshot.json` (`--approvals-dir`) has its ladder recomputed and a signed rejection
rung there refuses too (`candidate-rejected-by-ladder`). Every refusal is written as a failed acquisition
receipt and no listing is requested (`test_cli_acquire_refuses_a_rejected_candidate_reached_through_any_identity`,
`test_cli_acquire_refuses_an_unregistered_candidate`,
`test_cli_acquire_refuses_a_prior_signed_rejection_in_the_approvals_tree`;
`evidence/cc-29/cli/acquire-*-refused.json`).

### 5.3 Offline load — two loaders, one honest document

`verify-offline --full` runs the transformers loader AND a transformers-free structural loader in the
same socket-disabled subprocess (network refusal is PROBED; a harness whose probe does not raise is a
FAIL). The structural loader proves config (no `auto_map`/`trust_remote_code`, a `model_type`),
`tokenizer.json` through the `tokenizers` library, every indexed tensor from every shard (no extra, no
missing, decoded), and the sidecar manifest — with a pickle/archive/executable beside the weights or a
symlink refused. It runs in CI on a tiny synthetic model; the transformers load of a REAL candidate is
`BLOCKED_REAL_ENV` wherever transformers is absent and must run on the Pod.

### 5.4 Environment truth (2026-09-02)

| item | status | notes / operator action |
|---|---|---|
| Upstream recheck of all four records | PASS | live metadata only, no weights; re-run §5.1 before any acquisition |
| Acquisition refuses a rejected candidate under ANY identity, an unregistered candidate, and a prior signed rejection | PASS | CLI planted-defect tests + `evidence/cc-29/cli/acquire-*-refused.json` (synthetic registry, synthetic key) |
| Committed ladders (`ml/approvals/*/00-snapshot.json`) | HOLD | the snapshot documents are UNSIGNED and one identity signed both rungs: re-acquire on the Pod with the program key (`--operator`), re-sign security by reviewer A, legal by reviewer B (distinct); `verify-ladder` must report `distinctReviewers: true`, no structural issues |
| Ladder signature verification here | BLOCKED_REAL_ENV | no `AIVO_TRAINING_RECEIPT_KEY_V<N>` in this environment |
| Real candidate offline load | BLOCKED_REAL_ENV | `verify-offline --cache-dir /models/<slug>/<revision> --load-weights --full` on the Pod (the report names the snapshot by its redacted `<snapshot-root>/<org>/<name>/<revision>` identity, never a host path) |
| Rejected candidate cannot be trained through an alternate path | PASS (machinery) | acquisition, the bake-off planner and `training_admission` refuse a signed rejection, and `run_qlora` (`ml/src/aivo_ml/training/qlora.py`) now calls `training_admission(registry_record, snapshot_document, keyring)` on the run inputs before release authority, preflight, any import of torch/peft or any weight load; a rejected, forged, evidence-less or other-bytes candidate gets one signed `refused` receipt with `training-admission:<issue>` and the verdict rides on every run-inputs receipt (`ml/tests/test_qlora_training_admission.py`) |
| Third comparator | HOLD | the reviewed `qwen3` entries now exist in both maps (`ARCHITECTURE_TARGET_MODULE_CANDIDATES` / `LORA_TARGET_MODULE_ALLOWLIST` and `MODEL_TYPE_ARCHITECTURES`, parity test-pinned) and the draft record in `evidence/cc-29/third-comparator/` validates; Qwen/Qwen3-8B-Base is still NOT registered — `register-intent` + `recheck-upstream` with a pinned revision remain a human-initiated step |
