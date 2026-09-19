# RunPod Training Pod — Security, Cost and Lifecycle Checklist (CC-02)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Host role:** `pod` (only `pod` can produce PASS for a Pod gate)
- **Run:** 2026-09-19T02:57:00Z → 2026-09-19T03:23:46Z
- **Decision (§12):** **BLOCKED_REAL_ENV**
- Vocabulary: `PASS` `FAIL` `HOLD` `BLOCKED_REAL_ENV` `NOT_APPLICABLE` only. A local rehearsal, an estimate, an unsigned record or a skipped step is never `PASS`.

## 1. Qualification status record (checklist §1)

| Gate | Required | Status | Evidence step(s) |
|---|---:|---|---|
| Pod identity and actual configuration measured | PASS | `PASS` | control-plane |
| GPU type/count/VRAM measured | PASS | `PASS` | probe |
| Driver/CUDA/PyTorch compatibility | PASS | `PASS` | probe |
| Persistent checkpoint storage | PASS | `HOLD` | storage, recovery |
| Immutable image digest | PASS | `BLOCKED_REAL_ENV` | image |
| Separate training/serving identities | PASS | `PASS` | security |
| Object-store read/write and verification | PASS | `PASS` | storage |
| Repository/model-program tests | PASS | `PASS` | repo-tests |
| Capacity probe | VERIFIED_FIT | `PASS` | capacity |
| QLoRA dry run | PASS | `HOLD` | dry-run |
| Bounded smoke campaign | PASS | `HOLD` | smoke |
| Cancel/restart/resume/recover | PASS | `HOLD` | recovery, smoke |
| Spend and idle controls | PASS | `BLOCKED_REAL_ENV` | cost, control-plane |
| Production inference readiness | NOT_APPLICABLE | `NOT_APPLICABLE` | — |

## 2. Steps (checklist §2 to §10) with the exact command

