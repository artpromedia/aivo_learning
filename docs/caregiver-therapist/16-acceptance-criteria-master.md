# 16. Acceptance criteria — master list

Each major feature ships with the criteria below. A feature is "done"
when all rows pass on staging.

## Caregiver invitation lifecycle

- [ ] Parent can invite by email, choose a preset, optionally customize permissions.
- [ ] Pre-existing users auto-link to the invitation by user id at creation.
- [ ] Email contains a single-use token; only its hash is stored.
- [ ] Default expiry is 72 hours.
- [ ] Resend rotates the token and extends expiry.
- [ ] Cancel sets `token_hash=NULL` so the original email is unusable.
- [ ] Accept requires the token; mismatch returns 400 with `policy.denied_invalid_token`.
- [ ] Identity check prevents acceptance by a different account.
- [ ] Audit events emitted for create, resend, cancel, accept, decline.

## Caregiver runtime

- [ ] Multi-learner caregivers see a learner switcher.
- [ ] Pages render loading/empty/error/expired/revoked/permission-denied.
- [ ] Permission-aware nav hides items the caregiver lacks.
- [ ] Suspended grants surface a banner on every page.
- [ ] Caregiver does not see family billing, identity, or other family members' caregivers.
- [ ] Cross-tenant or unrelated learner reads return 403.

## Therapist runtime

- [ ] Therapist sees a context switcher when they hold both district and parent-invited relationships.
- [ ] Switching context never widens permissions.
- [ ] District therapists see only their caseload learners.
- [ ] Parent-invited therapists see only the invited learner.
- [ ] Clinical writes require a grant carrying the `clinical` category.
- [ ] District browse-rosters is denied for parent-invited therapists.

## Parent management UI

- [ ] Lists active grants, pending invitations, and recent activity.
- [ ] Edit, suspend, restore, revoke each call the backend and refresh the UI.
- [ ] Sensitive permission keys are clearly labeled with the category.
- [ ] Consent disclosure shown before "Send invitation".

## Backend

- [ ] Every protected route runs through `authenticateRequest` AND either explicit ownership or `requireLearnerScopedPermission`.
- [ ] List endpoints filter by accessible-learners at the SQL layer (not in app code).
- [ ] All access-grant state changes write `relationship_status_history` and `access_revocations` rows where appropriate.
- [ ] Unknown permission keys deny.
- [ ] Migration `0129_learner_access_grants.sql` runs cleanly and is idempotent.

## Tests

- [ ] Unit suite (`packages/security`) passes.
- [ ] Unit suite (`services/family-svc`) passes.
- [ ] Integration suite covers items 1–22 from `14-tests.md`.
- [ ] E2E suite drives the parent invite → caregiver accept → caregiver
      read → parent revoke → caregiver denial → parent restore → caregiver
      read flow.
