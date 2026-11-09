# WS4 — District and school admin (addendum C1, C2, C3, C5, C7)

Response to `docs/redesign/backend-handoff-addendum.md` for the district and school admin consoles. Services changed: identity-svc and admin-svc, plus shared helpers in `packages/db` and one step-up scope in `packages/security`. reports-svc is unchanged (see "Not done").

Every payload below was produced by the route itself, captured from `services/identity-svc/tests/ws4-district-school.test.ts` and `services/admin-svc/tests/ws4-school-reads.test.ts` running against Postgres 16 (database `aivo_ws4`) on 2026-11-02. Arrays are trimmed where marked. Ids and timestamps are from the test run. Nothing was hand-written.

## Status

| Item | Status | Where |
|---|---|---|
| C1 district lists: ready / empty / not_configured / 503 | Done | schools, learners, staff, staff invites, families, classrooms, invitations, activity, grade options, usage |
| C1 invitation counts explicit | Done (already explicit; now documented, `countsScope`, 503 on failure) | `GET /api/district/invitations` |
| C1 G2 school staff `pendingInvites: []` on offset 0 | Done (already true; now pinned by a test) | `GET /api/school/teachers` |
| C1 G3 `channelConfigured` | Done (`false`, by fact — see below) | `GET /admin/schools/:schoolId/notifications` |
| C5 `readAt` / `sourceAsOf` | Done for identity-svc and admin-svc district/school reads; not done for readiness, corrections, measurement (other services) | see per route |
| C7 staff `mfaEnrolled`, `lastActiveAt`, `dormant` + threshold | Done | district staff list + detail, school staff list |
| C7 `POST …/staff/:id/deactivate` (step-up + receipt) | Done | `POST /api/district/staff/:id/deactivate`, `POST /api/school/teachers/:id/deactivate` |
| C7 staff KPI `activeTotal` | Done | district staff list, school staff list, `activeStaff` on `GET /api/district/stats` |
| C7 families `total` | Done | `GET /api/district/families` |
| C7 classrooms `teacher:{id,displayName}` + capacity | Done for district classrooms (capacity has a source); school classrooms serve `teachers[]` and omit capacity with a stated reason | |
| C7 district grade-options endpoint | Done (new) | `GET /api/district/learners/grade-options` |
| C7 activity `q` + filters + cursor + total | Done (`actorId` filter, cursor, actor display name and a facets endpoint added) | `GET /api/district/activity`, `GET /api/district/activity/facets` |
| C2 receipts: staff, invitations, curriculum policy (+ version, operationId), school settings | Done | see "Mutations" |
| C3 step-up on school-admin revoke (staff) | Done | invite revoke + teacher deactivate |
| C3 step-up on school-admin revoke (learner access) | Not done | the route lives in family-svc (see "Not done") |

Migrations: none. The curriculum policy version is stored in the existing `tenants.settings` jsonb (`curriculumPolicyVersion`).

## Shared conventions

**Compatibility.** Every read touched here already returned a JSON object (`{ schools }`, `{ staff, total, … }`, `{ classrooms, total }` and so on). None returned a bare array. So no route needed an opt-in `?contract=v2`: every new field is added next to the existing ones, and no existing field changed name, type or meaning. The few behaviour changes (not shape changes) are listed under "Behaviour changes".

**Read state** (additive on each list read):

- `state`: `"ready"` (rows exist), `"empty"` (the query answered and found nothing) or `"not_configured"` (a prerequisite is missing).
- `reason`: present only with `not_configured`. The only reason in use is `"no_schools"`: a district with no school has not done the setup step, so its schools list and its classrooms list are `not_configured`, not `empty`. Learners, staff, families, invitations and activity have no prerequisite, so they are `ready` or `empty`.
- `filtered`: `true` when a search or filter narrowed the read. An `empty` + `filtered: true` read means "no matches", not "nothing exists".
- `readAt`: when the server answered (ISO 8601).
- `sourceAsOf`: on derived data (counts, aggregates). Every aggregate here is computed by live SQL at read time, so `sourceAsOf` equals `readAt`.

**Failed reads.** A read whose dependency fails answers `503 { "error": "temporarily_unavailable", "code": "temporarily_unavailable", "retryable": true, "source": "<route key>" }` (identity-svc) or the same body without `source` (admin-svc). Before this change identity-svc answered a generic 500. No read answers `200` with an empty list on failure.

**Cursor pagination.** Changed lists accept `cursor` and return `nextCursor` (`null` on the last page). Cursors are opaque base64url strings. Name-sorted lists (learners, staff, school classrooms) page by `(name, id)`; activity pages newest-first by `(createdAt, id)` at millisecond precision, the same rule as B2. An unreadable cursor is `422 { "code": "invalid_cursor" }`. The existing `page`/`pageSize` parameters keep working; when `cursor` is present it replaces the page offset.

**OperationReceipt** (additive `receipt` field on each mutation response, next to the existing fields and the existing `operation` summary):

```
{ operationId, actionKey, actor: { id, displayName }, impersonator: { id, displayName } | null,
  at, result, auditStatus, auditRef, deliveryStatus, resource: { type, id },
  scope: { schoolId? }, receiptPath }
```

- `displayName` is the user's name, then their email, then the stored receipt label when it is a real label. It is `null` when nothing real resolves. It is never an id.
- The receipt is produced by `@aivo/db` `runAdminOperation`: the mutation, its hash-chained `admin_audit_log` row and the `operation_receipts` row commit in one transaction, so `auditStatus` is `"confirmed"` and `auditRef` is the audit row id. An audit failure rolls the mutation back.
- The receipt is readable later at `GET /admin/receipts/:operationId` and appears in the B2 index.
- New shared helpers: `toOperationReceiptWire` and `resolvePrincipalDisplayNames` in `packages/db/src/admin-operations.ts`. `runAdminOperation`'s `idempotency.response` callback now also receives the receipt (an additive third argument), so an idempotent replay returns the identical receipt.

