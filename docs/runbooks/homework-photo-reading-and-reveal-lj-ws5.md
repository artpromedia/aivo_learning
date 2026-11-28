---
status: current
owner: ai-ml-and-infra
last_verified: 2026-11-28
---

# Runbook: homework photo reading and the solution reveal (LJ-D4, LJ-D3)

LJ wave WS5. Two settings decide what a learner can do in Homework Helper
that no code change should decide on its own: whether photos are read, and
whether a worked solution can ever be shown. Both are off in production.
Every step below is a human step. No agent turns either one on.

## 1. Photo reading (decision LJ-D4, finding HW-01)

### What the learner sees today

- ai-svc `GET /api/ai/homework/capabilities` answers whether a photo
  uploaded now would be read by the owned `aivo-vision` model. It decides
  from the same settings the OCR path reads (`AIVO_AI_KILL_SWITCH`,
  `AIVO_SELF_HOSTED_FIRST`, `AIVO_SELF_HOSTED_MODELS`,
  `AIVO_MODEL_GATEWAY_URL`, the per-model tenant rollout, gateway auth) and
  calls no model.
- tutor-svc `GET /api/tutors/homework/capabilities` passes it on as
  `ocr: "available" | "unavailable"` with `ocrReason`, plus `typedEntry: true`.
  If ai-svc cannot be asked, the answer is `unavailable`
  (`capability_check_failed`), never a guess.
- Production values do not list `aivo-vision`, so the answer is
  `unavailable` / `model_not_served`. Clients hide camera and gallery and
  lead with typed entry (the web and mobile change is the UI lane's).
- The hosted test bridge never counts as photo reading. Children's photos
  are never sent to a hosted model.

### Who may turn it on

Only all three of these, in writing, on the change request:

1. the product owner who holds decisions HW-D1 and LJ-D4;
2. the ML platform owner, confirming the model registry record, the
   canary binding with a real-data scorecard, and the in-namespace runtime
   from [the aivo-vision runbook](homework-ocr-aivo-vision.md);
3. the privacy reviewer, confirming the photo path stays inside Aivo.

The values change is then a reviewed pull request by an `ai-ml-and-infra`
owner. The test
`services/ai-svc/tests/test_homework_capabilities_lj_d4.py::test_production_values_keep_aivo_vision_out_until_it_is_qualified`
fails on purpose when `aivo-vision` appears in the production served list;
the same pull request updates it.

### How

1. Complete steps 1 to 4 of [the aivo-vision runbook](homework-ocr-aivo-vision.md).
2. Merge the blocks of
   `infra/helm/aivo-service/overlays/aivo-vision-ocr.disabled.yaml` into
   the environment's values (staging first). Start with a tenant canary:
   `AIVO_SELF_HOSTED_TENANTS_AIVO_VISION` or
   `AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_VISION`.
3. Verify: for a canary learner, tutor-svc
   `GET /api/tutors/homework/capabilities?learnerId=...` answers
   `ocr: "available"`; for a learner outside the canary it answers
   `unavailable` / `not_in_rollout`. Upload a synthetic worksheet and check
   the assignment version's `recognition.deploymentId`.

### Pause or roll back

- Instant: `AIVO_AI_KILL_SWITCH` on ai-svc (capabilities then answer
  `kill_switch` and clients hide the camera), or
  `AIVO_MODEL_KILL_SWITCH=aivo-vision` on model-serving-svc. The second is
  not visible to the capability check: clients keep the camera and photos
  fail with the typed `ocr_unavailable`, so prefer the first or do both.
- Remove `aivo-vision` from `AIVO_SELF_HOSTED_MODELS`: capabilities answer
  `model_not_served` and clients hide the camera again. Typed homework and
  text-layer PDFs keep working throughout.

## 2. The worked-solution reveal (decision LJ-D3, finding HW-03)

### Default

- Off for every learner. Only the learner's parent (the owning parent
  account) or a teacher with a live link can turn it on, per learner:
  `PUT /api/tutors/homework/learner/:learnerId/reveal-policy { "enabled": true }`.
  A learner token can never read or set it; admins cannot set it. Each
  change is audited (`TUTOR_HOMEWORK_REVEAL_POLICY_CHANGED`).
- Storage is the `homework_reveal_policies` table (database lane
  migration, requested in the WS5 handoff). Until it exists every learner
  reads as off and a write answers `503 reveal_policy_storage_unavailable`.
- When on, a reveal still needs the learner's own attempt with work shown
  (not a bare answer), all the hints, a confirmed question, and a solution
  checked to the operator setting below. Every reveal is recorded and shown
  to adults.

### `AIVO_HOMEWORK_REVEAL_REQUIRE_VERIFICATION` (tutor-svc)

| Value | Meaning |
| --- | --- |
| unset, `""`, `ground_truth` | Show only a solution checked against the deterministic solver or an authoritative key. This is the default since LJ-D3. |
| `cross_checked` | Also show a solution two independent generations agreed on. |
| `off`, `none`, `0`, `false`, `no` | Explicit opt-out: show any solution, labelled with how far it was checked. |
| anything else | Read as `ground_truth`. |

Under the default, open tasks (essays, "explain why") and items whose only
key was proposed by a model are not revealed. Changing the setting away
from the default in production needs the product owner's written approval
on the change request. It is not set in any values file today, so it is
the default everywhere.
