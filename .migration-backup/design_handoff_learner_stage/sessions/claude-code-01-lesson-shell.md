<!-- SESSION 1 of 5 — paste into Claude Code at the repo root. Requires
Session 0 merged (SceneSpec v1, brand tokens, motion/sound engines,
GROUNDRULES.md). -->

# Session 1 — Lesson Shell: chrome, step renderers, homework desk

Read `docs/stage-implementation/GROUNDRULES.md`, then play
`design_handoff_learner_stage/designs/AivoLessonShell.dc.html` end to end —
all 14 tutors plus the homework desk. It is the behavioral spec for this
session. Implement in the learner stage route in `apps/web`
(`/learner/stage/[tutorId]`), driving everything through the existing engine
(`machine.ts`, `score.ts`, `summary.ts`) — extend the engine, never fork it.

## 1. Shell chrome (match the design, registry-true)
- Per-tutor room: tint and border from registry tokens; room name and promise
  line from the registry; Cloud Coach (`designs/assets/cloud-coach.png`)
  with speech bubble as an `aria-live="polite"` region; idle float gated by
  reduced-motion and the 9–12 register.
- Six-stage roadmap pills — ready / learn / guided / practice / show /
  reflect — with current + done states.
- Meter: fill-only, never decreases; label per registry ("Mastery" default,
  Harmony "Feeling stronger", homework "Homework power").
- "I'm stuck" ladder: nudge → strategy → show me. Track `helpUsed`; on
  `isCheck` steps apply `noHintPenalty` and show the badge saying the ladder
  is free here.
- Pause overlay with the designed copy ("Breathe in… breathe out. Your work
  is saved.") and 7-day resume; exit ticket + confidence chips; session
  summary screen.

## 2. Step renderers (motion + sound from the Session-0 engines)
- `checkin` — any answer advances; visually incapable of being wrong.
- `teach` — visual card with the one-line visual (`v:`) treatment.
- `mcq` guided/practice/show — hint pre-baked on guided; incorrect = scene
  dim + soft falling tone + answer preserved + hint offered. Never a red X.
- `order` — tap-in-sequence; wrong pick gets the 400 ms ±7 px wiggle (never
  red), correct picks settle into the stack.
- `speak` — model line → simulated recording (2.2–2.6 s + waveform) with a
  tap-to-continue fallback; real capture wired behind the Session-0 feature
  flag; caption (CC) line always rendered for Echo.
- `move` — tap counter, learner-paced, no timer anywhere.
- `reflect` — chips, any choice valid. `exit` — ticket + confidence.

## 3. Scoring modes, exactly
graded / gentle / unscored_reflective behave per GROUNDRULES. Gentle tutors
(Echo, Harmony, Vigor, Forge) accept wrong answers with a warm reframe and
auto-hint and never mark them; Muse advances on every answer.

## 4. Homework desk
Intake chips → `detectHomeworkTutor` → the subject tutor's shell in homework
mode: guardrail banner ("We do the thinking together. You do the learning."),
"Homework power" meter, coach line switches to homework coaching copy.

## 5. Content
Port all 14 authored lesson scripts (and the homework intake flows) from the
design's `LESSONS()` into the repo's content seed format as data, preserving
the copy verbatim — it is design-approved child-facing language. No lesson
content lives in components.

## Acceptance
- Every tutor plays a full six-stage lesson with its registry identity and
  scoring mode; homework routes correctly from every intake chip.
- Axe clean on the shell and every step kind; one full keyboard-only lesson
  run and one muted run recorded in the PR description.
- No regression to `packages/lesson-shell` engine tests; registry alignment
  tests stay green.
Stop for review before Session 2.