**Step-up.** Staff access revocation uses a new dedicated scope, `access:revoke`, registered in `@aivo/security` `STEP_UP_SCOPES` and as `HIGH_RISK_OPERATIONS["staff.access.revoke"]` (permission `UserManage`). A grant minted for another scope is refused, and no other operation uses this scope (both pinned by `packages/security/tests/access-revoke-step-up.test.ts`). The routes use identity-svc's existing `requireStepUp` preHandler: the client runs `POST /api/auth/step-up/initiate { scope: "access:revoke" }`, then `…/verify`, then sends the grant as `x-step-up-token`. Enforcement follows the same `ADMIN_ENTERPRISE_STEP_UP_AUTH` flag as every other identity-svc step-up route; it defaults to on in production. A refused step-up is `403 { "code": "STEP_UP_REQUIRED", "scope": "access:revoke" }` and happens before any write.

**Typed denials** (additive `code` next to the existing `error` string):

- identity-svc district hook: `missing_bearer_token`, `invalid_token` (401), `district_admin_required` (403), `tenant_claim_required` (400). District permission refusals: `permission_denied`.
- admin-svc school scope (`requireSchoolScope`, used by every `/admin/schools/:schoolId/*` route): `missing_bearer_token`, `invalid_token`, `role_forbidden`, `school_not_selected`, the resolver's own codes (`school_not_assigned`, `school_not_in_tenant`, …), and `temporarily_unavailable` on its 503.

## identity-svc reads

### `GET /api/district/schools`

Form: existing object `{ schools }` plus `state`, `reason`, `filtered`, `readAt`, `sourceAsOf`. `learnerCount`/`staffCount` per school are live counts.

HTTP 200:

```json
{
  "schools": [],
  "state": "not_configured",
  "reason": "no_schools",
  "filtered": false,
  "readAt": "2026-11-02T11:16:17.220Z",
  "sourceAsOf": "2026-11-02T11:16:17.220Z"
}
```

HTTP 200:

```json
{
  "schools": [
    {
      "id": "11b1275a-bb0a-4326-8d20-311982e12889",
      "tenantId": "8d67f9e4-cd82-4b00-9f52-d52042cc8afc",
      "name": "Maple Elementary",
      "address": null,
      "city": null,
      "state": null,
      "zip": null,
      "phone": null,
      "principalName": null,
      "principalEmail": null,
      "enrollmentCapacity": null,
      "gradeLevels": [],
      "status": "active",
      "createdAt": "2026-11-02T11:16:17.264Z",
      "updatedAt": "2026-11-02T11:16:17.264Z",
      "learnerCount": 0,
      "staffCount": 0
    }
  ],
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:17.268Z",
  "sourceAsOf": "2026-11-02T11:16:17.268Z"
}
```

### `GET /api/district/learners`

Form: existing `{ learners, total, page, pageSize }` plus `nextCursor`, `state`, `filtered`, `readAt`. New query parameter `cursor`.

HTTP 200 (arrays trimmed to their first entries):

```json
{
  "learners": [
    {
      "id": "6d842ab7-a7e7-4ec5-a882-e3b9679b72c2",
      "name": "L1",
      "gradeLevel": "10",
      "functioningLevel": "STANDARD",
      "schoolId": "e75cf11a-7aad-4b71-9791-90467244d2e3",
      "curriculumFramework": null,
      "createdAt": "2026-11-02T11:16:18.546Z",
      "parentId": "1823925c-bc08-44e1-869f-d08962ebea30",
      "userId": "1823925c-bc08-44e1-869f-d08962ebea30",
      "parent": {
        "id": "1823925c-bc08-44e1-869f-d08962ebea30",
        "name": "G Parent",
        "email": "gp-1793618178481-ag0ea@aivo.test"
      },
      "school": {
        "id": "e75cf11a-7aad-4b71-9791-90467244d2e3",
        "name": "Pine"
      }
    },
    {
      "id": "dd1545d6-b73e-44b6-8a31-e5aa3781cc21",
      "name": "L2",
      "gradeLevel": "2",
      "functioningLevel": "STANDARD",
      "schoolId": "e75cf11a-7aad-4b71-9791-90467244d2e3",
      "curriculumFramework": null,
      "createdAt": "2026-11-02T11:16:18.546Z",
      "parentId": "1823925c-bc08-44e1-869f-d08962ebea30",
      "userId": "1823925c-bc08-44e1-869f-d08962ebea30",
      "parent": {
        "id": "1823925c-bc08-44e1-869f-d08962ebea30",
        "name": "G Parent",
        "email": "gp-1793618178481-ag0ea@aivo.test"
      },
      "school": {
        "id": "e75cf11a-7aad-4b71-9791-90467244d2e3",
        "name": "Pine"
      }
    }
  ],
  "total": 5,
  "page": 1,
  "pageSize": 3,
  "nextCursor": "eyJuIjoiTDMiLCJpZCI6IjIzNDE5ZGM3LThiMjctNDk1Ny05NjcxLTFmZmE1OTRhY2Y3NSJ9",
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:18.582Z"
}
```

### `GET /api/district/learners/grade-options` (new)

Every distinct grade level in the tenant with its learner count, so the console's grade filter no longer depends on the loaded page. Optional `school` narrows to one campus of the caller's district; a school outside the district is a typed 404. Learners with no recorded grade are counted in `ungradedCount`, never offered as an option. Options sort naturally ("2" before "10").

HTTP 200 (arrays trimmed to their first entries):

```json
{
  "options": [
    {
      "value": "2",
      "learnerCount": 2
    },
    {
      "value": "10",
      "learnerCount": 1
    }
  ],
  "ungradedCount": 1,
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:18.563Z",
  "sourceAsOf": "2026-11-02T11:16:18.563Z"
}
```

HTTP 404:

```json
{
  "error": "School not found",
  "code": "school_not_found"
}
```

### `GET /api/district/staff`

Form: existing `{ staff, total, page, pageSize }` plus:

- per row: `mfaEnrolled` (from `users.mfa_enabled`, the same source as `GET /api/district/admins/mfa-stats`), `lastActiveAt`, `dormant`;
- `dormancy: { thresholdDays: 90, basis: "last_sign_in_or_created" }`: a row is dormant when its last sign-in (or, if it never signed in, its creation) is more than 90 days old. Deactivated rows are never dormant;
- `activeTotal`: active staff matching the same filters, whatever `status` is;
- new `status` filter: `active` (default; the previous behaviour), `deactivated` or `all`. With `deactivated` or `all`, rows also carry `deactivatedAt`. An unknown value is `422 invalid_status`;
- `nextCursor`, `state`, `filtered`, `readAt`.

