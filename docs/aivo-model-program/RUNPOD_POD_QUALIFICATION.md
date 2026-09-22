# RunPod Training-Pod Qualification (CC-02)

- **Base SHA (audited):** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Code:** `infra/runpod/scripts/run_pod_qualification.sh` (orchestrator),
  `qualify_pod.py` (§3 probe), `redact_pod_record.py` (§2 redaction),
  `storage_persistence_test.py` (§4), `resolve_image_digest.py` (§5),
  `qualification_steps.py` (§2, §6–§10, §12 summary), library
  `infra/runpod/aivo_runpod/{probe,redact,storage,imagedigest,qualification}.py`
- **Tests:** `ml/tests/test_runpod_qualification.py` (recorded outputs, fake
  store, planted secrets/identifiers, the shell script offline)
- **Status:** **`BLOCKED_REAL_ENV`.** No RunPod credential, no Pod, no GPU, no
  registry and no object-store credential exist in the repository
  environment. The qualification is **executable and fail-closed**; the
  committed bundle under `docs/aivo-model-program/evidence/cc-02/` is the
  honest skeleton: every live field is `null` with status
  `BLOCKED_REAL_ENV`, every local measurement is labelled
  `hostRole: local-rehearsal`, and nothing is `PASS`.

The intended prior profile — Secure Cloud, on-demand A100 PCIe 80GB, US
region, 75–100 GB container disk, ≥500 GB network volume — is a **target**,
not a fact. The tooling measures; it never assumes.

## 1. Decision rule (checklist §12, enforced in `aivo_runpod.qualification.decide`)

| Condition | Decision |
|---|---|
| any mandatory step `FAIL` | `FAIL` (the orchestrator halts at that step and records `haltedAtStep`) |
| every mandatory step `PASS` **and** `hostRole == pod` | `PASS` |
| any step `BLOCKED_REAL_ENV` **or** `hostRole != pod` | `BLOCKED_REAL_ENV` |
| otherwise (a step `HOLD` / not run) | `HOLD` |

Structural rules: `step_record()` downgrades any `PASS` produced off-Pod to
`BLOCKED_REAL_ENV`; the capacity gate is `PASS` only on `VERIFIED_FIT`
against the real snapshot (a fixture config or an estimate is never
evidence); an unsigned receipt is never `PASS` for a signed gate; the
image gate is `PASS` only for a digest-pinned reference that the registry
AND the measured control-plane record both confirm (a bare repository or
tag is `HOLD`, `:latest` is `FAIL`); "Production inference readiness" is
`NOT_APPLICABLE` by construction.

## 2. What each step measures and writes

