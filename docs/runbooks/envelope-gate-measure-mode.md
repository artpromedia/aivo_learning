---
status: current
owner: learning-svc service owner
last_verified: 2026-12-05
---

# Unified envelope gate: measure-only mode in production

Flags (learning-svc):

| Flag | Serve path | Reader | Production value |
| --- | --- | --- | --- |
| `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE` | lesson-shell `/prepare` | learning-svc (`served-lesson-gate.ts`, `lessonShellEnvelopeGateMeasured`) | `"false"` |
| `AIVO_STUDIO_ENVELOPE_GATE_MEASURE` | Learning Studio `/prepare`, `/delivery` and studio reserve fills | learning-svc, LJ WS6 (`served-lesson-gate.ts`, `lesson-studio-reserve.ts`) | `"false"` |
| `AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT` | lesson-shell background measurement | learning-svc | unset (default 2 per process, 1 to 16) |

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
- learning-svc reads `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE` (lesson journey
  fix CC3, 2026-12-05). With it on and the unified gates off, prepare decides
  and sends the serve exactly as with the gate off, then runs the gate in the
  background on the lesson it served. At most
  `AIVO_ENVELOPE_GATE_MEASURE_MAX_IN_FLIGHT` runs are in flight per process;
  past that a serve is not measured and the skip is counted. The run ignores
  the request's deadline, never retires a script and never changes the
  session.
- `AIVO_STUDIO_ENVELOPE_GATE_MEASURE` also covers studio reserve fills: with
  it on and the unified gates off, a fill runs the gate and stores the row
  whatever the outcome, with receipts `status: "measured_passed"` or
  `"measured_failed"` (and `mode: "measure_only"`) instead of `"not_run"`.
  The row's `safety_gate_result.passed` stays `false`, so a measured row never
  counts as gated. Its owner asked that the flag stay off in production;
  decision D3 in `docs/release/2026-12-05-lesson-journey-fix-agent-prompts.md`
  is pending.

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
2. The WS9 reviewer cost is understood. The current build **does call the
   reviewer while measuring** when no cached or certified verdict exists for
   the content (verdicts are cached per tenant and content digest, so a
   template is reviewed once per tenant and review basis). Confirm the budget
   with the AI services owner first.
3. The gate runs off the serve's critical path, or within a bounded timeout,
   so a learner never waits on it.

## Switch on

1. In `infra/helm/aivo-service/values-production-learning-svc.yaml`, change
   the one flag from `"false"` to `"true"`. Change nothing else in the same
   pull request.
2. Deploy through the normal production deploy.
3. Confirm the measure log events and metrics appear. Studio logs
   `lesson_studio_*_envelope_gate_measured` on a failure and reserve fills log
   `lesson_reserve.fill_gate_measured`. Lesson-shell logs
   `lesson_shell_envelope_gate_measured` for every measured serve. The counter
   `aivo_lesson_envelope_gate_measured_total{path, outcome, gate}` counts
   `path` `lesson_shell` and `studio_reserve`, `outcome` `passed`, `failed`,
   `error` or `skipped_busy`, and one increment per failed gate (`gate="none"`
   otherwise).
4. Confirm the lesson serve error rate has not moved: no `lesson_gate_failed`
   503s in production while only measure mode is on.

## Switch off

Set the value back to `"false"` and deploy. No data migration is involved;
recorded verdicts stay for analysis.
