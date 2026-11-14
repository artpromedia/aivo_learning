# PORT-NOTES — Learner work surfaces (S5)

Builds `design_handoff_aivo_lms/designs/LearnerSurfaces.dc.html` (ink · geometry · number-line+math ·
scratchpad) on the in-app backend.

## Source
Ports the concept of `AIVO-LMS/packages/learner-surfaces` (InkCanvas + stroke model, geometry,
MathExpressionSurface, ScratchpadSurface, `describeSurface` a11y, surface telemetry) — re-homed as
in-app components + a capture service rather than a separate workspace package, to stay on the in-app
pattern and avoid workspace-build coupling.

## What was built
- `services/surfaces/service.ts`: a **pure, tested `describeSurface()`** (screen-reader text per
  surface), `getSurfaces` (math problem + number-line ticks + 5 input methods), and `captureSurface`
  (stores the submission + a11y description + correctness, audits, emits `learner.surface.submitted`).
  The number-line/expression answer is graded server-side (2/3 − 1/6 = 1/2). Scratchpad is **never
  scored** (`correct = -1`).
- schema `surface_submissions` (migration `0006`). Access reuses S4's `canParticipate` (learner-self;
  guardians via guardianIds; staff/admin tenant-scoped). New event `SURFACE_SUBMITTED`.
- UI `components/learner/LearnerSurfaces.tsx` at `/learner/surfaces`: 4 surfaces + the shared
  **input-parity bar** (touch/keyboard/switch-scan/eye-gaze/voice). Ink is a real pointer-draw SVG
  (pen/highlighter/eraser/ruler + undo, captures stroke count); geometry renders the measured triangle
  with an aria-live "Measure" readout; math has a **keyboard-operable number line** (each tick is a
  button) + a math-expression input + Check; scratchpad is a private, never-scored textarea.

## Accessibility
Reduced-motion honored; every control is a real `<button>`/input (switch-scan + eye-gaze map to
focus+activate; keyboard works natively). An `aria-live` region announces each capture's
`describeSurface` result. Per-surface "Non-pointer parity" notes document the switch/dwell/keyboard
path (from the design). Math number-line is fully keyboard-operable today.

## Deferred seams (documented)
- Eye-gaze **dwell-to-place** and switch **scan cycles** are input-layer enhancements over the
  existing focus+activate path (hardware/integration, not app logic).
- Pressure-sensitive stylus + palm-rejection are device capabilities; the ink model captures strokes
  and is ready to record pressure when available.
- Ink/geometry capture stroke/shape summaries today (count, vertices, area); full vector persistence +
  geometry vertex-drag editing extend the same payload + `surface_submissions.payload` jsonb.

## B12 (Nov 2026) — the math task is learning-svc's
The canonical surface and this fallback used to disagree: learning-svc served ONE fixed fraction
task to every grade (and returned its key), while this service resolved a different task per grade
from a local bank with a local key. Now the task catalogue, the per-subject instructional-level
resolution, attempts, scoring and the durable ink artifact all live in learning-svc
(`docs/backend-prek12-adaptive-2026-11-08/contracts-b12-math-surface.md`). `getSurfaces` reaches
`GET /api/learning/surfaces/math/task` with the BFF's service auth and renders what it serves
(`state: "ready"`); when learning-svc is unconfigured/unreachable it returns an explicit
`state: "unavailable"` — no local task, no local key. `captureSurface("math")` is likewise
`unavailable`; math answers go through `POST /api/learning/surfaces/math/attempts/:attemptId/answer`.
Ink / geometry / scratchpad capture is unchanged (never scored).

## Tests
`__tests__/surfaces.test.ts`: `describeSurface` for all four surfaces, `getSurfaces` ready / unavailable /
typed-refusal / key-leak refusal, math capture refused locally, ink/scratchpad captured-but-ungraded,
and learner-self + cross-tenant scope. `new-learner-lifecycle.test.ts` F-09 asserts the canonical
per-learner task and the honest `unavailable` state.
