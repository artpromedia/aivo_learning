# Claude Code kickoff — Learner Stage + Lesson Shell implementation

Paste this into Claude Code at the root of `artpromedia/aivo-learning-enterprise-ready`.

---

You are implementing the designed Learner Stage and Lesson Shell surfaces from `design_handoff_learner_stage/`. Open the four files in `designs/` in a browser first and play them end-to-end — they are the source of truth for interaction, motion, copy and feedback. Read `README.md` and `SPECS.md` before writing code.

## Ground rules
- The shell registry (`packages/lesson-shell/src/registry.ts`) is authoritative for tutor identity: colors, promises, archetypes, scoring modes, meter labels. The designs already mirror it — do not invent new tokens.
- The client never invents pedagogy: everything renders from lesson scripts / SceneSpecs (see SPECS.md §2). Extend `packages/lesson-shell/src/types.ts` step kinds only where the designs demand it (`manipulate`, `ink`, `move`, rhythm/`pads`).
- Accessibility is not a pass: WCAG 2.2 AA, tap-tap alternative for every drag, keyboard + switch operable, captions for all tutor audio, `prefers-reduced-motion`, no timers/streaks/red-X anywhere.
- Scoring modes behave exactly as designed: graded (hint + work stays on the board), gentle (never marked wrong, warm reframe + auto-hint), unscored_reflective (Muse).

## Build order
1. **Lesson shell chrome** (`apps/web /learner/stage/[tutorId]`): six-stage roadmap pills, per-tutor room tinting from registry tokens, mastery/feeling/homework meter (fill-only), Cloud Coach presence + speech bubble (aria-live) + "I'm stuck" ladder (hint → strategy → show me; no-hint-penalty on show steps), pause overlay (7-day resume copy), exit ticket + confidence, session summary screen. Match `designs/AivoLessonShell.dc.html`.
2. **Step renderers**: checkin (never wrong), teach (visual card), guided mcq (hint pre-baked), practice/show mcq, order (tap-in-sequence with wrong-wiggle), speak (model → simulated record → tap fallback; wire real capture behind a flag), move (tap counter, no timer), reflect chips. Motion + sound per SPECS.md §3–4.
3. **Homework desk**: intake chips → `detectHomeworkTutor` → subject tutor's shell in homework mode (guardrail banner, "Homework power" meter).
4. **Stage primitives** (phase 2): port the manipulative/drop-zone/ink/scaffold engine from `designs/AivoLearnerStage.dc.html` as a `manipulate` step kind rendering SceneSpecs; theme packs are token sets (§2). Prove with the 3+2 scene in all three themes.
5. **Band activities** (phase 3): the six flagship interfaces in `designs/AivoStageCurriculum.dc.html` (balance algebra, coordinate plane, function grapher, fraction line, angle tool, evidence highlighter) as reusable activity components; then author the 25 spec'd interfaces into content-pack following their operable mocks.

## Acceptance
- Every one of the 14 tutors plays a full six-stage lesson with its registry identity and scoring mode; homework routes correctly from every chip.
- The 3+2 SceneSpec renders identically (layout, states, motion timings ±10%) in Space, Ocean and Dinosaur packs.
- Axe clean; full keyboard run-through of one lesson + the 3+2 scene recorded in the PR.
- All sounds optional; muted run-through is fully playable.
- No regression to `packages/lesson-shell` engine tests; registry alignment tests stay green.
