# Planning Assistant — architecture

One governed planning-assistant platform, two strictly separated adult
workflows (`teacher_syllabus`, `parent_holiday_learning`), no new
microservice — repository inspection (current-state.md) confirmed the
existing boundaries carry it:

```
web/mobile ──BFF──► family-svc  (session ownership, authz, tools,
                    │            proposals, idempotency, audit,
                    │            draft application, holiday persistence)
                    │  X-Internal-Auth
                    ▼
                 ai-svc          (stateless bounded planning turn:
                    │             strict actions, tiering model_tier=plan,
                    │             token envelope, validation retry,
                    │             quality gate, typed fallback, receipt)
                    ▼
             llm gateway         (self-hosted → hosted cascade, budgets,
                                  residency; no credentials elsewhere)

family-svc tools call sideways (service tokens):
  brain-svc        canonical curriculum context, learner-safe planning
                   summary, deterministic holiday planner, pacing sim
  curriculum-svc   standard-code validation (via existing
                   validate-standards path)
  integration-svc  confirmed LMS mappings, approved classwork, freshness
  learning-svc     holiday item launch through the canonical Lesson Shell
```

## Core rule

**AI proposes. Deterministic services verify. A human approves.**

- The model NEVER: publishes, approves, activates, validates a standard,
  selects a tenant/learner, constructs IDs, or executes anything. Its
  output is a strict typed action or tool request; family-svc executes
  registered tools server-side and re-validates at its own boundary.
- Approval (holiday plan) and publication (curriculum) remain the
  EXISTING authenticated commands (PublishSheet endpoint; holiday
  approve/activate routes) — the assistant hands off to them.
- Manual workflows are the availability floor: every assistant surface
  degrades to the pre-existing manual path (MODEL_UNAVAILABLE banner).

## Ownership map

| Concern | Owner |
|---|---|
| Session/turn/tool/proposal/approval rows (0242) | packages/db, family-svc writes |
| Turn orchestration, tool registry, allowlists | family-svc `lib/planning-assistant/` |
| Bounded model turn, strict actions, prompts | ai-svc `planning/` |
| Learner planning summary (privacy-filtered) | brain-svc `routes/planning_summary.py` |
| Deterministic holiday planning | brain-svc `holiday_planner.py` (pre-existing) |
| Curriculum draft mutations | family-svc curriculum-workspace primitives (pre-existing) |
| Holiday plan lifecycle | family-svc holiday-plans routes (pre-existing) |
| Lesson launch + provenance | learning-svc lesson-shell (pre-existing) |

## Turn sequence (both workflows)

1. Route authenticates actor; tenant from claims; resource ownership
   verified (teacher relationship / parent ownership).
2. Session locked via `session_version` optimistic check.
3. Minimized context summary assembled (never raw narrative).
4. Allowed actions + tools computed from workflow × status × role.
5. ai-svc `/api/ai/planning-assistant/turn` called (bounded).
6. Response re-validated at the orchestration boundary (kind, action
   union, tool names — defense in depth).
7. `tool_request` → registered handlers execute server-side with
   validated, normalized arguments; results redacted + digested;
   roundtrip loop continues (cap 3).
8. `action` → visible turn persisted; proposals persisted as DRAFT rows;
   state transition applied per the legal-move table.
9. Audit + metrics emitted; typed response returned.

Model-supplied URLs, SQL, service names, tenant/learner/actor IDs and
permissions are never executed or trusted — tool arguments are validated
against server-owned schemas and scoped to the session's own resources.
