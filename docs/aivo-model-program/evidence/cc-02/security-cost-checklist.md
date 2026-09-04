# RunPod Training Pod — Security, Cost and Lifecycle Checklist (CC-02)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Host role:** `local-rehearsal` (only `pod` can produce PASS for a Pod gate)
- **Run:** 2026-09-01T22:52:02Z → 2026-09-01T22:56:11Z
- **Decision (§12):** **BLOCKED_REAL_ENV**
- Vocabulary: `PASS` `FAIL` `HOLD` `BLOCKED_REAL_ENV` `NOT_APPLICABLE` only. A local rehearsal, an estimate, an unsigned record or a skipped step is never `PASS`.

## 1. Qualification status record (checklist §1)

| Gate | Required | Status | Evidence step(s) |
|---|---:|---|---|
| Pod identity and actual configuration measured | PASS | `BLOCKED_REAL_ENV` | control-plane |
| GPU type/count/VRAM measured | PASS | `BLOCKED_REAL_ENV` | probe |
| Driver/CUDA/PyTorch compatibility | PASS | `BLOCKED_REAL_ENV` | probe |
| Persistent checkpoint storage | PASS | `BLOCKED_REAL_ENV` | storage, recovery |
| Immutable image digest | PASS | `BLOCKED_REAL_ENV` | image |
| Separate training/serving identities | PASS | `BLOCKED_REAL_ENV` | security |
| Object-store read/write and verification | PASS | `BLOCKED_REAL_ENV` | storage |
| Repository/model-program tests | PASS | `HOLD` | repo-tests |
| Capacity probe | VERIFIED_FIT | `BLOCKED_REAL_ENV` | capacity |
| QLoRA dry run | PASS | `BLOCKED_REAL_ENV` | dry-run |
| Bounded smoke campaign | PASS | `BLOCKED_REAL_ENV` | smoke |
| Cancel/restart/resume/recover | PASS | `BLOCKED_REAL_ENV` | recovery, smoke |
| Spend and idle controls | PASS | `BLOCKED_REAL_ENV` | cost, control-plane |
| Production inference readiness | NOT_APPLICABLE | `NOT_APPLICABLE` | — |

## 2. Steps (checklist §2 to §10) with the exact command

