# 01. Current-state architecture assessment

This is a snapshot of caregiver and therapist support across the codebase at the
beginning of this implementation. It is the input for every other doc here.

## What already exists

### Frontend — web (`apps/web/src/app`)

- `parent/` — full feature set: home, learners, calendar, messages, notifications,
  privacy, reports, resources, sessions, settings.
- `teacher/` — full feature set: assignments, calendar, gradebook, iep, messages,
  quizzes, reports, settings, students, syllabus.
- `caregiver/` — partial: page, layout, calendar, messages, progress, resources,
  settings. Home shows a hard-coded learner ("Liam") and inviter ("Sarah").
- `therapist/` — partial: page, layout, clients, goals, messages, reports,
  sessions, settings. No context selector for parent-invited vs district scope.

### Frontend — mobile (`apps/mobile/src/screens`)

- Parent: `ParentHome`, `ParentCalendar`, `ParentNotifications`, `ParentReports`,
  `ParentSessions`, `GuardianProgress`.
- Teacher: `TeacherHome`, `TeacherCalendar`, `TeacherGradebook`, `TeacherIep`,
  `TeacherQuizzes`, `TeacherSyllabus`.
- Caregiver: `CaregiverHome`, `AcceptInvite`, `CareTeam`.
- Therapist: `TherapistHome`, `TherapistGoals`, `TherapistSessions`.

### Backend — services

- `services/family-svc` (Fastify) hosts the canonical collaboration API at
  `/api/family/collaboration/:learnerId/...` with invite/accept/decline/resend/
  revoke endpoints for teacher, caregiver, therapist, and teacher-invites-parent.
  Per-user and per-tenant invite rate limits exist. Auto-accept when the
  recipient already has an AIVO account.
- `services/identity-svc` issues JWTs and exposes role/active-role handling.
- The BFF (`apps/web/src/app/api/bff/[svc]/[...path]`) injects identity headers
  and forwards traffic to the service registry.

### Database (`packages/db/src/schema`)

- `learner_teachers`, `learner_caregivers`, `learner_therapists`
  collaboration tables exist with `tokenHash`, `expiresAt`, `permissions` (jsonb),
  `status`, and `source` (for teachers).
- `users`, `learners`, `tenants`, `classrooms`, `schools`, plus a separate
  `user_roles` table and tenant memberships.
- A row-level-secured `app_runtime` role, with `withTenantContext` set on
  `app.tenant_id` and `app.user_id` claims.
- `consent_records`, `audit_events_v2`, `enterprise_audit` already exist.

### Authorization

- `services/family-svc/src/auth.ts` defines `verifyParentOwnership`,
  `verifyTeacherAccess`, and `runScoped` (RLS-aware).
- `@aivo/security` exposes `verifyJWT`, `checkActiveRole`, and the
  `x-aivo-active-role` header contract.
- There is no central learner-scoped policy resolver yet — each route does its
  own ownership check.

## What is missing or partial

- **Learner-scoped permission grants.** Today, permissions are a jsonb array
  with a hard-coded default per role. No presets, no per-permission flags, no
  effective-permissions resolver, no parent UI to manage them.
- **Dual-context therapist.** The therapist can be invited by a parent
  (`learner_therapists.source` does not exist yet — only teachers carry it) and
  can be a district therapist via classroom/school assignment, but no context
  selector and no per-context permission resolution.
- **Caregiver feature parity.** The caregiver app shows a single hard-coded
  learner and a tiny KPI grid. Parent-style learners list, messages, sessions,
  reports, calendar, notifications etc. are not exposed.
- **Parent UI for managing caregivers/therapists.** No surface in
  `apps/web/src/app/parent` to invite, edit, suspend, or revoke.
- **Caseload model.** District-therapist caseloads aren't first-class. A
  therapist who runs a classroom is implicitly accessing it via
  `learner_teachers` with `role='therapist'`, which conflates therapist with
  teacher.
- **Suspension / restoration.** Status today is `PENDING`/`ACCEPTED`/`REVOKED`/
  `DECLINED`/`EXPIRED`. There is no `SUSPENDED` state and no audit history
  table.
- **Audit completeness.** `emitFamilyAudit` exists, but the audit-event types
  do not cover suspension, permission change, consent change, sensitive-record
  access at the granularity required.
- **Frontend / mobile parity surfaces.** Caregiver and therapist mobile
  screens are thin and don't share the parent/teacher data layer.

## What to keep

- The collaboration table set, invite-token hashing, rate limits, the
  `source` discriminator on `learner_teachers`, the BFF proxy, and the
  tenant/role JWT contract are all sound and stay.
- The `authenticateRequest` / `runScoped` pattern is the right shape — we
  extend it with a learner-scoped policy resolver but do not replace it.

## What to add or change

- New tables: `learner_access_grants`, `access_grant_permissions`,
  `caregiver_invitations`, `therapist_invitations`,
  `caseload_assignments`, `relationship_status_history`, `access_revocations`,
  `audit_events` extensions. (Where the existing tables can carry the new
  semantics safely — e.g. `learner_caregivers` — extend in place.)
- A new policy service in `services/family-svc/src/lib/policy.ts` that
  answers "can `user` perform `action` on `resource` for `learner` in
  `context` at `time`?" using a single resolved grant.
- A new `source` discriminator on `learner_therapists` and
  `learner_caregivers` for parity with teachers.
- A new caregiver and therapist BFF surface in `apps/web/src/lib/api` that
  reuses the parent/teacher hooks behind a permission gate.
- A parent management UI for caregivers/therapists at
  `apps/web/src/app/parent/team/...`.
- A therapist context selector that resolves district vs parent-invited
  scope for the current learner.

A concrete list of mocks and placeholders to remove lives in
[`17-mocks-and-cleanups.md`](./17-mocks-and-cleanups.md).
