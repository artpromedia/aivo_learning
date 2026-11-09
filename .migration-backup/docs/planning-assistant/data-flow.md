# Planning Assistant — data flow

## Teacher (syllabus builder)

```
source (upload/paste/photo/LMS/none)
  └─ EXISTING pipeline: object storage → malware scan → extraction →
     parse job (retry/dead-letter) → curriculum document + parsed units
        └─ sanitizer (untrusted delimiting, injection detection)
           └─ assistant context (excerpts by anchor, never raw bytes)

assistant session (family-svc, 0242 tables)
  turn → ai-svc bounded loop → action | tool_request | fallback
  tools: read (context/calendar/versions/LMS/compare/validate/simulate/
         preview) + draft_write (document/draft/units/metadata/dates/
         proposal) — all through curriculum-workspace primitives
  completeness checker (deterministic) decides what is missing;
  the model only phrases the question.

proposal (planning_assistant_proposals, DRAFT)
  └─ teacher applies → version-checked, idempotent, diffed, audited
     mutation of the REAL editable NEEDS_REVIEW curriculum version
        └─ standards stay `pending` until curriculum-svc validation
        └─ publication ONLY via the existing PublishSheet endpoint
```

## Parent (holiday planner)

```
break detection: hierarchy calendar (verified) → HolidayBreakCard
availability/priorities: preferences draft (assistant tools) +
  privacy-safe AssistantLearnerPlanningSummary (brain-svc)
preview: deterministic holiday planner (brain-svc) — targets, workload,
  dates, required/optional; previewHash pins the proposal
draft plan: EXISTING holiday_learning_plans rows (DRAFT)
conversational edits → ProposalDiff → explicit Apply → plan revision
  (completed items immutable; version bumped; receipt returned)
approval / activation: EXISTING dedicated authenticated routes —
  never through an assistant turn
active plan: learner launches via canonical Lesson Shell with
  holidayPlanItemId; provenance persisted on lesson_sessions
```

## What is stored where

| Store | Contents |
|---|---|
| planning_assistant_sessions | scope pins, status, context snapshot, budgets, serving mode |
| planning_assistant_turns | user-visible messages + structured actions ONLY (no reasoning) |
| planning_assistant_tool_runs | redacted input/output + digests, idempotency, status |
| planning_assistant_proposals | typed payload + diff + validation, status lifecycle |
| planning_assistant_approvals | apply/reject decisions with proposal hash + actor |
| curriculum_* (existing) | the real drafts/versions the proposals mutate |
| holiday_learning_* (existing) | the real plans/items/preferences/events |
| lesson_sessions (existing) | launch provenance incl. holidayPlanItemId |
