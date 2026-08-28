# QLoRA Training Runbook — Governed Adaptation (SFT) + DPO Readiness

- **Starting commit (Prompt 02 branch base):** `344982ecf089735ac07a3485b12c46a147fbeb77`
- **Code:** `ml/src/aivo_ml/training/qlora.py` · CLI `ml/scripts/train_qlora.py` ·
  configs `ml/configs/sft/`, `ml/configs/dpo/` · pinned deps
  `ml/requirements-adaptation.txt`
- **Status:** governance implemented and proven (dry-run, refusal and
  blocked paths test-pinned). No real adapter has been trained —
  training requires an `approved_for_adaptation` snapshot (none exists;
  the registry is empty), a released dataset (none exists) and a real GPU
  (`BLOCKED_REAL_ENV` here).

## 1. What may be trained

SHARED task/domain adapters ONLY: `aivo-ali-<task>-v<semver>` with the task
in {pedagogy, ela, stem, parent-educator, safety}. Names carrying a
learner/student/tenant/family/school/district dimension are REFUSED by
`validate_adapter_name` — per-entity weights are prohibited platform-wide
(reinforcing the production config validator and the binding contract from
Prompt 01). The first release is ONE shared pedagogy adapter
(`aivo-ali-pedagogy-v0.1`); ela/stem/parent-educator remain PLANNED unless
baseline evidence proves domain separation is necessary
(`ml/configs/sft/README.md`, `MODEL_LINEAGE.md`).

## 2. Dry run is the default

```bash
python3 ml/scripts/train_qlora.py --config ml/configs/sft/aivo-ali-pedagogy-v0.1.json \
  --snapshot <approved-snapshot-dir> --snapshot-doc snapshot.json \
  --dataset-receipt dataset-receipt.json
```

plans + validates + emits a SIGNED `dry_run` receipt. Nothing touches a GPU.

A REAL run requires ALL of:

1. `--execute --release-authority` (the explicit release-authority flag);
2. a dataset receipt that is SIGNED and `released` (the full WS2 gate bundle),
   digest-matching the config;
3. a base snapshot at `approved_for_adaptation` (the signed 4-rung ladder);
4. torch + peft + transformers + a CUDA device — absent any, the receipt says
   `blocked_real_env`, never a silent skip.

## 3. Run guarantees (receipted on every exit)

Deterministic seed · dataset digest · configuration digest · base snapshot
digest · adapter digest · code commit · container digest · environment + GPU
record · training/validation metrics · checkpoint recovery + cancellation
handling (`cancelled` receipts) · failure receipts · safetensors-only inputs
and outputs · **no automatic merge into base weights** — the adapter is stored
separately, and the receipt carries the merge policy line.

Target modules are VERIFIED against the loaded model's `named_modules()`
(`verify_target_modules`); a config-only candidate list is labeled unverified
and a real run refuses it. Nothing assumes a module list.

## 4. DPO (readiness only — nothing in the repo runs DPO)

`ml/configs/dpo/aivo-ali-pedagogy-dpo-v0.1.json` + `evaluate_dpo_readiness`.
A DPO run may start only when ALL six preconditions are evidenced:

1. SFT passed its complete evaluation gate;
2. preference data educator-reviewed;
3. preferred/rejected responses linked to task and rubric;
4. the preference dataset passed the SAME rights + privacy gates;
5. release-authority approval;
6. hardware probe confirmed capacity (`VERIFIED_FIT`).

DPO produces a SEPARATE receipt and a SEPARATE candidate artifact.

## 5. Promotion (existing ladder only)

`ml/src/aivo_ml/promotion.py` builds registrations for the EXISTING
model-serving registry: `offline` only — or `shadow` once every offline gate
row is `PASS`. Canary/production are structurally absent from this pipeline
(`REGISTRABLE_STAGES` is a closed 2-tuple; test-pinned). The registry's own
contract validation, ADR-0018 receipt gate, stage ladder and rollback rules
apply unchanged on top.
