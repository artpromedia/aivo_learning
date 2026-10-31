# RunPod Deployment Runbook

- **Starting commit (Prompt 03 branch base):** `40a4a45b2e4608006a5083b8aedecae150ab0a2d`
- **Code:** `infra/runpod/` (typed config, official-SDK client + local fake,
  fail-closed lifecycle, cache synchronizer), `infra/k8s/model-serving/`
- **Status:** implemented and proven against local fakes (45 + 87 tests
  after CC-02/CC-03). **No RunPod resource has been created** — no API key,
  no object-store credentials, no GPU in this environment
  (`BLOCKED_REAL_ENV`).
- **CC-02 / CC-03 (2026-09-01):** four separate workload principals,
  immutable content-addressed object keys, execute-mode digest refusals,
  idempotent `verify` / `sync`, the training image and its supply-chain
  lane, and the executable Pod qualification — see
  [`RUNPOD_IDENTITIES_AND_STORAGE.md`](./RUNPOD_IDENTITIES_AND_STORAGE.md)
  and [`RUNPOD_POD_QUALIFICATION.md`](./RUNPOD_POD_QUALIFICATION.md).

## 1. Product decision (enforced in types, not prose)

| Cloud type | Use |
|---|---|
| **Secure Cloud Pods** | **The only approved type** for learner traffic, the initial 8–9B inference deployment, and single-GPU training experiments. |
| Community Cloud | Refused for learner traffic. |
| Instant Clusters | Refused for the initial 8–9B inference deployment. Revisit only when a measured workload requires multi-node distributed training or a model that cannot fit one supported GPU. |
| Reserved Clusters | Refused before measured sustained demand. |

`DeploymentConfig.validate()` returns `cloud-type-not-approved:<type>` with
the reason for anything but `SECURE_CLOUD` — a non-approved deployment
cannot even be planned.

## 2. GPU profiles — qualified, none permanent

Qualified: `rtx-6000-ada-48gb`, `l40s-48gb`, `a100-pcie-80gb` (extend
`GPU_PROFILES` for another approved Secure Cloud SKU).

**Hypotheses, recorded as unproven** (`DEPLOYMENT_HYPOTHESES`,
`proven: false`):
- inference — *two independent 48GB inference Pods*;
- training — *one temporary A100 PCIe 80GB Pod*.

The production GPU is selected by **cost per successful learner
interaction** (`load-tests/model-serving/cost_model.py`), never by raw
tokens/second and never by assumption.

## 3. Independent replicas

`aivo-ali-inference-a` and `aivo-ali-inference-b` are separate Pods /
Deployments with independent health, identity, image digest, snapshot
digest, adapter digests, startup verification, readiness + liveness
probes, draining (`preStop` + 120s grace), bounded queue, max concurrency,
admission control and rolling deployment. `gpu_count > 1` on an inference
workload is **refused** (`multi-gpu-inference-pod`): one multi-GPU process
must never simulate high availability.

## 4. Commands

