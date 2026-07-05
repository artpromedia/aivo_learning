# Homework — Agentic Tutor Mode

Homework as a structured, guarded mode of the subject tutors — canonical reference. The intake-flow deep-dive lives in [homework-tutor-flow](./homework-tutor-flow.md).

> Date: 2026-07-05 · Branch: `claude/adaptive-agentic-lesson-runtime-76vtm9`
> Implementation: `apps/web/src/app/api/lesson-shell/homework/intake` · `packages/lesson-shell/src/registry.ts` (detection) · `services/homework-svc` (sessions, OCR, step engine) · `services/ai-svc/src/ai_svc/routes/homework.py` (AI helper)

## Homework is a mode, not a 15th tutor

`/learner/homework` intake detects the subject **deterministically** (chip → keyword → Compass fallback, `detectHomeworkTutor`) and opens the *subject tutor's* shell in homework mode: intake-first stage order, homework guardrail banner, gentle scoring. The same session/state machine, entitlement gates, usage metering, summaries, and dashboards apply — homework sessions are first-class lesson sessions with `mode: "homework"` and a `homeworkTie` in the summary.

## The guided structure (never "do it for them")

The step engine (`homework-step-engine.ts`) enforces UNDERSTAND → PLAN → SOLVE → CHECK:

1. What is the problem asking? (UNDERSTAND)
2. What do we know / what's the first step? (PLAN)
3. Try one step — the learner works, the tutor scaffolds (SOLVE)
4. Check your work / explain your answer (CHECK)

`isFinalAnswerGuardSatisfied` blocks any final answer until the learner has reached SOLVE — a policy check in code, not a prompt hope. The ai-svc Socratic system prompt additionally hard-codes "NEVER give direct answers", with functioning-level adaptations (STANDARD → PRE_SYMBOLIC) for how guidance is delivered.

## Input protection (always on)

Homework input is user-controlled text — typed by the learner or OCR'd off a worksheet — that lands inside the system prompt. Protection does not depend on flags or sibling services:

- **Injection guard** (`ai_svc/services/injection_guard.py`, in-process port of responsible-ai-svc's pattern set): a flagged learner message gets a deterministic, localized redirect back to the work — no LLM call, `model: "deterministic"`, `gated: true`. Flagged OCR'd problem lines are dropped from the prompt (logged per problem).
- **Unsupported uploads are never processed silently**: the OCR orchestrator only registers engines with credentials/opt-in and reports the active set; text-only mode is explicit.
- Rate limiting: 120 req/min per IP globally on homework-svc (mirrors tutor-svc).

## Output protection

Every homework reply runs the same 4-gate quality gate as lessons and chat (safety, PII, readability vs delivery level, accommodation compliance). Safety/PII failures **replace** the reply with the deterministic safe line (10 locales); soft failures serve with a moderation log. The responsible-AI evaluation (homework-integrity violations such as `final_answer_before_attempt`) runs on top; see [tutor-model-provider](./tutor-model-provider.md) §Output validation.

## Completion → dashboards

Completing a homework session produces the standard `SessionSummary` (minutes, hints, supports used, `homeworkTie`) consumed by the parent/teacher/caregiver/therapist surfaces, and updates usage metering like any tutor session.

## Not in this pass

Photo/OCR intake inside the NEW shell flow (detection v1 is chips/keywords; upload+OCR stays on the legacy assignment path) — tracked in [homework-tutor-flow](./homework-tutor-flow.md).

## Tests

`test_chat_safety_gate.py` (injection redirect, prompt-drop, output gate) · homework-svc suite (80: step engine, guard, OCR orchestration, sessions) · engine homework-detection tests · e2e `homework-tutor-shell.e2e.spec.ts`.
