# 17. Mocks, placeholders, and incomplete wiring to remove

Tracked items the team needs to retire before this stack reaches GA:

## Hard-coded fixtures in caregiver UI

- `apps/web/src/components/caregiver/CaregiverHome.tsx` — the `LEARNER`,
  `LEARNER_NAME`, and `INVITER` constants are still hard-coded. The new
  `CaregiverScope` provider exposes the real active learner and inviting
  parent. **Action:** rewrite the home view to read from
  `useCaregiverScope()` (the new pages do this; the existing home page is
  left for the next iteration because of its existing copy decks).

## Mobile AcceptInvite

- `apps/mobile/src/screens/AcceptInvite.tsx` still calls `api.acceptInvite()`
  (a fixture). **Action:** replace with `acceptInvitation(invitationId,
  token)` from `@mobile/access`. The new `AccessHub` screen already uses
  the live API.

## Legacy collaboration invite endpoints

- `services/family-svc/src/routes/collaboration.ts` still exposes
  `/api/family/collaboration/:learnerId/invite/{caregiver,therapist}`.
  These are kept for back-compat and will be marked deprecated in the
  OpenAPI spec. **Action:** add a deprecation header, then remove after
  the existing parent and teacher web flows migrate to
  `/api/access/learner/:learnerId/invite/*` (no functional gap remains —
  the new endpoints are a superset).

## Frontend permission checks elsewhere

- The teacher and parent apps in `apps/web/src/components/{parent,teacher}/`
  predate the resolver. Several views render conditionally on the
  `user.role` value. **Action:** replace those checks with
  `useCaregiverScope`/equivalent per-area scopes so the UI matches the
  backend.

## Stale `learner_caregivers.permissions` jsonb

- The legacy table's `permissions` jsonb column is no longer the source of
  truth once an `access_grant_permissions` row exists. The resolver
  ignores it. **Action:** drop the column in a P2 follow-up.

## Notification re-resolution gap

- `comms-svc` fans notifications out per role, not per grant. **Action:**
  re-resolve permissions per subscriber before any PHI/PII payload is
  added to the notification body.

## TODOs in code

| File                                                              | TODO                                                                  |
| ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| `services/family-svc/src/lib/policy.ts`                           | Consent lookup is plumbed as `consentTopicId` but not yet implemented.|
| `apps/web/src/components/parent/views/TeamView.tsx`               | Activity feed is grant-status only; wire the audit-event search next. |
| `apps/web/src/components/caregiver/CaregiverHome.tsx`             | Hard-coded learner/inviter (see above).                               |
| `apps/mobile/src/screens/AcceptInvite.tsx`                        | Still mock acceptance (see above).                                    |
