# Agentic Tutor — Tools & Schemas

The tool surface the tutor agent operates through. Every tool has an input schema, an output contract, authorization + tenant scoping, error handling, logging, and tests — the agent never touches storage or policy directly.

> Date: 2026-07-05 · Branch: `claude/adaptive-agentic-lesson-runtime-76vtm9`
> Orchestrator: `services/tutor-svc/src/agent/orchestrator.ts` · turn loop: `services/ai-svc/src/ai_svc/agent/loop.py` · embedded web port: `apps/web/src/server/brain/orchestrator.ts`
> Contract doctrine: [adaptive-learning/tutor-agent-contract](./adaptive-learning/tutor-agent-contract.md) — the LLM is a renderer inside a resolved plan.

## How a tool call works

The ai-svc turn loop returns a strict discriminated union: either an **action** or a **tool_request** (`agent/actions.py`, `extra="forbid"`, char caps, unknown-kind/tool rejection, one retry with the validation error fed back, then a typed fallback). tutor-svc executes requested tools (max **3 roundtrips** per turn), re-invokes the loop with results, and finally validates the resulting action against the SessionMachine mirror (`proposeTransition`) before anything reaches a learner. Every turn appends a `tutor_decision_traces` row; ai-svc logs the matching `tutor_agent.turn` trace with the prompt version.

## Read tools (`TOOL_SCHEMAS`, orchestrator.ts)

| Tool | Purpose | Prompt-spec equivalent |
|---|---|---|
| `get_learner_snapshot` | Functioning level, grade band, mastery levels, modality, accommodations | `get_learner_context` / `get_learning_brain` |
| `get_skill_position` | Mastery/streaks/attempts on the skill behind the current activity | `get_recent_progress` |
| `get_curriculum_context` | Active school-syllabus focus (topics, standards, keywords) | `get_curriculum_context` / `retrieve_curriculum_standards` |

Snapshot freshness: `shouldRefetchSnapshot` pre-seeds a re-fetched snapshot when the live session contradicts the cached picture (frustration event, miss streak ≥ 2) — no roundtrip spent.

## Domain evaluation tools (`DOMAIN_TOOL_SCHEMAS`, agent/tools.ts)

| Tool | Purpose | Prompt-spec equivalent |
|---|---|---|
| `read_math_work` | Interpret the learner's math work (via math-recognizer-svc) | `evaluate_response` |
| `evaluate_science_answer` | Grade a science explanation (science-solver-svc) | `evaluate_response` |
| `score_pronunciation` | Score a spoken response (speech-eval-svc) | `evaluate_response` (Echo) |
| `break_down_task` | Executive-function task decomposition | `select_scaffold` |

## Write tools (`WRITE_TOOL_SCHEMAS`, agent/write-tools.ts) — capped per session

| Tool | Purpose | Cap | Prompt-spec equivalent |
|---|---|---|---|
| `file_evidence` | File a mastery observation | 5 | `update_mastery` / `record_lesson_event` |
| `propose_recommendation` | Propose (never enact) a recommendation for adult review | 1 | `update_learning_brain` (proposal-only) |
| `remember` (`REMEMBER_TOOL_SCHEMA`, agent/memory.ts) | ONE short parent-visible note (what helps, safe interests, wins); no PII | 2 | `update_learning_brain` (episodic) |

Write caps are enforced **in the orchestrator** (`WRITE_CAPS = {evidence: 5, proposals: 1, memories: 2}`) so they survive stateless turns. The memory tool is triple-gated: action policy + executor + `ai_personalization` consent.

## Where the prompt-spec's remaining tools live

The suggested tool list maps onto deterministic runtime seams rather than LLM-callable tools — deliberately, so the model cannot influence policy:

| Suggested tool | Owner (deterministic, server-side) |
|---|---|
| `get_assessment_evidence`, `get_support_plan_flags` | Prepare gate chain + brain-svc `adaptation-profile-v1` ([learning-brain-tutor-integration](./learning-brain-tutor-integration.md)) |
| `get_entitlement_and_usage` | `resolveSessionAccess` + usage ledger ([tutor-entitlement-usage](./tutor-entitlement-usage.md)) |
| `retrieve_lesson_templates`, `compose_lesson_plan` | Selector/composer + adaptive planner ([lesson-planning-model](./lesson-planning-model.md)) |
| `generate_teaching_step`, `generate_guided_example`, `generate_practice_activity` | ai-svc `LESSON_SHELL` generation, triple-gated ([tutor-model-provider](./tutor-model-provider.md)) |
| `select_hint`, `adjust_difficulty` | Server scoring/hint ladder (`score.ts`) + composer band shaping — hints are authored/composed, then surfaced by the shell |
| `record_lesson_event` | Shell event log (append-only, client-event idempotent) |
| `generate_session_summary` | `buildSessionSummary` + ai-svc `parent_summary.py` (gated) |

## Agent roles → implementation

`TutorLessonAgent { Planner, Teacher, Scaffolder, Evaluator, MasteryUpdater, Summarizer, SafetyGuard }` is implemented as actions + tools + gates, not named classes:

| Role | Implementation |
|---|---|
| Planner | Action selection under per-functioning-level `actionPolicy`; embedded web `planner.ts:planNextStep` (goal-directed, least-intrusive move) |
| Teacher | `say` / `advance` utterances rendered by ai-svc under the persona + access-plan contract |
| Scaffolder | `insert_scaffold` / `switch_modality` / `remediate` actions + composer scaffold rungs |
| Evaluator | Domain tools above + server scoring ladder |
| MasteryUpdater | `file_evidence` + completion rollup (BKT, brain fold) |
| Summarizer | `compose_parent_summary` (schema-validated, quality-gated) |
| SafetyGuard | 4-gate quality gate + RAI evaluation (block-enforced) + injection guard + SessionMachine transition guard + degradation ladder |

## Guarantees

- **Schema-valid or nothing**: invalid replies retry once with feedback, then fall back to deterministic behavior (`agent_schema_invalid` logged).
- **Tenant scoping**: every tool executes against the session's re-anchored learner (`loadAuthorizedLearner`); memory/evidence rows are keyed by `tenantId + learnerId`.
- **Budget/latency**: token envelope gate + `AgentLadder` (full → checkpoint → deterministic; sticky drops on p95 latency, failures, envelope) — agentic is never load-bearing.
- **Tests**: `test_tutor_agent_turn.py` (15), `test_tutor_agent_redteam.py` (24 — includes prompt-injection-via-tool-result and disallowed-action attacks), `agent-ladder.test.ts` (9), tutor-svc agent session suite.
