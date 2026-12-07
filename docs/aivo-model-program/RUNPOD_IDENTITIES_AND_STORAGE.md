# RunPod Identities, Immutable Storage, Rotation, Backup, DR and Termination (CC-03)

- **Base SHA (audited):** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Code (enforced, not described):** `infra/runpod/aivo_runpod/config.py`
  (`PRINCIPALS`, `OBJECT_KEY_LAYOUT`, `PortPolicy`, `SpendControls`,
  `DeploymentConfig.validate` / `validate_for_execute`,
  `validate_deployment_set`, `validate_object_storage_policy`),
  `sync.py` (strict loader, `verify`, idempotent `sync`), `storage.py`
  (write-once content-addressed store, persistence probe),
  `lifecycle.py` (`create` is execute mode), `scripts/deploy.py`
- **Declared policy (verified against the code by tests):**
  `infra/k8s/model-serving/object-storage-policy.json` (v2),
  `infra/k8s/model-serving/supply-chain-record.json` (v2, `trainingImage`)
- **Evidence:** `docs/aivo-model-program/evidence/cc-03/` —
  `identity-matrix.json`, `rendered-config-digests.json`,
  `artifact-digests.json`, `verification.md`
- **Status:** identity model, key layout and refusals are implemented and
  proven with local fakes. **No image built, no digest resolved, no secret
  provisioned, no Pod created** — those remain `BLOCKED_REAL_ENV`.

## 1. Four principals, never shared

| Principal | Held secrets (NAMES) | Object access | Granted to | Control plane |
|---|---|---|---|---|
| `aivo-model-training-rw` | `AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY`, `AIVO_TRAINING_OBJECT_STORE_SECRET_KEY`, `HF_TOKEN` (acquisition only), `AIVO_GHCR_READ_TOKEN` (read:packages only — the Pod verifies its own image digest against the registry) | **rw** on every object class (write-once) | `training` Pods | no |
| `aivo-model-inference-ro` | `AIVO_MODEL_OBJECT_STORE_ACCESS_KEY`, `AIVO_MODEL_OBJECT_STORE_SECRET_KEY`, `AIVO_RUNTIME_PROXY_TOKEN`, `AIVO_VIDEO_RUNTIME_TOKEN` (video only), `AIVO_SERVICE_ASSERTION_KEY_V*`, `AIVO_CACHE_SALT_SECRET`, `AIVO_SERVING_RECEIPT_KEY_V*` | **ro** on base-snapshots, adapters, export-bundles, receipts, scorecards, rollback-targets; **none** on raw-sources, released-shards, checkpoints | `inference` Pods and the ONE cache synchronizer | no |
| `aivo-receipt-signing` | `AIVO_TRAINING_RECEIPT_KEY_V*` | none | `training` Pods + operator host (lifecycle receipts) | no |
| `aivo-deploy-control` | `AIVO_RUNPOD_API_KEY` | none | **never a Pod** (operator/CI only) | yes |

Enforced refusals (`DeploymentConfig.validate`, every deployment):

- `principal-missing-or-unknown`, `principal-workload-mismatch`;
- `serving-principal-has-write-access` — an inference deployment can never
  hold a principal with `rw` anywhere;
- `secret-not-held-by-principal:<name>` — a deployment references only its
  principal's secrets (training may also reference the receipt-signing
  key); the serving replica therefore **cannot** hold
  `AIVO_TRAINING_RECEIPT_KEY_V<N>`;
- `control-plane-secret-in-pod` — `AIVO_RUNPOD_API_KEY` never rides in a Pod;
- `secret-value-in-env`, `secret-value-inlined`, `secret-value-in-secret-ref`
  and, at load, `plaintext-secret-in-template` / `unknown-config-keys` —
  a template carries NAMES only.

Enforced across the deployment set (`validate_deployment_set`):
`shared-principal-across-workloads`, `shared-secret-across-workloads`
(object-store / control / runtime classes) and
`shared-signing-key-across-workloads` (a symmetric MAC key held by both
training and serving would let a compromised replica forge a `completed`
training receipt), plus duplicate names / idempotency keys.

