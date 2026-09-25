# 04. Permission catalogue and resolver

The complete permission set lives in
`packages/security/src/permissions/catalogue.ts` (added in this work). Each
permission has a stable key, an owner role group, a default for each role,
and an optional `sensitive_category` flag.

## Caregiver permissions

| Key                                   | Default | Sensitive category | Notes                                                  |
| ------------------------------------- | ------- | ------------------ | ------------------------------------------------------ |
| `caregiver.dashboard.view`            | grant   | -                  | included in every preset                               |
| `caregiver.profile.view`              | grant   | -                  | parent-approved fields only                            |
| `caregiver.profile.update`            | deny    | -                  | only when parent ticks the box                         |
| `caregiver.progress.view`             | grant   | -                  |                                                        |
| `caregiver.assignments.view`          | grant   | -                  |                                                        |
| `caregiver.assessments.view`          | grant   | -                  |                                                        |
| `caregiver.recommendations.view`      | grant   | -                  |                                                        |
| `caregiver.goals.view`                | grant   | -                  |                                                        |
| `caregiver.interventions.view`        | deny    | clinical           | parent must consent                                    |
| `caregiver.support_plan.view`         | deny    | clinical           |                                                        |
| `caregiver.schedule.view`             | grant   | -                  |                                                        |
| `caregiver.schedule.manage`           | deny    | -                  |                                                        |
| `caregiver.reports.view`              | grant   | -                  |                                                        |
| `caregiver.reports.download`          | deny    | -                  |                                                        |
| `caregiver.notifications.receive`     | grant   | -                  |                                                        |
| `caregiver.notifications.manage`      | grant   | -                  | own delivery prefs only                                |
| `caregiver.message.teacher`           | deny    | -                  | requires explicit grant                                |
| `caregiver.message.therapist`         | deny    | -                  | requires explicit grant                                |
| `caregiver.meetings.view`             | grant   | -                  |                                                        |
| `caregiver.meetings.attend`           | deny    | -                  | requires explicit grant                                |
| `caregiver.acknowledge`               | deny    | -                  | acknowledge notices/assignments                        |
| `caregiver.documents.upload`          | deny    | -                  |                                                        |
| `caregiver.resources.view`            | grant   | -                  |                                                        |

The caregiver token never gains: `caregiver.billing.*`, `caregiver.invite.*`,
`caregiver.delegate.*`, `caregiver.consent.legal.*`, or any
`*.delete_learner`/`*.transfer_ownership` permission — these are denied at the
catalogue level (no row exists).

## Therapist permissions

| Key                                | DT default | PIT default | Sensitive category |
| ---------------------------------- | ---------- | ----------- | ------------------ |
| `therapist.profile.view`           | grant      | grant       | -                  |
| `therapist.progress.view`          | grant      | grant       | -                  |
| `therapist.assignments.view`       | grant      | deny        | -                  |
| `therapist.assessments.view`       | grant      | deny        | -                  |
| `therapist.recommendations.view`   | grant      | grant       | -                  |
| `therapist.goals.view`             | grant      | grant       | -                  |
| `therapist.goals.write`            | grant      | deny        | clinical           |
| `therapist.support_plan.view`      | grant      | deny        | clinical           |
| `therapist.accommodations.view`    | grant      | deny        | clinical           |
| `therapist.notes.write`            | grant      | deny        | clinical           |
| `therapist.sessions.write`         | grant      | deny        | clinical           |
| `therapist.schedule.view`          | grant      | deny        | -                  |
| `therapist.reports.view`           | grant      | deny        | -                  |
| `therapist.meetings.attend`        | grant      | deny        | -                  |
| `therapist.alerts.receive`         | grant      | deny        | -                  |
| `therapist.message.parent`         | grant      | grant       | -                  |
| `therapist.message.staff`          | grant      | deny        | -                  |
| `therapist.delegate_invite`        | deny       | deny        | -                  |
| `district.caseload.manage`         | by-role    | n/a         | -                  |
| `district.roster.browse`           | by-role    | n/a         | -                  |
| `district.classrooms.view`         | by-role    | n/a         | -                  |
| `district.resources.view`          | grant      | deny        | -                  |

## Resolution algorithm

The resolver lives in the canonical learner policy engine,
`packages/db/src/learner-policy/action-policy.ts` (exported from `@aivo/db`
as `resolveLearnerActionAccess`; the read policy is `read-policy.ts` beside
it). family-svc imports it through the re-export shims
`services/family-svc/src/lib/policy.ts` (as `resolveLearnerAccess`) and
`services/family-svc/src/lib/learner-read-access.ts`. Do not confuse it with
`@aivo/db`'s lower-level `resolveLearnerAccess` (`packages/db/src/learner-access.ts`),
which is relationship-only and not tombstone-, expiry- or permission-key-aware.
Its signature:

```ts
type Decision = { allow: boolean; reason: string };

resolve({
  user,           // { sub, tenantId, role, availableRoles }
  action,         // permission key, e.g. "therapist.notes.write"
  resource,       // { kind, id, sensitiveCategories? }
  learnerId,
  organizationId, // optional district/school context for DT
  now,            // ISO time
}): Promise<Decision>
```

Steps:

1. **Authenticate.** If the JWT is invalid or expired, deny.
2. **Locate grants.** Load every active `learner_access_grant` between
   `user.sub` and `learnerId`. Active means
   `status='ACCEPTED' AND (expiresAt IS NULL OR expiresAt > now)
   AND revokedAt IS NULL AND suspendedAt IS NULL`.
3. **Locate organizational scope.** If `organizationId` is set, load the
   user's `organization_memberships` and `caseload_assignments` to confirm the
   learner is in scope.
4. **Compute permission set.** Union the permissions from every active grant
   that matches the requested context. Subtract any catalogue denials.
5. **Apply sensitivity gate.** If `resource.sensitiveCategories` is non-empty,
   require that every category appear in the grant's
   `access_grant_permissions.sensitive_categories` set. Missing categories
   deny even if the action permission is granted.
6. **Apply consent.** If the resource carries a `consentTopicId`, require an
   active `consent_records` row.
7. **Status checks.** If any active grant is `SUSPENDED`, deny with reason
   `access.suspended`. If `EXPIRED`, deny with `access.expired`.
8. **Emit audit event** for sensitive reads/writes, regardless of outcome.

The resolver is invoked from:

- A Fastify pre-handler `requireLearnerScopedPermission(action, learnerParam)`
  applied to every protected route.
- The BFF, only as a UX-hint hook — never as an enforcement boundary.
- Background jobs (notifications, exports, file pre-sign), via a shared
  `policy.resolveForJob()` helper.
