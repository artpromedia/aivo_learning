---
status: current
owner: learning-svc service owner
last_verified: 2026-11-28
---

# Unified envelope gate: production shadow mode

Flag: `AIVO_UNIFIED_ENVELOPE_GATES_SHADOW` (learning-svc). Finding A-03 in
`docs/redteam-learner-journeys-2026-11-28/evidence/A-lesson-level.md`.

## What it does

The unified envelope gate checks a served lesson against the learner's
delivery level: readability, grounding and safety, the accommodation verifier,
learner-context disclosure, the WS9 review verdict and the participation
ratio. Today it runs only where `AIVO_UNIFIED_ENVELOPE_GATES` is `"true"`
(staging), and there it refuses the serve when a check fails.

The shadow flag runs the same gate in production **without enforcing it**:

- learning-svc runs the gate on every served lesson-shell (and Learning
  Studio) lesson;
- it records each verdict and per-gate metrics;
- it **never refuses a serve, never changes the served payload, and never adds
  the envelope to the response**. A gate error is recorded and ignored.

The point is to measure how often production lessons would fail before anyone
turns enforcement on.

## Current state

- `infra/helm/aivo-service/values-production-learning-svc.yaml` states
  `AIVO_UNIFIED_ENVELOPE_GATES_SHADOW: "false"`. The enforcing flag
  `AIVO_UNIFIED_ENVELOPE_GATES` is unset (off) in production.
- learning-svc does **not read the shadow flag yet**. The reader is requested
  from the learning-svc lane in
  `docs/redteam-learner-journeys-2026-11-28/handoffs/ws1-claude.md`. Until it
  ships, setting the flag to `"true"` has no effect.

## Who may switch it on

Only the **learning-svc service owner** (the learning and assessment backend
lane) may switch the shadow flag on, with the release lead of the current wave
approving the pull request. Nobody switches it on by merging an unrelated
change, and a merge alone never counts as approval.

Turning on **enforcement** (`AIVO_UNIFIED_ENVELOPE_GATES: "true"` in
production) is a separate decision, not covered by this runbook. It needs at
least 7 days of shadow data with the failure rate reviewed by the same owner.

## Before switching it on

1. The learning-svc build being deployed reads `AIVO_UNIFIED_ENVELOPE_GATES_SHADOW`
   with the semantics above (check its release notes or the handoff).
2. The WS9 reviewer cost is understood. In shadow mode learning-svc should use
   a cached or certified verdict where one exists and record
   `ws9: not_run_shadow` otherwise, so the flag adds no model calls to a
   production serve. If the build calls the reviewer in shadow, confirm the
   budget with the AI services owner first.
3. The gate runs off the serve's critical path, or within a bounded timeout,
   so a learner never waits on it.

## Switch on

1. In `infra/helm/aivo-service/values-production-learning-svc.yaml`, change
   `AIVO_UNIFIED_ENVELOPE_GATES_SHADOW` from `"false"` to `"true"`. Change
   nothing else in the same pull request.
2. Deploy through the normal production deploy.
3. Confirm that the shadow metrics and log events appear (names are set by the
   learning-svc reader; the requested names are
   `aivo_lesson_envelope_gate_shadow_total{outcome, gate}` and the log event
   `lesson_envelope_gate_shadow`).
4. Confirm that the lesson serve error rate (`lesson_gate_failed` 503s) has
   not moved. It must stay at zero in production while only shadow is on.

## Switch off

Set the value back to `"false"` and deploy. No data migration is involved;
recorded verdicts stay for analysis.
