# Adaptation compatibility receipts (C06)

This directory holds `aivo.adaptation-compatibility-receipt/1` documents: the
MEASURED proof that one closed training recipe (`ml/configs/recipes/<family>-<precision>-<hardware>.json`)
adapts one exact base snapshot on one hardware profile.

## What a receipt proves

Produced ONLY by `ml/scripts/probe_adaptation_compatibility.py` on a real GPU host. The probe
binds the snapshot directory to its signed document, loads the exact snapshot under the recipe's
loader options, applies every recipe option and reads it back, attaches PEFT on the verified
target modules, runs one forward/backward on one synthetic batch (random token ids — never
learner text), records the measured peak VRAM, saves and reloads the PEFT adapter and compares
the trainable state, hashes the frozen base before and after, and signs the result with the
training keyring (`AIVO_TRAINING_RECEIPT_KEY_V<N>`).

A recipe's `compatibility.status` may be set to `verified` (with `receiptRef` pointing here)
ONLY after such a receipt exists with `outcome: compatible`. `aivo_ml.training.recipe.compatibility_issues`
refuses a real run unless the receipt's `recipeId`/`recipeVersion`, `weightsDigest` and
`hardwareProfile` are the recipe's and the run's — a receipt for another snapshot (the bf16
parity reference of the FP8 tutor base, for instance) never transfers.

## What is NOT a receipt

* A `aivo.adaptation-compatibility-probe-blocked/1` record (the probe ran without torch, CUDA
  or a signing key). It is unsigned, carries no measurements and never satisfies a recipe.
* Anything written by hand, by a CPU fixture, or by a test double. Tests build synthetic
  receipts under their own keyring in `tmp_path`; nothing synthetic is committed here.

## State

No receipt exists yet. Both committed recipes (`qwen3_5_moe/fp8/a100-80gb` for the aivo-tutor
base, `qwen3_5/bf16/a100-80gb` for the aivo-reasoner base) are `compatibility.status: unverified`
and every real run under them is refused (`recipe-compatibility-unverified`) until the probe is
executed on the qualified Pod — see `docs/aivo-model-program/QLORA_TRAINING_RUNBOOK.md` §6.5.
