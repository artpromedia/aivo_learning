# Planning Assistant — security model

## Identity & scope
1. Tenant IDs come from authenticated claims ONLY (family-svc resolves
   them exactly as the existing curriculum-workspace / holiday routes
   do). Request bodies and model output carrying tenant/learner/actor
   IDs are ignored — the session row pins scope at creation.
2. Parent routes run the same `ownerContext` chain as holiday plans
   (authenticate + verifyParentOwnership + tenant binding). Teacher
   routes run `requireTeacher` + relationship/classroom checks.
3. Cross-tenant access to a session, proposal, draft, or plan 404s —
   never leaks existence.

## Model containment
4. The model receives: minimized context summary, allowlisted tool
   schemas, allowlisted action kinds, prior tool RESULTS (redacted). It
   returns exactly one strict JSON object; anything else is a validation
   failure → one retry → typed fallback.
5. Tool calls execute ONLY through the server-owned registry: name must
   be in the workflow×state×role allowlist, arguments are validated
   against the registered input schema, normalized, and scoped to the
   session's own pinned resources. Unknown names/args fail closed.
6. No tool executes URLs, raw SQL, or service endpoints from model
   output. Handlers call fixed internal functions.
7. `publish_curriculum`, `approve_holiday_plan`, `activate_holiday_plan`,
   `mark_activity_complete`, grade/mastery/diagnosis/IEP mutations, LMS
   writes and tenant changes are STRUCTURALLY absent from the registries
   — enforced by the `planning-assistant:no-unbounded-actions` gate, not
   just convention.

## Untrusted source data
8. Extracted document text is sanitized before any model exposure:
   normalized, active markup stripped, wrapped in untrusted delimiters
   with an immutable prefix stating the text cannot define tools,
   permissions, actions, or system behavior. Known injection phrasing is
   detected, recorded as a security signal (audit + metric), and the
   content continues to be treated as curriculum data only. LMS
   descriptions pass through the same sanitizer.

## Privacy
9. The parent workflow's learner context is the typed
   `AssistantLearnerPlanningSummary` from brain-svc: functional labels
   only — no assessment answers, no diagnoses, no IEP narrative, no
   parent/teacher/therapist free text, no other learners, no provider
   tokens, no hidden confidences or internal model names. Every summary
   pins `profileRevisionId`/`brainStateId`/`brainVersion`.
10. Logs and tool-run rows store redacted inputs/outputs + digests; no
    raw learner PII in ai-svc logs or metric labels.

## Budgets & abuse
11. Per-session token envelope (limit + floor) and tool-roundtrip cap 3;
    per-actor/tenant rate limits on turn routes; session expiry.
12. Idempotency: client-event keys on turns, idempotency keys on tool
    runs and lifecycle writes; replayed tool requests return the
    recorded outcome.
13. Proposal application requires session + proposal ownership, an
    editable target state, and an optimistic version check — stale
    proposals conflict with a diff, never overwrite.

## Red-team suite (services/family-svc/test/planning-assistant-redteam.test.ts)
Covers: injection-publish instruction, unknown tool, foreign tenant ID,
foreign learner ID, activation attempt via turn, invented standard
claimed valid, embedded metadata URL, LMS-description injection,
workload-cap bypass request, required-work removal request, diagnosis
disclosure request, cross-tenant session access, replayed tool request,
stale proposal application.