### 1a. Serving receipt key — how the runtime keeps working

`ml/runtime/startup_validation.py` signs its replica receipt with the
keyring loaded from `AIVO_TRAINING_RECEIPT_KEY_V<N>` and marks the replica
**not ready** without it. The inference templates therefore deliver the
**serving** key material under that env var name:
`{"envVar": "AIVO_TRAINING_RECEIPT_KEY_V1", "secretName": "AIVO_SERVING_RECEIPT_KEY_V1"}`.
The runtime is unchanged; the key bytes differ; a replica receipt cannot
verify against the training keyring and vice versa.

**Finding (owner: k8s/model-serving) — RESOLVED.** The k8s serving plane
mounted `aivo-model-signing/receiptKeyV1` (the training keyring) into every
replica. All nine sites now take the prescribed split — a distinct
`aivo-serving-signing` Secret, key `receiptKeyV1`, under the same env var
name — across `inference-replicas.yaml` (2), `dual-model-pools.yaml` (6: both
ADR 0024 pools, which post-date the original finding) and `model-cache.yaml`
(1, the ONE cache synchronizer). `ml/tests/test_startup_gate_deploy_wiring.py`
`test_serving_plane_never_binds_the_training_signing_secret` is the
planted-defect proof.

**Operator action before any k8s serving deploy:** create the
`aivo-serving-signing` Secret (key `receiptKeyV1`) holding the
`AIVO_SERVING_RECEIPT_KEY_V1` material, and grant the serving
ServiceAccounts read on it ONLY — they must lose read on
`aivo-model-signing`. A replica receipt signed with the serving key does not
verify against the training keyring, which is the point.

## 2. Immutable, content-addressed, write-once object keys

| Class | Template | Writers | Readers |
|---|---|---|---|
| raw-sources | `raw-sources/{source_id}/{sha256}/{filename}` | training-rw | training-rw |
| released-shards | `released-shards/{dataset}/{manifest_sha256}/{sha256}/{filename}` | training-rw | training-rw |
| base-snapshots | `snapshots/{model_id}/{revision 40\|64 hex}/{filename}` | training-rw | training-rw, inference-ro |
| checkpoints | `checkpoints/{campaign_id}/{run_id}/step-{step}/{sha256}/{filename}` | training-rw | training-rw |
| adapters | `adapters/{adapter_name}/{sha256}/{filename}` | training-rw | training-rw, inference-ro |
| export-bundles | `export-bundles/{model_id}/{version}/{sha256}/{filename}` | training-rw | training-rw, inference-ro |
| receipts | `receipts/{kind}/{sha256}.json` | training-rw (signed by receipt-signing) | training-rw, inference-ro |
| scorecards | `scorecards/{scorecard_id}/{sha256}.json` | training-rw | training-rw, inference-ro |
| rollback-targets | `rollback-targets/{deployment}/{sha256}.json` | training-rw (release authority) | training-rw, inference-ro |

Rules (`validate_object_key`, `storage.enforce_put`):

- every key embeds the content digest (or an immutable revision); a
  segment named `latest`, `current`, `main`, `head`, `master`, `newest`,
  `stable`, `dev` or `tmp` is refused; traversal and whitespace are refused;
- `put` refuses a key outside the layout, a key whose embedded digest does
  not match the bytes, a principal without write access, and an overwrite
  with different bytes (**write-once**); a re-put of identical bytes is an
  idempotent no-op; `get` verifies the digest of what it downloaded and
  deletes a mismatch;
- the declared policy file must agree with the code
  (`validate_object_storage_policy`, tested with planted defects).

## 3. Execute mode (what a real `create` / `sync --execute` refuses)

