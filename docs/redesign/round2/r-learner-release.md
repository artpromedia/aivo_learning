# Round 2 / R — releasing a learner who left the district or graduated

Product decision 2 (`docs/redesign/backend-decisions-2026-11-02.md`): a school admin (and a district admin) can release a learner when the learner leaves the district or graduates.

- The school's and the district's access to the learner ends.
- The parent keeps access to the learner and the learner's history.
- The parent is given the chance to buy a subscription for the learner.

This document records the real data model, the design that follows from it, the shapes the routes return, and what was not done.

Every payload below was produced by the route itself, in `services/identity-svc/tests/r-learner-release.test.ts` and `services/billing-svc/tests/district-release.test.ts`, against Postgres 16 (database `aivo_r2_3`) on 2026-11-02. Nothing was written by hand.

## 1. Data model findings

### How a learner belongs to a school and a district

- **`learners.tenant_id`** (NOT NULL) is the owning organization. A learner on a district campus always has the district's tenant. `routes/affiliation.ts` `resolveTenantSchoolId` refuses a `school_id` from another tenant, so a family (B2C) learner can never point at a district campus.
- **`learners.school_id`** is the campus. Every school-scoped read in every service filters on it. This includes identity-svc `/api/school/learners`, admin-svc `/admin/schools/:schoolId/*` and the shared resolver's school-admin branch.
- **`learners.district_id` / `district_name`** are varchar curriculum-jurisdiction hints (NCES ids). They are not a foreign key, and no authorization depends on them.
- **There are three creation paths, and all of them create a placeholder parent.**
  - School admin: `POST /api/school/learners`.
  - SIS/OneRoster: `roster-core.ts createRosterLearner`.
  - LMS.
  Each path inserts a `users` row with role `PARENT` in the district tenant, with no email and no password. It becomes `learners.parent_id`. A real guardian takes over either by accepting a district parent invite (`auth.ts` sets `learners.parent_id` to the accepting user) or by being invited straight into the district tenant (`routes/parents.ts`). **District parents are users of the district tenant.**
- **Classroom links:**
  - `classroom_enrollments` (`removed_at` ends an enrolment; learning-svc, family-svc and tutor-svc all honour `removed_at IS NULL`).
  - `admin_classrooms.learner_ids` (jsonb roster used by admin-svc).
  - `school_learners` (admin-svc import staging; it has no `learner_id`, so nothing links it to a learner).
- **School-issued access:**
  - `learner_access_grants` rows with `invitation_source` `district` or `sso_rostered`, or relationship `district_teacher` or `district_therapist`.
  - Legacy `learner_teachers`, `learner_therapists` and `learner_caregivers` rows with `source` other than `parent_invited`.
  - `caseload_assignments` (district therapists).
  - Pending `access_invitations` from the district.
  - `sped_team_memberships` (school IEP team).
  - iep-svc also grants provider authority from a **current** `sped_service_prescriptions` row.
- **School-scope resolver** (`packages/db/src/school-scope.ts`). This resolves a *staff member's* campus (`school_admin_assignments`). It does not resolve a learner's campus. A school admin reaches a learner only through `learners.school_id`, both in identity-svc and in `resolveLearnerAccess`.
- **Seat consumption.** There are two independent meters:
  - **Learner count per tenant.** Used by the identity-svc learner-create cap (`users.ts`, `tenants.seat_limit`), the admin-svc seat console (`/api/admin-svc/seats`), the billing-svc entitlement-preview fallback and the identity provisioning summary.
  - **Per-learner contract seat.** `enterprise_seat_assignments`, read by billing-svc Focus add-on eligibility.
  - `seat_pools.used` is a nightly rollup from an identity-svc `/api/internal/active-users` endpoint that **does not exist**. The fetcher returns `{}`, so the rollup changes nothing. It is not a per-learner meter.

### How a parent relates to a learner

