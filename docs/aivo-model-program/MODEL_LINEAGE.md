---
status: current
owner: model-program
last_verified: 2026-11-27
---

# Model Lineage — Aivo ALI Program

- **Machine-checked companion:** [`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`](./MODEL_PROGRAM_TRUTH.json) (authoritative for base-model approvals, serving status, and active traffic bindings).

## 1. Lineage graph (current, honest state)

```
APPROVED BASE MODELS (3 entries in ml/src/aivo_ml/training/config.py::APPROVED_BASE_MODELS)
  hf:Qwen/Qwen2.5-7B-Instruct
  hf:Qwen/Qwen3.5-35B-A3B-FP8   (default-tutoring pool candidate: aivo-tutor)
  hf:Qwen/Qwen3.8-27B           (advanced-reasoning pool candidate: aivo-reasoner)
        │ + RELEASED SFT dataset (WS2 gate bundle) [none exists]
        │ QLoRA (dry-run default; release-authority + GPU for real)
        ▼
  aivo-ali-pedagogy-tutor-v0.1 / aivo-ali-pedagogy-reasoner-v0.1
        │ (one adapter per ADR 0024 pool base)
        │ optional, gated: DPO (6 preconditions) → separate artifact
        ▼
  candidate artifact → EXISTING registry: offline → (all offline gates PASS) → shadow
                       [activeTrafficBindings: 0; servingPlaneStatus: BLOCKED_REAL_ENV]
```

## 2. Adapter lineage

| Adapter | Task | Status |
| --- | --- | --- |
| `aivo-ali-pedagogy-tutor-v0.1` | pedagogy (shared), `aivo-tutor` pool base `hf:Qwen/Qwen3.5-35B-A3B-FP8` | **Configured** (`ml/configs/sft/aivo-ali-pedagogy-tutor-v0.1.json`); not trained — awaiting real-environment GPU run and rights-cleared corpus. |
| `aivo-ali-pedagogy-reasoner-v0.1` | pedagogy (shared), `aivo-reasoner` pool base `hf:Qwen/Qwen3.8-27B` | **Configured** (`ml/configs/sft/aivo-ali-pedagogy-reasoner-v0.1.json`); not trained — awaiting real-environment GPU run and rights-cleared corpus. |
| `aivo-ali-ela-v0.1` | ELA (shared) | Planned only; trained only if baseline evidence proves domain separation is necessary. |
| `aivo-ali-stem-v0.1` | STEM (shared) | Planned only; same condition. |
| `aivo-ali-parent-educator-v0.1` | parent/educator explanation (shared) | Planned only; same condition. |
| `aivo-ali-pedagogy-dpo-v0.1` | pedagogy DPO | Readiness config only (`ml/configs/dpo/`); all six preconditions currently false. |

Prohibited forever: any learner-, student-, tenant-, family-, school-, or district-specific adapter (refused by name in `qlora.py`, by binding shape in the contracts, and by the config validator).

## 3. Identity chain (every artifact content-addressed + signed)

candidate spec → snapshot `{immutableRevision, upstreamCommit, role digests, fileManifestDigest, sbomDigest, policyDigest, capturedByCommit, containerDigest, signature}` → approval records `{snapshotId + weightsDigest bound, signed}` → dataset receipt `{manifest digest, 8-artifact digests, signature}` → adapter receipt `{configDigest, baseWeightsDigest, datasetManifestDigest, adapterDigest, codeCommit, containerDigest, signature}` → registry binding `{artifactDigest, scorecard, ADR-0018 receipt}`.

## 4. Current blockers (all honest, none silent)

1. Three base models are recorded in `APPROVED_BASE_MODELS` (`hf:Qwen/Qwen2.5-7B-Instruct`, `hf:Qwen/Qwen3.8-27B`, `hf:Qwen/Qwen3.5-35B-A3B-FP8`); see [`MODEL_PROGRAM_TRUTH.json`](./MODEL_PROGRAM_TRUTH.json) for exact approval metadata and digests.
2. No rights-cleared SFT corpus release receipt has been emitted for real training data.
3. No real-environment GPU run has completed: capacity allocation checks, bake-off execution, QLoRA training, and serving-plane binding remain `BLOCKED_REAL_ENV` with `activeTrafficBindings: 0`.