`validate_for_execute` = `validate` + `execute-refused:` for: null / empty
digest, `latest`, tag-only reference, full reference instead of a bare
digest, malformed digest, the all-zero **placeholder** digest (image and
model), missing `snapshotObjectKey`, image repository outside
`APPROVED_IMAGE_REPOSITORIES`, repository/workload mismatch. `plan` still
refuses unpinned digests; `verify --allow-unpinned` is the CI template gate
(null digests alone pass, anything else fails). `sync --execute` is
additionally refused without `AIVO_RUNPOD_API_KEY` (`blocked_real_env`,
exit 2, operator command printed) and reports immutable drift
(`imageName`, `gpuTypeId`, `gpuCount`, `cloudType`, `volumeMountPath`) as
`refused` — identity is never mutated in place; roll a new deployment.

```bash
python3 infra/runpod/scripts/deploy.py verify --all --allow-unpinned \
  --expected-digests docs/aivo-model-program/evidence/cc-03/rendered-config-digests.json
python3 infra/runpod/scripts/deploy.py verify --all --allow-unpinned --base-sha <audited base SHA> --write-digests \
  docs/aivo-model-program/evidence/cc-03/rendered-config-digests.json   # after any template change; git HEAD is recorded separately as runHeadSha
python3 infra/runpod/scripts/deploy.py sync --config infra/runpod/deployments/aivo-ali-training-a100.json            # pure diff
python3 infra/runpod/scripts/deploy.py sync --config infra/runpod/deployments/aivo-ali-training-a100.json --execute  # create-if-absent, no-op if in sync
```

## 4. Image pinning and supply chain

`docker/Dockerfile.ali-training`: base pinned by the REVIEWED digest
(pytorch 2.8.0-cuda12.8-cudnn9-runtime, `sha256:417bd75d…`, commit 3605d41b;
the supply-chain lane builds from the repo variable
`AIVO_TRAINING_BASE_IMAGE_DIGEST`, which run 34006818862 shows resolving to
this same digest — CI does not cross-check the two, so a variable rotation
must be mirrored in the ARG line), `ml/requirements-adaptation.txt` pinned
exactly, offline
(`HF_HUB_OFFLINE`, `TRANSFORMERS_OFFLINE`), `AIVO_TRUST_REMOTE_CODE=0`,
non-root 10001, no sshd/compilers, no weights/data/secrets, no `EXPOSE`.
The `model-intake-gpu-qualification` workflow's `training-image-supply-chain`
lane builds with the reviewed base digest, pushes, resolves the registry
digest, produces a CycloneDX SBOM (syft), a grype scan (fail on critical),
a keyless cosign signature and an SLSA provenance attestation, verifies
them, and emits `supply-chain-linkage.json` — only when
`AIVO_REGISTRY_TOKEN` and `AIVO_TRAINING_BASE_IMAGE_DIGEST` exist;
otherwise its preflight records `BLOCKED_REAL_ENV` and fails. The lane
holds itself to the image's rules: every `uses:` is pinned to a full
commit SHA (version in a comment) and syft/grype are installed from their
release tarballs verified against the sha256 recorded in the workflow
(`SYFT_SHA256` / `GRYPE_SHA256`, taken from the projects' published
`<tool>_<version>_checksums.txt`) — never `curl … | sh`. Record the
resulting digests into `supply-chain-record.json` (`trainingImage.*`) and
the template `imageDigest`, then regenerate the rendered-config digests.
On the Pod, `resolve_image_digest.py` then requires the digest-pinned
reference, the registry and the measured control-plane record to name the
same digest (`RUNPOD_POD_QUALIFICATION.md` §2 `image`). With the reviewed
base digest in `docker/Dockerfile.ali-training`, `dockerfile_posture` is
clean (`PASS`); should the pin ever revert to the all-zero PLACEHOLDER,
`dockerfile_posture` reports `base-image-placeholder-digest` and the image
step is `HOLD` on posture (never "clean"); any other posture issue is
`FAIL`. The digest check only honours a `FROM`/`ARG` line — a `@sha256:`
in a comment never counts.

## 5. Rotation and revocation runbook

