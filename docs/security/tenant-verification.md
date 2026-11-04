# Verification of self-registered district and school tenants

Status: live (SEC-4, red team 4 November 2026). Migration
`0383_tenant_verification` has a down file. This document is the server
contract for the FIX-2 review queue.

## Why

`POST /api/auth/register` lets anyone sign up as a `DISTRICT_ADMIN`,
`SCHOOL_ADMIN` or `TEACHER`, and each such sign-up gets a fresh
`B2B_DISTRICT` or `B2B_SCHOOL` tenant. Before this change, that tenant
could roster children and act as their school's consent authority with
no verification at all.

## Model

`tenants.verification_status` is one of `pending`, `verified` or
`rejected`. The review columns are:

- `verification_requested_at`
- `verification_decided_at`
- `verification_decided_by` (the platform admin's user id)
- `verification_reason`

The column defaults to `verified`, so every existing tenant, and every
tenant the platform provisions, keeps working. Self-registration creates
B2B tenants as `pending`, and the register response carries
`tenantVerification: "pending" | "verified"`. A family (`B2C_FAMILY`)
tenant is always verified.

The allowed transitions are:

- `pending` → `verified` (approve)
- `pending` → `rejected` (reject)
- `rejected` → `verified` (a reconsidered application)

A verified tenant is never moved back into review. To stop a verified
tenant, suspend it with `PUT /api/admin/tenants/:id`.

## What a tenant that is not verified cannot do

Every refusal is HTTP 403 with this body:

```json
{
  "error": "This organization is waiting for AIVO to verify it. …",
  "code": "tenant_verification_pending",
  "verificationStatus": "pending"
}
```

The whole-learner policy route sends the same code inside its error
envelope (`docs/whole-learner/wire-contract.md` §1).

| Path | Behaviour |
|---|---|
| identity-svc `POST /api/users/learners` (parent self-serve and org provisioning) | 403 |
| identity-svc `POST /api/school/learners` | 403, before any placeholder user is written |
| identity-svc internal SIS / CSV roster upsert (`POST /internal/roster/users/upsert`, LEARNER records) | skipped with `skipped: "tenant_verification_pending"`; audit row `ROSTER_STUDENT_SKIPPED_TENANT_UNVERIFIED` |
| identity-svc internal LMS link-user (`POST /internal/lms/link-user`, LEARNER) | 403 `tenant_verification_pending` |
| identity-svc `createRosterLearner` | throws `TenantVerificationPendingError` |
| family-svc `POST /api/teacher/enroll` | 403 |
| **any other path** | the `learners` trigger `aivo_tenant_verification_fence` (BEFORE INSERT or UPDATE OF `tenant_id`) raises `tenant_verification_pending` (SQLSTATE 23514); `isTenantVerificationFenceError(err)` in `@aivo/db` detects it |
| school consent authority: identity-svc `hasLiveStudentDataConsent` | a recorded FERPA school-official / district-collected-consent basis does not count, so roster and LMS refuse with `consent_basis_missing` |
| school consent authority: tenant-svc `PUT /api/lms/student-data-consent` | 403 (the district cannot record a basis) |
| school consent authority: data-governance-svc `POST /consent` as `district_admin` or `school_admin` (school-official consent types) | 403 `tenant_verification_pending`; a guardian's own consent is unaffected |
| identity-svc `POST /api/district/whole-learner/policy/proposals` | 403 |

The web app's compliance consent route (`apps/web`, method
`district_authority`) writes the web's own store. It is outside this
change because apps/web has another owner. The service-side authorities
it relies on are the rows above.

## Platform review routes (identity-svc)

All of these routes need:

- a platform bearer with capability `tenants.manage` (impersonated tokens
  are refused);
- a caller inside the admin IP allowlist.

The decisions also pass `requireStepUp("district:create")` under the
platform step-up rollout flag (`ADMIN_ENTERPRISE_STEP_UP_AUTH`), like
every other platform tenant write.

| Method & path | Body | Success | Refusals |
|---|---|---|---|
| `GET /api/admin/tenants/verification?status=pending\|verified\|rejected&limit=1..200` | — | 200 `{ status, items: TenantVerificationView[] }`, oldest request first (B2B tenants only) | 400 `invalid_status`; 401; 403 `forbidden` |
| `GET /api/admin/tenants/:tenantId/verification` | — | 200 `TenantVerificationView` | 404 `tenant_not_found` |
| `POST /api/admin/tenants/:tenantId/verification/approve` | `{ reason: string (3–2000), jurisdiction?: { country: "US", subdivision?: "US-TX" } }` | 200 view (`verificationStatus: "verified"`) | 400 `reason_required`, `invalid_jurisdiction`; 404; 409 `verification_conflict` (already verified); 403 `STEP_UP_REQUIRED` when the rollout flag is on |
| `POST /api/admin/tenants/:tenantId/verification/reject` | `{ reason: string (3–2000) }` | 200 view (`verificationStatus: "rejected"`) | 400 `reason_required`; 404; 409 `verification_conflict` (not pending) |

`TenantVerificationView` has these fields:

- `tenantId`, `name`, `type`, `status`
- `verificationStatus`, `requestedAt`, `decidedAt`, `decidedBy`, `reason`
- `jurisdiction`: `{ country, subdivision }` or `null`
- `requesters`: the tenant's district admin, school admin and teacher
  accounts, each with `id`, `name`, `email`, `role`, `emailVerified` and
  `createdAt`, oldest first (at most 10)
- `createdAt`

Every decision writes a hash-chained `admin_audit_log` row:

- `action` is `tenant.verification_approved` or
  `tenant.verification_rejected`;
- `details` holds `from`, `to`, `reason`, `jurisdiction`, `tenantType` and
  `hadLearners`;
- the actor is the platform admin.

An approval can record the tenant's verified jurisdiction. The
whole-learner policy packs key on it.

## Rollout and rollback

- **Deploy.** The migration is additive and existing tenants read
  `verified`. Self-registrations made after the deploy wait in the queue.
  Accounts that are still pending can sign in and set up schools and
  staff, but cannot add learners until they are approved.
- **Before turning on the FIX-2 queue.** An operator should look at
  self-registered tenants created before the deploy: they are `verified`
  by default. Find them with `type IN ('B2B_SCHOOL','B2B_DISTRICT')`,
  tenant settings without `setupComplete`, and a single admin user. This
  review is an operator step and has not been performed.
- **Rollback.** Roll back the code first, then the migration. The down
  file explains what an earlier down would expose.
