# ADR 0026: Teacher Classroom Sync Scope

- **Status:** Accepted
- **Date:** 2026-09-25
- **Owners:** Learning Platform

## Context

The native teacher weekly surface exposes classroom-sync freshness, results, and
the handoff to the web classroom-sync surface. The sync mutation itself is
guarded by the integration service's administrator roles and is not a
teacher-authorized mobile operation.

The implemented trigger is
`POST /api/classroom-sync/connections/[connectionId]/sync`, not the earlier
design placeholder `/api/integrations/[id]/sync`.

## Decision

Android classroom-sync evidence covers the teacher-visible freshness/results
surface and the web handoff only. Sync triggering remains admin-scoped and is
covered by `e2e/tests/classroom-sync.spec.ts`.

The Android journey has no backend writes. Its backend reads use the actual
classroom-sync overview route verified in
`services/integration-svc/src/routes/classroom-sync.ts`.

## Consequences

- Android evidence does not invent a teacher sync-now control.
- The journey manifest records `backendWrites: []`.
- Web coverage remains the evidence for the administrator-scoped sync trigger.
- The route contract stays aligned with the deployed integration service.
