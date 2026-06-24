# 05. Learner-relationship authorization model

## Inputs to the decision

```
user
+ platform role               (parent, caregiver, teacher, therapist, *_admin, learner)
+ tenant membership           (family or district tenant)
+ district membership         (when applicable)
+ school membership           (when applicable)
+ learner relationship        (guardian, caregiver, district-therapist, parent-invited-therapist, district-teacher)
+ invitation source           (parent_invited | district | sso_rostered | platform_seeded)
+ assignment or caseload      (classroom_enrollments, caseload_assignments)
+ explicit permission grant   (learner_access_grants + access_grant_permissions)
+ resource sensitivity        (clinical, health, iep_record, education_record, legal_consent)
+ relationship status         (PENDING|ACCEPTED|SUSPENDED|EXPIRED|REVOKED|DECLINED|CANCELLED)
+ consent status              (active, withdrawn, expired)
+ expiration / revocation     (expiresAt, revokedAt, suspendedAt)
```

## Decision shape

The resolver returns `{ allow: boolean, reason: string, grantId?: ID }`. The
reason is stable enough to log and assert in tests.

Reason codes:

- `policy.granted` — at least one active grant covers the action and resource.
- `policy.denied_no_grant` — no active grant.
- `policy.denied_not_in_scope` — the learner is not in the user's caseload or
  the organizational context does not authorize.
- `policy.denied_sensitivity` — grant exists but does not include the
  resource's sensitive categories.
- `policy.denied_consent` — required consent missing or withdrawn.
- `policy.denied_status_suspended` — the grant or membership is suspended.
- `policy.denied_status_expired` — the grant or membership is expired.
- `policy.denied_status_revoked` — the grant was revoked.
- `policy.denied_invalid_token` — invitation token reuse, expired, or wrong identity.

## Multiple roles per account

A single AIVO user can hold any combination of roles. The resolver always
takes the **most specific** grant for the requested learner and context. It
never collapses to the user's highest role. Concretely:

- For learner A: the user has a parent-invited therapist grant ⇒ apply that
  grant's permissions only.
- For learner B: the user has a district-therapist caseload assignment ⇒ apply
  the district-default permission set for that organization.
- For learner C: the user has both ⇒ the union of permissions from both grants,
  with the more restrictive sensitivity flags winning.

## Context switching

A user with simultaneous district and parent-granted relationships sees a
context selector in both web and mobile shells. The selector switches the
active `organizationContext` claim, persisted in the session cookie and
sent as `x-aivo-context` in upstream calls. The backend ignores the hint and
re-resolves from membership tables — the header only affects which workspace
the user sees, never what data they can read.

## Server enforcement points

Every protected route MUST:

1. Authenticate (`authenticateRequest`).
2. Resolve learner from the route param or body.
3. Call `requireLearnerScopedPermission(action, learnerParam, opts?)`.
4. Run queries under `runScoped(claims, ...)` so that
   `withTenantContext`/RLS prevents cross-tenant leaks even when the
   application logic is buggy.
5. Filter list queries at the SQL level — never load + filter in app code.
6. Emit an audit event for sensitive reads, all writes, and all denials.

## Frontend hint vs. server enforcement

The frontend exposes the resolved permission set to render disabled buttons
and hide menu items. This is a UX hint only. If the frontend skips a check
(or a buggy build leaves an action enabled), the backend STILL denies. Every
test in [`14-tests.md`](./14-tests.md) targets this property.