| Step | Section | Status | Detail | Command | Record |
|---|---|---|---|---|---|
| control-plane | §2 | `BLOCKED_REAL_ENV` | no Pod-scoped/restricted RunPod credential and Pod identity in this environment; every live field is null | `export AIVO_RUNPOD_API_KEY=… AIVO_POD_ID=… AIVO_PRIVATE_EVIDENCE_DIR=<outside-git> && python3 infra/runpod/scripts/qualification_steps.py control-plane --config infra/runpod/deployments/aivo-ali-training-a100.json --out docs/aivo-model-program/evidence/cc-02/runpod-pod-qualification.redacted.json` | `runpod-pod-qualification.redacted.json` |
| probe | §3 | `BLOCKED_REAL_ENV` | gpu:BLOCKED_REAL_ENV; torch-cuda:BLOCKED_REAL_ENV; persistent-network-volume:not-mounted; required-env-missing:5; host-role:local-rehearsal (never PASS for a Pod gate) | `python3 infra/runpod/scripts/qualify_pod.py --out docs/aivo-model-program/evidence/cc-02/environment-probe.redacted.json --host-role local-rehearsal` | `environment-probe.redacted.json` |
| storage | §4 | `BLOCKED_REAL_ENV` | write:HOLD (probe object written and fsynced; restart the Pod/container, then run --phase post-restart); self-test:PASS (verifier refusals proven locally); round-trip:BLOCKED_REAL_ENV (object-store credentials for aivo-model-training-rw are not configured (AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY/AIVO_TRAINING_OBJECT_STORE_SECRET_KEY)) | `python3 infra/runpod/scripts/storage_persistence_test.py --phase all --checkpoint-dir <checkpoint-dir> --out docs/aivo-model-program/evidence/cc-02/storage-persistence.json` | `storage-persistence.json` |
| image | §5 | `BLOCKED_REAL_ENV` | registry:BLOCKED_REAL_ENV (no registry tool succeeded: crane:not-found, skopeo:not-found, docker:exit-1); pod-record:BLOCKED_REAL_ENV (control-plane record is not a measurement (status BLOCKED_REAL_ENV); the Pod's running image digest is unknown); dockerfile-posture:HOLD base-image-placeholder-digest; supply-chain-record:BLOCKED_REAL_ENV missing imageDigest,baseImageDigest,sbomDigest,vulnerabilityScanDigest,provenanceDigest,signatureIdentity | `python3 infra/runpod/scripts/resolve_image_digest.py --ref ghcr.io/artpromedia/aivo-ali-training --out docs/aivo-model-program/evidence/cc-02/image-supply-chain.json` | `image-supply-chain.json` |
| repo-tests | §6 | `HOLD` | truth-gate:PASS; manifests-gate:PASS; pytest:PASS {'passed': 765, 'xfailed': 1}; ruff:HOLD; mypy:HOLD | `python3 infra/runpod/scripts/qualification_steps.py repo-tests --out docs/aivo-model-program/evidence/cc-02/repository-verification.json` | `repository-verification.json` |
| capacity | §7 | `BLOCKED_REAL_ENV` | no CUDA device available; the allocation test cannot run here; estimate only, not evidence | `python3 ml/scripts/capacity_probe.py --snapshot-config ml/tests/fixtures/probe-snapshot-config.json --quantization nf4 --mode sft --context-length 16384 --batch-size 1 --grad-accum 8 --adapter-params 40000000` | `capacity-probe.json` |
| dry-run | §7 | `BLOCKED_REAL_ENV` | dry-run receipt is UNSIGNED (no AIVO_TRAINING_RECEIPT_KEY_V<N>); an unsigned receipt is not evidence | `python3 ml/scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-v0.1.json --allow-unsigned` | `qlora-dry-run-receipt.json` |
| smoke | §8 | `BLOCKED_REAL_ENV` | no CUDA device: the smoke campaign cannot run here; no repository-owned QLoRA smoke-campaign runner with checkpoint-every-N / SIGTERM→cancelled receipt / --resume-from exists (ml/src/aivo_ml/training/qlora.py delegates the loop to a campaign runner that is not implemented) — HOLD for the ml owner; no approved snapshot / released dataset receipt supplied (none exists in the program yet) | `python3 ml/scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-v0.1.json --snapshot <approved-snapshot> --snapshot-doc <snapshot.json> --dataset-receipt <released-receipt.json> --execute --release-authority  # bounded: maxSteps small, fixture dataset; then cancel (SIGINT) after the first checkpoint, restart, resume` | `smoke-campaign-receipt.json` |
| recovery | §4/§8 | `BLOCKED_REAL_ENV` | restart/resume recovery needs the real Pod (no Pod here); probe state present=True | `python3 infra/runpod/scripts/storage_persistence_test.py --phase write --checkpoint-dir <checkpoint-dir> --out <evidence>/storage-persistence.json && <restart the Pod/container with the approved method> && python3 infra/runpod/scripts/storage_persistence_test.py --phase post-restart --checkpoint-dir <checkpoint-dir> --out <evidence>/storage-persistence.json && bash infra/runpod/scripts/run_pod_qualification.sh --phase post-restart --steps recovery` | `recovery-test.json` |
| security | §9 | `BLOCKED_REAL_ENV` | template identity invariants hold (real, local); Pod-side checks measured on a rehearsal host, not Pod evidence — listeningPorts:FAIL (uncovered-listener-count:2 (ports not recorded off-Pod)); shellHistory:PASS; outboundDenyByDefault:BLOCKED_REAL_ENV (egress is probed on the Pod only; a rehearsal host's network says nothing about the Pod); secretReferences:FAIL (referenced-secret-absent:AIVO_TRAINING_OBJECT_STORE_ACCESS_KEY,AIVO_TRAINING_OBJECT_STORE_SECRET_KEY,AIVO_TRAINING_RECEIPT_KEY_V1); scopeReplayTamperRefusals:BLOCKED_REAL_ENV (credentialed round trip against the authoritative store: BLOCKED_REAL_ENV); rotationRevocationDrill:HOLD (object-storage-policy.json rotationAndRevocation.tested is null: the rotation/revocation drill (RUNPOD_IDENTITIES_AND_STORAGE.md §5) is not recorded) | `python3 infra/runpod/scripts/deploy.py verify --all && python3 infra/runpod/scripts/qualification_steps.py security --config infra/runpod/deployments/aivo-ali-training-a100.json --evidence-dir docs/aivo-model-program/evidence/cc-02 --out docs/aivo-model-program/evidence/cc-02/security-identity-checks.json` | `security-identity-checks.json` |
| cost | §10 | `BLOCKED_REAL_ENV` | 13 of 13 cost/lifecycle measurements absent: hourlyPodCostUsd,hourlyStorageCostUsd,networkEgressCostUsd,startupModelLoadSeconds,idleVsTrainingUtilization,tokensExamplesStepsPerSecond,checkpointTransferCostUsd,failedRetriedRunCostUsd,totalSmokeCampaignCostUsd,budgetAlertObserved,hardStopObserved,idleShutdownObserved,finalArtifactSyncBeforeTerminationObserved (billing export not supplied (--billing-export); smoke metrics absent); the template ceiling is not a measurement | `python3 infra/runpod/scripts/qualification_steps.py cost --config infra/runpod/deployments/aivo-ali-training-a100.json --evidence-dir docs/aivo-model-program/evidence/cc-02 --out docs/aivo-model-program/evidence/cc-02/cost-lifecycle-evidence.json --billing-export <runpod-billing-export.json>` | `cost-lifecycle-evidence.json` |

## 3. Decision reasons

- control-plane:BLOCKED_REAL_ENV
- probe:BLOCKED_REAL_ENV
- storage:BLOCKED_REAL_ENV
- image:BLOCKED_REAL_ENV
- repo-tests:HOLD
- capacity:BLOCKED_REAL_ENV
- dry-run:BLOCKED_REAL_ENV
- smoke:BLOCKED_REAL_ENV
- recovery:BLOCKED_REAL_ENV
- security:BLOCKED_REAL_ENV
- cost:BLOCKED_REAL_ENV
- host-role:local-rehearsal

## 4. Production inference readiness

`NOT_APPLICABLE` — a training Pod is not an HA serving topology. Production serving needs separate immutable inference replicas, a real model bundle, load/quality/safety/privacy/isolation tests, failover, rollback, kill switch and canary evidence (CC-36).
