<!-- SESSION 0 of 5 — paste into Claude Code at the repo root of
aivo-learning-enterprise-ready. BEFORE pasting: commit the unzipped
`design_handoff_learner_stage/` folder to the repo root so every path below
resolves. -->

# Session 0 — Foundation: contracts, tokens, and decisions

You are preparing the repo to implement the designed Learner Stage and Lesson
Shell. Nothing user-facing ships this session; you are building the ground
every later session stands on. First read `design_handoff_learner_stage/
README.md` and `SPECS.md`, then open the four files in `designs/` in a browser
and play each end to end — they are the source of truth for interaction,
motion, copy, and feedback.

## Ground rules (these also go into GROUNDRULES.md, task 6)
- `packages/lesson-shell/src/registry.ts` is authoritative for tutor identity:
  colors, promises, archetypes, scoring modes, meter labels. Never invent
  tokens.
- The client never invents pedagogy. Everything renders from validated lesson
  scripts / SceneSpecs; correctness is decided by deterministic engine code,
  never by a model and never ad hoc in a component.
- Accessibility is not a pass at the end: WCAG 2.2 AA, focus rings everywhere,
  never color-only meaning, a tap-tap alternative for every drag, keyboard and
  switch operable, captions for tutor audio, `prefers-reduced-motion` honored,
  learner touch targets ≥ 64 px, and nowhere a timer, streak, red X, or
  buzzer. Meters are fill-only — they never decrease on a miss.
- Scoring modes behave exactly as designed: graded (hint available, work stays
  on the board), gentle (never marked wrong; warm reframe + auto-hint),
  unscored_reflective (every answer advances; reflection replaces scoring).

## Tasks

1. **Registry parity audit.** The Lesson Shell design mirrors the registry in
   its `SHELLS()` table (slug, name, emoji, subject, color, tint, border,
   promise, room, scoring mode, meter label — plus the homework desk). Diff it
   field by field against `packages/lesson-shell/src/registry.ts` and write
   `docs/stage-implementation/REGISTRY-PARITY.md`. Where they differ, the
   registry wins. Known drift to confirm: the two Stage files predate the
   audit and use the marketing palette (e.g., Chrono `#EA580C`) instead of
   registry colors (Chrono `#6366F1`).

2. **Design tokens.** `designs/_ds/**/colors_and_type.css` states its source
   of truth is `packages/brand/src/index.ts`. Verify that, and move anything
   missing (tutor colors, motion durations and easings, radii, the
   Fredoka/Nunito/JetBrains Mono stack) into the brand package as the single
   source, consumed by `apps/web`. Do not leave a second copy of tokens
   living in the app.

3. **Canonical SceneSpec v1.** Define the scene schema with runtime validation
   (zod or the repo's established validator) in the package where content
   contracts live (discover it — likely `content-pack` or `lesson-shell`).
   It must unify the two dialects present in the designs:
   - `SPECS.md` §2 (the hero `manipulate` scene: manipulatives, container +
     slots, answer, scaffolds, celebration), and
   - the AllTutors topic dialect (`type: place|order|rhythm|move|speak|…`,
     `variant: bin`, `src` items with categories, `slots` with capacity, and
     the copy block `prompt / greet / nudge / oops / win`).
   Align `primitive`/`type` values with `StepKind` in
   `packages/lesson-shell/src/types.ts`, extending step kinds only where the
   designs demand (`manipulate`, `ink`, `move`, `pads`). Include: `sceneId`,
   `tutor`, `band` (k5 | 6-8 | 9-12), `theme`, `skill` (standards code),
   the copy block, elements, an `answer`/success rule the engine can evaluate
   deterministically, `scaffolds[]`, `celebration`. Write round-trip tests
   and one fixture: the 3+2 astronaut scene from `SPECS.md` §2, exactly.

4. **Shared motion + sound engines.** Turn `SPECS.md` §3 into exported motion
   constants (durations, easings, the `cubic-bezier(0,0,.2,1)` settle) and §4
   into a tiny WebAudio module — the prototype already contains the synth
   (`snd`/`tone` in `AivoLearnerStage.dc.html`); port that, don't rewrite it.
   Every cue optional; a muted run must be fully playable. Add the register
   hooks both engines respect: `prefers-reduced-motion`, band register (9–12
   quiets bob/celebration), and a motion-budget flag sourced from `brain-svc`
   adaptation profiles — render flags only, never learner labels.

5. **ADRs for the open decisions** in `docs/stage-implementation/`:
   - ADR-001 Colors: registry tokens are tutor identity everywhere; the Stage
     files' palette survives only as world/theme art.
   - ADR-002 Stage scaling: keep the prototypes' 1280×800 design space scaled
     to fit (`fitStage()` pattern) for v1; true responsive re-layout is a
     later ADR.
   - ADR-003 Known gaps: real speech capture behind a feature flag (consent
     flow TBD); ink handwriting recognition becomes an `InkAssessor`
     interface stub (strokes + rendered PNG in, `{ value, confidence }` out);
     mobile/Expo shell port out of scope; functioning-level variants not yet
     designed — keep the motion-budget hooks in place.

6. **GROUNDRULES.md.** Condense the ground rules above plus the scoring and
   register contract (`SPECS.md` §5) into
   `docs/stage-implementation/GROUNDRULES.md`. Sessions 1–4 will read it
   instead of re-pasting context.

## Gate
Small, reviewable PRs. When the six tasks are merged, stop and summarize what
the parity audit found and any place the repo disagreed with the handoff —
wait for my sign-off before Session 1.
