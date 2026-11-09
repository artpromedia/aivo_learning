# Agentic Tutor Runtime — Architecture

The Adaptive Agentic Lesson Runtime: what happens between a learner tapping a tutor and an adult dashboard receiving the session summary. This is the umbrella document; each layer has its own deep-dive.

> Date: 2026-07-05 · Branch: `claude/adaptive-agentic-lesson-runtime-76vtm9`
> Doc set: [adaptive-lesson-shell](./adaptive-lesson-shell.md) · [agentic-tutor-tools](./agentic-tutor-tools.md) · [tutor-model-provider](./tutor-model-provider.md) · [tutor-registry](./tutor-registry.md) · [lesson-planning-model](./lesson-planning-model.md) · [learning-brain-tutor-integration](./learning-brain-tutor-integration.md) · [homework-agentic-tutor](./homework-agentic-tutor.md) · [tutor-entitlement-usage](./tutor-entitlement-usage.md) · [tutor-session-state-machine](./tutor-session-state-machine.md) · [tutor-qa-checklist](./tutor-qa-checklist.md)
> Audits: [agentic-tutor-stub-audit](./agentic-tutor-stub-audit.md) · [agentic-tutor-runtime-gap-audit](./agentic-tutor-runtime-gap-audit.md)

## The four layers

```
┌─ Frontend Adaptive Lesson Shell ──────────────────────────────────────────┐
│ apps/web /learner/stage/[tutorId] → LessonShellClient                     │
│ renders structured lesson state; NEVER invents pedagogy                   │
├─ BFF / API contract layer ────────────────────────────────────────────────┤
│ /api/bff/learning/…/lesson-shell/* (services topology)                    │
│ /api/lesson-shell/*                (in-process mirror, same engine)       │
├─ Backend Lesson Runtime ──────────────────────────────────────────────────┤
│ @aivo/lesson-shell engine: registry · adaptation · select · compose ·     │
│ score · machine · summary · templates                                     │
│ learning-svc routes/lesson-shell.ts: gate chain, planner, persistence,    │
│ usage ledger, mastery/brain/summary rollups                               │
├─ Agentic AI Orchestration + Learning Models ──────────────────────────────┤
│ tutor-svc AgentOrchestrator ↔ ai-svc agent loop (tools, schemas, gates)   │
│ ai-svc LESSON_SHELL generation (leveled scripts, triple-gated)            │
│ brain-svc adaptation-profile-v1 · BKT mastery · scaffold fade engine      │
└───────────────────────────────────────────────────────────────────────────┘
```

The backend is authoritative for lesson plan, adaptation, scoring, state transitions, and progress. The LLM is a **renderer inside a resolved plan** — it never chooses the target, the level, the scaffold, or whether a learner "seems" capable ([adaptive-learning/tutor-agent-contract](./adaptive-learning/tutor-agent-contract.md)).

## The prepare flow (tap → lesson)

1. **Resolve tenant + authorize** — `requireLearnerAccess` (service) / `authorize("learn:participate")` + `assertCanReadLearner` (web). Unauthenticated → 401 before learner-id resolution.
2. **Entitlement + usage** — `resolveSessionAccess` (plan, sponsorship, coupon/pilot, Free 2-tutor/60-min pool). Denial → explicit `subscription_needed` / `weekly_limit_reached` state, never a hidden 403. Canonical event: `entitlement_blocked`.
3. **Learning brain** — latest `brain_states` version; absent → `missing_brain`, unapproved → `missing_brain(pending_parent_approval)`.
4. **Baseline** — `baseline_required` gate for lesson mode; thetas feed the difficulty band.
5. **Adaptation profile** — brain-svc `GET /api/brain/{id}/tutor-adaptation/{slug}` (3s timeout) → deterministic in-engine derivation on failure. Learner client only ever receives boolean render flags.
6. **Adaptive plan** — `planAdaptiveLesson`: curriculum target, delivery level, access plan, skill walk, scaffold rung, explainability ([lesson-planning-model](./lesson-planning-model.md)). A CI gate (`pnpm adaptive:no-bypass`) forbids lesson-mode prepares that skip the planner.
7. **Select + (maybe) generate** — authored template by band/no-repeat; when delivery level ≠ grade target and the flag is on, a leveled AI script may substitute — triple-gated, cache-backed, ANY failure serves the authored template (`fallback_lesson_used`).
8. **Compose** — difficulty shaping, scaffold morphing, `anotherWay` guarantee; re-validated by `lessonSchema.parse` (fails loudly → `tutor_unavailable`, never a chat).
9. **Persist + reserve** — durable session row (script + state), weekly-pool reservation for metered plans.
10. **Return** — `ready` (script + render profile + shell state) or one of nine explicit states. Canonical events: `tutor_prepare_started/completed/failed`.