1. **Which key:** object-store credentials rotate per campaign at minimum
   and immediately on suspicion; receipt keys rotate by **version**
   (`AIVO_TRAINING_RECEIPT_KEY_V2` added, `V1` kept for verification only,
   then removed after the retention window — the on-Pod probe matches
   `AIVO_TRAINING_RECEIPT_KEY_V<N>` by pattern, and flags **any**
   `AIVO_SERVING_RECEIPT_KEY_V<N>` on a training Pod, so a rotated Pod
   still qualifies and a rotated serving key still fails); `AIVO_RUNPOD_API_KEY`
   rotates per operator session (restricted, Pod-scoped where the account allows).
2. **Create the new secret** in RunPod Secrets / the approved secret
   manager under the SAME name (object-store) or the NEXT version (signing).
3. **Running job window:** `storage.py` reads credentials at **call time**;
   a rotation is picked up at the next checkpoint upload. RunPod injects
   secrets at Pod start, so a job that must survive rotation mid-run is
   restarted from its last checkpoint (`--phase post-restart` proves the
   volume; the smoke runner's `--resume-from` proves the job — `CC02-H1`).
4. **Revoke the old material** at the provider; the next call with the old
   material must FAIL with a receipt (`ObjectStoreUnavailable` /
   `StorageRefused`), never a silent skip.
5. **Prove it:** wrong-scope (`--principal aivo-model-inference-ro` writing
   a checkpoint → `principal-may-not-write`), expired/revoked (old key →
   provider 403 → `FAIL` receipt), replay (re-put of a modified object →
   `write-once-violation`), missing secret (`ObjectStoreUnavailable` →
   `BLOCKED_REAL_ENV`) — the first and last are unit-tested; on the Pod the
   §9 step derives wrong-scope / replay / tamper / mutable-key refusals
   from the storage self-test and the credentialed round trip
   (`security-identity-checks.json` `podChecks.scopeReplayTamperRefusals`).
6. Record the drill in `object-storage-policy.json`
   `rotationAndRevocation.tested` as
   `{"drilledAtUtc": "<UTC>", "checks": {"expiredOrRevokedKeyRefused": true,
   "wrongScopeRefused": true, "replayRefused": true, "missingSecretRefused": true,
   "rotationWindowHandledByRunningJob": true}, "receiptDigests": ["sha256:…"]}`
   — the §9 step validates it (`podChecks.rotationRevocationDrill`):
   `null` is `HOLD`, a future date / a check that is not `true` / a missing
   receipt digest / a credential shape or IP in the record is `FAIL`
   (`RUNPOD_POD_QUALIFICATION.md` §7).

### 5a. Operator checklist — run the pending rotation AS the drill

**Status (2026-09-09, commit `8790309e`): the drill IS recorded.**
`rotationAndRevocation.tested` carries `drilledAtUtc`
`2026-09-09T14:02:21Z`, all five checks `true` and four `sha256:` receipt
digests, so the §9 `rotationRevocationDrill` check no longer HOLDs. The
receipts themselves are operator-held outside the repository — only their
digests are committed (no key material, no IP, no Pod id), so the record is
an operator attestation that steps 1, 2, 5 and 6 below were carried out; the
repository can verify the record's shape, never re-derive the drill.

Two items in this checklist produce **no receipt** and are therefore still
attested only by the operator, not evidenced here: **step 3** (a new
restricted, Pod-scoped control-plane key, revoking the exposed
account-scoped one) and **step 4** (the ghcr PAT rotation). Confirm both
before treating the 2026-09-06/07 exposure as closed.

The checklist below stays as the procedure for the NEXT rotation. The debt
it was originally written against: the RunPod account API key, the
object-store access/secret pair and the registry (ghcr) token used in the
2026-09-06/07 qualification sessions were exposed in chat / terminal
history, and the RunPod console secrets
`AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY` / `_SECRET_KEY` held STALE values
(the Pod-injected pair failed with `SignatureDoesNotMatch`). One human
session clears both debts — nothing below is agent-runnable:

1. **Object-store pair:** create a new access/secret pair for the training
   principal (`aivo-model-training-rw`, write-once permissions only —
   §1); update the RunPod console secrets under the SAME names; keep the
   old pair alive for step 5, then revoke it.
2. **Receipt key:** already rotated (`_V2` active, `_V1` verification-only
   since 2026-09-06) — record the version numbers, nothing to create.
3. **Control-plane key:** create a new RESTRICTED, Pod-scoped
   `AIVO_RUNPOD_API_KEY` for the operator host; revoke the account-scoped
   key that was exposed. It never enters a Pod (`FORBIDDEN_ON_TRAINING_POD`).
4. **Registry token:** rotate the ghcr PAT used for the image push; revoke
   the exposed one.
5. **Prove the refusals, keep the receipts** (each produces a signed
   receipt — record its `sha256:` in `receiptDigests`):
   - `expiredOrRevokedKeyRefused`: with the OLD object-store pair, one
     checkpoint upload (`storage_persistence_test.py --phase round-trip`)
     → provider 403 → `FAIL` receipt, never a silent skip;
   - `wrongScopeRefused`: `--principal aivo-model-inference-ro` writing a
     checkpoint → `principal-may-not-write`;
   - `replayRefused`: re-put of a modified object under an existing key →
     `write-once-violation`;
   - `missingSecretRefused`: the pair unset → `ObjectStoreUnavailable` →
     `BLOCKED_REAL_ENV`;
   - `rotationWindowHandledByRunningJob`: a job restarted from its last
     checkpoint after the rotation (`--phase post-restart`) resumes and
     uploads with the NEW pair.
6. Record `rotationAndRevocation.tested` (schema in §5.6 / `RUNPOD_POD_
   QUALIFICATION.md` §7) with `drilledAtUtc` = the UTC of step 5, every
   check `true`, and the receipt digests — no key material, no IP, no
   Pod id. Validate before committing:
   `python3 infra/runpod/scripts/qualification_steps.py operator-records`
   (exit 0 once the drill and the egress posture are both recorded and
   signed; 3 while either is pending; 1 if either is malformed).

## 6. Backup

- The **authoritative copy** of every artifact is the object store
  (versioning + ≥365-day retention + SSE required; provisioning state is
  `null` = `BLOCKED_REAL_ENV` in the policy file).
- Pod storage is a cache / active workspace. Every checkpoint, adapter,
  export bundle, receipt and scorecard is uploaded under its
  content-addressed key **before** termination (`storage.py`); the write-once
  layout makes a backup a no-op copy that can never overwrite.
- Backup check = `storage_persistence_test.py --phase round-trip` into a
  clean directory: the digest must match.

## 7. Disaster recovery

| Loss | Recovery |
|---|---|
| Pod terminated / network volume lost | recreate with `deploy.py sync --execute` (idempotent), `sync_model_cache.py sync` the base snapshot from the store, download the last uploaded checkpoint under its `checkpoints/…` key, resume; at most the work since the last uploaded checkpoint is lost |
| Object corruption on the volume | detected by `verify_probe_object` / `verify_cache` (digest mismatch); re-download from the store |
| Object-store region loss | the store's versioning/retention + the provider's replication (declared, `null` until provisioned); a restore drill is `round-trip` on a **different host** (`backupAndDisasterRecovery.restoreDrill`), owner `ml-platform-engineer` |
| Secret compromise | §5; revoke, rotate, re-run the persistence round trip with the new material |
| Registry loss | the image digest + SBOM + provenance in `supply-chain-record.json` and the cc-03 bundle let the image be rebuilt reproducibly from the pinned base digest and pinned requirements |

No artifact may exist only inside RunPod; the cache is always
reconstructable (`restorePath` in the policy file).

## 8. Pod termination runbook (training Pod is temporary by design)

1. `python3 infra/runpod/scripts/storage_persistence_test.py --phase round-trip …` for the final checkpoint/adapter/export bundle — every upload receipted; **refuse to proceed** on any `FAIL`.
2. Confirm the signed `completed` (or `cancelled`) training receipt and the qualification summary are uploaded under `receipts/…` and copied into the private evidence store; commit only the redacted bundle.
3. `python3 infra/runpod/scripts/deploy.py drain --config <template> --pod-id "$AIVO_POD_ID" --state-dir "$AIVO_PRIVATE_EVIDENCE_DIR/runpod-state"` (an inference replica additionally needs `--balancer-urls <url,url>`, every balancer replica, with `AIVO_BALANCER_ADMIN_TOKEN` exported) then `terminate` (both write signed lifecycle receipts to `$AIVO_PRIVATE_EVIDENCE_DIR/runpod-receipts` — **outside** the repository; `deploy.py` refuses a receipts or state directory inside the tree and refuses a real operation without one. A receipt and the CLI output carry only the allowlist projection of the Pod record — name, statuses, cloud type, data center, GPU type/count, hourly cost, image digest — never the Pod id, public IP, SSH/public ports or endpoints; `--pod-id` comes from `AIVO_POD_ID` with shell history disabled, never pasted into Git). `drain` STOPS the Pod (`desiredStatus == EXITED`) and never resumes it; a `hold` (in-flight work still pending after the bounded wait) is resumed with the same command.
4. Verify with `inspect` that `desiredStatus == TERMINATED`; note the wall-clock and cost in `cost-lifecycle-evidence.json`.
5. Revoke the Pod's credentials (§5) — the object-store keys the Pod held are dead after termination.
6. Confirm the idle-shutdown / watchdog stop controls were observed
   (`spendControls` in the template; observed behaviour in the cost record and the watchdog receipt).

## 10. Storage bindings, atomic evidence writes, drain, budget and watchdog (C03 / C04)

- **Code:** `infra/runpod/aivo_runpod/storage_bindings.py` (`StorageBinding`,
  `validate_storage_bindings`, `verify_storage_before_create`, `cache_prefix_issues`),
  `storage.py` (`S3ArtifactStore.head/put`, `StorageAccessClass`, `store_for`,
  `recreate_verification`), `cache_sync.py` (`seal_cache_dir`, `verify_sealed_cache`,
  `serving_uid_cannot_write`), `drain.py`, `budget.py`, `watchdog.py`,
  `client.py` (protocol: `create/get/list/stop/start/delete`, volumes, quotes — no
  `update_pod`; the SDK/v1 lane is retired), `scripts/watchdog.py`.
- **Declared policy (verified by tests):** `object-storage-policy.json` v3
  (`storageBindings`, `accessClasses`, `atomicWrites`).

### 10a. Storage bindings (every template)

Each template declares `storageBindings`: `purpose` (`weights-cache` |
`checkpoint-staging` | `authoritative-artifacts` | `evidence`), `kind`
(`runpod-network-volume` | `s3-object-store`), `resourceId`, `dataCenterId`,
`capacityGb`, `mountPath`, `accessMode` (`ro` | `rw`), `principal`. Training
needs a `rw` `checkpoint-staging` volume **and** a SEPARATE `rw`
`authoritative-artifacts` object store (the bucket the env already names);
inference needs a `ro` `weights-cache` volume. The authoritative store is never
a RunPod volume; there is no Pod-local disk kind; the binding's DC must be the
Pod's DC; one network volume per Pod; a shared `rw` volume, or any volume shared
across workloads, is refused at the set level.

`resourceId: null` is the committed state — **per-DC volume ids are an external
input (owner: infra / account owner) and are never committed**. It is the
`storage-binding-resource-not-pinned:<purpose>` plan issue (allowed by
`verify --all --allow-unpinned`, like the null digests) and an
`execute-refused:` issue. Before any POST, `create` reads every network binding
back from the provider: missing (`storage-volume-missing`), wrong DC
(`storage-volume-wrong-dc`), undersized (`storage-volume-undersized`), wrong
owner (`storage-volume-wrong-owner`) refuse; a record that omits id/DC/size is
`unknown`, never verified. The POST carries the **exact** `networkVolumeId` —
never `volumeInGb`, never a bucket, never `RUNPOD_NETWORK_VOLUME_ID` /
`AIVO_OBJECT_STORE_BUCKET` from the environment (that fallback is deleted).
The spec also carries `volumeReadOnly` and a `storagePolicy` with
`providerEnforced: false` (RunPod does not enforce a read-only mount) and the
runtime env `AIVO_STORAGE_BINDINGS` (purpose / mount / mode; ids as sha256
fingerprints).

Reconciliation (`sync`) now reports a verdict per field — `verified` /
`mismatch` / `unknown`; a provider record that omits `imageName`, `gpuTypeId`,
`dataCenterId`, `networkVolumeId` or `cloudType` is `hold` (exit 3), never
"in sync".

### 10b. Read-only serving controls the runtime enforces

`sync_model_cache.py sync` refuses any prefix outside
`snapshots/ adapters/ pretrain-models/ export-bundles/` (no released shards, raw
sources, checkpoints or receipts in a shared cache), then seals the entry: files
0444, directories 0555 and a sealed manifest `<entry>.sealed.json`
(`sealedManifestDigest` in the receipt). Before load:

```bash
python3 infra/runpod/scripts/sync_model_cache.py verify --cache-dir /models/<entry> \
  --expected-digest sha256:… --sealed-manifest-digest <sealedManifestDigest>   # bytes + modes + no additions
python3 infra/runpod/scripts/sync_model_cache.py write-self-test --cache-dir /models/<entry>   # as uid 10001: every write refused; as root: not_applicable (says so)
```

### 10c. Atomic, verified evidence writes (RunPod S3 API has no Object Lock)

`S3ArtifactStore`: only a genuine 404/NoSuchKey/NotFound is absence; 401/403 is
`provider-refused:head` and a timeout `object-store-unreachable` — an error never
triggers an overwrite. `put` uses `IfNoneMatch="*"` where the endpoint supports
it (`conditional_writes=True`) and otherwise the catalog reservation
(`<key>.reservation.<uuid>.json`; earliest reservation wins; the loser refuses
`write-conflict`; reservations are never deleted); every commit is re-read and
its Content-Length + sha256 metadata verified. `store_for(<access class>,
<principal>)` binds one of `cache-sync` / `training-write` / `inference-read` /
`evidence-sign` to its principal (mismatch refused before a client exists; read
classes never put; `cache-sync` reads released model classes only).

Persistence proof on a **different** Pod (terminate-and-recreate on the same
volume, not stop/start): `--phase write` on Pod A, then on Pod B
`python3 infra/runpod/scripts/storage_persistence_test.py --phase recreate --checkpoint-dir /workspace/checkpoints --out <evidence>/storage-persistence.json`
(PASS needs the same digest AND manifest, a changed container instance AND a
changed hashed `RUNPOD_POD_ID`; same Pod id → HOLD).

### 10d. Drain, budget and watchdog (C04)

`drain` is an application state machine (`requested → admission-withdrawn →
inflight-settled | inflight-cancelled → stopped → (deleted)`), persisted after
every step under `--state-dir`: admission is withdrawn on **every** balancer
replica (`POST /admin/upstreams/<name>/drain`, header
`x-aivo-balancer-admin-token`, env `AIVO_BALANCER_ADMIN_TOKEN` read at call
time; one replica failing → `admission-partial`, refused, nothing stopped),
in-flight work is polled from `/healthz` until 0 or `--max-inflight-wait-seconds`
(then `--cancel-after-wait` or `hold`), then `stop_pod` — never `start_pod` —
and optionally `--delete-after-stop` for that id only. `update` always refuses
(`unsupported-update`): no in-place mutation is supported.

`create` / `sync --execute` require `--budget-ledger <ledger.json>` and — since
P09 — `--state-dir <state-dir>`, the durable funded-operation store that a
RESIDENT supervisor owns (full design: `RUNPOD_FUNDED_OPERATIONS.md`). The
order is: current price at or under `costCeilingUsdPerHour` and fresh
(`price-exceeds-ceiling`, `price-quote-stale`, `capacity-unavailable`) →
storage verification → a durable intent (name + `AIVO_IDEMPOTENCY_KEY` tag,
digests, limits, a FIXED shutdown deadline) and a reservation of ceiling ×
`maxRunHours` (+ storage estimate) under the ledger's `aggregateCapUsd` →
the supervisor's acknowledgment of that exact operation → ONE POST (a 5xx or
lost response is POTENTIALLY APPLIED and is reconciled by name + tag over the
provider's visibility window; a single empty read proves nothing) → every
identity, data-center, volume and price property POSITIVELY observed (an
unknown quarantines like a mismatch) → a quarantined Pod is stopped + deleted
and its reservation stays HELD until the stop is verified, then SETTLED at the
accounted spend — never released. A watchdog lease is recorded in the receipt
but never admits a create (`supervisor-ack-required`). Receipts carry
`requestedSpendUsd` / `estimatedSpendUsd` / `accruedUsd` / `settledUsd` /
`measuredSpendUsd` and `providerCapGuaranteed: false` — RunPod guarantees no
cap; the supervisor is the control.

The supervisor and the per-Pod watchdog run on the operator host, never on the
Pod (both refuse when `RUNPOD_POD_ID` is set) and never inside the job that
dispatches the create; their state survives their own death (supervisor
takeover with a fencing generation; watchdog `resume`). Runtime and spend are
anchored on the provider's `createdAt`, so a lost state file or a recreated
lease never resets a Pod's maximum runtime or accumulated spend.

```bash
export AIVO_PRIVATE_EVIDENCE_DIR=<outside-the-repo> AIVO_RUNPOD_API_KEY=…
STATE="$AIVO_PRIVATE_EVIDENCE_DIR/runpod-state/funded"; LEDGER="$AIVO_PRIVATE_EVIDENCE_DIR/budget-ledger.json"
# once, on the operator host (a service with restart-on-failure; see RUNPOD_FUNDED_OPERATIONS.md):
python3 infra/runpod/scripts/deploy.py supervisor run --state-dir "$STATE" --budget-ledger "$LEDGER" --interval-seconds 30
# from the dispatching shell/job (a DIFFERENT process):
python3 infra/runpod/scripts/deploy.py create --config <template> --state-dir "$STATE" --budget-ledger "$LEDGER" --aggregate-cap-usd <approved cap>
python3 infra/runpod/scripts/deploy.py supervisor status --state-dir "$STATE" --budget-ledger "$LEDGER"
python3 infra/runpod/scripts/deploy.py supervisor alerts --state-dir "$STATE"            # exit 3 while anything is unresolved
python3 infra/runpod/scripts/deploy.py supervisor shutdown --state-dir "$STATE" --operation-id <op-…>
# the per-Pod watchdog (idle detection from a heartbeat file) still runs alongside:
python3 infra/runpod/scripts/deploy.py watchdog run --config <template> --state-dir "$STATE/wd" --pod-id "$AIVO_POD_ID" \
  --activity-file <heartbeat.json> --budget-ledger "$LEDGER" --interval-seconds 60        # deadline / idle / spend / crash → drain → verified cleanup → signed receipt
python3 infra/runpod/scripts/deploy.py watchdog resume --config <template> --state-dir "$STATE/wd" --pod-id "$AIVO_POD_ID"   # after a watchdog restart (runtime stays anchored on the provider clock)
python3 infra/runpod/scripts/deploy.py budget status --budget-ledger "$LEDGER"
```

Rehearsal without spend: every command above accepts `--fake` (an in-memory
control plane that owns the declared resources and quotes at the ceiling; every
quote is labelled `fake:` in the receipt and is never qualification evidence).

## 9. What stays BLOCKED_REAL_ENV / HOLD

- image build, digest resolution, SBOM/scan/provenance/signature
  (no registry credential, no builder);
- secret provisioning, rotation drill, restore drill (no object store);
- the egress posture: RunPod gives a Pod no way to deny outbound traffic
  (no `CAP_NET_ADMIN`, no user namespace, no NetworkPolicy equivalent), so
  the §9 `outboundDenyByDefault` check is `HOLD` until the program owner
  signs `infra/k8s/model-serving/egress-posture.json`
  (`RUNPOD_POD_QUALIFICATION.md` §7) — never PASS by itself;
- Pod creation / sync (no `AIVO_RUNPOD_API_KEY`);
- k8s replica mount of the training receipt key (§1a finding, other owner).