```bash
# Dry-run plan (pure; never touches the control plane)
python3 infra/runpod/scripts/deploy.py plan \
  --config infra/runpod/deployments/aivo-ali-inference-a.json

# Create (idempotent by idempotencyKey; cost ceiling + replica cap enforced first)
unset HISTFILE; set +o history          # secrets and Pod ids never enter shell history
export AIVO_RUNPOD_API_KEY=…            # never committed, never logged
export AIVO_PRIVATE_EVIDENCE_DIR=<outside-the-repo>   # signed lifecycle receipts land in $AIVO_PRIVATE_EVIDENCE_DIR/runpod-receipts;
                                                       # a receipts dir inside the repository, or a real operation without one, is refused (exit 4)
# C04/P09: execute admission needs a budget ledger AND a RESIDENT supervisor that owns the durable
# operation store and acknowledges the exact operation before the POST (price quote <= ceiling,
# storage verified, intent + reservation under the aggregate cap, one POST, ambiguous outcomes
# reconciled, positive post-create observation). A watchdog lease never admits a create.
# On the operator host (separate process, restart-on-failure; RUNPOD_FUNDED_OPERATIONS.md):
python3 infra/runpod/scripts/deploy.py supervisor run --state-dir "$STATE" --budget-ledger "$LEDGER"
python3 infra/runpod/scripts/deploy.py create   --config …/aivo-ali-inference-a.json --state-dir "$STATE" --budget-ledger "$LEDGER" --aggregate-cap-usd <approved cap>
python3 infra/runpod/scripts/deploy.py inspect  --config …/aivo-ali-inference-a.json --pod-id "$AIVO_POD_ID"
# drain = withdraw admission on EVERY balancer replica, wait (bounded) for in-flight work, then stop_pod;
# never resume; state persisted under --state-dir so `deploy.py drain … --resume` recovers after a crash
python3 infra/runpod/scripts/deploy.py drain    --config …/aivo-ali-inference-a.json --pod-id "$AIVO_POD_ID" \
  --balancer-urls <balancer-1,balancer-2> --state-dir "$STATE/a" --max-inflight-wait-seconds 300
python3 infra/runpod/scripts/deploy.py terminate --config …/aivo-ali-inference-a.json --pod-id "$AIVO_POD_ID"
# Output and receipts carry the ALLOWLIST projection of the Pod record (name, statuses, cloud type,
# data center, GPU, hourly cost, image digest) — never the Pod id, public IP, SSH/public ports or endpoints.

# Rehearse the whole lifecycle with the in-memory control plane (inline REHEARSAL supervisor)
python3 infra/runpod/scripts/deploy.py create --config … --fake --state-dir <tmp> --budget-ledger <tmp>/ledger.json --aggregate-cap-usd 500

# CC-03: verify (pure) and idempotent sync
python3 infra/runpod/scripts/deploy.py verify --all --allow-unpinned \
  --expected-digests docs/aivo-model-program/evidence/cc-03/rendered-config-digests.json
python3 infra/runpod/scripts/deploy.py sync --config …/aivo-ali-training-a100.json            # diff only
python3 infra/runpod/scripts/deploy.py sync --config …/aivo-ali-training-a100.json --execute  # refused unless pinned + credentialed; no-op when in sync

# Model cache: sync (the ONE writer) and verify (every hash from bytes)
python3 infra/runpod/scripts/sync_model_cache.py sync \
  --snapshot snapshots/aivo-educore/<40-hex> --cache-volume /models \
  --expected-digest sha256:… --region us
python3 infra/runpod/scripts/sync_model_cache.py verify \
  --cache-dir /models/<entry> --expected-digest sha256:…
```

Exit codes: `0` ok · `1` refused/failed · `2` `BLOCKED_REAL_ENV` (with the
exact operator command in the output).

`create` and `sync --execute` are **execute mode**: a null, placeholder
(all-zero), `latest` or tag-only image/model digest, a snapshot outside the
approved object-key layout, or an image outside the approved registry is
refused before any control-plane call.

### 4a. Stage repository code while the GPU is stopped

RunPod's S3 API does **not** support presigned URLs. Use header-signed
Boto3 requests; a failed presigned request does not prove credentials are
invalid. Network-volume S3 access does not require a running Pod.

The manual [repository upload workflow](../../.github/workflows/runpod-repository-upload.yml)
runs on a CPU runner, archives its exact `main` commit, and uses only
`AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY` and
`AIVO_TRAINING_OBJECT_STORE_SECRET_KEY`. It neither starts a Pod nor
executes training or production deployment. Dispatch after publishing the
workflow and helper to `main`:

```bash
gh workflow run runpod-repository-upload.yml --ref main
```

The [upload helper](../../infra/runpod/scripts/upload_repository.py) sends
1 MiB multipart chunks, retries transient transport failures, and retains
completed-part state outside the checkout. Completion requires a full
download whose SHA-256 matches the local archive, never an ETag or metadata
claim. Existing different bytes are refused, not overwritten.

Failed workflow runs retain private resume state for three days. Rerun at
the **same commit** with `resume_run_id` set to the failed run ID; a new
commit or different destination cannot reuse that state. For an operator
with training storage credentials securely configured:

