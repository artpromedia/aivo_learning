# 15. Prioritized backlog and acceptance criteria

## P0 (this PR)

1. **Permission catalogue + presets** — `LEARNER_PERMISSIONS`, `PRESETS`,
   `permissionsForPreset`, `defaultPermissionsForRelationship`,
   `sensitiveCategoriesFor`.
   **AC:** all caregiver and therapist actions resolve through the
   catalogue. Unknown keys deny. District-only keys cannot be added to
   parent-invited grants.
2. **Access-grant tables + migrations** — `learner_access_grants`,
   `access_grant_permissions`, `access_invitations`, `caseload_assignments`,
   `relationship_status_history`, `access_revocations`. Drizzle migration
   `0130_learner_access_grants.sql`.
   **AC:** migration runs cleanly on a fresh DB and is idempotent against
   existing rows. Unique indexes prevent duplicate active grants.
3. **Family-svc policy resolver** — `resolveLearnerAccess`,
   `resolveEffectivePermissions`, `listAccessibleLearners`,
   `requireLearnerScopedPermission`.
   **AC:** stable decision reasons; sensitivity gate enforced; suspended
   and revoked states deny.
4. **Family-svc access-grant routes** — invitation lifecycle, grant
   lifecycle, caseload management, effective/accessible/catalogue.
   **AC:** every route authenticates, audits, rate-limits, and returns
   structured errors. Tokens are single-use.
5. **Web caregiver app** — `CaregiverScope`, `CaregiverViews` (progress,
   assignments, goals, sessions, reports, notifications, learners),
   `CaregiverAccessBanner`, `PermissionGuarded`, `CaregiverAccessPage`,
   nav extension.
   **AC:** every protected page renders the denied state when the
   permission is absent. Multi-learner switcher visible when there is
   more than one learner.
6. **Web therapist app** — `TherapistScope`, `TherapistContextSwitcher`,
   caseload page, notes page, access page.
   **AC:** context switcher visible only for dual-context users.
   Switching context never widens permissions.
7. **Parent management UI** — `/parent/team` invite, edit permissions,
   suspend/restore/revoke, view activity.
   **AC:** preset selection, custom permission grid with sensitive-category
   labels, consent disclosure shown before send.
8. **Mobile access hub** — `apps/mobile/src/screens/AccessHub.tsx` and
   the mobile re-export at `apps/mobile/src/access.ts`.
   **AC:** mobile caregiver and therapist users can see and accept
   invitations.
9. **Unit tests** — `packages/security/tests/learner-permissions.test.ts`,
   `services/family-svc/test/policy-resolver.test.ts`.
   **AC:** matrix items 19–22 pass.
10. **Docs** — this folder.

## P1 (next iteration)

1. Backfill job to materialise `learner_access_grants` from the legacy
   `learner_caregivers`/`learner_therapists` tables.
2. Migrate every existing read endpoint that currently calls
   `verifyParentOwnership` / `verifyTeacherAccess` to use the
   `requireLearnerScopedPermission` pre-handler (incremental, route by
   route, with regression tests).
3. Mobile auth fix (referenced in `apps/mobile/WIRING_PLAN.md`) so the
   new endpoints reach the backend with a Bearer token reliably.
4. Notification fan-out re-resolves permissions per subscriber.
5. Pre-signed file URL minting embeds the grant id.

## P2 (follow-up)

1. SCIM / SSO provisioning for district therapists.
2. Audit-event search UI in the parent activity tab.
3. Soft-cap enforcement on caregivers per learner (with override).
4. SLAs and dashboards for the policy resolver latency.
5. Replace the existing `learner_caregivers.permissions` jsonb default
   with a catalogue lookup at write time (one-shot follow-up; the
   resolver already ignores the legacy column once an access-grant row
   exists).
