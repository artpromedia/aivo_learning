<!-- SESSION 4 of 5 — paste into Claude Code at the repo root. Requires
Sessions 0–3 merged. If the agent system (Planner / Scene Author / Tutor /
Assessor) is being built from its own brief, run this after its contracts
exist; everything here also works against fixtures. -->

# Session 4 — Wire the agents to the Stage

Read `docs/stage-implementation/GROUNDRULES.md`. The Stage is now a renderer
of SceneSpec v1 and the shell runs authored lessons. This session connects
the adaptive brain — without ever letting the client invent pedagogy or a
model decide correctness.

## 1. SceneSpec is the Scene Author's output contract
The agent that authors scenes emits SceneSpec v1, nothing else. Enforce at
the boundary: schema-validate every authored scene; on failure, one
auto-repair retry, then fall back to a vetted content-pack seed for that
skill + theme and log the fallback. Cache authored scenes by (skill,
difficulty, theme); pre-generate the next scene while the learner works.

## 2. Learner events out, directives in
- Emit the LearnerEvent stream from the Stage and shell: dragStart, drop,
  tapCount, inkStrokes, answerSubmit, idle (> 20 s), helpRequest — persisted
  per session (this feeds adaptation and future teacher views).
- Accept AgentDirectives: `tutorSay` renders in the Cloud Coach bubble
  (aria-live), `scaffoldAdd` triggers the scaffold-arrive treatment,
  ladder-rung content can be supplied by the Tutor agent; `advance` moves the
  machine. Directives are suggestions to the engine — the engine's state
  machine stays in charge.

## 3. Correctness stays deterministic
Zone counts, sequences, bins, and numeric answers are evaluated by engine
code, exactly as built in Sessions 1–3. The only model-evaluated input is
handwriting: send ink strokes + rendered PNG to the `InkAssessor`
implementation; below the confidence threshold, the coach warmly asks the
learner to also tap the number pad. Never block on the model.

## 4. brain-svc adaptation profile → render flags only
Consume the tutor-adaptation profile as flags: band register, motion budget,
gentle-mode overrides. Flags change rendering (bob off, particles capped,
targets larger, celebration quieted) and never surface as labels, levels, or
diagnoses anywhere in the UI or DOM.

## 5. Child-safety posture at the boundary
Any model-generated learner-facing text passes the content check before
render; model calls carry no PII beyond first name and interest tags; no
URLs in learner-facing text; learner identifiers redacted from logs.

## Acceptance
- A fixture "agent" (scripted directives + authored SceneSpecs) drives a full
  3+2 session end to end: greet, a wrong answer, a `scaffoldAdd`, a hint, a
  correct finish — all rendered through the real Stage.
- Schema round-trip and fallback-path tests green; an invalid authored scene
  demonstrably falls back to a seed without breaking the session.
- Idle and helpRequest events verifiably reach persistence in a test run.
Stop and summarize: what remains before real learners touch this (flags to
flip, consent flow, InkAssessor model choice, content review).