```bash
git archive --format=tar.gz --output="$HOME/.aivo/repository.tar.gz" HEAD
python3 infra/runpod/scripts/upload_repository.py \
  --archive "$HOME/.aivo/repository.tar.gz" \
  --state "$HOME/.aivo/private-evidence/repository-upload.json"
```

Repeat the identical command to resume. Add `--abort` only to discard that
pending upload explicitly. Keep the private state until the upload succeeds
or is aborted; do not commit it. The verified result identifies the archive
object and source revision. Extract only after matching that digest, into
a new Pod directory; retain the previous tree and qualification evidence.
An uploaded archive is not Pod qualification or release authorization.

A one-shot measurement Pod (e.g. `ml/distill/run_edu_eval_serving.sh`)
seals its evidence as `evidence/<name>.tar.gz` plus a `.sha256` sidecar on
the same volume. Set `AIVO_EVIDENCE_STAMP` on the Pod to fix `<name>`
(`edu-eval-serving-<stamp>`), then fetch it with the manual
[evidence download workflow](../../.github/workflows/runpod-evidence-download.yml):

```bash
gh workflow run runpod-evidence-download.yml --ref main -f bundle_name=edu-eval-serving-<stamp>
```

The [download helper](../../infra/runpod/scripts/download_evidence.py) reads
only that pair, refuses a bundle whose bytes do not match the Pod-written
digest, and publishes it as a private 14-day artifact. Downloading registers,
binds or promotes nothing.

### 4b. Supervised inference startup and the real-GPU qualification (C08/C09)

The inference Pod's command is the image CMD — `python3 -m supervisor
--release-target /etc/aivo/release-target.json` — nothing else (no
`startup_validation then vllm serve` hand-off, no `start.sh`). Inputs: the
compiled release target (C01) and the signed snapshot document, mounted
read-only; the ingress token as the RunPod secret `endpoint.authRef` names
(`{{ RUNPOD_SECRET_… }}` → env; an unresolved reference refuses to start);
port **9090** exposed (HTTP proxy or TLS TCP), 8000 never. Readiness =
`GET /healthz` 200 with the token; liveness = `GET /ping`.

Real-GPU cold-start / restart qualification — **run only when authorized;
nothing is recorded until then**:

```bash
# on the Pod (authorized budgeted run; the pod id and token never leave the shell)
unset HISTFILE; set +o history
export AIVO_RUNTIME_INGRESS_TOKEN=…            # the value the release target names
T0=$(date +%s)
python3 -m supervisor --release-target /etc/aivo/release-target.json \
  --run-dir /var/run/aivo --startup-deadline-seconds 900 --ready-deadline-seconds 600 \
  > /var/run/aivo/supervisor.log 2>&1 &
