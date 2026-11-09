<!-- SESSION 3 of 5 — paste into Claude Code at the repo root. Requires
Sessions 0–2 merged. -->

# Session 3 — Content migration and band activities

Read `docs/stage-implementation/GROUNDRULES.md`, then play
`design_handoff_learner_stage/designs/AivoStageAllTutors.dc.html` (31 K–5
scenes, tap-only) and `designs/AivoStageCurriculum.dc.html` (K–12 matrix, six
flagship interfaces, 25 operable specs). This session turns designed content
into authored, spec-driven content.

## 1. Migrate the 31 scenes into content-pack
The AllTutors file encodes scenes in its own dialect (per-tutor `topics` with
`type`, `variant: 'bin'`, `src` items with categories, `slots` with capacity,
and the `prompt/greet/nudge/oops/win` copy block). Convert every scene into a
SceneSpec v1 seed in content-pack — write a small converter or migrate by
hand, but the result is data with copy preserved verbatim. Nothing stays
hardcoded in the design dialect.

## 2. Implement the remaining tap-only primitives as spec-driven renderers
From SPECS §1, matching the design file's behavior and the motion/sound
engines: place/bin sorting (select → tap bin, wrong-wiggle, settle, stacked
fill), sequence/order stacks, rhythm pads (pad and chord synth voices from
SPECS §4; "hear the beat" then echo), speech card (same flag and fallback
rules as the shell's `speak`), feelings + breathing circle (3.6 s per phase,
3 cycles), tap counter (`move`), the mini canvas, and the code grid / debug
primitive (plan chips, removable steps, run stepping at 420 ms, bug framed as
"check the plan," never "you failed").

## 3. Six flagship band interfaces as reusable activity components
From the Curriculum file: balance algebra, coordinate plane, function
grapher, fraction line, angle tool, evidence highlighter. Each is a
SceneSpec-driven component with full interaction loop per its design,
honoring band registers — 6–8 structured tools; 9–12 studio-dark register,
58 px coach, no bob, quiet win copy, ≤ 10 celebration particles.

## 4. The 25 operable specs become a backlog
For each of the 25 spec'd interfaces in the Curriculum file, open one issue:
link the operable mock, capture its steps and a11y notes, and label it as
content-pack authoring work. Implement the top [3] now as proof the pipeline
holds: [pick them, or default to the three closest to existing curriculum
priorities].

## Acceptance
- All 31 migrated scenes playable from their content-pack seeds; spot-check
  five against the design file for copy and behavior parity.
- Each flagship interface plays its full loop in its band register; axe clean
  across every new primitive; tap-only and muted runs verified.
- The backlog exists with all 25 issues, each traceable to its mock.
Stop for review before Session 4.
