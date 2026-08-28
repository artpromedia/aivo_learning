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