until [ -f /var/run/aivo/ready ]; do sleep 5; kill -0 %1 || { echo "supervisor exited: $(tail -1 /var/run/aivo/supervisor.log)"; break; }; done
echo "cold-start-seconds=$(( $(date +%s) - T0 ))"
curl -s -H "x-aivo-runtime-token: $AIVO_RUNTIME_INGRESS_TOKEN" http://127.0.0.1:9090/healthz \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); print(json.dumps({k: d[k] for k in ("status","modelId","modelVersion","artifactDigest","bundleDigest","stage","readiness","loadedRuntime")}, indent=1))'
python3 /opt/aivo/infra/runpod/scripts/verify_bridge.py --pod-side --ingress-port 9090 --raw-port 8000
# restart drill: SIGTERM drains and exits 0; a second start while the pid file is fresh is refused (exit 6)
T1=$(date +%s); kill -TERM %1; wait %1; echo "drain-exit=$? drain-seconds=$(( $(date +%s) - T1 ))"
T2=$(date +%s); python3 -m supervisor --release-target /etc/aivo/release-target.json --run-dir /var/run/aivo > /var/run/aivo/supervisor-2.log 2>&1 &
until [ -f /var/run/aivo/ready ]; do sleep 5; kill -0 %1 || break; done; echo "restart-seconds=$(( $(date +%s) - T2 ))"
# evidence (redacted: names/status only): /var/run/aivo/startup-static.json, startup-report.json,
# supervisor*.log, the pod-side bridge record; then the cluster-side bridge record (RUNTIME_NETWORK_BRIDGE.md §3)
```

Record `cold-start-seconds`, `drain-seconds`, `restart-seconds`, the
`/healthz` identity and the two bridge records as the qualification
evidence. A local FakeEngine run is never this receipt.

## 5. Secrets (names only — never values) and principals (CC-03)

| Principal | Secret names |
|---|---|
| `aivo-deploy-control` (operator/CI only, never a Pod) | `AIVO_RUNPOD_API_KEY` |
| `aivo-model-training-rw` (training Pod) | `AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY` · `AIVO_TRAINING_OBJECT_STORE_SECRET_KEY` · `HF_TOKEN` |
| `aivo-receipt-signing` (training Pod + operator host) | `AIVO_TRAINING_RECEIPT_KEY_V<N>` |
| `aivo-model-inference-ro` (cache synchronizer + replicas) | `AIVO_MODEL_OBJECT_STORE_ACCESS_KEY` · `AIVO_MODEL_OBJECT_STORE_SECRET_KEY` · `AIVO_RUNTIME_PROXY_TOKEN` · `AIVO_SERVICE_ASSERTION_KEY_V<N>` · `AIVO_CACHE_SALT_SECRET` · `AIVO_SERVING_RECEIPT_KEY_V<N>` |

A deployment names ONE principal and may reference only its secrets
(training may add the receipt-signing key); training and serving can never
share a principal, an object-store credential or a signing key. A config
carrying a secret VALUE is refused (`secret-value-in-env`,
`plaintext-secret-in-template`), every returned control-plane record is
scrubbed of key-shaped material, and no receipt or evidence file may
contain a credential.

## 6. Storage

Authoritative artifacts live in the approved object store (versioning,
retention, SSE, content-addressed paths, immutable manifests, signed
receipts, access logging, **separate training and serving identities** —
`infra/k8s/model-serving/object-storage-policy.json`). RunPod network
storage / the `aivo-model-cache` PVC is a **serving cache only**: one
controlled synchronizer writes it, replicas mount it read-only, every
replica revalidates hashes before loading, a corrupt entry blocks
readiness, and the restore path is outside RunPod.

## 7. BLOCKED_REAL_ENV

No Pod created, no image built, no GPU measured. To unblock:
`gh secret set AIVO_RUNPOD_API_KEY`, `gh secret set
AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY` / `_SECRET_KEY` (training),
`gh secret set AIVO_MODEL_OBJECT_STORE_ACCESS_KEY` / `_SECRET_KEY`
(serving read), `gh secret set AIVO_REGISTRY_TOKEN` + `gh variable set
AIVO_TRAINING_BASE_IMAGE_DIGEST --body sha256:<reviewed>` (image supply
chain), `gh variable set AIVO_GPU_RUNNER_AVAILABLE --body true`, then run
the plan/verify/sync commands above, the qualification workflows, and
`infra/runpod/scripts/run_pod_qualification.sh` on the Pod
(`RUNPOD_POD_QUALIFICATION.md` §3).

## 8. Rotation / revocation, backup, disaster recovery, termination

See `RUNPOD_IDENTITIES_AND_STORAGE.md` §5 (rotation and revocation with the
running-job window), §6 (backup), §7 (disaster recovery) and §8 (Pod
termination runbook: final artifact sync → drain → terminate → revoke).

## 9. The resumable operator workflow (C12)

The commands in §4 are the building blocks; the ONE resumable workflow over them — plan,
preflight, materialize, qualify, train, resume, cancel, evaluate, export, register,
deploy-evaluation, promote, rollback, drain, cleanup, with durable state, idempotent side
effects, names-only missing-input reports and the four separate readiness results — is
`ml/scripts/model_program_ops.py`. Read `OPERATOR_WORKFLOW_RUNBOOK.md`; its `--fake` rehearsal
lane is what CI runs, and nothing it writes is qualification evidence.