## In-lesson loop

- **Answer** → server-side scoring ladder (`score.ts`), idempotent state advance (`machine.ts`), event log, usage heartbeat.
- **Supports** → hints (server ladder), explain-another-way, read-aloud, break (count-only, pause-aware clock) — all persisted as shell events.
- **Ask my tutor** → contextual chat inside the lesson (`ChatDrawer` → one orchestrator turn). The turn's Observation is derived from the DURABLE shell state (real attempts, hint ladder, miss streak, clamped time-on-step) — see `observationFromShellState` in `apps/web/src/server/services/brain/turn.ts`. Chat output is quality-gated and RAI-enforced ([tutor-model-provider](./tutor-model-provider.md) §Safety).
- **Refresh/interruption** → prepare returns a `resume` offer (7-day window); nothing is lost.

## Completion

Persist responses → mastery evidence (independent vs supported; bridge skills never credit the standard) → brain fold (`brain_updated`) → gradebook/web mastery + BKT/recommendation signals (`progress_updated`) → scaffold ladder fade/restore with parent-facing explanations → usage reconcile → ONE `SessionSummary` payload (`summary_posted`) read RBAC-scoped by parent, teacher, caregiver, therapist, and district surfaces.

## Non-negotiables (enforced, not aspirational)

| Invariant | Enforcement |
|---|---|
| No stubbed lesson content in production paths | `pnpm adaptive:no-bypass`, `pnpm prod:no-demo`, `pnpm check:no-coming-soon`, `pnpm lessonrun:audit` + [stub audit](./agentic-tutor-stub-audit.md) |
| A lesson is never a bare chat | `lessonSchema.superRefine` (welcome-first, reflect stage, ≥1 scored step) |
| AI failure never degrades to blank chat | Template fallback chain + deterministic canned floor + explicit `tutor_unavailable` state |
| Raw model output never reaches a child | 4-gate quality gate on generate/agent/chat/homework paths; RAI block verdicts enforced; schema-validated agent replies |
| Sensitive data never reaches the learner client | Render-flag-only profiles; clinical-label leak audits in engine + brain-svc tests |
| Client cannot bypass entitlement/usage | Server-side gates at every entry point; `FOR UPDATE` weekly ledger; client duration never trusted |
| Tenant isolation | Learner-scoped loads re-anchored on every route; cross-tenant session ids resolve to null |

## Health & observability

- `GET /health/llm` (ai-svc): provider-key readiness, circuit-breaker state, prompt versions, mock flag — `degraded` when keyless.
- Canonical events: `tutor_prepare_started/completed/failed`, `entitlement_blocked`, `weekly_limit_reached`, `fallback_lesson_used`, `lesson_started`, `response_submitted`, `response_evaluated`, `hint_requested`, `lesson_completed`, `progress_updated`, `brain_updated`, `summary_posted`, `agent_generation_started/failed`, `agent_schema_invalid`, `tutor_agent.turn` (≡ generation completed), plus `agent_turns_total` / `agent_rung_drops_total` metrics.
- Learner responses are not logged by default; moderation events persist via the moderation client.
