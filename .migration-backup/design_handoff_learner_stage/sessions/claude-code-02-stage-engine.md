<!-- SESSION 2 of 5 — paste into Claude Code at the repo root. Requires
Sessions 0–1 merged. -->

# Session 2 — Stage engine: the `manipulate` primitive, ink, themes

Read `docs/stage-implementation/GROUNDRULES.md`, then play
`design_handoff_learner_stage/designs/AivoLearnerStage.dc.html` in all three
theme packs, with sound on and off and with reduced motion on. That file is
the behavioral spec. One critical inversion: the prototype hardcodes its
scenes and themes in component code — you are building the opposite, a Stage
that renders any valid **SceneSpec v1** (Session 0) with theme packs as data.
The `.dc` prototype is React underneath (class component, state, refs,
pointer events), so port the logic; do not port its `support.js` runtime.

## Build (new stage-engine package + a `manipulate` step kind)
- **Design space.** 1280×800 coordinate space scaled to fit per ADR-002 —
  port the prototype's `fitStage()` approach. Manipulative and zone positions
  are percentages of that space, as in the prototype.
- **Manipulatives.** Pointer-drag plus the full tap-tap alternative (select,
  then tap a zone). States and timings from SPECS §1/§3: resting bob (gated
  by reduced-motion and band), grab lift 200 ms scale 1.14 + shadow, drag,
  snap-settle 400 ms `cubic-bezier(0,0,.2,1)`, return-home, tap-to-count
  badge pop 350 ms overshoot 1.35 with the rising per-item count tones.
  ≥ 64 px effective targets; fully keyboard and switch operable; screen-
  reader labels announce scene state ("astronaut two of three, in the cargo
  bay").
- **Drop zones.** Empty = dashed with ghost numeral; eligible while an item
  is in flight = accent ring, scale 1.12; filled; complete. Capacity readable
  at a glance.
- **Prompt card + read-aloud.** Word-by-word highlight at 320 ms/word with
  the read-aloud tick; skill eyebrow.
- **Ink layer.** Full-stage canvas overlay: pen in the theme's two ink
  colors, eraser, undo; stylus auto-enters ink (`pointerType === 'pen'`),
  finger toggles via the one visible control; a designated handwriting
  answer box. Store strokes; hand them (plus a rendered PNG) to the
  `InkAssessor` interface stub from ADR-003. Ink and drag must never fight —
  match the prototype's mode behavior.
- **Scaffolds.** Ten-frame hidden → scaleIn 500 ms, filling with placement
  progress; count-on support. Arrival framed as a gift, per design.
- **Feedback.** Incorrect: scene dims to 0.28 over 600 ms, auto-release
  1.6 s, soft falling tone, the learner's work and answer stay on the board,
  scaffold appears per the spec'd attempt threshold. Correct: theme-native
  particle burst 1.1–1.9 s, ≤ 26 particles (≤ 10 for band 9–12), skippable,
  win copy from the scene. Number pad + check button; keyboard digits,
  Backspace, Enter, matching the prototype.
- **Theme packs as data.** Extract Space / Ocean / Dinosaurs from the
  prototype's `TH()` table into pack definitions: world layers (the CSS-drawn
  scenes — port as theme components), sprite, container art and words, copy
  templates (prompt/greet/full/nudge/win), ink colors, particle set, progress
  stops + mover, load text, sounds. 700 ms crossfade between packs. Emoji
  sprites are fine for v1; the pack format must allow art swaps later.
- **Phases.** loading (theme load text + mover drift) → instruction →
  working → celebration → next; plus paused. Scene data arrives as SceneSpec
  fixtures — start with the 3+2 and 2+2 scenes as JSON, not code.

## Acceptance
- The 3+2 SceneSpec renders in all three packs with layout, states, and
  motion timings within ±10% of SPECS §3.
- Axe clean; a full keyboard-only and a full tap-tap-only run of the 3+2
  scene recorded; muted run fully playable; reduced-motion run shows no bob,
  burst, or drift.
- Engine unit tests: place/count/check reducers, success-rule evaluation,
  spec→render mapping snapshot for each theme.
Stop for review before Session 3.