| Step | Checklist | Tool | Record (`evidence/cc-02/`) | PASS needs |
|---|---|---|---|---|
| `control-plane` | §2 | `qualification_steps.py control-plane` (uses `RunPodSdkClient.get_pod` + `aivo_runpod.redact`) | `runpod-pod-qualification.redacted.json` | Pod-scoped `AIVO_RUNPOD_API_KEY` + `AIVO_POD_ID`; raw record written to `AIVO_PRIVATE_EVIDENCE_DIR` (outside Git); redacted record reconciled with the template: Secure Cloud, digest-pinned image, no public unauthenticated port, network volume, on-demand, secret names ⊆ principal |
| `probe` | §3 | `qualify_pod.py` | `environment-probe.redacted.json` | `nvidia-smi` ≥1 GPU, torch CUDA device count matches, network volume mounted, required env NAMES present (the receipt key is matched by **version pattern** `AIVO_TRAINING_RECEIPT_KEY_V<N>`, so a rotated `_V2` Pod passes), no forbidden secret present (any `AIVO_SERVING_RECEIPT_KEY_V<N>` → `FAIL`), refuses under `set -x`, leak-scan clean (the scan covers every secret-named variable but records only a **count** — never the host's credential inventory) |
| `storage` | §4 | `storage_persistence_test.py --phase write\|post-restart\|round-trip\|self-test\|all` | `storage-persistence.json` | random non-secret object written + fsynced; same digest **after a restart with a changed container instance** (boot id, PID-1 start or hostname — hashed; a host-pinned Pod stop/start keeps the host boot id, so the boot id alone never proves or disproves a restart); round trip into a clean directory through the authoritative store under a content-addressed `checkpoints/…` key; corrupted/truncated/wrong-digest objects refused (self-test) |
| `image` | §5 | `resolve_image_digest.py` | `image-supply-chain.json` | **fail-closed on the reference:** `--image-ref` must be `<repository>@sha256:<digest>` (the orchestrator refuses a bare repository or tag on a Pod, exit 4; the resolver records a mutable reference's digest but returns `HOLD`, and `:latest` is `FAIL`); a registry tool (`crane`/`skopeo`/`docker buildx imagetools`) confirms exactly that digest; the **control-plane record** (`runpod-pod-qualification.redacted.json`, measured) reports the Pod running exactly that digest (mismatch → `FAIL`, unmeasured → `BLOCKED_REAL_ENV`); `docker/Dockerfile.ali-training` posture holds; `supply-chain-record.json` `trainingImage` digests (image, base, SBOM, scan, provenance, signature) non-null |
| `repo-tests` | §6 | `qualification_steps.py repo-tests` | `repository-verification.json` | truth gate, manifests gate, `ml` pytest (counts verbatim), ruff, mypy all exit 0 |
| `capacity` | §7 | `ml/scripts/capacity_probe.py` (16384 ctx, batch 1, grad-accum 8, nf4, 40M adapter params) | `capacity-probe.json` | `allocationTest.outcome == VERIFIED_FIT` on the **real** `/models/current` config |
| `dry-run` | §7 | `ml/scripts/train_qlora.py` (no `--execute`) | `qlora-dry-run-receipt.json` | signed `dry_run` receipt whose only issue is `target-modules-unverified` (needs an approved snapshot doc + released dataset receipt) |
| `smoke` | §8 | bounded `train_qlora.py --execute --release-authority` on fixtures | `smoke-campaign-receipt.json` | see §4 below — **HOLD**: no runner with checkpoint/cancel/resume exists yet |
| `recovery` | §4/§8 | derived from `storage` post-restart + `smoke` | `recovery-test.json` | restart observed, digest verified, smoke resumed from its checkpoint |
| `security` | §9 | `deploy.py verify --all` + **executed** Pod-side checks (`aivo_runpod.podsecurity`) | `security-identity-checks.json` | template identity invariants hold (local, real) **and**, on the Pod, every executed check PASS: **listening ports** (`/proc/net/tcp{,6}` LISTEN rows — every non-loopback listener must be covered by a declared `portPolicies` entry with `auth != none`), **shell history** (`$HISTFILE`, `~/.bash_history`, `~/.zsh_history`, … — zero lines with a credential shape, an inline `export *_KEY|*_TOKEN|…=`, `AIVO_POD_ID=`, or a secret VALUE from the environment; a COUNT is recorded, never a line), **outbound deny-by-default** (raw TCP connect and, if a proxy is configured, HTTP CONNECT to `api.openai.com:443` / `api.anthropic.com:443`; probed on the Pod only; **enforceability-aware** since podsecurity v2: both unreachable → PASS; reached while the Pod holds an enforcement mechanism — `CAP_NET_ADMIN` in `/proc/self/status`, an unprivileged user+network namespace, or a platform egress policy — or while one cannot be measured → **FAIL** (a misconfiguration); reached with provably **no** mechanism — RunPod's case: `CapEff 0`, `unshare` refused, no NetworkPolicy equivalent — → the signed operator **egress-posture record** decides (§7 below: missing / unaccepted / unsigned / unverifiable / review overdue → HOLD; malformed, mis-bound or tampered → FAIL; valid → PASS recorded as `acceptedRisk`), with the compensating controls re-measured on the Pod: any hosted-provider credential (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, …) → FAIL regardless, `HF_HUB_OFFLINE=1` / `TRANSFORMERS_OFFLINE=1` not in force → HOLD), **secret references** (known secret NAMES present must be held by the principal or receipt-signing, every template-referenced secret present, nothing forbidden; a foreign secret-named variable is HOLD by name on a Pod, a count off-Pod — except the four on the reviewed **benign allowlist** (`AIVO_IDEMPOTENCY_KEY`, `AIVO_MODEL_SNAPSHOT_OBJECT_KEY`, RunPod's injected `PUBLIC_KEY` and Pod-scoped `RUNPOD_API_KEY`), recorded by name with their justification; the forbidden set is untouched), **wrong-scope / replay / tamper refusals** (derived from `storage-persistence.json`: self-test refusals true + credentialed round trip PASS), and the **rotation/revocation drill** recorded in `object-storage-policy.json` `rotationAndRevocation.tested` (§7 below; `null` → HOLD). Off-Pod the checks are measured, labelled and never PASS |
| `cost` | §10 | `--billing-export <json>` + smoke receipt `metrics` + control-plane record (`aivo_runpod.costevidence`) | `cost-lifecycle-evidence.json` | all **13** measurements DERIVED and present: hourly Pod / storage / egress cost, checkpoint-transfer, failed-run and total campaign cost, budget-alert / hard-stop / idle-shutdown / final-sync **observed** (billing export), startup model-load seconds, idle-vs-training utilisation, throughput (smoke receipt `metrics`); hourly rate ≤ `costCeilingUsdPerHour` and equal (±1 %) to the control plane's `costPerHourUsd`; total ≤ `maxTotalSpendUsd`; every control observed. An absent field is `null` → `BLOCKED_REAL_ENV` naming it; a violation, an unobserved control, a malformed export or an export carrying any id / IP / credential → `FAIL`. Only the 13 fields, the export's sha256 and its period are copied — never the raw export |
| summary | §12 | `qualification_steps.py summary` | `qualification-summary.json`, `security-cost-checklist.md` | — |

Every record carries `status`, `detail`, the exact `command`, `hostRole`,
and an HMAC signature when `AIVO_TRAINING_RECEIPT_KEY_V<N>` is configured
(otherwise an explicit `unsigned` reason). The signature is taken over the
**finished** document — for the probe, after the `leakScan` block is
attached (`leak_checked` → sign → `write_probe`), so
`verify_document_signature(body − signature, signature)` is `[]` for every
written probe, step record and summary
(`test_probe_step_and_summary_signatures_verify`).

With the security and cost steps executable, the §12 `PASS` branch is
reachable on a Pod (`test_all_green_pod_records_decide_pass_only_on_a_pod`)
— and only there.

## 3. Operator procedure (on the Pod, from the checked-out repository)

```bash
# 0. Never run env/printenv/set -x. The orchestrator and the probe refuse a traced shell.
#    Disable shell history BEFORE exporting anything: the §9 check counts history lines
#    that assign a secret-named variable or AIVO_POD_ID, or carry a credential shape.
unset HISTFILE; set +o history; umask 077
export AIVO_RUNPOD_API_KEY=…            # RESTRICTED / Pod-scoped key, deploy-control principal, operator host only
export AIVO_POD_ID=…                    # never on a command line, never in Git
export AIVO_PRIVATE_EVIDENCE_DIR=/workspace/private-evidence   # OUTSIDE the repository (raw Pod record, lifecycle receipts)
export AIVO_TRAINING_RECEIPT_KEY_V1=…   # from the receipt-signing principal (RunPod secret)

# 0a. The tree on the Pod must carry the COMMITTED bytes: digest-pinned inputs (the normalization
#     fixtures' source cards, ml/datasets, the deployment templates) are hashed raw, and a
#     Windows checkout or `git archive` under core.autocrlf=true rewrites their newlines.
#     Build the archive with `git -c core.autocrlf=false archive --format=tar.gz HEAD`; the
#     .gitattributes pins (ml/tests/fixtures, the evidence bundles, the deployment templates,
#     ml/datasets, ml/evals, *.sh) hold either way.

# 1. Phase 1 (pre-restart): §2–§10 in order; FAIL halts.
bash infra/runpod/scripts/run_pod_qualification.sh \
  --out docs/aivo-model-program/evidence/cc-02 \
  --base-sha 1118c73a3d206b7e4e6f977187fa5679efc1ab5e \
  --snapshot-config /models/current \
  --checkpoint-dir /workspace/checkpoints \
  --image-ref ghcr.io/artpromedia/aivo-ali-training@sha256:<resolved> \   # digest-pinned is REQUIRED on a Pod (bare repo / tag → exit 4)
  --snapshot /models/current --snapshot-doc <snapshot.json> --dataset-receipt <released-receipt.json>

# 2. Restart the Pod/container with the approved method (RunPod console, or an explicit
#    `stop_pod` + `start_pod` through the v2 client; `deploy.py update` now always refuses).

# 3. Phase 2 (post-restart): the same object must carry the same digest and a CHANGED container
#    instance (boot id, PID-1 start or hostname — hashed; a host-pinned stop/start keeps the boot id).
#    §10 needs the operator's billing export for the Pod's lifetime (schema in §7).
bash infra/runpod/scripts/run_pod_qualification.sh --phase post-restart \
  --out docs/aivo-model-program/evidence/cc-02 --checkpoint-dir /workspace/checkpoints \
  --steps storage,recovery,security,cost \
  --billing-export $AIVO_PRIVATE_EVIDENCE_DIR/runpod-billing-export.json

# 4. Review, then commit ONLY docs/aivo-model-program/evidence/cc-02/ (redacted records).
#    The raw Pod record stays in $AIVO_PRIVATE_EVIDENCE_DIR; its sha256 and a
#    privateEvidenceRef are inside runpod-pod-qualification.redacted.json.
```

Individual tools can be run alone (each exits 0 PASS · 1 FAIL · 2
BLOCKED_REAL_ENV · 3 HOLD · 4 refused):

```bash
python3 infra/runpod/scripts/qualify_pod.py --out <evidence>/environment-probe.redacted.json --host-role pod
python3 infra/runpod/scripts/redact_pod_record.py --input $AIVO_PRIVATE_EVIDENCE_DIR/pod-raw.json \
  --output <evidence>/runpod-pod-qualification.redacted.json --private-evidence-ref private-evidence://runpod/<label> \
  --template infra/runpod/deployments/aivo-ali-training-a100.json
python3 infra/runpod/scripts/storage_persistence_test.py --phase write --checkpoint-dir /workspace/checkpoints --out <evidence>/storage-persistence.json
python3 infra/runpod/scripts/storage_persistence_test.py --phase post-restart --checkpoint-dir /workspace/checkpoints --out <evidence>/storage-persistence.json
python3 infra/runpod/scripts/storage_persistence_test.py --phase round-trip --checkpoint-dir /workspace/checkpoints \
  --bucket aivo-model-artifacts --endpoint-url <approved> --campaign-id <id> --run-id <id> --out <evidence>/storage-persistence.json
python3 infra/runpod/scripts/resolve_image_digest.py --ref ghcr.io/artpromedia/aivo-ali-training@sha256:<digest> --out <evidence>/image-supply-chain.json
```

## 4. Redaction and leak rules (structural, tested)

- The probe reads **no** environment value: it emits required/optional env
  **names** with presence booleans (versioned receipt keys are matched by
  pattern — `AIVO_TRAINING_RECEIPT_KEY_V<N>` — mirroring
  `config._VERSIONED_SECRET_RES`, so rotation by version never breaks the
  probe), lists forbidden names present (`AIVO_RUNPOD_API_KEY`, the
  serving credentials, **any version** of the serving receipt key, the
  proxy token → `FAIL`), redacts GPU UUIDs to a sha256 prefix, hashes
  mount sources and strips `addr=`/IP options, and uses `uname -srm` (no
  hostname). Before writing, `leak_scan` checks that no secret-named
  variable's value and no credential-shaped string appears in the output;
  a hit refuses the write (exit 4). The written `leakScan` block carries
  only the **count** of secret-named variables scanned: the names a host
  holds (`GH_TOKEN`, cloud tokens, …) are its credential inventory, which
  is operational disclosure, not evidence.
- Machine paths are never evidence: the checkpoint directory appears in a
  record only when it is the Pod's mount path (`/workspace/…`, `/models/…`,
  `/runpod-volume/…` with `hostRole: pod`); anywhere else it is written as
  `<checkpoint-dir>`, and the persistence probe names its object relative
  to that directory (`aivo-persistence-probe.bin`).
