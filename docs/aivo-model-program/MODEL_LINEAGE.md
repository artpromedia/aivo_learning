# Model Lineage — Aivo ALI Program

- **Starting commit (Prompt 02 branch base):** `344982ecf089735ac07a3485b12c46a147fbeb77`
- Machine-checked companion: `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`.

## 1. Lineage graph (current, honest state)

```
UPSTREAM CANDIDATES (intent only; nothing acquired, nothing approved)
  Qwen/Qwen3.5-9B-Base ─────────────┐  base_bakeoff track
  mistralai/Ministral-3-8B-Base-2512 ┘  (compared only with each other)
  Qwen/Qwen3.5-9B ───────────────────┐  post_trained_suitability track
  mistralai/Ministral-3-8B-Instruct-2512 ┘ (never compared against base stage)
        │ acquisition (immutable 40-hex pin, signed snapshot,
        │ read-only mirror)                      [BLOCKED_REAL_ENV: not yet run]
        ▼
  SNAPSHOTS at metadata_unverified
        │ signed approvals: security → legal → educational → release
        ▼
  approved_for_adaptation                         [none exists; registry EMPTY]
        │ + RELEASED SFT dataset (WS2 gate bundle) [none exists]
        │ QLoRA (dry-run default; release-authority + GPU for real)
        ▼
  aivo-ali-pedagogy-tutor-v0.1 / aivo-ali-pedagogy-reasoner-v0.1
        │ (one adapter per ADR 0024 pool base: Qwen3.5-35B-A3B-FP8 / Qwen3.8-27B)
        │ optional, gated: DPO (6 preconditions) → separate artifact
        ▼
  candidate artifact → EXISTING registry: offline → (all offline gates PASS) → shadow
                       [canary/production structurally unreachable from this pipeline]
```

## 2. Adapter lineage

| Adapter | Task | Status |
|---|---|---|
| `aivo-ali-pedagogy-tutor-v0.1` | pedagogy (shared), aivo-tutor pool base `hf:Qwen/Qwen3.5-35B-A3B-FP8` | **Configured** (`ml/configs/sft/aivo-ali-pedagogy-tutor-v0.1.json`); not trained — base ladder unsigned, training image lacks `qwen3_5_moe`. |
| `aivo-ali-pedagogy-reasoner-v0.1` | pedagogy (shared), aivo-reasoner pool base `hf:Qwen/Qwen3.8-27B` | **Configured** (`ml/configs/sft/aivo-ali-pedagogy-reasoner-v0.1.json`); not trained — base ladder unsigned, training image lacks `qwen3_5`. |
| `aivo-ali-ela-v0.1` | ELA (shared) | Planned only; trained only if baseline evidence proves domain separation is necessary. |
| `aivo-ali-stem-v0.1` | STEM (shared) | Planned only; same condition. |
| `aivo-ali-parent-educator-v0.1` | parent/educator explanation (shared) | Planned only; same condition. |
| `aivo-ali-pedagogy-dpo-v0.1` | pedagogy DPO | Readiness config only (`ml/configs/dpo/`); all six preconditions currently false. |

Prohibited forever: any learner-, student-, tenant-, family-, school- or
district-specific adapter (refused by name in `qlora.py`, by binding shape in
the contracts, and by the production config validator).

## 3. Identity chain (every artifact content-addressed + signed)

candidate spec → snapshot {immutableRevision, upstreamCommit, role digests,
fileManifestDigest, sbomDigest, policyDigest, capturedByCommit,
containerDigest, signature} → approval records {snapshotId + weightsDigest
bound, signed} → dataset receipt {manifest digest, 8-artifact digests,
signature} → adapter receipt {configDigest, baseWeightsDigest,
datasetManifestDigest, adapterDigest, codeCommit, containerDigest, signature}
→ registry binding {artifactDigest, scorecard, ADR-0018 receipt}.

## 4. Current blockers (all honest, none silent)

1. No immutable upstream revisions pinned; no acquisition executed (network +
   operator host) — `BLOCKED_REAL_ENV`.
2. No signed approval records; `APPROVED_BASE_MODELS` is empty by design.
3. No rights-cleared SFT corpus; the release gates have never emitted a
   `released` receipt for real data.
4. No GPU: capacity probe allocation test, bake-off execution and QLoRA
   training all report `BLOCKED_REAL_ENV` in this environment.
