---
status: current
owner: learning-svc service owner
last_verified: 2026-11-28
---

# Unified envelope gate: measure-only mode in production

Flags (learning-svc):

| Flag | Serve path | Reader | Production value |
| --- | --- | --- | --- |
| `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE` | lesson-shell lessons | requested from the learning-svc lane (LJ WS1 handoff) | `"false"` |
| `AIVO_STUDIO_ENVELOPE_GATE_MEASURE` | Learning Studio `/prepare` and `/delivery` | learning-svc, LJ WS6 (`served-lesson-gate.ts`) | `"false"` |

Finding A-03 in `docs/redteam-learner-journeys-2026-11-28/evidence/A-lesson-level.md`.

## What it does

The unified envelope gate checks a served lesson against the learner's
delivery level: readability, grounding and safety, the accommodation verifier,
learner-context disclosure, the WS9 review verdict and the participation
ratio. It enforces only where `AIVO_UNIFIED_ENVELOPE_GATES` is `"true"`
(staging today), and there it refuses the serve when a check fails.

A measure flag runs the same gate on its serve path **without enforcing it**:

- learning-svc runs the gate on every serve of that path;
- it records each verdict and per-gate metrics, and logs failures;
- it **never refuses a serve, never changes the served payload, and never adds
  the envelope to the response**. A gate error is recorded and ignored.

If `AIVO_UNIFIED_ENVELOPE_GATES` is `"true"`, enforcement wins and the measure
flags have no effect. Measuring never enforces.

The point is to see how often production lessons would fail before anyone
turns enforcement on.

## Current state

- `infra/helm/aivo-service/values-production-learning-svc.yaml` states both
  flags as `"false"`. `AIVO_UNIFIED_ENVELOPE_GATES` is unset (off) in
  production.
- learning-svc does **not read `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE` yet**.
  The reader is requested in
  `docs/redteam-learner-journeys-2026-11-28/handoffs/ws1-claude.md`. Until it
  ships, setting that flag to `"true"` has no effect.
- `AIVO_STUDIO_ENVELOPE_GATE_MEASURE` is read once the LJ WS6 learning-svc
  change is merged. Its owner asked that it stay off in production.

## Who may switch them on

Only the **learning-svc service owner** (the learning and assessment backend
lane) may switch either flag on, with the release lead of the current wave
approving the pull request. Nobody switches a flag on by merging an unrelated
change, and a merge alone never counts as approval.

Turning on **enforcement** (`AIVO_UNIFIED_ENVELOPE_GATES: "true"` in
production) is a separate decision, not covered here. It needs at least 7 days
of measure-mode data with the failure rate reviewed by the same owner.

## Before switching one on

1. The learning-svc build being deployed reads the flag with the semantics
   above (check its release notes or the handoff).
2. The WS9 reviewer cost is understood. In measure mode learning-svc should use
   a cached or certified verdict where one exists and record the review as not
   run otherwise, so the flag adds no model calls to a production serve. If the
   build calls the reviewer while measuring, confirm the budget with the AI
   services owner first.
3. The gate runs off the serve's critical path, or within a bounded timeout,
   so a learner never waits on it.

## Switch on

1. In `infra/helm/aivo-service/values-production-learning-svc.yaml`, change
   the one flag from `"false"` to `"true"`. Change nothing else in the same
   pull request.
2. Deploy through the normal production deploy.
3. Confirm the measure log events and metrics appear. Studio logs
   `lesson_studio_*_envelope_gate_measured` on a failure. For lesson-shell the
   requested names are the log event `lesson_shell_envelope_gate_measured` and
   the counter `aivo_lesson_envelope_gate_measured_total{path, outcome, gate}`.
4. Confirm the lesson serve error rate has not moved: no `lesson_gate_failed`
   503s in production while only measure mode is on.

## Switch off

Set the value back to `"false"` and deploy. No data migration is involved;
recorded verdicts stay for analysis.
