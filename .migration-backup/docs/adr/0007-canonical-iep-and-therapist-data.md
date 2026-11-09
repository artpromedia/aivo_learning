# ADR 0007 — Canonical IEP/therapist data: Living IEP authors, family-svc composes, one access resolver

**Status:** Accepted — implemented on `claude/prompt-implementation-kw09an`
**Context tags:** IEP, therapist data, RBAC, family-svc, shadow authorization
**Relates to:** [ADR 0001](./0001-learners-as-federated-units.md) (authorization model),
`docs/mobile-web-super-app-parity-audit.md` (IEP/therapist P0 cluster).

## Question

Two IEP-shaped models exist: the web BFF's **Living IEP** service
(`apps/web/src/server/services/iep/` — profiles, PLAAFP, goals,
accommodations, services, meetings, signatures, proposals, PWN, ingestion,
exposed at `/api/iep/**`) and family-svc's simpler dashboard composite
(`iep_goals`, `therapy_goals`, `therapy_sessions`, `caregiver_observations`).
Mobile talked only to family-svc, some of whose routes shadow-authorized more
narrowly than the canonical resolver. Which model is canonical, and what do
the mobile screens read/write?

## Answer

- **Living IEP is canonical for authoring and compliance** (signatures,
  amendments, PWN, ingestion). family-svc's tables are the **read
  composite/contribution surface** for dashboards — not a competing source of
  truth; no schema merge is required or wanted. Mobile IEP *authoring* remains
  web-only and mobile now SAYS so: TeacherIep no longer renders an "Import
  IEP" affordance it cannot fulfil — it branches on `hasIep` and points
  authoring/import at the web app.
- **One access resolver.** family-svc's observations routes defined a local
  `verifyLearnerAccess` (parent + caregiver only) that 403'd legitimately
  ACCEPTED therapists — exactly the shadow-authorization class the deep sweep
  bans. The local helper is deleted; both handlers now call the canonical
  `verifyLearnerAccess` (parent ownership, learner-self, ACCEPTED
  teacher/caregiver/therapist links, ACCEPTED access grants, active district
  caseloads, platform admin). Stricter writes keep their own narrower checks.
- **Real writes with server-confirmed optimistic UI.** TherapistSessions
  gained a session-note composer (`createTherapySessionNote`): the note
  appears only after the server returns the persisted row; failures preserve
  the draft with inline retry. TherapistGoals lost its `caseload[0]` pin and
  now scopes to an explicitly selected client, mirroring TherapistNotes.

## Consequences

- Therapists with valid caseload relationships can read AND contribute
  observations/session notes on mobile; revoked/declined relationships are
  denied — proven by new DB-backed negative tests
  (`services/family-svc/test/observation-therapist-access.test.ts`) which now
  run in CI's Postgres job.
- Staff no longer see contradictory promises: every affordance on the mobile
  IEP/therapist surfaces is backed by a reachable write or an honest pointer
  to where the capability lives.
- Migrating mobile reads onto `/api/iep/**` for full Living-IEP parity
  (meetings, signatures, amendments on device) is future scope; it is a
  feature addition, not a truthfulness defect, now that the surfaces are
  honest about their capabilities.
