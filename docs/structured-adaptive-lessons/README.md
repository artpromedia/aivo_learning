# Structured Adaptive Lessons — Powered by Agentic AI

This directory is the **Milestone 0 (Discovery + contracts)** deliverable for the *Structured Adaptive
Lessons* initiative: the imported implementation plan, a full reconciliation against the current
codebase, and the five pre-code gate artifacts the plan requires to be **signed before coding
begins** ("Coding begins only after the five pre-code gates are signed" — [plan.md](./plan.md)).

## Start here

New to this initiative? Read [00-plan-reconciliation.md](./00-plan-reconciliation.md) first. Its
one-line thesis: **the repo is not greenfield.** A server-owned, resumable, deterministic lesson
state machine, a never-lowered-target adaptive planner, and a bounded typed-action agent already
exist in the tree — but as three mutually-unaware runtimes, one of them (the agent stack) wired to
nothing. The honest framing for M1–M4 is **unification and wiring, not construction.** Every claim
in these documents is cited to `path:line` and was verified by reading the code; PROPOSED items are
labelled as decisions to sign, never as facts.

## Contents

| File | Plan gate | What it is |
|---|---|---|
| [plan.md](./plan.md) | — | The imported implementation plan (verbatim from `AIVO_Adaptive_Lesson_Implementation_Plan.docx`). |
| [00-plan-reconciliation.md](./00-plan-reconciliation.md) | M0 discovery | Plan-vs-repo reconciliation: layer/milestone grades, the three-parallel-runtimes finding, the plan→repo vocabulary map, a spot-checked mock inventory, and a dependency-ordered backlog cross-referenced to the Adaptive-Learning Correction Initiative (R01–R20). |
| [01-learning-contract.md](./01-learning-contract.md) | **Gate 1** | The non-negotiable learning contract: adapt HOW / never lower WHAT, the state-machine mapping, the exhaustive supported-adaptation catalogue, what an agent may never change, the worked `objective→evidence→adaptation→mastery` example, and a four-role signature block. |
| [02-canonical-data-model.md](./02-canonical-data-model.md) + [schemas/](./schemas/) | **Gate 2** | The eight plan entities mapped onto real tables/contracts, plus eight JSON Schema files (`x-status`: `canonical-existing` \| `canonical-composite` \| `proposed`). Includes the binding-envelope definition. |
| [../adr/0003-bounded-agents-for-structured-adaptive-lessons.md](../adr/0003-bounded-agents-for-structured-adaptive-lessons.md) | **Gate 3** | The agent-boundary ADR: Planner/Instruction/Assessment/Coach mapped onto existing code, inputs/outputs, tools, timeouts, fallback, and human override. (Gate 3's artifact is an ADR, so there is no `03-*.md` here.) |
| [04-evaluation-system.md](./04-evaluation-system.md) + [`golden-lesson-eval.test.ts`](../../packages/lesson-shell/tests/golden-lesson-eval.test.ts) | **Gate 4** | The lesson-quality rubric, the simulated-learner golden set (a real, passing 17-case Vitest suite in `packages/lesson-shell`), the safety-test inventory, and the open item: a real-model eval gate. |
| [05-vertical-slice-spec.md](./05-vertical-slice-spec.md) | **Gate 5** | The Grade-4 ELA informational-text vertical-slice spec: chosen objective, learner personas, the end-to-end walk mapped to existing code path-by-path, the build delta, the demo script, and the zero-mock acceptance checklist. |

## Status

These are **drafts for sign-off**, not signed contracts. The reconciliation's closing section and each
gate doc surface the specific decisions that require product / pedagogy / engineering / safety
signatures. This set builds on, and cross-references (never duplicates), the earlier
[Adaptive-Learning Correction Initiative](../adaptive-learning/README.md).

The Gate 4 golden-set suite runs today:

```
pnpm --filter @aivo/lesson-shell test    # 6 files, 63 tests — includes tests/golden-lesson-eval.test.ts (17 cases)
```