- **`learners.parent_id`** (NOT NULL) is the primary guardian and the household billing owner.
- **`learner_parents`** holds the parent seats. `ACCEPTED` or `ACTIVE` co-parent seats are guardians in `resolveLearnerAccess` and in family-svc's policy.
- **Parent-issued grants** are `learner_access_grants` rows with `invitation_source = 'parent_invited'` (caregiver, parent-invited teacher or therapist), plus their legacy `learner_caregivers` and `learner_teachers` rows.
- **`resolveLearnerAccess` denies cross-tenant access before it looks at any relationship.** A parent reaches a learner only while `users.tenant_id = learners.tenant_id`.

### What family (B2C) coverage looks like and how a district learner was excluded

- **Household account.** The billing owner's household is `household_billing_accounts`, keyed by `account_owner_id`, so it belongs to the parent and not to a tenant. Its `tenant_id` is whatever the first learner had. For a district parent that is the district tenant, which is why `adminScopeAllows` lets a DISTRICT_ADMIN of that tenant reach it.
- **Coverage sources.** A learner's coverage is:
  - `learner_plan_assignments` (the latest live row wins; `sponsorship_type = 'enterprise'` means the district pays), else
  - the tenant's subscription row (only when the tenant has at most one learner), else
  - Free.
  Household-rail rows are `learner_subscriptions` with a `funding_source` (`consumer`, `district`, `school`, `enterprise`, `pilot`, `scholarship`, `ngo`).
- **The exclusion.** `createPricePreview` (`services/billing-svc/src/lib/household-billing.ts`) refuses with **409 `LEARNER_SPONSORED`** when the learner has:
  - a live `learner_subscriptions` row with `funding_source <> 'consumer'`, or
  - a live `learner_plan_assignments` row with `sponsorship_type = 'enterprise'`.
  This is the only place a district-covered learner is kept out of household billing. A district learner with neither row was already offered a plan. Release therefore has to end those rows, and it has to do so without creating a charge.

### Retention rules that apply when there is no guardian

data-governance-svc keeps per-data-class retention as a platform default plus optional per-tenant overrides (`retention_policies`, `services/data-governance-svc/src/services/catalog-store.ts`). `tenant_membership` and `identity_profile` have no time limit (null days, erasable). Learning data classes expire on fixed windows (for example `assessment_scores` 1825 days, `lesson_activity` 1095 days). Purge and erasure run through the existing DSAR and deletion workflow, which district admins drive for their own tenant. The district is the education-record custodian. Nothing in the codebase moves a learner's records to another custodian.

## 2. Design choices

1. **The learner stays in its tenant. A release is a fact, not a move.** Moving the learner into a family tenant would mean:
   - rewriting `tenant_id` on the 265 public tables that carry both `learner_id` and `tenant_id` (counted on the migrated schema);
   - re-chaining the per-tenant hash-chained audit logs (`admin_audit_log`, `audit_events`, `district_activity_log`), which cannot be rewritten without breaking verification;
   - moving the parent's own `users` row out of the district tenant, which cuts off any sibling who is still enrolled there.
   That is the "too risky to do fully" case, so it was **not** attempted (see §5 for what it would take). Keeping the tenant does not cut the parent off: the parent is a user of the same district tenant, so `resolveLearnerAccess` and family-svc keep granting `guardian`.

   Instead, the release:
   - sets `learners.district_released_at` and records the decision in `learner_district_releases`;
   - clears `learners.school_id`, so every school-scoped read in every service drops the learner;
   - makes the shared resolver refuse school and district authority over a released learner;
   - filters released learners out of every identity-svc district read and every seat counter.
2. **Owning service.** The routes live in identity-svc, next to the WS4 district/school mutations. identity-svc owns `learners`, and the campus-scoped `requireSchoolAdmin`, the district hook, `requireStepUp` and `runAdminOperation` are all already wired there.
3. **One transaction for everything in the platform DB.** `runAdminOperation` commits all of these together: the learner change, the end of every school/district relationship, the ledger row, the hash-chained `admin_audit_log` row, the `operation_receipts` row, the `idempotency_keys` snapshot and the outbox rows. An audit failure rolls the whole release back.
4. **Billing is a cross-service step, so it rides the outbox.** This follows family-svc's payer-change pattern, where billing tables are written only by billing-svc. identity-svc enqueues `identity.learner.released.billing` to billing-svc's new internal route. Its drain worker sends the canonical service headers, and billing-svc ends the district's coverage in its own transaction. The receipt's `deliveryStatus` reports it truthfully (`queued`, then `delivered` or `failed`). The household price preview does not open until that delivery lands. The response says so with `seat.status` and `coverage.state` = `release_queued`.
5. **"Released from the district" ends every school and district relationship,** including a district admin's need-to-know drill-down. It does not touch:
   - `learners.parent_id`;
   - `learner_parents` seats;
   - parent-issued grants and links (caregiver, parent-invited teacher or therapist);
   - learner history. Nothing is deleted; every change is a status, an end timestamp or the removal of a roster entry.
