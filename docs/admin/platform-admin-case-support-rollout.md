# Assigned case reads and support session evidence

## Deployment

The identity service and Platform Admin both require `AIVO_PLATFORM_CONTROL_PLANE_V2=true`. Enable the owner first. These reads use the signed workforce session and its selected live assignment. The workforce home accepts explicit identifiers. The gateway validates the response shape, removes owner error details and disables caching. A denied or failed request never produces an empty result.

### Assigned learner context

API102 reads one assigned support ticket. The reporting user must be the learner's own active account, with exactly one learner row. Both tenant references must match the ticket and district release must be absent. The lookup never joins through a guardian or another family member. Only the case reference, status, priority and update time may cross the boundary. Open includes escalated cases. Recent uses the existing 30-day window. A single matching ticket has no next page, so the owner refuses all continuation tokens.

The credential must carry explicit learner and support read permissions for Support or Customer Care. The owner checks the current actor role, assignment, exact case scope and both workforce capabilities, then applies the existing fresh MFA and purpose policy. The audit append and the owner read share a transaction. Assignments never transfer to the legacy console.

### Support session status

API080 accepts a workforce login only. It checks an active read-only session belonging to the same operator and login, exact case, current assignment, tenant, granted consent request, unrevoked consent and current consenting relationship. The response contains only case reference, expiry, mode and state. The status read cannot start, renew or terminate a session. Customer Care receives no status panel or related translation namespace. Keep the existing authenticated stop path available.

### Outstanding authority

API038, API039 and case receipt browsing remain unbound. In identity-svc, `routes/workforce.ts` maps unknown verification kinds to `config:update`. The workforce verification challenge records an action hash, staff identity, login and epoch in `lib/workforce-action-oidc.ts`. Neither provides the existing single-use `user:impersonate` proof accepted by the durable start path together with the required case-bound immutable operation receipt. Reusing a different scope or exchanging credential families could widen access.

Before enabling writes the identity owner must verify that scope and a digest covering actor, session, environment, case, consent and request. It must atomically persist the operation, receipt, case link and audit intent, enforce replay and stale-version refusal, and keep self-stop independent of a fresh elevation. Receipt history requires an authorized writer and signed case-bound cursor. Existing reason text cannot establish historical links.

### Migration and rollback

Migration 0514 adds the case, session and operation relation, with a unique operation and an indexed tenant and case timeline. It inserts no historical rows and gives no new grant. Its trigger refuses mismatched subject, tenant, operation actor, case and session references and rejects changes and deletes. The link alone is insufficient evidence of a completed operation. Deploy with the normal database migration process. Verify the trigger against the target database before activation.

For rollback, turn off the application gate, then disable the owner gate and restart identity-svc. The down script takes an exclusive lock and reverses an unused installation only. Keep the relation and its evidence if any rows exist.