- The image gate cannot pass from a mutable reference: `run_pod_qualification.sh`
  refuses a non-digest-pinned `--image-ref` on a Pod; `resolve_image_digest`
  returns `HOLD` (digest recorded for the operator) for a bare repository or
  tag and `FAIL` for `:latest`; and `image-supply-chain.json` carries a
  `podRecordCrossCheck` that must find the **measured** control-plane record
  reporting the same digest (`pod-image-digest-mismatch` → `FAIL`; no
  measured record → `BLOCKED_REAL_ENV`).
- The Pod-record redaction is an **allowlist**: cloud type, data center,
  GPU type/count/VRAM, image repository + digest (tag-only and `latest`
  flagged), disks, volume kind/size/mount, port **count** + protocols +
  public count + auth method, cost per hour, interruptibility, spend/idle
  controls, secret **names**, timestamps, state, `privateEvidenceRef`,
  `rawRecordSha256`. Pod id, machine/host ids, public IP, SSH/public/private
  ports, endpoint URLs, template/registry-auth ids and every secret-named
  or credential-shaped env value are dropped, and a final scan proves none
  survived (a survivor refuses the write).
- `AIVO_PRIVATE_EVIDENCE_DIR` must be outside the repository; the
  control-plane step fails if it is not.
- **Lifecycle receipts** (`deploy.py plan/create/inspect/update/drain/
  terminate/sync`) carry only the **allowlist projection** of a Pod record
  (`aivo_runpod.redact.pod_summary`: name, desired/last status, cloud type,
  data center, GPU type/count, hourly cost, idempotency key, image
  repository + digest, and a plan's rendered spec with sensitive keys
  stripped); a leak scan against the raw record runs before every write
  and withholds the field on a hit. The CLI prints the same projection —
  a Pod id never reaches stdout. Receipts go to `--receipts-dir` or
  `$AIVO_PRIVATE_EVIDENCE_DIR/runpod-receipts` (either must be **outside**
  the repository, else exit 4); a real control-plane operation without one
  is refused; `infra/runpod/.gitignore` ignores `receipts/` as a belt to
  that suspender.