`lastActiveAt` is the last sign-in time. identity-svc records no other per-user activity time for customer staff: token refreshes reuse the session row and store no timestamp.

HTTP 200:

```json
{
  "staff": [
    {
      "id": "82391238-0bf0-4c17-8a49-20370108dbdb",
      "name": "Amy Active",
      "email": "amyactive-1793618177590-h7doc@aivo.test",
      "role": "TEACHER",
      "schoolId": null,
      "createdAt": "2026-11-02T11:16:17.640Z",
      "lastLoginAt": "2026-10-31T11:16:17.638Z",
      "schoolAssignments": [],
      "mfaEnrolled": true,
      "lastActiveAt": "2026-10-31T11:16:17.638Z",
      "dormant": false
    },
    {
      "id": "be133189-43ff-45ca-90c3-6d67a3424a5b",
      "name": "Bob Dormant",
      "email": "bobdormant-1793618177590-h7doc@aivo.test",
      "role": "TEACHER",
      "schoolId": null,
      "createdAt": "2026-04-16T11:16:17.638Z",
      "lastLoginAt": "2026-04-16T11:16:17.638Z",
      "schoolAssignments": [],
      "mfaEnrolled": false,
      "lastActiveAt": "2026-04-16T11:16:17.638Z",
      "dormant": true
    }
  ],
  "total": 3,
  "page": 1,
  "pageSize": 2,
  "activeTotal": 3,
  "status": "active",
  "dormancy": {
    "thresholdDays": 90,
    "basis": "last_sign_in_or_created"
  },
  "nextCursor": "eyJuIjoiQm9iIERvcm1hbnQiLCJpZCI6ImJlMTMzMTg5LTQzZmYtNDVjYS05MGMzLTZkNjdhMzQyNGE1YiJ9",
  "state": "ready",
  "filtered": true,
  "readAt": "2026-11-02T11:16:17.654Z"
}
```