6. **Reachable guardian.** A reachable guardian is the primary parent, or an `ACCEPTED` or `ACTIVE` co-parent seat, whose user is not deactivated and has an email. A placeholder parent (school-created or SIS-rostered, no email) is not one.
   - With at least one reachable guardian, each one gets an idempotent in-app notice (plus push) with a link to choose a plan, and `retentionPolicy` is `guardian_account`.
   - With none, the release still ends school and district access, nobody is notified, `guardianRetained` is `false`, and `retentionPolicy` is `district_retention_policy`. The record stays in the district tenant under the district's retention policies (§1) and remains erasable through the district's existing deletion workflow. It is not orphaned silently: the `operation_receipts` row carries the warning "No reachable guardian: the record stays under the district's retention policy."
7. **Step-up reuses `access:revoke`.** A new operation key `learner.district.release` (permission `UserManage`) is registered in `HIGH_RISK_OPERATIONS` with the same scope as `staff.access.revoke`.
   - A release *is* an access revocation, and the consoles already run the `access:revoke` challenge.
   - The packages/security test that pinned "only staff revoke uses this scope" now pins "only the two access revocations use it". A grant still cannot be replayed into deletion, role changes or exports.
   - A refused step-up is answered before any write and does not consume the Idempotency-Key.
8. **Idempotency follows the default rules.** Same key and same body returns the exact original response with `operation.replayed: true`. Same key and a different body returns 409 `IDEMPOTENCY_KEY_REUSED`. The key is scoped to the tenant and the route and is kept for 24 hours. Without a key, a second release answers 409 `already_released`.
9. **`effectiveDate`** is the day the learner left or graduated. It defaults to today (UTC) and is never in the future, because scheduled effective dates stay refused, as with collaboration limits. Access ends when the release commits.

## 3. Final shapes

### `POST /api/school/learners/:learnerId/release` (school admin, campus-scoped)

- **Auth:** `requireSchoolAdmin`, which resolves the campus with the shared resolver.
- **Permission:** `UserManage` under RBAC v2.
- **Step-up:** `access:revoke` in `x-step-up-token`, under the same `ADMIN_ENTERPRISE_STEP_UP_AUTH` flag as every identity-svc step-up route.
- **Visibility:** the learner must be at the caller's campus, or have been released from it. A sibling campus's learner is 404 `learner_not_found`.
- **Body:** `{ reason: "left_district" | "graduated", effectiveDate?: "YYYY-MM-DD", note?: string ≤ 1000 }`.
- **Optional header:** `Idempotency-Key`.
- **Errors:**
  - 403 `STEP_UP_REQUIRED` (with `scope`)
  - 403 `permission_denied` / `Forbidden`
  - 404 `learner_not_found`
  - 409 `already_released` (with `releasedAt`)
  - 409 `IDEMPOTENCY_KEY_REUSED`
  - 422 `invalid_reason` (with `allowed`), `invalid_effective_date`, `effective_date_in_future`, `invalid_note`

HTTP 200 (school admin, real parent and co-parent):