- The §9 record never carries an address, a history line or a host's
  credential inventory: listeners are `{port, scope}` (scope = loopback /
  any / external) and are listed on a Pod only; history is a hit count;
  secret names are recorded on a Pod, foreign secret-named names only as a
  count off-Pod; the egress probe records the public target name and an
  exception type, never a proxy address.
- The §10 record copies only the 13 derived fields, the billing export's
  sha256 and its period; an export carrying any `SENSITIVE_KEYS` entry
  (`id`, `podId`, `publicIp`, `sshPort`, …), an IPv4 address or a
  credential shape is refused (`FAIL`), never partially copied.
- `docker/Dockerfile.ali-training` pins the REVIEWED base digest (CC-03,
  pytorch 2.8.0-cuda12.8-cudnn9-runtime), so `dockerfile_posture` is clean
  and the image step records `dockerfile-posture:PASS`. Posture alone never
  lifts the verdict: the registry digest and a complete
  `supply-chain-record.json` stay `BLOCKED_REAL_ENV` until the supply-chain
  lane has run clean, and the measured Pod record until the qualification
  runs on a real Pod. Reverting to the all-zero PLACEHOLDER
  digest is reported as `base-image-placeholder-digest` →
  `dockerfile-posture:HOLD` (never "clean"); any other posture issue is
  `FAIL`.