HTTP 503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true,
  "source": "district.staff"
}
```

`GET /api/district/staff/:id` gains the same `mfaEnrolled` / `lastActiveAt` / `dormant` on `user`, plus `dormancy` and `readAt`. Its 404 carries `code: "staff_not_found"`. `GET /api/district/staff/invites` gains `count`, `state` and `readAt`.

### `GET /api/district/families`

Form: existing `{ families }` plus `total`, `state`, `filtered`, `readAt`. The list is not paged, so `total` equals the rows returned for the same filter.

HTTP 200:

```json
{
  "families": [
    {
      "id": "22c37ec3-bc06-4eba-897a-ea1d931d495e",
      "name": "Pat Parent",
      "email": "p-1793618178060-ytdvk@aivo.test",
      "createdAt": "2026-11-02T11:16:18.200Z",
      "lastLoginAt": null,
      "learners": [
        {
          "id": "7a4de236-bc89-4376-82de-3556f34f37df",
          "name": "Kid One"
        }
      ],
      "learnerCount": 1
    }
  ],
  "total": 1,
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:18.219Z"
}
```

### `GET /api/district/classrooms`

Form: existing `{ classrooms }` plus `total`, `capacitySource`, `state`, `reason`, `filtered`, `readAt`. Each row gains `teacher: { id, displayName } | null`; `teacherId` stays. `displayName` is resolved from the tenant's `users` (name, then email); a name column that holds an id is ignored. `capacity` is `classrooms.capacity`, an admin-entered seat limit; `null` on a row means none was entered.

HTTP 200 (arrays trimmed to their first entries):

```json
{
  "classrooms": [
    {
      "id": "841e8e2d-5d44-4366-848c-60b8005ea083",
      "name": "Room 1",
      "gradeLevel": null,
      "subject": null,
      "teacherId": "90e1831b-64b3-4100-be10-6b685a4d1ea3",
      "capacity": 24,
      "schoolId": "6435afa3-d36c-42a9-8fc4-c65d38c3bbcb",
      "schoolName": "Oak Middle",
      "createdAt": "2026-11-02T11:16:18.164Z",
      "teacher": {
        "id": "90e1831b-64b3-4100-be10-6b685a4d1ea3",
        "displayName": "Terry Named"
      }
    },
    {
      "id": "9f874b9d-fe14-4501-8515-27f6c779d8f3",
      "name": "Room 2",
      "gradeLevel": null,
      "subject": null,
      "teacherId": "cdc81c58-daa1-441a-bf7d-785dd0b47fc7",
      "capacity": null,
      "schoolId": "6435afa3-d36c-42a9-8fc4-c65d38c3bbcb",
      "schoolName": "Oak Middle",
      "createdAt": "2026-11-02T11:16:18.164Z",
      "teacher": {
        "id": "cdc81c58-daa1-441a-bf7d-785dd0b47fc7",
        "displayName": "idn-1793618178060-ytdvk@aivo.test"
      }
    }
  ],
  "total": 3,
  "capacitySource": "classrooms.capacity",
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:18.175Z"
}
```

HTTP 404:

```json
{
  "error": "School not found",
  "code": "school_not_found"
}
```

### `GET /api/district/usage`

Form: existing object plus `readAt`, `sourceAsOf`, `monthWindowStart`, `limitsSource` and `planSource`. `limitsSource` says, per limit, whether it was configured on the tenant (`"configured"`) or is the built-in default (`"default"`). A defaulted limit is not a contracted one.

HTTP 200:

```json
{
  "users": {
    "used": 1,
    "limit": 500
  },
  "learners": {
    "used": 0,
    "limit": 200
  },
  "teachers": {
    "used": 0,
    "limit": 50
  },
  "schools": {
    "used": 0,
    "limit": 10
  },
  "aiCalls": {
    "used": 0,
    "limit": 10000,
    "period": "monthly"
  },
  "tutorSessions": {
    "used": 0,
    "limit": 5000,
    "period": "monthly"
  },
  "storage": {
    "usedMb": 0,
    "limitMb": 10240
  },
  "plan": "Enterprise",
  "readAt": "2026-11-02T11:16:19.202Z",
  "sourceAsOf": "2026-11-02T11:16:19.202Z",
  "monthWindowStart": "2026-11-01T00:00:00.000Z",
  "limitsSource": {
    "users": "default",
    "learners": "default",
    "teachers": "default",
    "schools": "default",
    "aiCalls": "default",
    "tutorSessions": "default",
    "storageMb": "default"
  },
  "planSource": "default"
}
```

`GET /api/district/stats` gains `activeStaff` (teachers, therapists and caregivers that are not deactivated), `readAt` and `sourceAsOf`. `totalStaff` keeps its old meaning (it includes deactivated accounts).

### `GET /api/district/activity` and `GET /api/district/activity/facets` (new)

Form: existing `{ activities, total, page, pageSize }` plus `nextCursor`, `filters` (echo), `state`, `filtered`, `readAt`. Each row gains `actor: { id, displayName } | null`. New query parameters: `cursor`, `limit` (alias of `pageSize`, 1–100) and `actorId` (a UUID; anything else is `422 invalid_actor_id`). The existing `q`, `action`, `resourceType`, `from` and `to` are unchanged. `total` counts every row matching the filters.

`GET /api/district/activity/facets` lists the distinct `actions` and `resourceTypes` in this district's log, with counts, so the filter controls offer exactly the values that exist.

HTTP 200:

```json
{
  "activities": [
    {
      "id": "9a5fa382-c6d5-40bc-bc62-d1e1a40a3bc9",
      "seq": 219,
      "tenantId": "9bc8c330-20f2-461d-bbb8-9f32ec2c24e7",
      "action": "school.created",
      "actorId": "b7ae0f33-f190-4c67-b099-40e7d0448195",
      "actorName": "b7ae0f33-f190-4c67-b099-40e7d0448195",
      "onBehalfOfId": null,
      "resourceType": "school",
      "resourceId": null,
      "details": {
        "n": 4
      },
      "prevHash": null,
      "hash": null,
      "createdAt": "2026-11-02T11:16:18.962Z",
      "actor": {
        "id": "b7ae0f33-f190-4c67-b099-40e7d0448195",
        "displayName": "Olive Other"
      }
    },
    {
      "id": "63f22753-1c21-4301-bf03-3da0213ce4ca",
      "seq": 218,
      "tenantId": "9bc8c330-20f2-461d-bbb8-9f32ec2c24e7",
      "action": "staff.invited",
      "actorId": "4caaab5f-fed7-4382-9313-73b0387f0916",
      "actorName": null,
      "onBehalfOfId": null,
      "resourceType": "school",
      "resourceId": null,
      "details": {
        "n": 3
      },
      "prevHash": null,
      "hash": null,
      "createdAt": "2026-11-02T11:16:18.954Z",
      "actor": {
        "id": "4caaab5f-fed7-4382-9313-73b0387f0916",
        "displayName": "Dana District"
      }
    }
  ],
  "total": 5,
  "page": 1,
  "pageSize": 2,
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxMToxNjoxOC45NTRaIiwiaWQiOiI2M2YyMjc1My0xYzIxLTQzMDEtYmYwMy0zZGEwMjEzY2U0Y2EifQ",
  "filters": {
    "q": null,
    "action": null,
    "resourceType": null,
    "actorId": null,
    "from": null,
    "to": null
  },
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:18.967Z"
}
```

HTTP 422:

```json
{
  "error": "validation",
  "code": "invalid_actor_id"
}
```

HTTP 200:

```json
{
  "actions": [
    {
      "value": "school.created",
      "count": 3
    },
    {
      "value": "staff.invited",
      "count": 2
    }
  ],
  "resourceTypes": [
    {
      "value": "school",
      "count": 5
    }
  ],
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:19.042Z",
  "sourceAsOf": "2026-11-02T11:16:19.042Z"
}
```

### `GET /api/district/invitations`

Form: existing `{ invitations, total, page, pageSize, counts }` plus `countsScope: "tenant"`, `state`, `filtered`, `readAt`, `sourceAsOf`. `counts` was already computed from the tenant's rows on every successful read; it is never a defaulted 0. When the read fails, the whole response is a 503: counts are never omitted or zeroed inside a 200.

HTTP 200:

```json
{
  "invitations": [
    {
      "id": "aedb89e4-a014-4d03-98b3-bad794fb0a8e",
      "email": "jo-1793618179673-y598l@aivo.test",
      "name": "Jo Second",
      "role": "THERAPIST",
      "roleFamily": "staff",
      "schoolId": null,
      "schoolName": null,
      "invitedByName": "Dana District",
      "status": "revoked",
      "createdAt": "2026-11-02T11:16:19.918Z",
      "expiresAt": "2026-11-05T11:16:19.917Z",
      "acceptedAt": null,
      "revokedAt": "2026-11-02T11:16:19.982Z"
    },
    {
      "id": "35ca2486-7487-4cee-8533-9f7b2313e6c6",
      "email": "ivy-1793618179673-y598l@aivo.test",
      "name": "Ivy Invitee",
      "role": "TEACHER",
      "roleFamily": "staff",
      "schoolId": null,
      "schoolName": null,
      "invitedByName": "Dana District",
      "status": "revoked",
      "createdAt": "2026-11-02T11:16:19.721Z",
      "expiresAt": "2026-11-05T11:16:19.794Z",
      "acceptedAt": null,
      "revokedAt": "2026-11-02T11:16:19.868Z"
    }
  ],
  "total": 2,
  "page": 1,
  "pageSize": 25,
  "counts": {
    "pending": 0,
    "accepted": 0,
    "revoked": 2,
    "expired": 0,
    "total": 2
  },
  "countsScope": "tenant",
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:20.036Z",
  "sourceAsOf": "2026-11-02T11:16:20.036Z"
}
```

### `GET /api/school/teachers` (school admin)

Both shapes keep their fields. Additive:

- paged envelope (any of `q`, `limit`, `cursor`, `sort`): per-row `mfaEnrolled`, `lastActiveAt`, `dormant`; `activeTotal`; `dormancy`; `state`, `filtered`, `readAt`. On the first page (offset 0) `pendingInvites` is always an array, `[]` when there are none. Later pages omit it, as before.
- legacy shape (no directory parameters): the same per-row fields, plus `activeTotal`, `dormancy`, `state`, `readAt`. It still has no `total`, because readers tell the two shapes apart by that field.

`total` counts deactivated teachers; `activeTotal` excludes them.

HTTP 200:

```json
{
  "school": {
    "id": "b43c51a5-df73-46e2-baed-c18b07884c57",
    "name": "North Campus"
  },
  "rows": [
    {
      "id": "c3d84617-43f9-436a-aca2-c4be381f9ac2",
      "email": "t1-1793618180566-pxld6@aivo.test",
      "name": "T One",
      "deactivatedAt": null,
      "lastLoginAt": null,
      "createdAt": "2026-11-02T11:16:20.647Z",
      "mfaEnrolled": true,
      "lastActiveAt": null,
      "dormant": false
    },
    {
      "id": "ee7d2a7a-4721-422f-ab57-c2b580397f80",
      "email": "t2-1793618180566-pxld6@aivo.test",
      "name": "T Two",
      "deactivatedAt": "2026-11-02T11:16:20.646Z",
      "lastLoginAt": null,
      "createdAt": "2026-11-02T11:16:20.647Z",
      "mfaEnrolled": false,
      "lastActiveAt": null,
      "dormant": false
    }
  ],
  "total": 2,
  "activeTotal": 1,
  "dormancy": {
    "thresholdDays": 90,
    "basis": "last_sign_in_or_created"
  },
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:20.679Z",
  "offset": 0,
  "asOf": "2026-11-02T11:16:20.726Z",
  "nextCursor": null,
  "prevCursor": null,
  "serverSearched": true,
  "pendingInvites": []
}
```

## Mutations

### `POST /api/district/staff/:id/deactivate` (new) and `DELETE /api/district/staff/:id`

Ends a staff member's access. Body (optional): `{ "reason": "…" }` (up to 500 characters, stored in the receipt and audit). Optional `Idempotency-Key`.

- Requires step-up `access:revoke`.
- One transaction: sets `deactivatedAt`, deletes the person's refresh sessions (`sessions` rows), writes the `staff.deactivated` audit row and the receipt. Access tokens already issued stay valid until they expire (15 minutes).
- Typed refusals: `404 staff_not_found` (unknown in this district, or not a staff role), `403 self_action`, `403 district_admin_protected` (use the district admins console), `409 already_deactivated`.
- Response: `{ success, user: { id, deactivatedAt }, sessionsRevoked, operation, receipt }`.

The legacy `DELETE /api/district/staff/:id` now runs the same implementation behind the same step-up. Leaving it unguarded would have let a client skip the step-up. No deployed client calls it, and its `success` field is kept.

HTTP 403:

```json
{
  "error": "Step-up required",
  "code": "STEP_UP_REQUIRED",
  "scope": "access:revoke"
}
```

HTTP 200:

```json
{
  "success": true,
  "user": {
    "id": "4c67d7bc-1d67-4f97-84f8-7df3b1d4a6cc",
    "deactivatedAt": "2026-11-02T11:16:19.478Z"
  },
  "sessionsRevoked": 1,
  "operation": {
    "operationId": "81616562-d915-40c9-a492-779ffcc8e313",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/81616562-d915-40c9-a492-779ffcc8e313"
  },
  "receipt": {
    "operationId": "81616562-d915-40c9-a492-779ffcc8e313",
    "actionKey": "district.staff.deactivate",
    "actor": {
      "id": "a90aed77-15df-4e04-b5d5-3387ea50f149",
      "displayName": "Dana District"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:19.478Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "820bcf1e-6401-4410-ba5f-783cbf223993",
    "deliveryStatus": "none",
    "resource": {
      "type": "user",
      "id": "4c67d7bc-1d67-4f97-84f8-7df3b1d4a6cc"
    },
    "scope": {},
    "receiptPath": "/admin/receipts/81616562-d915-40c9-a492-779ffcc8e313"
  }
}
```

### `POST /api/school/teachers/:id/deactivate` (new, school admin)

The school-admin form of the same action, campus-scoped through `requireSchoolAdmin` (which uses `packages/db` `resolveSchoolAccessContext`). The teacher must be a `TEACHER` whose primary school is the campus resolved for the caller; a teacher at a sibling campus is `404 staff_not_found` (not visible, rather than forbidden). Same step-up, transaction, refusals and response as the district route. The receipt carries `scope.schoolId`.

HTTP 403:

```json
{
  "error": "Step-up required",
  "code": "STEP_UP_REQUIRED",
  "scope": "access:revoke"
}
```

HTTP 404:

```json
{
  "error": "Teacher not found at this school",
  "code": "staff_not_found"
}
```

HTTP 200:

```json
{
  "success": true,
  "user": {
    "id": "d2ae0c0c-d9a5-4a09-be28-55aff323a16a",
    "deactivatedAt": "2026-11-02T11:16:21.208Z"
  },
  "sessionsRevoked": 0,
  "operation": {
    "operationId": "70dbcdaf-fd85-49bf-9d12-e22af27e619d",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/70dbcdaf-fd85-49bf-9d12-e22af27e619d"
  },
  "receipt": {
    "operationId": "70dbcdaf-fd85-49bf-9d12-e22af27e619d",
    "actionKey": "school.staff.deactivate",
    "actor": {
      "id": "3f083d6c-c1e3-45b2-b650-24cf893c805f",
      "displayName": "Sam Schooladmin"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:21.208Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "dfb3f5ad-efdc-4feb-afec-f796147fa683",
    "deliveryStatus": "none",
    "resource": {
      "type": "user",
      "id": "d2ae0c0c-d9a5-4a09-be28-55aff323a16a"
    },
    "scope": {
      "schoolId": "f7a11439-19d9-43e8-a2ff-151dee3445b3"
    },
    "receiptPath": "/admin/receipts/70dbcdaf-fd85-49bf-9d12-e22af27e619d"
  }
}
```

### `DELETE /api/school/teachers/invites/:id` (school admin)

Now requires step-up `access:revoke` (C3: school-admin revoke). The response gains `receipt` next to `success` and `operation`. 404 and 400 gain `code: "invite_not_found"` / `"invite_already_accepted"`.

HTTP 403:

```json
{
  "error": "Step-up required",
  "code": "STEP_UP_REQUIRED",
  "scope": "access:revoke"
}
```

HTTP 200:

```json
{
  "success": true,
  "operation": {
    "operationId": "1cca620a-d2c0-4bf4-b72a-d2897fece707",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/1cca620a-d2c0-4bf4-b72a-d2897fece707"
  },
  "receipt": {
    "operationId": "1cca620a-d2c0-4bf4-b72a-d2897fece707",
    "actionKey": "school.staff.invite.revoke",
    "actor": {
      "id": "3f083d6c-c1e3-45b2-b650-24cf893c805f",
      "displayName": "Sam Schooladmin"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:21.271Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "ac96e265-fc10-4433-8a1e-d32a2996086d",
    "deliveryStatus": "none",
    "resource": {
      "type": "district_admin_invite",
      "id": "e80407bd-30d1-4595-8dcf-b679c7af83f1"
    },
    "scope": {
      "schoolId": "f7a11439-19d9-43e8-a2ff-151dee3445b3"
    },
    "receiptPath": "/admin/receipts/1cca620a-d2c0-4bf4-b72a-d2897fece707"
  }
}
```

`POST /api/school/teachers`, `POST /api/school/teachers/invites/:id/resend` and `POST /api/school/teachers/invites/:id/link` already ran through `runAdminOperation`; each now also returns `receipt` (the invite POST's idempotent replay returns the same receipt).

### `POST /api/district/staff` (invite)

The invite row and its `staff.invited` audit row now commit together with the receipt; the audit append used to be best-effort. The invite email is still sent in the request and reported in `emailDelivery`, exactly as before, so the receipt's `deliveryStatus` is `"none"`: the email is not an outbox delivery. `emailDelivery` stays the source of truth for the email.

HTTP 200:

```json
{
  "invite": {
    "id": "35ca2486-7487-4cee-8533-9f7b2313e6c6",
    "email": "ivy-1793618179673-y598l@aivo.test",
    "name": "Ivy Invitee",
    "role": "TEACHER",
    "schoolId": null,
    "expiresAt": "2026-11-05T11:16:19.720Z"
  },
  "emailDelivery": {
    "status": "failed",
    "reason": "comms_svc_unreachable"
  },
  "operation": {
    "operationId": "195df83a-ea6a-4ad0-892a-167d5ffe7460",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/195df83a-ea6a-4ad0-892a-167d5ffe7460"
  },
  "receipt": {
    "operationId": "195df83a-ea6a-4ad0-892a-167d5ffe7460",
    "actionKey": "district.staff.invite",
    "actor": {
      "id": "7f9ed947-e4d9-48b2-8486-11376c87f86c",
      "displayName": "Dana District"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:19.721Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "979fdc19-c398-4e8b-add9-20d9cd52002d",
    "deliveryStatus": "none",
    "resource": {
      "type": "district_admin_invite",
      "id": "35ca2486-7487-4cee-8533-9f7b2313e6c6"
    },
    "scope": {},
    "receiptPath": "/admin/receipts/195df83a-ea6a-4ad0-892a-167d5ffe7460"
  }
}
```

### `DELETE /api/district/staff/invites/:id`

Revocation, the audit row and the receipt commit together. Any not-yet-delivered invite email in the outbox is cancelled in the same transaction (the school-side rule). 404/400 gain codes. Revoking an already-revoked invite still answers `{ success: true, alreadyRevoked: true }`, with no new receipt.

HTTP 200:

```json
{
  "success": true,
  "operation": {
    "operationId": "01dd10ce-0c3f-4c60-a9bf-cb3ee88c72f2",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/01dd10ce-0c3f-4c60-a9bf-cb3ee88c72f2"
  },
  "receipt": {
    "operationId": "01dd10ce-0c3f-4c60-a9bf-cb3ee88c72f2",
    "actionKey": "district.staff.invite.revoke",
    "actor": {
      "id": "7f9ed947-e4d9-48b2-8486-11376c87f86c",
      "displayName": "Dana District"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:19.979Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "e861148f-81a2-484a-8172-856c24daca5a",
    "deliveryStatus": "none",
    "resource": {
      "type": "district_admin_invite",
      "id": "aedb89e4-a014-4d03-98b3-bad794fb0a8e"
    },
    "scope": {},
    "receiptPath": "/admin/receipts/01dd10ce-0c3f-4c60-a9bf-cb3ee88c72f2"
  }
}
```

### `PUT /api/district/staff/:id`

Gains `operation` and `receipt`. A `schoolId` that is not a campus of the caller's district is now `422 school_not_in_tenant`; it used to be written unchecked.

HTTP 200:

```json
{
  "user": {
    "id": "b88e62cb-0981-4ecc-a4f1-a0001b064452",
    "name": "Uma Updated",
    "email": "up-1793618179673-y598l@aivo.test",
    "role": "TEACHER"
  },
  "operation": {
    "operationId": "f8eb8a30-29a1-4dd8-8016-501733bb050d",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/f8eb8a30-29a1-4dd8-8016-501733bb050d"
  },
  "receipt": {
    "operationId": "f8eb8a30-29a1-4dd8-8016-501733bb050d",
    "actionKey": "district.staff.update",
    "actor": {
      "id": "7f9ed947-e4d9-48b2-8486-11376c87f86c",
      "displayName": "Dana District"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:20.068Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "c411d932-3c12-41fe-a69b-641b93ee2195",
    "deliveryStatus": "none",
    "resource": {
      "type": "user",
      "id": "b88e62cb-0981-4ecc-a4f1-a0001b064452"
    },
    "scope": {},
    "receiptPath": "/admin/receipts/f8eb8a30-29a1-4dd8-8016-501733bb050d"
  }
}
```

HTTP 422:

```json
{
  "error": "School is not in your district",
  "code": "school_not_in_tenant"
}
```

### `POST /api/district/invitations/:id/resend` and `…/revoke`

Each gains `operation` and `receipt`; the token rotation (resend) or revocation commits with its audit row. Resend still emails in the request and reports the outcome in `emailed`; as with the staff invite, the receipt's `deliveryStatus` is `"none"`. 404 and 400 gain `invite_not_found`, `invite_already_accepted` and `invite_revoked`.

HTTP 200:

```json
{
  "success": true,
  "expiresAt": "2026-11-05T11:16:19.794Z",
  "emailed": false,
  "operation": {
    "operationId": "5f88b7f2-9e0d-4968-b5d4-74d476e43981",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/5f88b7f2-9e0d-4968-b5d4-74d476e43981"
  },
  "receipt": {
    "operationId": "5f88b7f2-9e0d-4968-b5d4-74d476e43981",
    "actionKey": "district.invitation.resend",
    "actor": {
      "id": "7f9ed947-e4d9-48b2-8486-11376c87f86c",
      "displayName": "Dana District"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:19.802Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "91449a85-6168-42fb-b76f-c1260fca687f",
    "deliveryStatus": "none",
    "resource": {
      "type": "district_admin_invite",
      "id": "35ca2486-7487-4cee-8533-9f7b2313e6c6"
    },
    "scope": {},
    "receiptPath": "/admin/receipts/5f88b7f2-9e0d-4968-b5d4-74d476e43981"
  }
}
```

HTTP 200:

```json
{
  "success": true,
  "operation": {
    "operationId": "7b178699-0e31-4390-99a8-9c1cbb514fe2",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/7b178699-0e31-4390-99a8-9c1cbb514fe2"
  },
  "receipt": {
    "operationId": "7b178699-0e31-4390-99a8-9c1cbb514fe2",
    "actionKey": "district.invitation.revoke",
    "actor": {
      "id": "7f9ed947-e4d9-48b2-8486-11376c87f86c",
      "displayName": "Dana District"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:19.867Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "70050a36-dcc2-4fd5-9d0f-e898f7e70726",
    "deliveryStatus": "none",
    "resource": {
      "type": "district_admin_invite",
      "id": "35ca2486-7487-4cee-8533-9f7b2313e6c6"
    },
    "scope": {},
    "receiptPath": "/admin/receipts/7b178699-0e31-4390-99a8-9c1cbb514fe2"
  }
}
```

HTTP 404:

```json
{
  "error": "Invite not found",
  "code": "invite_not_found"
}
```

### `PUT /api/district/curriculum/policy`

Returns `version` and `operationId` (C2) next to `success` and `policy`, plus `operation` and `receipt`. The version starts at 0 and increases by 1 on every write. `GET /api/district/curriculum` now returns `policyVersion` (and `readAt`). Clients may send `expectedVersion` in the PUT body: a mismatch is `409 { code: "VERSION_CONFLICT", currentVersion }` and writes nothing. Without `expectedVersion` the write applies as before. The tenant row is locked for the write, so concurrent writers serialize.

HTTP 200:

```json
{
  "success": true,
  "policy": {
    "mode": "district_default",
    "defaultCurriculum": null,
    "allowSchoolOverrides": true,
    "allowManualOverrides": true,
    "unmappedLearnerBehavior": "manual_review",
    "source": "configured"
  },
  "version": 1,
  "operationId": "377b1c81-afb1-4fc4-a3d5-64d8228c31ba",
  "operation": {
    "operationId": "377b1c81-afb1-4fc4-a3d5-64d8228c31ba",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/377b1c81-afb1-4fc4-a3d5-64d8228c31ba"
  },
  "receipt": {
    "operationId": "377b1c81-afb1-4fc4-a3d5-64d8228c31ba",
    "actionKey": "district.curriculum_policy.update",
    "actor": {
      "id": "71cb8d52-dadd-4d56-a3ac-1e2601c40530",
      "displayName": "Dana District"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:20.386Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "0bf53c71-5aa6-490a-b984-250ec94efe12",
    "deliveryStatus": "none",
    "resource": {
      "type": "district_settings",
      "id": "2018d18a-f7b2-4471-8603-ee918518f45c"
    },
    "scope": {},
    "receiptPath": "/admin/receipts/377b1c81-afb1-4fc4-a3d5-64d8228c31ba"
  }
}
```

HTTP 409:

```json
{
  "error": "The curriculum policy changed since you loaded it.",
  "code": "VERSION_CONFLICT",
  "currentVersion": 1
}
```

## admin-svc

### `GET /admin/schools/:schoolId/classrooms`

Form: existing `{ classrooms, total }` plus:

- per row `teachers` and `coTeachers` as `[{ id, displayName }]`. `teacherIds`/`coTeacherIds` stay. Names resolve within the caller's tenant; an id that is not a UUID or does not resolve gets `displayName: null`;
- `omittedFields: [{ field: "capacity", reason: "no_capacity_source" }]`: `admin_classrooms` has no seat-limit column, so capacity is not served rather than invented;
- `state`, `filtered`, `readAt`;
- opt-in cursor pagination: `limit` (1–100) and/or `cursor` return one page ordered by `(name, id)` with `nextCursor`. Without either, the full list comes back as before and `nextCursor` is `null`. `total` always counts every matching classroom.

Campus scoping is the shared `requireSchoolScope`; a sibling campus is `403 school_not_assigned`.

HTTP 200:

```json
{
  "classrooms": [
    {
      "id": "cls_a_1793618184606-lekie",
      "schoolId": "0978db76-f44c-4a16-8e67-a563de25376f",
      "name": "Room A",
      "grade": "5",
      "teacherIds": [
        "76a7d4f2-c5be-4ebf-9f35-3869ffbe2bec"
      ],
      "coTeacherIds": [],
      "learnerIds": [],
      "createdAt": "2026-11-02T11:16:24.715Z",
      "updatedAt": "2026-11-02T11:16:24.715Z",
      "teachers": [
        {
          "id": "76a7d4f2-c5be-4ebf-9f35-3869ffbe2bec",
          "displayName": "Terry Named"
        }
      ],
      "coTeachers": []
    },
    {
      "id": "cls_b_1793618184606-lekie",
      "schoolId": "0978db76-f44c-4a16-8e67-a563de25376f",
      "name": "Room B",
      "grade": "5",
      "teacherIds": [
        "e98348c9-f1fb-4212-b3d2-6366c6d079fc",
        "legacy-not-a-uuid"
      ],
      "coTeacherIds": [],
      "learnerIds": [],
      "createdAt": "2026-11-02T11:16:24.715Z",
      "updatedAt": "2026-11-02T11:16:24.715Z",
      "teachers": [
        {
          "id": "e98348c9-f1fb-4212-b3d2-6366c6d079fc",
          "displayName": "ws4-t2-1793618184606-lekie@aivo.test"
        },
        {
          "id": "legacy-not-a-uuid",
          "displayName": null
        }
      ],
      "coTeachers": []
    }
  ],
  "total": 3,
  "nextCursor": "eyJuIjoiUm9vbSBCIiwiaWQiOiJjbHNfYl8xNzkzNjE4MTg0NjA2LWxla2llIn0",
  "omittedFields": [
    {
      "field": "capacity",
      "reason": "no_capacity_source"
    }
  ],
  "state": "ready",
  "filtered": false,
  "readAt": "2026-11-02T11:16:25.021Z"
}
```

HTTP 403:

```json
{
  "error": "school_not_assigned",
  "code": "school_not_assigned",
  "message": "You are not assigned to this school."
}
```

HTTP 503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

### `GET /admin/schools/:schoolId/notifications` and `PUT`

GET gains `channelConfigured`, `channel` and `readAt`. `channelConfigured` is `false`, and that is a fact, not a setting: no service reads `admin_notification_prefs` to send email (the event types are audit actions, not email triggers), so saving the matrix changes nothing that is delivered. It becomes `true` only when a dispatcher that honours the matrix ships (`SCHOOL_NOTIFICATION_EMAIL_DISPATCHER` in `routes/notifications.ts`). A failed read is a 503.

PUT gains `receipt` next to `ok`, `schoolId`, `matrix` and `operation`. A replay with the same `Idempotency-Key` returns the same receipt.

HTTP 200 (arrays trimmed to their first entries):

```json
{
  "schoolId": "1a633a1c-b4ea-4b56-9c80-373daa378b9f",
  "matrix": {
    "learner_import_completed": {
      "school_admin": true,
      "district_admin": true,
      "teacher": false,
      "co_teacher": false
    },
    "classroom_created": {
      "school_admin": true,
      "district_admin": true,
      "teacher": false,
      "co_teacher": false
    },
    "classroom_roster_changed": {
      "school_admin": true,
      "district_admin": true,
      "teacher": false,
      "co_teacher": false
    },
    "report_generated": {
      "school_admin": true,
      "district_admin": true,
      "teacher": false,
      "co_teacher": false
    },
    "account_suspended": {
      "school_admin": true,
      "district_admin": true,
      "teacher": false,
      "co_teacher": false
    },
    "intervention_alert": {
      "school_admin": true,
      "district_admin": true,
      "teacher": false,
      "co_teacher": false
    }
  },
  "eventTypes": [
    "learner_import_completed",
    "classroom_created"
  ],
  "staffRoles": [
    "school_admin",
    "district_admin"
  ],
  "channelConfigured": false,
  "channel": {
    "kind": "email",
    "configured": false,
    "reason": "no_dispatcher_reads_matrix"
  },
  "readAt": "2026-11-02T11:16:25.449Z"
}
```

HTTP 200:

```json
{
  "ok": true,
  "schoolId": "1a633a1c-b4ea-4b56-9c80-373daa378b9f",
  "matrix": {
    "classroom_created": {
      "school_admin": true
    }
  },
  "operation": {
    "operationId": "3ba59c9e-23fe-4487-ae2a-9fa410d013c9",
    "persistenceStatus": "committed",
    "auditStatus": "confirmed",
    "deliveryStatus": "none",
    "result": "ok",
    "receiptPath": "/admin/receipts/3ba59c9e-23fe-4487-ae2a-9fa410d013c9"
  },
  "receipt": {
    "operationId": "3ba59c9e-23fe-4487-ae2a-9fa410d013c9",
    "actionKey": "school.notifications.update",
    "actor": {
      "id": "256c9be4-04ee-4969-9fdf-c8b237bdb224",
      "displayName": "Sam Schooladmin"
    },
    "impersonator": null,
    "at": "2026-11-02T11:16:25.465Z",
    "result": "ok",
    "auditStatus": "confirmed",
    "auditRef": "dac85e77-8b25-4ed0-8639-9fa5a84ae3f4",
    "deliveryStatus": "none",
    "resource": {
      "type": "notification_preferences",
      "id": "1a633a1c-b4ea-4b56-9c80-373daa378b9f"
    },
    "scope": {
      "schoolId": "1a633a1c-b4ea-4b56-9c80-373daa378b9f"
    },
    "receiptPath": "/admin/receipts/3ba59c9e-23fe-4487-ae2a-9fa410d013c9"
  }
}
```

HTTP 503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

## Behaviour changes (status or semantics, not shape)

- Failed identity-svc district/school reads answer 503 `temporarily_unavailable` instead of a generic 500.
- `GET /api/district/classrooms?schoolId=<not in this district>` answered `200 { classrooms: [] }`; it now answers `404 school_not_found`.
- `GET /api/district/staff?school=` filtered only the returned page in memory, so `total` and later pages ignored it. The filter now runs in SQL and `total` honours it.
- `PUT /api/district/staff/:id` refuses a `schoolId` outside the district (422).
- `DELETE /api/district/staff/:id` now requires step-up, revokes the person's refresh sessions, and answers `409 already_deactivated` / `403 self_action` where it used to re-stamp `deactivatedAt` and answer 200.
- `DELETE /api/school/teachers/invites/:id` now requires step-up.
- Audit rows for district staff invite, staff invite revoke, staff update, invitation resend/revoke and curriculum policy are now written in the same transaction as the change; an audit failure now fails the request instead of being logged and ignored.
- The families and staff lists no longer issue one query per row (children and school assignments are read in one query per page).

## Not done, and why

- **C5 readiness, corrections, measurement.** The district readiness page reads classroom-sync and integrations, corrections read learning-svc (`/api/learning/corrections/incidents`) and measurement reads research-svc. None of these is in WS4's services (identity-svc, admin-svc, reports-svc), so `readAt`/`sourceAsOf` there is left to their owners.
- **C3 learner-access revoke.** A school admin's learner-access revocation is family-svc's `POST /api/access/grants/:id/revoke`. That service is not in WS4's set, and identity-svc and admin-svc have no learner-access revoke route to guard. The `access:revoke` scope is registered and can be reused there.
- **School classroom capacity.** No source exists (`admin_classrooms` has no capacity column); it is omitted with a stated reason. Adding it would need a migration and a write path, which nothing asked for.
- **Activity outside sign-ins.** `lastActiveAt` is the last sign-in. A truer activity time would need the refresh path or a request hook to record one; that is a separate change with write-amplification cost.
- **Invite emails through the outbox.** The district staff invite and the invitation resend still send email in the request. Moving them to the outbox needs per-role templates in identity-svc's outbox deliverer (it only knows the teacher template today). Until then their receipts say `deliveryStatus: "none"` and the existing `emailDelivery` / `emailed` fields carry the email outcome.
- **reports-svc.** None of the C1/C5/C7 district or school reads is served by reports-svc, so nothing changed there.
- **`?contract=v2`.** Not needed: no touched route returned a bare array.