```json
{
  "success": true,
  "request": { "learnerId": "913192fe-c3dc-4b10-a2e2-606e6048ff57", "reason": "graduated", "effectiveDate": "2026-06-12", "note": "Class of 2026" },
  "learner": { "id": "913192fe-c3dc-4b10-a2e2-606e6048ff57", "status": "released", "releasedAt": "2026-11-02T13:42:51.427Z" },
  "release": {
    "reason": "graduated",
    "effectiveDate": "2026-06-12",
    "note": "Class of 2026",
    "releasedFromSchoolId": "14e719a0-6d36-4ca3-8b98-ddb0defa03a8",
    "guardianRetained": true,
    "retentionPolicy": "guardian_account"
  },
  "ended": {
    "classroomEnrollments": 1,
    "adminClassroomRosters": 1,
    "districtGrants": 1,
    "teacherLinks": 1,
    "therapistLinks": 0,
    "caregiverLinks": 0,
    "caseloads": 1,
    "accessInvitations": 0,
    "iepTeamMemberships": 0
  },
  "seat": { "status": "release_queued" },
  "coverage": { "state": "release_queued", "subscriptionOffer": "offered" },
  "guardianNotice": { "status": "queued", "recipients": 2 },
  "operation": {
    "operationId": "242ce94d-f9a4-43b8-8e93-996dc100f80a",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "queued",
    "result": "ok",
    "receiptPath": "/admin/receipts/242ce94d-f9a4-43b8-8e93-996dc100f80a"
  },
  "receipt": {
    "operationId": "242ce94d-f9a4-43b8-8e93-996dc100f80a",
    "actionKey": "school.learner.release",
    "actor": { "id": "df24d6b0-b036-4616-8248-ca20a09e3ebd", "displayName": "Sam Schooladmin" },
    "impersonator": null,
    "at": "2026-11-02T13:42:51.427Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "51f1040e-3917-4f52-bda1-1b1c5634c1ff",
    "reason": "graduated",
    "reference": null,
    "deliveryStatus": "queued",
    "resource": { "type": "learner", "id": "913192fe-c3dc-4b10-a2e2-606e6048ff57" },
    "scope": { "schoolId": "14e719a0-6d36-4ca3-8b98-ddb0defa03a8" },
    "receiptPath": "/admin/receipts/242ce94d-f9a4-43b8-8e93-996dc100f80a"
  }
}
```

A release of a learner with no reachable guardian (SIS-rostered) differs only in these fields:

```json
"release": { "...": "...", "guardianRetained": false, "retentionPolicy": "district_retention_policy" },
"coverage": { "state": "release_queued", "subscriptionOffer": "no_guardian" },
"guardianNotice": { "status": "not_sent", "recipients": 0 }
```

HTTP 404 (sibling campus):

```json
{ "error": "Learner not found at this school", "code": "learner_not_found" }
```

HTTP 409 (same Idempotency-Key, different body):

```json
{ "error": "This Idempotency-Key was already used for a different release request", "code": "IDEMPOTENCY_KEY_REUSED" }
```

### `POST /api/district/learners/:id/release` (district admin)

- **Auth:** the `/api/district/*` hook and `requireDistrictAdmin`.
- **Permission:** `UserManage`.
- **Step-up:** `access:revoke`.
- **Visibility:** any learner of the district. A learner of another tenant, or an unknown id, is 404 `learner_not_found`.
- Same body, same errors and same response as the school route. `receipt.actionKey` is `district.learner.release`, and `receipt.scope.schoolId` is the campus the learner was on.
- The district activity feed gets a `learner.released` row.

HTTP 200 (trimmed: `ended`, `seat`, `coverage`, `guardianNotice` and `operation` have the same form as above):

```json
{
  "success": true,
  "request": { "learnerId": "bd1a8967-01e8-436d-9798-992782df3b81", "reason": "left_district", "effectiveDate": "2026-11-02", "note": null },
  "learner": { "id": "bd1a8967-01e8-436d-9798-992782df3b81", "status": "released", "releasedAt": "2026-11-02T13:42:52.992Z" },
  "release": {
    "reason": "left_district",
    "effectiveDate": "2026-11-02",
    "note": null,
    "releasedFromSchoolId": "2ffc5a84-1cee-419e-aa58-dda1c13fa30e",
    "guardianRetained": true,
    "retentionPolicy": "guardian_account"
  },
  "receipt": {
    "operationId": "165e8cb2-06b0-4e2a-985e-d9f1e855acb5",
    "actionKey": "district.learner.release",
    "actor": { "id": "0b56cea0-d4c9-4c7b-90eb-bd3f9646904f", "displayName": "Dana District" },
    "impersonator": null,
    "at": "2026-11-02T13:42:52.992Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "6e18d439-b352-4fea-a594-cd39775a88eb",
    "reason": "left_district",
    "reference": null,
    "deliveryStatus": "queued",
    "resource": { "type": "learner", "id": "bd1a8967-01e8-436d-9798-992782df3b81" },
    "scope": { "schoolId": "2ffc5a84-1cee-419e-aa58-dda1c13fa30e" },
    "receiptPath": "/admin/receipts/165e8cb2-06b0-4e2a-985e-d9f1e855acb5"
  }
}
```