| Step | Section | Status | Detail | Command | Record |
|---|---|---|---|---|---|
| control-plane | §2 | `PASS` | live record measured, redacted and reconciled with the template | `export AIVO_RUNPOD_API_KEY=… AIVO_POD_ID=… AIVO_PRIVATE_EVIDENCE_DIR=<outside-git> && python3 infra/runpod/scripts/qualification_steps.py control-plane --config infra/runpod/deployments/aivo-ali-training-a100.json --out /workspace/qualification/evidence-post-restart-20260919T025655Z/runpod-pod-qualification.redacted.json` | `runpod-pod-qualification.redacted.json` |
| probe | §3 | `PASS` | every mandatory measurement succeeded | `python3 infra/runpod/scripts/qualify_pod.py --out /workspace/qualification/evidence-post-restart-20260919T025655Z/environment-probe.redacted.json --host-role pod` | `environment-probe.redacted.json` |
| storage | §4 | `PASS` | post-restart:PASS (digest verified after restart); self-test:PASS (verifier refusals proven locally); round-trip:PASS (round trip verified via s3:zwm555gmyp:aivo-model-training-rw) | `python3 infra/runpod/scripts/storage_persistence_test.py --phase post-restart --checkpoint-dir /workspace/checkpoints --out /workspace/qualification/evidence-post-restart-20260919T025655Z/storage-persistence.json` | `storage-persistence.json` |
| image | §5 | `BLOCKED_REAL_ENV` | registry:BLOCKED_REAL_ENV (no registry tool succeeded: crane:exit-1, skopeo:not-found, docker:not-found); pod-record:PASS (the Pod runs exactly the digest the reference names); dockerfile-posture:PASS; supply-chain-record:PASS | `python3 infra/runpod/scripts/resolve_image_digest.py --ref ghcr.io/artpromedia/aivo-ali-training@sha256:1b69c7afa48f8318a2c5dc6b5c447efb569b984ebd135dff5b9794676742756c --out /workspace/qualification/evidence-post-restart-20260919T025655Z/image-supply-chain.json` | `image-supply-chain.json` |
| repo-tests | §6 | `PASS` | truth-gate:PASS; manifests-gate:PASS; pytest:PASS {'passed': 2548, 'skipped': 2}; ruff:PASS; mypy:PASS | `python3 infra/runpod/scripts/qualification_steps.py repo-tests --out /workspace/qualification/evidence-post-restart-20260919T025655Z/repository-verification.json` | `repository-verification.json` |
| capacity | §7 | `PASS` | VERIFIED_FIT: real allocation held on the device | `python3 ml/scripts/capacity_probe.py --snapshot-config /workspace/model-cache/models/huggingface/Qwen/Qwen3.5-35B-A3B-FP8/9d1823d2dee688a6b25e77009dc727688c44936e --quantization nf4 --mode sft --context-length 16384 --batch-size 1 --grad-accum 8 --adapter-params 40000000` | `capacity-probe.json` |
| dry-run | §7 | `HOLD` | signed dry run refused for missing inputs (no approved snapshot / released dataset receipt): dataset-not-released:None: training requires a dataset that passed every release gate; dataset-receipt-unsigned; invalid:baseWeightsDigest; invalid:datasetManifestDigest; target-modules-unverified: no loaded model to inspect — a real run must verify against named_modules() | `python3 ml/scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-tutor-v0.1.json` | `qlora-dry-run-receipt.json` |
| smoke | §8 | `HOLD` | no approved snapshot / released dataset receipt supplied (none exists in the program yet); no campaign receipt supplied (--smoke-receipt): run the bounded campaign, then re-run this step against its signed receipt | `python3 ml/scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-tutor-v0.1.json --snapshot <approved-snapshot> --snapshot-doc <snapshot.json> --dataset-receipt <released-receipt.json> --execute --release-authority  # bounded: maxSteps small, fixture dataset; then cancel (SIGINT) after the first checkpoint, restart, resume` | `smoke-campaign-receipt.json` |
| recovery | §4/§8 | `HOLD` | post-restart:PASS smoke:HOLD | `python3 infra/runpod/scripts/storage_persistence_test.py --phase write --checkpoint-dir /workspace/checkpoints --out <evidence>/storage-persistence.json && <restart the Pod/container with the approved method> && python3 infra/runpod/scripts/storage_persistence_test.py --phase post-restart --checkpoint-dir /workspace/checkpoints --out <evidence>/storage-persistence.json && bash infra/runpod/scripts/run_pod_qualification.sh --phase post-restart --steps recovery` | `recovery-test.json` |
| security | §9 | `PASS` | template identity invariants hold; Pod-side checks: listeningPorts:PASS; shellHistory:PASS; outboundDenyByDefault:PASS; secretReferences:PASS; scopeReplayTamperRefusals:PASS; rotationRevocationDrill:PASS | `python3 infra/runpod/scripts/deploy.py verify --all && python3 infra/runpod/scripts/qualification_steps.py security --config infra/runpod/deployments/aivo-ali-training-a100.json --evidence-dir /workspace/qualification/evidence-post-restart-20260919T025655Z --out /workspace/qualification/evidence-post-restart-20260919T025655Z/security-identity-checks.json` | `security-identity-checks.json` |
| cost | §10 | `BLOCKED_REAL_ENV` | 7 of 13 cost/lifecycle measurements absent: startupModelLoadSeconds,idleVsTrainingUtilization,tokensExamplesStepsPerSecond,totalSmokeCampaignCostUsd,budgetAlertObserved,hardStopObserved,idleShutdownObserved (billing export supplied; smoke metrics absent); the template ceiling is not a measurement | `python3 infra/runpod/scripts/qualification_steps.py cost --config infra/runpod/deployments/aivo-ali-training-a100.json --evidence-dir /workspace/qualification/evidence-post-restart-20260919T025655Z --out /workspace/qualification/evidence-post-restart-20260919T025655Z/cost-lifecycle-evidence.json --billing-export <runpod-billing-export.json>` | `cost-lifecycle-evidence.json` |

## 3. Decision reasons

- image:BLOCKED_REAL_ENV
- dry-run:HOLD
- smoke:HOLD
- recovery:HOLD
- cost:BLOCKED_REAL_ENV

## 4. Production inference readiness

`NOT_APPLICABLE` — a training Pod is not an HA serving topology. Production serving needs separate immutable inference replicas, a real model bundle, load/quality/safety/privacy/isolation tests, failover, rollback, kill switch and canary evidence (CC-36).
