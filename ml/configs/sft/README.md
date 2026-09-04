# SFT configurations — shared task/domain adapters only

The adapter lineage for the Aivo ALI program:

| Adapter | Status |
|---|---|
| `aivo-ali-pedagogy-v0.1` | **Configured** (`aivo-ali-pedagogy-v0.1.json`) — the first release is one shared pedagogy adapter. |
| `aivo-ali-ela-v0.1` | Planned only. Trained only if baseline evidence proves domain separation is necessary. |
| `aivo-ali-stem-v0.1` | Planned only. Same condition. |
| `aivo-ali-parent-educator-v0.1` | Planned only. Same condition. |

Rules (enforced in `ml/src/aivo_ml/training/qlora.py`, not just stated
here): adapter names must match `aivo-ali-<task>-v<semver>` with the task
in the approved shared set (pedagogy, ela, stem, parent-educator,
safety); any name carrying a learner/student/tenant/family/school/
district dimension is refused; the training entry point defaults to dry
run; a real run requires the release-authority flag, a signed released
dataset receipt, and a base snapshot at `approved_for_adaptation`.