HTTP 403 (no step-up grant):

```json
{ "error": "Step-up required", "code": "STEP_UP_REQUIRED", "scope": "access:revoke" }
```

### Read side after a release

- **Lists.** `GET /api/school/learners` (both the legacy and paged shapes) and `GET /api/district/learners` leave the learner out. So do grade options, stats, schools/classroom counts, families' children, usage, analytics, IEP summaries, `roster.csv` and the provisioning summary. Every identity-svc district learner query goes through `districtLearner(tid)` = tenant AND `district_released_at IS NULL`. None of these lists has a status column, so a released learner is excluded rather than shown as "released".
- **By-id reads and writes.** These get the typed denial:
  - `GET /api/school/learners/:id` (when released from that campus);
  - `GET /api/district/learners/:id`;
  - `POST /api/district/iep`;
  - `POST /api/district/interventions`;
  - `GET` and `PATCH /api/users/learners/:id/affiliation` for school, district and SPED admins.

  HTTP 403:

  ```json
  { "error": "This learner was released from the district; school and district access has ended", "code": "learner_released", "releasedAt": "2026-11-02T13:42:51.427Z" }
  ```

- **The parent still reads the learner and its history.** For example, `GET /api/users/learners/:id/affiliation` returns 200, and its history carries a `removed` entry from the campus to `null`. The parent cannot re-attach the learner to one of the district's campuses: PATCH with a `schoolId` returns 403 `learner_released`.
- **Shared resolver.** `resolveLearnerAccess` (`@aivo/db`) gives these results for a released learner:
  - `school_admin`, `sped_lead`, `district_admin` (even with a support reason), `nonprofit_admin` and `foundation_admin` are refused with the new reason `learner_released`;
  - the ended district teacher and caseload therapist get `no_active_relationship`;
  - the parent, the co-parent, the parent's caregiver and the parent-invited teacher keep access.
  The decision's `learner` object gains `districtReleasedAt`.
- **iep-svc.** `resolveIepLearnerAccess` no longer turns IEP team memberships or current service prescriptions into staff authority over a released learner. Its denials still collapse to `IEP_CAPABILITY_REQUIRED`, as before.
- **Seat counters.** The identity-svc learner-create cap, the admin-svc seat console, the billing-svc entitlement-preview fallback and the identity provisioning summary count only unreleased learners.

### `POST /api/billing/internal/learners/:learnerId/district-release` (billing-svc, service-only)

- **Caller:** identity-svc's outbox drain only. The request carries `x-service-token`, `x-internal-service: identity-svc`, `x-aivo-audience: billing-svc`, `x-tenant-id` (the learner's tenant) and `x-idempotency-key` (the outbox key).
- **Precondition:** the learner must already be released. This route never decides a release.
- **One billing transaction:**
  - active `enterprise_seat_assignments` become `released`;
  - the live enterprise `learner_plan_assignments` row becomes `canceled`;
  - a live district, school or enterprise-funded `learner_subscriptions` row with no provider subscription becomes `canceled`, and its `funding_source` is kept as history.
  - A sponsored row that still has a provider subscription is **not touched**. It is returned in `manualReview`, because ending or re-funding it could move money.
- Pilot, scholarship and NGO sponsorships are left alone; they are third parties, not the district.
- Nothing is charged and nothing is reactivated.
- A redelivery answers zeros.
- Each call writes the audit event `billing.learner.district_coverage_ended`.

HTTP 200:

```json
{
  "learnerId": "f02882c6-bb9a-4ac2-982c-7e1388ef0102",
  "coverage": "ended",
  "seatsReleased": 1,
  "sponsoredAssignmentsEnded": 1,
  "sponsoredSubscriptionsEnded": 1,
  "manualReview": []
}
```