## 5. Known HOLDs after CC-02 (not environment blockers)

| id | HOLD | owner |
|---|---|---|
| `CC02-H1` | **No repository-owned QLoRA smoke-campaign runner** with checkpoint-every-N, SIGTERM/SIGINT → signed `cancelled` receipt, and `--resume-from`. `ml/src/aivo_ml/training/qlora.py:498-501` delegates the loop to a campaign runner that does not exist; `ml/src/aivo_ml/training/pretrain.py` has checkpoint/resume for the track-b loop only. The `smoke` step records `HOLD` (with `BLOCKED_REAL_ENV` while no GPU exists) and the exact command. | ml owner (`ml/src`) |
| `CC02-H2` | `ml/scripts/train_qlora.py` exits 1 for **every** dry run (`target-modules-unverified` is always present without a loaded model), so its exit code cannot gate; the `dry-run` step inspects the receipt JSON instead. | ml owner |
| `CC02-H3` | The GPU qualification workflow runs the capacity probe against `ml/tests/fixtures/probe-snapshot-config.json` (a synthetic shape). The `capacity` step marks a fixture run `HOLD` even when `VERIFIED_FIT`; only `/models/current` counts. | operator |

## 6. Mapping to checklist §1

See `evidence/cc-02/security-cost-checklist.md` (generated by the
orchestrator from the step records) — one row per gate with its status and
the evidencing steps. Current state: every mandatory gate
`BLOCKED_REAL_ENV`; "Production inference readiness" `NOT_APPLICABLE`.

## 7. Operator-supplied inputs (validated, never invented)

**Billing export** (`--billing-export`, `kind: runpod-billing-export`) —
produced by the operator from the RunPod billing page / API for the Pod's
lifetime and kept in `$AIVO_PRIVATE_EVIDENCE_DIR`; the step copies only
the named fields:

```json
{
  "kind": "runpod-billing-export",
  "source": "runpod-console-billing",
  "periodStartUtc": "2026-09-01T08:00:00Z", "periodEndUtc": "2026-09-01T11:30:00Z",
  "hourlyPodCostUsd": 1.89, "hourlyStorageCostUsd": 0.07, "networkEgressCostUsd": 0.0,
  "checkpointTransferCostUsd": 0.02, "failedRetriedRunCostUsd": 0.0, "totalSmokeCampaignCostUsd": 6.9,
  "budgetAlertObserved": true, "hardStopObserved": true, "idleShutdownObserved": true,
  "finalArtifactSyncBeforeTerminationObserved": true
}
```

