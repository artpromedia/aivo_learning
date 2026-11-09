# SFT configurations — shared task/domain adapters only

The adapter lineage for the Aivo ALI program:

| Adapter | Status |
|---|---|
| `aivo-ali-pedagogy-tutor-v0.1` | **Configured** (`aivo-ali-pedagogy-tutor-v0.1.json`) — the shared pedagogy adapter for the aivo-tutor pool base `hf:Qwen/Qwen3.5-35B-A3B-FP8` (ADR 0024, `model_type` `qwen3_5_moe`). Base ladder unsigned. |
| `aivo-ali-pedagogy-reasoner-v0.1` | **Configured** (`aivo-ali-pedagogy-reasoner-v0.1.json`) — the same pedagogy adapter for the aivo-reasoner pool base `hf:Qwen/Qwen3.8-27B` (`model_type` `qwen3_5`). Base ladder unsigned. |
| `aivo-ali-ela-v0.1` | Planned only. Trained only if baseline evidence proves domain separation is necessary. |
| `aivo-ali-stem-v0.1` | Planned only. Same condition. |
| `aivo-ali-parent-educator-v0.1` | Planned only. Same condition. |

The two pools have different bases, so one task needs one adapter per
base: a LoRA delta trained on one base is meaningless on the other.
Qwen2.5-7B-Instruct (`aivo-educore`) is the rollback model of both pools
and is no longer an adaptation target.

Rules (enforced in `ml/src/aivo_ml/training/qlora.py`, not just stated
here): adapter names must match `aivo-ali-<task>[-<pool>]-v<semver>` with
the task in the approved shared set (pedagogy, ela, stem, parent-educator,
safety) and the optional pool one of `tutor`, `reasoner`; any name
carrying a learner/student/tenant/family/school/
district dimension is refused; the training entry point defaults to dry
run; a real run requires the release-authority flag, a signed released
dataset receipt, and a base snapshot at `approved_for_adaptation`.

C06: every `training.*` option reaches the loader or is refused —
`gradientCheckpointing` is applied (and read back) through the closed
recipe in `ml/configs/recipes/` and must agree with it
(`recipe-config-disagree:<key>`); an unknown `training` key is refused
(`config-option-ignored:<key>`) rather than silently dropped.