HTTP 409 (learner not released):

```json
{ "error": "Learner has not been released", "code": "LEARNER_NOT_RELEASED" }
```

Other errors:

- 401 `SERVICE_TOKEN_REQUIRED` / `SERVICE_TOKEN_INVALID`
- 403 `SERVICE_NOT_ALLOWED`
- 403 `TENANT_MISMATCH`
- 400 `TENANT_REQUIRED`
- 404 `UNKNOWN_LEARNER`

**The parent's household price preview.** No route changed. Before the delivery it returns 409 `LEARNER_SPONSORED`. After it, the same parent call returns 200:

```json
{
  "previewId": "9750d839-40e2-474f-b78e-d40725710067.39e101fa2a02bde53054dd9ebd3b02851c3dcf7328125e930f7303914d7b5917",
  "checkoutAttemptId": "hca_9750d83940e2474fb78ed40725710067",
  "learnerId": "f02882c6-bb9a-4ac2-982c-7e1388ef0102",
  "planId": "pro",
  "billingInterval": "monthly",
  "currency": "USD",
  "listAmountCents": 3999,
  "paidLearnerPosition": 1,
  "discountPercent": 0,
  "discountAmountCents": 0,
  "netAmountCents": 3999,
  "currentHouseholdTotalCents": 0,
  "currentHouseholdAnnualTotalCents": 0,
  "projectedHouseholdTotalCents": 3999,
  "projectedHouseholdAnnualTotalCents": 0,
  "policyVersion": "household-graduated.v3",
  "expiresAt": "2026-11-03T13:44:17.341Z",
  "discountState": "applied",
  "heldDiscountPercent": null,
  "heldDiscountAmountCents": null,
  "campaignEvaluation": null
}
```

A DISTRICT_ADMIN of the tenant is now refused on that learner's household routes: price preview, checkout and cancellation preview return 403 `LEARNER_OUTSIDE_HOUSEHOLD`, and `provider-transition` returns 403 `learner_released`. A PLATFORM_ADMIN and the billing owner are unaffected.

### Guardian notice (comms-svc `POST /api/comms/internal/in-app-notify`)

- **Event.** The identity outbox event is `identity.learner.released.guardian_notice`, one per reachable guardian.
- **Payload:** `{ parentId, learnerId, category: "account", template: "learner_released", title, body, link: "<WEB_BASE_URL>/parent/billing/upgrade?learnerId=<id>", eventKey: "learner_released:<operationId>:<parentId>" }`.
- **Change to the route.** It now accepts an optional `eventKey`. With one, the write goes through the existing idempotent `insertParentInAppNotificationOnce` (one row and one push however often the event is redelivered) and answers `{ "status": "created" | "duplicate" }`. Without one, the route keeps its old insert-per-call behaviour. A caller without the internal key still gets 401.

### Migration

`0379_learner_district_release`:

- **Changes:**
  - adds `learners.district_released_at timestamptz` and a partial index on `tenant_id WHERE district_released_at IS NULL`;
  - creates `learner_district_releases` (reason check, retention-policy check, unique per learner and per operation, tenant RLS policy, erasure-fence trigger).
- **Down file:** `drizzle/down/0379_learner_district_release.down.sql`. Both the table and the column are listed in `destructive-exports.json`.
- **Bookkeeping:** journal entry added; drizzle schema in `src/schema/learners.ts` and `src/schema/learner-district-release.ts`; lifecycle inventory entry added.
- **Rows:** no existing rows change.
- **Numbering:** 0379 (journal idx 379, `when` 1792526404490, above every earlier entry), after 0374–0376 on the integration branch.

## 4. Tests

