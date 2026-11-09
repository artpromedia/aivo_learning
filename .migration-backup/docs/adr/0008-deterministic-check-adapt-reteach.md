# ADR 0008 — Deterministic CHECK → ADAPT/RETEACH as a lesson-shell branch

**Status:** Accepted — implemented on `claude/prompt-implementation-kw09an`
**Context tags:** adaptive learning, reteach, lesson-shell machine, objective preservation
**Relates to:** `docs/structured-adaptive-lessons/01-learning-contract.md` (8-phase product
vocabulary, DECISION D1), [ADR 0004](./0004-canonical-lesson-runtime-on-mobile.md).

## Question

The learning contract mandates: keep the grade-level objective intact, diagnose
why a learner failed a check, reteach through another modality/scaffold,
reassess the same objective, and fade support after evidence — all without
requiring an LLM. The persisted lesson model has six stages
(`ready/learn/guided/practice/show/reflect`) and no ADAPT/RETEACH state. Do we
migrate the persisted enum to the eight-phase vocabulary, or implement
ADAPT/RETEACH as a branch over the existing model?

## Answer

**Branch over the existing model; do not migrate the enum.** The contract's own
reconciliation (01-learning-contract.md D1) treats the 8-phase names as product
vocabulary over the persisted 6-stage enum until D1 is formally signed, and an
enum migration would invalidate every persisted session, template, and roadmap
renderer for zero pedagogical gain.

Implementation (`packages/lesson-shell/src/reteach.ts`, shared by BOTH
runtimes — learning-svc `routes/lesson-shell.ts` and the web in-process answer
route; the duplicated `continueLesson` copies were consolidated here too):

- **Trigger** — an `isCheck` step resolving as `support`: the solve-together
  ladder carried the learner, so the skill was NOT demonstrated independently.
  (A first wrong answer is a retry, not a failed check.)
- **Diagnose** (`diagnoseCheckFailure`, deterministic, evidence-based):
  `concept_gap` (≥2 earlier solve-togethers), `hint_dependent` (ladder
  exhaustion), else `modality_mismatch`.
- **Reteach** (`composeReteachSteps`) — authored content ONLY, never model
  output: a re-model teach step leading with the representation the learner has
  not burned through (`anotherWay`/teach chunks/visual), one guided rep of the
  same question with supports, then a **re-check of the SAME objective** (same
  choices, same mastery weight, `noHintPenalty` first hint, fresh step id).
  Delivered through the existing `replacementSteps` continuation protocol — no
  wire change, so every existing client renders it.
- **Record & fade** — the durable `LessonShellState` gains an optional
  `reteach` ledger (backward compatible with persisted sessions); at most one
  reteach per skill per session; `applyAnswer` settles the ledger entry with
  the re-check verdict, and `buildSessionSummary` surfaces it to adults
  ("Missed a check, was retaught another way, then passed it independently").

## Consequences

- The lesson can diagnose-and-reteach with zero LLM involvement; agentic turns
  (ADR 0003) remain additive and server-side.
- Educators see the branch and its outcome in every summary; struggle is never
  hidden and the objective is never lowered.
- Covered by `packages/lesson-shell/tests/reteach.test.ts` (12 cases: trigger,
  diagnosis types, composition, fade, no-branch-off-recheck, ledger
  settlement, summary evidence, and the preserved challenge-trim behaviour).
