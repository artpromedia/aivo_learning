# GROUNDRULES — Learner Stage + Lesson Shell implementation

Read this before touching any Stage/Shell code. Sessions 1–4 of the design
handoff (`design_handoff_learner_stage/sessions/`) assume these rules; the
design files in `design_handoff_learner_stage/designs/` are the behavioral
source of truth for interaction, motion, copy, and feedback.

## Identity

- `packages/lesson-shell/src/registry.ts` is **authoritative for tutor
  identity**: colors, tints, borders, promises, rooms, archetypes, scoring
  modes, meter labels. Never invent tokens. The Stage files' marketing
  palette survives only as world/theme art (ADR-001;
  `REGISTRY-PARITY.md` lists the eight drifted tutors).
- Homework is **not a 15th tutor**: it is a mode. Intake detects the
  subject (`detectHomeworkTutor`: chip → keyword → Compass fallback) and
  opens the subject tutor's shell with guardrails on — guardrail banner
  ("We do the thinking together. You do the learning."), "Homework power"
  meter, homework coach copy.

## Pedagogy stays server/engine-side

- The client **never invents pedagogy**. Everything renders from validated
  lesson scripts (`@aivo/lesson-shell` `Lesson`/`Step`) and SceneSpecs
  (`@aivo/content-pack` `SceneSpec` v1).
- **Correctness is decided by deterministic engine code** — zone counts,
  sequences, bins, numeric answers. Never by a model, never ad hoc in a
  component. The only model-evaluated input is handwriting, through the
  `InkAssessor` interface (ADR-003), and it never blocks: below the
  confidence threshold the coach asks the learner to also tap the pad.

## Scoring modes (exact contract, SPECS §5)

- `graded` — hints available; a wrong answer dims the scene softly, keeps
  the learner's work on the board, and offers the hint. Never a red X.
- `gentle` (Echo, Harmony, Vigor, Forge) — wrong answers are **never
  marked**: warm reframe + auto-hint, then the lesson moves on.
- `unscored_reflective` (Muse) — every answer advances; reflection replaces
  scoring.
- Show-what-you-know steps: `isCheck: true`, `noHintPenalty` — the help
  ladder stays available and the badge says so ("No hint penalty — asking
  is smart").
- **Meters are fill-only** — they never decrease on a miss. Labels:
  "Mastery" default, Harmony "Feeling stronger", homework "Homework power".

## Register + adaptation

- Band registers: **K–5** concrete worlds, ≥ 64 px targets, full
  celebration; **6–8** structured tools; **9–12** studio-dark register,
  58 px coach, no idle bob, quiet win copy, ≤ 10 celebration particles.
- Adaptation arrives as **render flags only** (brain-svc adaptation profile
  → motion budget, band register, gentle overrides). Flags change rendering
  — never surface as labels, levels, or diagnoses in UI or DOM.

## Accessibility (not a pass at the end — WCAG 2.2 AA)

- Focus rings on every interactive element; never color-only meaning.
- A **tap-tap alternative for every drag** (select, then tap the target);
  everything keyboard and switch operable; learner touch targets ≥ 64 px
  (≥ 44 px on adult surfaces).
- Captions for all tutor audio (CC line in Echo's card); read-aloud with
  word-by-word highlight.
- `prefers-reduced-motion` honored everywhere: bob, burst, drift, and EQ
  animations gate off.
- **Nowhere** a timer, streak, red X, or buzzer. Incorrect = scene softens
  (dim 0.28, auto-release 1.6 s) + soft falling tone + scaffold; the
  learner's work and answer stay on the board.
- Every sound cue is optional — a muted run must be fully playable.

## Motion + sound

- Use the shared engines: motion constants in `@aivo/brand`
  (`STAGE_MOTION`) and the WebAudio cue module in `@aivo/stage-engine`
  (ported from the prototype synth — do not rewrite it). Timings per
  SPECS §3 (snap-settle 400 ms `cubic-bezier(0,0,.2,1)`, grab 200 ms scale
  1.14, badge pop 350 ms overshoot 1.35, wrong wiggle 400 ms ±7 px, …).
