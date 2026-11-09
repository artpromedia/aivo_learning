# 12. Security and data-isolation review

## Threat model

The caregiver/therapist surfaces expand the set of users that can read a
child's data. The threats are:

- **Cross-tenant leak** — a user in one tenant sees rows from another.
- **Cross-learner leak** — a user invited for learner A reads learner B.
- **Privilege escalation** — a user obtains permissions outside the
  granted set (sensitive category, district scope, identity actions).
- **Stale access** — a revoked or suspended user reads data via a cached
  response, a pre-signed file URL, or a still-open websocket.
- **Invitation abuse** — token replay, identity spoofing on accept,
  cross-account invite acceptance, rate-limited spam.

## Controls

### Tenant + learner isolation

- All access tables carry `tenant_id` and inherit RLS that ties row visibility
  to `app.tenant_id`. Reads run inside `withTenantContext(claims.tenantId)`
  so a buggy WHERE clause cannot leak.
- List endpoints filter by `learner_id` (or the user's accessible-learners
  set) at the SQL layer. No application-layer filtering of full result
  sets.

### Server-side enforcement

- Every protected route uses `authenticateRequest` + the
  `requireLearnerScopedPermission` pre-handler or an explicit ownership
  check. Frontend permission gating is a UX hint only.
- The catalogue is the only source of permissions. Unknown permission keys
  deny.

### Sensitive categories

- Permissions marked `sensitive` (clinical, health, iep_record,
  education_record, legal_consent) only authorize a sensitive read when
  the grant carries the matching `sensitive_category` row in
  `access_grant_permissions`. The parent UI shows the category badge
  during permission editing.

### Multiple roles

- A user holding multiple roles is permitted only the most specific
  grant per (learner, context). The resolver finds the candidate grant by
  matching the action's `validFor` against the grant's relationship;
  it does NOT roll up to the user's "highest role". Tests in
  `learner-permissions.test.ts` assert this property.

### Revocation

- `REVOKED` and `SUSPENDED` grants no longer match the resolver's
  "active" set, so reads fail immediately.
- Pre-signed file URLs are minted with a short TTL (≤5 min) and embed the
  grant id, so a revocation invalidates outstanding URLs at the next
  policy check. Long-lived sessions are forced to re-resolve via the
  identity-svc rotation (15 min token expiry — already in place).
- Websocket subscriptions re-evaluate permissions on every message;
  revocation drops the next message and closes the channel.

### Audit

- Every grant create/accept/suspend/restore/revoke, every permission
  change, every sensitive read, every denial writes a row to
  `audit_events`. The hash-chained ADR-0032 table makes tampering
  detectable.
- Audit rows carry: actor user id, subject user id, learner id,
  relationship, organization context, action, resource id, timestamp,
  outcome, optional reason. They are visible to platform admins only.

### Invitation hardening

- Single-use SHA-256 token (raw token only in email).
- 72-hour default expiry.
- Per-user (10/hour) and per-tenant (30/hour) rate limits (already in
  place for the legacy invite endpoints; the new endpoints inherit the
  same limiter).
- Resend rotates the token (old emailed token is unusable).
- Cancel sets `token_hash=NULL` so the existing email's token is invalid.
- Accept enforces identity: if `recipient_user_id` is pinned, only that
  user can accept; otherwise the accepter's email must match
  `recipient_email`.

## Open follow-ups

- Add a soft-cap on the number of caregivers per family (currently 2 in
  the legacy invite flow). The new flow inherits no cap — needs a
  product decision.
- The mobile offline cache should record the grant ids it relied on and
  invalidate when the next online policy resolution disagrees.
- The notification fan-out (comms-svc) does not currently re-resolve
  permissions per subscriber; we ship that as a follow-up before any
  PII/PHI payload is added to notifications.