Numeric fields are non-negative numbers, the four `…Observed` fields are
booleans (`false` = the control did not fire → `FAIL`); no Pod id, IP,
port, endpoint or credential may appear. The three remaining measurements
(`startupModelLoadSeconds`, `idleVsTrainingUtilization{idlePercent,
trainingPercent}`, `tokensExamplesStepsPerSecond`) come from the smoke
campaign receipt's `metrics` block — a contract the smoke runner
(`CC02-H1`) must satisfy.

**Rotation / revocation drill** — recorded by the operator in
`infra/k8s/model-serving/object-storage-policy.json`
`rotationAndRevocation.tested` after running
`RUNPOD_IDENTITIES_AND_STORAGE.md` §5:

```json
{
  "drilledAtUtc": "2026-09-02T10:00:00Z",
  "checks": {
    "expiredOrRevokedKeyRefused": true, "wrongScopeRefused": true, "replayRefused": true,
    "missingSecretRefused": true, "rotationWindowHandledByRunningJob": true
  },
  "receiptDigests": ["sha256:<64 hex of each refusal receipt>"]
}
```

`null` → `HOLD` (drill not recorded); a future date, a check that is not
`true`, a missing/malformed receipt digest, or a credential shape / IP in
the record → `FAIL`.

**Egress-posture record** — `infra/k8s/model-serving/egress-posture.json`,
consumed by the §9 `outboundDenyByDefault` check when a canary is reached
and the Pod provably holds **no** enforcement mechanism (the RunPod case,
measured 2026-09-08 on the qualification Pod: `CapEff 0`, `unshare(CLONE_NEWUSER|
CLONE_NEWNET)` refused, no NetworkPolicy equivalent — `evidence/cc-09/
deploy-mechanism.json`). The committed record states the platform limit and
names every compensating control with what enforces it; it is **not yet
accepted** (`acceptance` null, `signature` null → `HOLD` by name). The
program owner accepts it — off-Pod, with the training receipt keyring in
the environment — and the record is signed in place:

```bash
python3 infra/runpod/scripts/qualification_steps.py operator-records --accept-egress-posture \
  --accepted-by "<name>" --role program-owner --review-by 2027-03-08T00:00:00Z \
  --rationale "<why the platform limit is accepted for this workload>"
# validate both operator records off-Pod, before committing (exit 3 while one is pending):
python3 infra/runpod/scripts/qualification_steps.py operator-records
```

```json
{
  "kind": "training-pod-egress-posture/1", "platform": "runpod", "workload": "training",
  "templates": ["aivo-ali-training-a100"],
  "egressControl": { "platformPolicy": "…", "podCapabilities": "…", "userNamespaces": "…" },
  "compensatingControls": [ { "id": "no-hosted-provider-credentials", "enforcedBy": "…", "measuredOnPod": true }, "… (5 required ids)" ],
  "acceptance": { "acceptedAtUtc": "<UTC>", "acceptedBy": "…", "role": "…", "reviewByUtc": "<UTC>", "rationale": "…" },
  "signature": { "alg": "hmac-sha256", "keyVersion": 2, "…": "…" }
}
```

Rules (`aivo_runpod.podsecurity.egress_posture_evaluation`): the record
must be for **this** platform, workload and template, state all three
`egressControl` facts, and name every required compensating control
(`no-hosted-provider-credentials`, `offline-training-environment`,
`no-hosted-llm-client-in-image`, `signed-receipts-on-every-exit`,
`wrong-scope-replay-tamper-refusals`) with its enforcement — else `FAIL`;
`acceptance` null or the signature absent / unverifiable on this host →
`HOLD`; a signature the Pod's keyring rejects, a future acceptance, a
review window that does not follow the acceptance, or a credential shape /
IP anywhere → `FAIL`; `reviewByUtc` in the past → `HOLD` until re-accepted.
An accepted posture never overrides a measured defect: reached egress with
an enforcement mechanism available, or a hosted-provider credential on the
Pod, is `FAIL` whatever the record says. `--accept-egress-posture` refuses
to write an unsigned acceptance (no keyring → exit 2, nothing written) and
refuses a malformed one before signing.
