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

## Tests
`__tests__/surfaces.test.ts` (5): `describeSurface` for all four surfaces, `getSurfaces` config,
number-line/expression grading + submission + audit, ink/scratchpad captured-but-ungraded, and
learner-self + cross-tenant scope. `tsc` clean · `next lint` clean · full web suite **152 green**.