| Suite | File | What it proves |
|---|---|---|
| identity-svc | `tests/r-learner-release.test.ts` | A later SIS sync does not re-attach a released learner. Step-up refusal is typed and leaves the Idempotency-Key unused. Sibling campus is a typed 404. 422 validation. School-admin and district-admin success. Receipt, audit, ledger and outbox rows commit together. Replay returns the identical receipt with no new outbox rows. A reused key is 409, and a second release is 409. Teacher grant, link, enrolment, caseload and roster entry are ended. Parent, co-parent seat, caregiver grant, legacy caregiver link and parent-invited teacher are intact. The parent reads the history, and re-attaching is refused. School and district lists exclude the learner, and by-id reads are 403 `learner_released`. Resolver results for every relationship. The no-guardian (SIS-rostered) release. The outbox deliverer's billing and comms calls, including retry classification. Body parsing. |
| billing-svc | `tests/district-release.test.ts` | `LEARNER_SPONSORED` before the release. Internal-route refusals. Seat, assignment and sponsored row ended once, with a redelivery no-op. The preview offers a plan and no live subscription is created. The district admin is refused on household and provider-transition routes. A sponsored row with a live provider subscription is left for manual review. A released learner in a one-learner district no longer inherits the tenant subscription. |
| comms-svc | `tests/in-app-notify-idempotent.test.ts` | An `eventKey` write is idempotent. A write without one keeps insert-per-call. The internal key is still required. |
| iep-svc | `src/lib/authz.test.ts` (one new case) | A released learner grants no team or provider authority, and the guardian keeps access. |
| packages/security | `tests/access-revoke-step-up.test.ts` | `learner.district.release` uses `access:revoke` with `UserManage`. Only the two access revocations use that scope. |

## 5. What was not done, and why

- **Moving the learner (and parent) into a family tenant.** Not attempted (§2.1). Doing it correctly would need all of the following:
  - a per-table disposition for every learner-keyed table (`learner-lifecycle-inventory.ts` lists about 250 tables as `review_required`);
  - a transactional `tenant_id` rewrite across about 265 tables, plus users-keyed tables for the parent;
  - a decision on what happens to the parent's district-tenant `users` row when siblings stay enrolled;
  - re-issuing sessions and JWTs, which carry `tenantId`;
  - a way to carry history across per-tenant audit hash chains without rewriting them;
  - moving `household_billing_accounts.tenant_id`.

  The consequence of not doing it is that **the parent's account and the learner's records still live in the district tenant.** If the district tenant is later suspended or its contract ends, tenant-level controls would also affect this family. This is the main residual risk. A follow-up should either do the move or decouple family access from the district tenant's status.
- **District families list.** A parent whose children were all released still appears in `GET /api/district/families`, with no released children shown, because the parent is a user of the district tenant. Hiding them needs a product decision on what "the district's families" means after a release.
- **Services outside identity-svc that aggregate learners by `tenant_id`.** reports-svc, admin-svc district overview, research-svc and integration-svc are not filtered on `district_released_at`. Their per-school reads drop the learner because `school_id` is cleared. Their tenant-wide aggregates still count released learners.
- **SIS re-sync (done, partly).** `roster-core.ts applyLearnerUpsert` (used by SIS, CSV and SCIM) now leaves a released learner untouched, so a later sync of the same `sourcedId` cannot re-attach a campus or change the grade (tested). The SIS deactivate path (`enabled:false`) still applies, which is harmless. Classroom-group syncs (`applyClassGroupMapping`) and integration-svc's own enrolment ingestion do not check the release yet.
- **Tenant-subscription fallback (done).** `loadLearnerPlan` (`@aivo/entitlement-runtime`) and billing-svc `loadLearnerEffectivePlan` fall back to the tenant's subscription only when the tenant has exactly one learner and it is this learner. Both now refuse that fallback for a released learner, so a released learner in a one-learner district resolves to Free (tested in billing-svc).
- **Guardian email.** The notice is in-app plus push only. comms-svc has no `learner_released` email template, and adding templates was out of scope.
- **`seat_pools.used`.** This is still the nightly rollup from a missing identity-svc endpoint. It is not changed here; the live meters are fixed instead.
- **IEP legal records.** `sped_*` plans, versions and prescriptions are kept unchanged as legal records. Only active school team memberships are revoked, and iep-svc stops reading current prescriptions as authority over a released learner.
- **Re-enrolment** (un-releasing) is not modelled. The ledger is unique per learner.
- **OpenAPI / api-client** were not regenerated for the new routes.
- **Caregiver read scope, sales and apps/\*\*** are out of scope.
