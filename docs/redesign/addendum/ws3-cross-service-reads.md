# WS3 — cross-service reads (addendum C6 rows outside admin-svc, plus C9)

Response to `docs/redesign/backend-handoff-addendum.md` §C6 (the rows owned outside admin-svc, plus the Support row) and §C9, base `claude/great-bardeen-kqpn14` @ `316dd5dbe`. This document is the published shape for each route. Every payload below was produced by the route itself, captured from its test suite running against Postgres 16 on 2026-11-02 (in-memory stores where the suite has no database, marked). Arrays are trimmed to their first element; nothing was hand-written.

| C6 row | Route | Service | Status |
|---|---|---|---|
| Impersonation | `GET /api/impersonation/history` (extended) | identity-svc | Shipped |
| Support-view state | `GET /api/impersonation/sessions/:sessionId/consent` (extended), `GET /api/impersonation/consent-revocations` (new) | identity-svc | Shipped |
| Integrations | `GET /api/platform/integrations/tenants/:tenantId`, `GET /api/platform/integrations/providers/:providerId/tenants` (new) | integration-svc | Shipped |
| Privacy jobs | `GET /api/governance/execution/jobs` (extended) | data-governance-svc | Shipped |
| Privacy requests | `GET /dsar` (extended) | data-governance-svc | Shipped |
| Privacy detail | `GET /dsar/:id` (extended) | data-governance-svc | Shipped |
| Status | `GET /api/statuspage/preview` (new) | status-page-svc | Shipped |
| Support | `GET /api/admin-svc/support/tickets/:id` (extended) | admin-svc (`routes/support.ts` only) | Shipped |
| Tutor ops / detail / trace | `GET /api/tutor/agent/ops/:tutorKey/outcomes`, `…/audit` (new); typed 404s on every ops route | tutor-svc | Shipped |
| C9 | `pnpm --filter @aivo/db run db:seed:ops-fixtures` | packages/db | Shipped |

Rules applied to every route above:
- Tenant and actor come from the verified session. No route accepts a client-sent role, tenant or actor.
- Every denial carries a typed `code`. Existing `error` strings are unchanged.
- Every failed read is `503 {"code":"temporarily_unavailable"}`, never an empty success.
- Lists are cursor-paged (`cursor`, `limit`, `nextCursor`). Where a list has a `total`, it is a **snapshot total**: the cursor pins the instant (or audit sequence number) the first page saw, so rows written while an operator pages never shift between pages or move the total.
- Every read returns `readAt`; derived reads also return `sourceAsOf`.
- Every operator read that crosses tenants writes one audit row **before** the body is returned. If the audit write fails, the read is refused with `503` and `reason: "audit_unavailable"`.
- Changes to existing response shapes are additive. The two behavioural changes that are not purely additive are listed under each route and again in "Behaviour changes" below.

No migrations were needed.

## Impersonation — `GET /api/impersonation/history`

**Auth.** Unchanged. A verified bearer is required. Holders of the `impersonation.start` capability (PLATFORM_ADMIN, SECURITY, SUPPORT) read every operator's sessions and may narrow with `adminId`. Anyone else reads only their own sessions; `adminId` is ignored for them.

**Query.** `cursor`; `limit` (or `size`, the grid's name) 1–200. Without either, the page size is 200, the old cap, so a legacy caller sees the same first page.

**Response.** Additive over `{ sessions }`:
- `items`: the same array as `sessions`. The platform-admin grid adapter reads `rows|items|data`, so before this it found no rows in this response.
- `nextCursor`, `total` (sessions matching the filter at the snapshot), `totalAsOf` (the snapshot instant), `readAt`.

Order is `startedAt` descending, then `id` descending. Postgres compares `started_at` at millisecond precision so the boundary row is never dropped or repeated.

**Audit.** A reviewer's read writes `auth.impersonation.history_read` (`details`: actor filter, returned, total, snapshot, first or continuation page). A user reading their own history is not a cross-tenant read and is not audited.

**Errors.** 401 `authentication_required`; 422 `invalid_limit`, `invalid_cursor`; 503 `temporarily_unavailable` (store failure, or `reason: "audit_unavailable"`).

200 (in-memory store, reviewer, `limit=4`; both arrays trimmed):

```json
{
  "sessions": [
    {
      "id": "imp_3b9a4f9a-2db9-4723-9c91-49c99d61330d",
      "actorId": "admin-1",
      "subjectId": "learner-10",
      "tenantId": "t1",
      "startedAt": "2026-11-01T10:05:00.000Z",
      "endsAt": "2026-11-01T10:20:00.000Z",
      "endedAt": "2026-11-01T10:10:00.000Z",
      "reason": "ticket SUP-1010",
      "allowWrites": false,
      "consentBasis": "GUARDIAN_CONSENT",
      "ip": null,
      "ua": null,
      "justificationTicketId": null
    }
  ],
  "items": [
    {
      "id": "imp_3b9a4f9a-2db9-4723-9c91-49c99d61330d",
      "actorId": "admin-1",
      "subjectId": "learner-10",
      "tenantId": "t1",
      "startedAt": "2026-11-01T10:05:00.000Z",
      "endsAt": "2026-11-01T10:20:00.000Z",
      "endedAt": "2026-11-01T10:10:00.000Z",
      "reason": "ticket SUP-1010",
      "allowWrites": false,
      "consentBasis": "GUARDIAN_CONSENT",
      "ip": null,
      "ua": null,
      "justificationTicketId": null
    }
  ],
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMVQxMDowMzowMC4wMDBaIiwiaSI6ImltcF9iMzM3ZTJkNi02M2MwLTQ0OWEtYmZhNS01YWI3MzRiM2UwYmMiLCJzIjoiMjAyNi0xMS0wMlQwOTowMDowMC4wMDBaIn0",
  "total": 11,
  "totalAsOf": "2026-11-02T09:00:00.000Z",
  "readAt": "2026-11-02T09:00:00.000Z"
}
```

422:

```json
{
  "error": "invalid_cursor",
  "code": "invalid_cursor"
}
```

## Support-view state

### `GET /api/impersonation/sessions/:sessionId/consent` (support-consent-state/v1, extended)

**Auth.** Unchanged: `impersonation.start` reviewer capability; impersonation tokens refused.

**Changes, all additive:**
- Every error carries `code`: 401 `authentication_required`, 403 `capability_required`, 404 `session_not_found`, 503 `temporarily_unavailable` (the `error` strings are unchanged).
- A malformed session id is now the same typed 404 as an unknown one. It used to reach Postgres as an invalid uuid and answer 503.
- `revocations[].actorRole` is now the revoking user's role. It was always `null`, which the platform-admin parser (`d05-support-state.ts`, `actorRole: z.string()`) rejects, so any session with a revocation failed to parse. It stays `null` only if the revoking user no longer exists.
- `readAt` is added (`asOf` is kept and equal to it).
- The read is audited as `support.consent_state.read`, scoped to the session's tenant.

200 (Postgres; after the guardian revoked):

```json
{
  "contract": "support-consent-state/v1",
  "sessionId": "32ef8f3d-fbd5-41f3-b1cd-649093cfb0d5",
  "consent": {
    "id": "9c736e37-8f0f-4b7c-8d44-19adbbaa89bd",
    "subjectUserId": "2b7bbfa7-7f4c-46b0-8043-87fb86fb41c7",
    "tenantId": "741b284e-f66a-49c1-a8cc-e88783e04103",
    "policyVersion": "support-read/v1",
    "scope": "read_only",
    "grantedAt": "2026-11-02T11:20:49.208Z",
    "expiresAt": "2026-11-02T12:20:49.208Z",
    "revokedAt": "2026-11-02T11:20:49.331Z"
  },
  "revocations": [
    {
      "event": "support.consent.revoked",
      "actorId": "56d808e3-e4d3-4857-8458-89f99bcd4499",
      "actorRole": "PARENT",
      "reason": null,
      "at": "2026-11-02T11:20:49.331Z"
    }
  ],
  "asOf": "2026-11-02T11:20:49.414Z",
  "readAt": "2026-11-02T11:20:49.414Z"
}
```

404:

```json
{
  "error": "session_not_found",
  "code": "session_not_found"
}
```

### `GET /api/impersonation/consent-revocations` (support-consent-revocations/v1, new)

Operator-scoped revocation history across every support consent. One item per authoritative `support.consent.revoked` audit event, joined to the consent it names and to the support sessions that consent backed.

**Auth.** Same reviewer gate as the consent read.

**Query.** `cursor`; `limit` 1–100 (default 50); `tenantId` (uuid, the subject's tenant); `subjectUserId` (uuid). Malformed values are 422 `invalid_limit`, `invalid_cursor`, `invalid_tenant_id`, `invalid_subject_user_id`.

**Response.** `{ contract, items, nextCursor, total, readAt }`. Items are newest first, keyed on the audit chain's monotonic `seq`; the cursor pins the chain head the first page saw. Each item: `event`, `at`, `actorId`, `actorRole`, `reason`, `consent { id, subjectUserId, tenantId, policyVersion, grantedAt, expiresAt, revokedAt }`, `sessions [{ id, actorId, startedAt, endedAt }]`.

**Audit.** `support.consent_revocations.read` per page. **Errors.** 401, 403 `capability_required`, 422 as above, 503.

200 (Postgres; `tenantId=…&limit=2`):

```json
{
  "contract": "support-consent-revocations/v1",
  "items": [
    {
      "event": "support.consent.revoked",
      "at": "2026-11-02T11:20:49.370Z",
      "actorId": "56d808e3-e4d3-4857-8458-89f99bcd4499",
      "actorRole": "PARENT",
      "reason": null,
      "consent": {
        "id": "b8545fec-c436-4cdf-9063-5c512ee4f035",
        "subjectUserId": "b0b4903a-02f5-49fd-9567-34cf7373c34d",
        "tenantId": "741b284e-f66a-49c1-a8cc-e88783e04103",
        "policyVersion": "support-read/v1",
        "grantedAt": "2026-11-02T11:20:49.258Z",
        "expiresAt": "2026-11-02T12:20:49.258Z",
        "revokedAt": "2026-11-02T11:20:49.370Z"
      },
      "sessions": []
    }
  ],
  "nextCursor": "eyJhIjoxMzcsInMiOjE0MH0",
  "total": 3,
  "readAt": "2026-11-02T11:20:49.480Z"
}
```

403 (a CUSTOMER_CARE token):

```json
{
  "error": "impersonation reviewer authority required",
  "code": "capability_required"
}
```

## Integrations (integration-svc, new)

Two reads under one contract:
- `GET /api/platform/integrations/providers/:providerId/tenants` drills from a fleet row (admin-svc `GET /api/admin-svc/integrations`) to one row per tenant holding that provider.
- `GET /api/platform/integrations/tenants/:tenantId` lists one tenant's connections.

**Auth.** Verified bearer, canonical `tenants.read` capability. Customer roles and impersonation tokens get 403 `platform.forbidden`.

**Freshness, always present.**
- Each connection carries `lastSuccessfulSyncAt` (newest `completed` sync), `lastSyncAt` (newest attempt in the sync log, else the connection's own `last_sync_at`), `lastSyncStatus`, and `freshness`. The two timestamps are null only when genuinely unknown, and `freshness` says which case applies:
  - `fresh`: a completed sync within 26 hours, the same bound as the fleet read;
  - `stale`: the last completed sync is older than that;
  - `never_synced`: the connection is live but has no completed sync;
  - `not_applicable`: the connection is not live (disconnected, pending, error);
  - `not_tracked`: an SIS row. `enterprise_sis_connections` has no sync-log linkage, so its sync times are unknown, not zero.
- Every body carries `readAt` and `sourceAsOf`, the newest sync or update instant behind it. `sourceAsOf` is null only when no row fed the body.

**Status mapping** is the fleet read's, exactly (`active`/`syncing` connected, `authorized`/`pending`/`disconnected` disconnected, `error` error; SIS `active`/`inactive`/`error`). The tenant roll-up `health` uses the fleet's roll-up order.

**Paging.** `cursor`, `limit` 1–200 (default 50), `total`. A read is bounded at 5,000 rows per source; `truncated: true` reports it.

**Content.** Provider, status and timing metadata only. Credentials, connection config (apart from `syncMode`), course, roster and learner strings never leave the service; the test asserts a planted token and API base are absent.

**Audit.** `integration.tenant_detail.read` (scoped to the tenant) and `integration.provider_tenants.read` (unscoped), per read.

**Errors.** 401 `missing_bearer_token`/`invalid_token`; 403 `platform.forbidden`; 404 `tenant_not_found` (unknown or malformed tenant id); 422 `invalid_limit`, `invalid_cursor`, `invalid_provider_id`; 503.

`GET /api/platform/integrations/tenants/:tenantId`, 200 (one item shown, the SIS row; the tenant also holds a fresh, a stale, a never-synced and an errored LMS connection):

```json
{
  "contract": "integration-tenant-detail/v1",
  "tenant": {
    "id": "851d10f5-101f-4516-8584-647520240a5c",
    "name": "WS3 integ A",
    "type": "B2B_DISTRICT"
  },
  "summary": {
    "connections": 5,
    "health": "error",
    "byHealth": {
      "connected": 4,
      "error": 1
    },
    "byFreshness": {
      "not_tracked": 1,
      "stale": 1,
      "fresh": 1,
      "not_applicable": 1,
      "never_synced": 1
    }
  },
  "items": [
    {
      "connectionId": "de519931-d156-423f-b43b-0f208b4037ef",
      "source": "sis",
      "tenantId": "851d10f5-101f-4516-8584-647520240a5c",
      "providerId": "powerschool",
      "kind": "sis",
      "status": "active",
      "health": "connected",
      "syncMode": null,
      "connectedAt": "2026-11-02T11:23:34.599Z",
      "lastSuccessfulSyncAt": null,
      "lastSyncAt": null,
      "lastSyncStatus": null,
      "freshness": "not_tracked",
      "updatedAt": "2026-11-02T11:23:34.599Z"
    }
  ],
  "nextCursor": null,
  "total": 5,
  "truncated": false,
  "staleAfterHours": 26,
  "readAt": "2026-11-02T11:23:34.643Z",
  "sourceAsOf": "2026-11-02T11:23:34.599Z"
}
```

`GET /api/platform/integrations/providers/:providerId/tenants`, 200 (`limit=2`):

```json
{
  "contract": "integration-provider-tenants/v1",
  "providerId": "ws3probe_mvz67o22",
  "kind": null,
  "items": [
    {
      "tenantId": "2ee0ae41-64d3-409b-8c91-2860bbd027bc",
      "tenantName": "WS3 integ C",
      "tenantType": "B2B_DISTRICT",
      "connections": 1,
      "statusCounts": {
        "disconnected": 1
      },
      "health": "disconnected",
      "freshCount": 0,
      "staleCount": 0,
      "neverSyncedCount": 0,
      "notTrackedCount": 0,
      "lastSuccessfulSyncAt": null,
      "lastSyncAt": null,
      "sourceAsOf": "2026-11-02T11:23:34.607Z"
    }
  ],
  "nextCursor": "eyJrIjoiODUxZDEwZjUtMTAxZi00NTE2LTg1ODQtNjQ3NTIwMjQwYTVjIn0",
  "total": 3,
  "truncated": false,
  "staleAfterHours": 26,
  "readAt": "2026-11-02T11:23:34.704Z",
  "sourceAsOf": "2026-11-02T11:23:34.607Z"
}
```

`GET /api/platform/integrations/providers/:providerId/tenants`, 403 (a TEACHER token):

```json
{
  "error": "forbidden",
  "code": "platform.forbidden",
  "required_capability": "tenants.read",
  "reason": "not_platform_role"
}
```

`GET /api/platform/integrations/tenants/:tenantId`, 404:

```json
{
  "error": "tenant_not_found",
  "code": "tenant_not_found"
}
```

## Privacy jobs — `GET /api/governance/execution/jobs` (privacy-jobs/v1, extended)

**Auth.** Unchanged: an active PLATFORM_ADMIN, re-checked against `users` on every call. data-governance-svc's auth context only knows `platform_admin`, so this is the permission scope. The 403 bodies now carry `platform_admin_required` / `privacy_operator_required`.

**Behaviour change.** `tenantId` is now optional:
- **Without it**, the read is the global list across tenants. It used to be `400 tenant_context_required`.
- **With it**, the read is tenant-scoped exactly as before (RLS setting plus an explicit predicate).

**RLS guard.** `privacy_execution_jobs` is row-secured on `app.tenant_id`. On a connection where row security applies, a global read would silently return nothing. Before reading, the route checks `row_security_active('privacy_execution_jobs')`. If it is active, the route refuses with 503 `reason: "global_read_not_permitted_on_connection"`, `retryable: false`, and reads no rows.

**Query.** `tenantId`, `status`, `cursor`, `limit` 1–100 (default 50). The cursor is a keyset on `(created_at ms, id)` with a snapshot pin. **Legacy offset cursors (`o:N`) are no longer accepted**; they answer 400 `invalid_cursor`. Validation errors stay 400 `invalid_privacy_request` with a typed `code`: `invalid_tenant_id`, `invalid_status`, `invalid_limit`, `invalid_cursor`.

**Response.** Additive: `scope` (`{kind:"global"}` or `{kind:"tenant",tenantId}`), `jobs[].createdAt`/`updatedAt`, `readAt` (`asOf` kept).

**Audit.** `privacy.execution.jobs.read` per page, fail-closed.

200 (global):

```json
{
  "contract": "privacy-jobs/v1",
  "scope": {
    "kind": "global"
  },
  "jobs": [
    {
      "id": "0032329b-2328-40f7-bc22-a3f9a9e95946",
      "tenantId": "af34fdaa-8c06-4067-8e66-6830b529e0bf",
      "subjectId": "a5c9f3a7-ff26-4fd8-9073-d0b42b878014",
      "operation": "erase",
      "status": "planned",
      "createdAt": "2026-11-02T11:19:52.517Z",
      "updatedAt": "2026-11-02T11:20:52.523Z"
    }
  ],
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxMToxOTo1Mi41MTJaIiwiaSI6IjFlNDM0YTA2LTY5NjctNDkzNC04ZjEzLWNjZjkxN2JlNTZiMiIsInMiOiIyMDI2LTExLTAyVDExOjIwOjUyLjY2N1oifQ",
  "asOf": "2026-11-02T11:20:52.673Z",
  "readAt": "2026-11-02T11:20:52.673Z"
}
```

503 (a row-security-scoped connection; scripted db, no rows read):

```json
{
  "error": "privacy_execution_unavailable",
  "code": "temporarily_unavailable",
  "reason": "global_read_not_permitted_on_connection",
  "retryable": false
}
```

## Privacy requests — `GET /dsar` (extended)

**Auth.** Unchanged: platform admin (all tenants) or district admin (own tenant). The 403 carries `dsar_processor_required`.

**Query.** Additive: `q` (case-insensitive substring over request id, subject id, subject email and requester id, up to 200 characters), `type`, `cursor`, `limit` 1–200. Without `limit` the page size is 200. Invalid `status`, `type`, `q`, `limit` or `cursor` is 422 with that code. (`status` used to be accepted unvalidated.)

**Response.** Additive over `{ requests, kpis }`. Both keep their meaning; `kpis` still covers the status-filtered scope.
- `summary`: KPIs over the caller's whole scope, ignoring the status/type/q filters. Fields: `total`, `open`, `overdue`, `dueSoon` (open, not overdue, next deadline within `dueSoonHours` = 72), `fulfilled`, `rejected`, `avgFulfillmentHours`, `byStatus`, `byType`, `sourceAsOf`. The summary is the live scope, not the paging snapshot.
- `nextCursor`, `total` (matches at the snapshot), `readAt`, `sourceAsOf` (newest `updatedAt` in scope, null when the scope is empty).

Order is `createdAt` descending, then `id`.

**Audit.** A platform admin's read writes `privacy.request.queue_read` to `audit_events` (wired in `server.ts`), fail-closed. A district admin's own-tenant read is not audited. Without a database (local and test only; the DSAR store refuses to start without one in production) operator reads are logged, not persisted.

**Implementation note.** The queue still reads the caller's full scoped set per request, as the KPI computation already did, and pages it in memory. This is fine at current volumes; a SQL keyset version is the follow-up if they grow.

200 (in-memory store; platform admin, `limit=3`):

```json
{
  "requests": [
    {
      "id": "edafcfa2-40a5-4cbf-8dbc-1f0ec0606d42",
      "tenantId": "bbbbbbbb-2222-4222-8222-222222222222",
      "type": "access",
      "regulation": "gdpr",
      "subjectId": "subject-6",
      "subjectType": "learner",
      "subjectEmail": "person6@example.test",
      "requesterId": "requester-1",
      "requesterRole": "parent",
      "onBehalfOfMinor": false,
      "status": "intake",
      "identityVerified": false,
      "verificationMethod": null,
      "assigneeId": null,
      "evidence": [],
      "notes": null,
      "ackDueAt": "2026-11-05T11:23:27.969Z",
      "fulfillmentDueAt": "2026-12-02T11:23:27.969Z",
      "acknowledgedAt": null,
      "fulfilledAt": null,
      "createdAt": "2026-11-02T11:23:27.969Z",
      "updatedAt": "2026-11-02T11:23:27.969Z",
      "sla": {
        "ackOverdue": false,
        "fulfillmentOverdue": false,
        "fulfillmentRemainingMs": 2591999988,
        "ackRemainingMs": 259199988,
        "state": "on_track"
      }
    }
  ],
  "kpis": {
    "open": 7,
    "overdue": 0,
    "fulfilled": 0,
    "avgFulfillmentHours": null
  },
  "summary": {
    "total": 7,
    "open": 7,
    "overdue": 0,
    "dueSoon": 7,
    "dueSoonHours": 72,
    "fulfilled": 0,
    "rejected": 0,
    "avgFulfillmentHours": null,
    "byStatus": {
      "intake": 7,
      "identity_verification": 0,
      "assigned": 0,
      "approved": 0,
      "fulfilling": 0,
      "fulfilled": 0,
      "rejected": 0
    },
    "byType": {
      "access": 3,
      "erasure": 2,
      "portability": 2,
      "rectification": 0,
      "restriction": 0,
      "objection": 0
    },
    "sourceAsOf": "2026-11-02T11:23:27.969Z"
  },
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxMToyMzoyNy45NjJaIiwiaSI6IjE4ZDgxNTI5LTZlNDQtNDVjYS1iNWIwLTIzYjFiMzQ0NWU4ZSIsInMiOiIyMDI2LTExLTAyVDExOjIzOjI3Ljk4MVoifQ",
  "total": 7,
  "readAt": "2026-11-02T11:23:27.981Z",
  "sourceAsOf": "2026-11-02T11:23:27.969Z"
}
```

422 (malformed cursor):

```json
{
  "error": "invalid_cursor",
  "code": "invalid_cursor"
}
```

## Privacy detail — `GET /dsar/:id` (extended)

Typed outcomes:
- 404 `{code:"privacy_request_not_found"}` for an unknown **or malformed** id. A malformed id used to reach Postgres as an invalid uuid and fail as an untyped 500.
- 503 `{code:"temporarily_unavailable"}` when the store cannot be read, so the console can tell "does not exist" from "could not look".
- Out of scope stays 403, now typed `privacy_request_out_of_scope`.

`readAt` is added. A platform admin's read writes `privacy.request.detail_read`, fail-closed.

200 (in-memory store):

```json
{
  "request": {
    "id": "af849b8b-bb95-42be-8ea8-5b5b373b2e07",
    "tenantId": "aaaaaaaa-1111-4111-8111-111111111111",
    "type": "access",
    "regulation": "gdpr",
    "subjectId": "subject-0",
    "subjectType": "learner",
    "subjectEmail": "person0@example.test",
    "requesterId": "requester-1",
    "requesterRole": "parent",
    "onBehalfOfMinor": false,
    "status": "intake",
    "identityVerified": false,
    "verificationMethod": null,
    "assigneeId": null,
    "evidence": [],
    "notes": null,
    "ackDueAt": "2026-11-05T11:23:28.100Z",
    "fulfillmentDueAt": "2026-12-02T11:23:28.100Z",
    "acknowledgedAt": null,
    "fulfilledAt": null,
    "createdAt": "2026-11-02T11:23:28.100Z",
    "updatedAt": "2026-11-02T11:23:28.100Z"
  },
  "timeline": [
    {
      "id": "85bc1696-7aa0-4a10-8206-aac1110fb93b",
      "dsarId": "af849b8b-bb95-42be-8ea8-5b5b373b2e07",
      "eventType": "created",
      "actorId": "requester-1",
      "actorRole": "parent",
      "detail": {
        "type": "access",
        "regulation": "gdpr",
        "onBehalfOfMinor": false
      },
      "createdAt": "2026-11-02T11:23:28.100Z"
    }
  ],
  "sla": {
    "ackOverdue": false,
    "fulfillmentOverdue": false,
    "fulfillmentRemainingMs": 2591999974,
    "ackRemainingMs": 259199974,
    "state": "on_track"
  },
  "readAt": "2026-11-02T11:23:28.126Z"
}
```

404:

```json
{
  "error": "Not found",
  "code": "privacy_request_not_found"
}
```

503:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

## Status — `GET /api/statuspage/preview` (statuspage-preview/v1, new)

What the public status page would show right now. `page` is built by the same function as `GET /api/statuspage/public/summary` (that route's output is unchanged), so the preview cannot drift from the public page. The test asserts the two bodies are equal apart from `generatedAt`, both globally and for a tenant-scoped page.

**Auth.** Verified bearer only, canonical `platform.read` (the tests cover PLATFORM_ADMIN and DEVOPS). The `x-actor-role` header that status-page-svc's management routes accept is **not** accepted here (see the security finding below). Customer roles get 403 `platform.forbidden`.

**Query.** `tenantId` (optional, `[A-Za-z0-9_-]{1,100}`, else 422 `invalid_tenant_id`) previews a district or school view.

**Response.** `{ contract, scope:{tenantId|null}, page, publicCache:{maxAgeSeconds:30}, readAt, sourceAsOf }`.
- `sourceAsOf` is the newest change among the rows that fed the page, null only when none did.
- `publicCache` says visitors may see a copy up to 30 seconds old.
- `cache-control: no-store`. There is no write path. Repository failure is 503.

The preview is not audited: it shows only what the unauthenticated public route already serves.

200 (in-memory seeded repository):

```json
{
  "contract": "statuspage-preview/v1",
  "scope": {
    "tenantId": null
  },
  "page": {
    "overall": "operational",
    "components": [
      {
        "id": "comp-api",
        "name": "API Gateway",
        "group": "Core",
        "status": "operational"
      }
    ],
    "activeIncidents": [],
    "recentIncidents": [
      {
        "id": "inc-seed-1",
        "title": "Elevated tutor latency",
        "resolvedAt": "2026-10-31T13:00:20.820Z",
        "impact": "minor"
      }
    ],
    "upcomingMaintenances": [
      {
        "id": "mnt-seed-1",
        "title": "Database failover drill",
        "state": "scheduled",
        "scheduledStart": "2026-11-03T11:00:20.821Z",
        "scheduledEnd": "2026-11-03T12:00:20.821Z"
      }
    ],
    "generatedAt": "2026-11-02T11:00:20.909Z"
  },
  "publicCache": {
    "maxAgeSeconds": 30
  },
  "readAt": "2026-11-02T11:00:20.909Z",
  "sourceAsOf": "2026-11-02T10:30:20.820Z"
}
```

403 (DISTRICT_ADMIN):

```json
{
  "error": "forbidden",
  "code": "platform.forbidden",
  "required_capability": "platform.read",
  "reason": "not_platform_role"
}
```

## Support — `GET /api/admin-svc/support/tickets/:id` (extended; only `routes/support.ts` changed)

The authorized case-detail read behind the console's `?record=<caseId>` deep link.

**Typed outcomes:**
- 401 `missing_bearer_token`/`invalid_token`.
- 403 `support.forbidden` (no `support.read`). The code is added by a route-level `onSend` hook, so the shared guard in `lib/auth.ts` is untouched and its `required_capability`/`reason` fields remain.
- 404 `support_case_not_found` for an unknown case, a malformed id (it used to be an untyped 500), and another tenant's case for a tenant-bound agent. That last case is 404, not 403, deliberately and as before, so a deep link cannot probe for a tenant's cases.
- 503 `temporarily_unavailable` on store failure or audit failure.

**Audit.** When an unbound operator (cross-tenant) reads a tenant's case, `SUPPORT_TICKET_READ` is written to `admin_audit_log` before the body leaves. `readAt` is added.

200:

```json
{
  "ticket": {
    "id": "62e393b4-1d2d-49c2-8a08-76d61faeec95",
    "tenantId": "11111111-1111-1111-1111-111111111111",
    "userId": null,
    "subject": "WS3 deep link case",
    "body": "x",
    "status": "open",
    "priority": "normal",
    "resolution": null,
    "assigneeId": null,
    "createdAt": "2026-11-02T11:01:44.286Z",
    "updatedAt": "2026-11-02T11:01:44.286Z"
  },
  "comments": [],
  "readAt": "2026-11-02T11:01:44.843Z"
}
```

403 (DEVOPS, no `support.read`):

```json
{
  "error": "forbidden",
  "required_capability": "support.read",
  "reason": "missing_permission",
  "code": "support.forbidden"
}
```

404 (malformed id):

```json
{
  "error": "ticket_not_found",
  "code": "support_case_not_found"
}
```

## Tutor ops / detail / trace (tutor-svc)

**Auth.** Unchanged: the agent-ops operator gate (role `service` or PLATFORM_ADMIN). Its 401/403 now carry `authentication_required` / `platform_operator_required`.

**Typed not-found on every ops route.** A non-canonical tutor key is `404 {code:"tutor_not_found"}` on all nine sites (the `error` text is unchanged). A malformed trace id is the existing `TRACE_NOT_FOUND`; it used to reach Postgres as an invalid uuid and answer 500. The traces list and single-trace read now fail closed with 503 and carry `readAt`.

### `GET /api/tutor/agent/ops/:tutorKey/outcomes?days=` (tutor-ops-outcomes/v1, new)

Outcome aggregates over the tutor's decision traces for a window of `days` (1–90, default 7; otherwise 422 `invalid_days`):
- `totals` and `rates` by decision class (`accepted|fallback|rejected|skipped`, by prefix);
- `servingModes`;
- the top ten fallback reasons and top ten rejection reasons;
- a per-day series (`byDay`);
- `latency.avgMs` and `latency.p95Ms`.

All of this is computed in SQL; no learner, tenant or session id, and no rationale or action text, leaves the service (the test plants each one and asserts it is absent). A zero-traffic window answers zeros with `note:"no_traffic"`, null latencies and `sourceAsOf: null`. A failed read is 503, never zeros. `sourceAsOf` is the newest trace in the window. Per-tool outcomes are not recorded on traces, and `basis` says so.

200 (Postgres; seven traces):

```json
{
  "contract": "tutor-ops-outcomes/v1",
  "tutorKey": "chrono",
  "window": {
    "days": 7,
    "from": "2026-10-26T11:05:29.950Z",
    "to": "2026-11-02T11:05:29.950Z"
  },
  "totals": {
    "turns": 7,
    "accepted": 3,
    "fallback": 2,
    "rejected": 1,
    "skipped": 1
  },
  "rates": {
    "accepted": 0.4286,
    "fallback": 0.2857,
    "rejected": 0.1429
  },
  "latency": {
    "avgMs": 642,
    "p95Ms": 2070
  },
  "servingModes": {
    "aivo_self_hosted": 5,
    "deterministic_fallback": 2
  },
  "topFallbackReasons": [
    {
      "reason": "model_timeout",
      "count": 2
    }
  ],
  "topRejectionReasons": [
    {
      "reason": "rejected:unsafe_action",
      "count": 1
    }
  ],
  "byDay": [
    {
      "day": "2026-11-02",
      "turns": 7,
      "accepted": 3,
      "fallback": 2,
      "rejected": 1
    }
  ],
  "basis": "tutor_decision_traces in the window; decision classes by prefix (accepted|fallback|rejected|skipped). Per-tool outcomes are not recorded on traces.",
  "readAt": "2026-11-02T11:05:29.956Z",
  "sourceAsOf": "2026-11-02T11:05:29.948Z"
}
```

404:

```json
{
  "error": "unknown tutor \"not-a-tutor\"",
  "code": "tutor_not_found"
}
```

### `GET /api/tutor/agent/ops/:tutorKey/audit` (tutor-ops-audit/v1, new)

Lifecycle audit history: every hash-chained `TUTOR_AGENT_OPS_*` event the ops routes wrote for the tutor (pause, resume, kill, restore, stage and rollout changes, tool switches, incidents, recert holds), newest first.
- Keyset on the audit chain `seq`, snapshot-pinned, with `total`.
- `limit` 1–200 (default 50); 422 `invalid_limit`, `invalid_cursor`.
- `details` is an explicit allowlist of the fields those routes write: `action`, `reason`, `paused`, `killSwitch`, `fromStage`, `toStage`, `fromRollout`, `toRollout`, `toolId`, `disabled`, `incidentId`, `title`, `traceIds`, `secondApprover`.

200 (Postgres; `limit=2`):

```json
{
  "contract": "tutor-ops-audit/v1",
  "tutorKey": "chrono",
  "items": [
    {
      "id": "ee1760f0-fdd2-4160-9655-fed4cff958b3",
      "seq": 93,
      "event": "TUTOR_AGENT_OPS_STAGE_CHANGED",
      "resourceType": "tutor_agent_lifecycle",
      "at": "2026-11-02T11:05:29.987Z",
      "actorId": "99999999-9999-4999-8999-999999999999",
      "callerRole": "PLATFORM_ADMIN",
      "details": {
        "reason": "ws3 reason 4",
        "fromStage": "shadow",
        "toStage": "canary"
      }
    }
  ],
  "nextCursor": "eyJhIjo5MiwicyI6OTR9",
  "total": 5,
  "readAt": "2026-11-02T11:05:30.002Z"
}
```

403 (TEACHER):

```json
{
  "error": "Forbidden — platform-operator surface",
  "code": "platform_operator_required"
}
```

Trace 404 (malformed id):

```json
{
  "error": "trace \"not-a-uuid\" not found for tutor \"chrono\"",
  "code": "TRACE_NOT_FOUND"
}
```

## C9 — local fixture mode for registry, readiness and traces

**What it is.** `seedOpsFixtures` (`packages/db/src/seed-ops-fixtures.ts`, run with `AIVO_LOCAL_FIXTURES=1 NODE_ENV=development pnpm --filter @aivo/db run db:seed:ops-fixtures`). All three surfaces read the shared Postgres, so one guarded seed populates all of them:
- **Provider registry** (integration-svc `/api/platform/providers`). Three non-builtin definitions on installed adapters: Canvas `VALIDATED` with a passed test receipt, Schoology `NEEDS_CONFIGURATION`, Google Classroom `PAUSED` with a published snapshot. integration-svc's suite runs its own `runProviderChecks` over the fixture list, so the list cannot drift from the adapter registry.
- **Model readiness** (model-serving-svc `/api/model-serving/readiness`). Offline, shadow and staging bindings for `aivo-educore`, `aivo-safety` and `aivo-embed`, each with a synthetic scorecard and `receipt_status: unverified_legacy`.
  - **There are no canary or production bindings.** The schema requires a verified receipt there, and this seed never fabricates one. The readiness matrix therefore honestly reports these models as bound but not servable.
  - The test checks every row with the schema's own `model_binding_row_is_valid()`.
- **Tutor ops** (tutor-svc `/api/tutor/agent/ops/*`):
  - lifecycle rows for nova (`shadow`), sage (`evaluated`, recert required) and spark (`trained`), all at `rolloutPercent: 0`, so no fixture admits agent traffic;
  - 48 decision traces over the last six days, with empty rationale and `action.kind` only;
  - one open incident;
  - one lifecycle audit event.

Every row is marked: `fixture-` ids and canonical ids, the `aivo-local-fixture` marker, and a dedicated tenant named "Local ops fixtures (non-production)". The seed is idempotent: a rerun refreshes the traces so the 7-day windows stay populated, and leaves every other row as it was. The audit chain is append-only, so the fixture audit event is written once.

**Guard** (`packages/db/src/local-fixture-guard.ts`, exported from `@aivo/db`). It runs before any database handle is touched, and it is an allowlist: every condition must hold.
1. `AIVO_LOCAL_FIXTURES=1`.
2. `NODE_ENV` is exactly `development` or `test`. Unset is refused.
3. None of `NODE_ENV`, `ENV`, `APP_ENV`, `AIVO_ENV`, `DEPLOY_ENV`, `DEPLOYMENT_ENV`, `ENVIRONMENT`, `RAILWAY_ENVIRONMENT`, `VERCEL_ENV` matches `/prod|stag|live/i`.
4. The database host is local: localhost, a loopback address, a unix socket, or the compose names `postgres`, `db`, `host.docker.internal`.

**Tests.**
- The refusal matrix (production and staging under every variable above, a missing flag, an unset `NODE_ENV`, a remote host).
- In production and staging the seed throws `LocalFixtureRefusedError` without touching a database handle that throws on any property access. This is asserted in packages/db, integration-svc and tutor-svc.
- Idempotency, and that the real provider-registry, readiness, traces, outcomes, incidents and audit routes read populated data after seeding.

**Not covered.** model-serving-svc (Python) was not run. The bindings are proven valid by the database's own predicate, not by an HTTP read of the readiness route.

## Behaviour changes that are not purely additive

1. **Privacy jobs.** A missing `tenantId` now returns the global list instead of `400 tenant_context_required`. Old offset cursors (`o:N`) are refused as `invalid_cursor`.
2. **DSAR queue.** The default page is 200 rows, where before the queue was unbounded. Callers page with `nextCursor`. An unknown `status` is now 422; it used to be ignored.
3. **Malformed ids.** On four detail reads a malformed id was an untyped 500 or 503 and is now the typed 404: consent state, DSAR detail, support case detail, trace detail.
4. **Trace fixture ids.** tutor-svc's fake-db suite used non-uuid trace ids (`trace-1`). They are now uuids, because the column is a uuid and a non-uuid id is now a typed 404 before any query.

## What I did not do, and why

- **Did not edit apps/\*\* (BFF allowlists, parsers, proxies).** Out of scope. The frontend needs:
  - platform-admin BFF allowlist entries for `GET /api/impersonation/consent-revocations`, `GET /api/platform/integrations/tenants/:param`, `GET /api/platform/integrations/providers/:param/tenants`, `GET /api/statuspage/preview`, `GET /api/tutor/agent/ops/:param/outcomes` and `GET /api/tutor/agent/ops/:param/audit`;
  - the consent read is still not proxied (addendum: "consent read not proxied"), which is a frontend change.
- **Did not touch admin-svc beyond `routes/support.ts`** (WS2's file set). The 403 `code` is added by a route hook rather than by changing `lib/auth.ts`.
- **Did not change status-page-svc's management RBAC.** Flagged below; the integrator fixed it afterwards.
- **Did not audit the tutor outcomes, audit-history or trace reads.** They are platform-scoped: aggregates and operator events carry no tenant or learner data, and trace summaries are allowlisted. The pre-existing trace list was not audited before either.
- **Did not add a snapshot pin or `total` to the tutor traces list.** It only gained the typed 404, fail-closed 503 and `readAt`.
- **Did not change `GET /api/platform/providers`** (WS1 owns provider-registry writes, receipts and step-up). Fixture mode populates it through data only.
- **Did not build a fixture HTTP mode.** All three surfaces already read Postgres, so a guarded seed fills them without adding a fixture code path to any running service.

## Findings, not changed

1. **Fixed by the integrator after this report (commit `2d09c7667`).** status-page-svc management writes trusted a client header in every environment. `src/statuspage/rbac.ts` accepted an `x-actor-role` header whenever a bearer was absent or failed verification, regardless of `NODE_ENV`, so any caller who could reach the service could send `x-actor-role: platform_admin` and write components, incidents and maintenances on the public status page. The preview route does not use this helper. The header is now honoured only under `NODE_ENV=test` and never as a fallback for a Bearer that fails verification (`tests/rbac-header-role.test.ts`).
2. **Duplicate revocation events.** `DELETE /api/impersonation/consents/:id` is idempotent on the row, but it appends a `support.consent.revoked` audit event on every call. A second DELETE therefore shows a second revocation in both evidence reads.
3. **Literal role gate in tutor ops.** tutor-svc's agent-ops gate admits only role `service` or the literal PLATFORM_ADMIN, not a capability such as `ai.read`, so other operator roles cannot read the ops console directly. Changing it is a policy call.
4. **SIS tenant assumption.** For SIS rows the integration drill-down treats `enterprise_sis_connections.district_id` as the tenant id, as the fleet read's model implies. Please confirm. If districts and tenants can differ, the SIS rows need a tenant join.
5. **Pre-existing exposure in impersonation history.** Its rows include `ip` and `ua`. I kept them for compatibility.

## Files

- identity-svc:
  - `src/routes/impersonation.ts`, `src/lib/impersonation-store.ts`, `src/lib/durable-impersonation.ts`, `src/routes/support-consents.ts`
  - tests: `tests/ws3-impersonation-history.test.ts`, `tests/ws3-support-view-state.test.ts`
- integration-svc:
  - `src/routes/platform-integrations.ts`, `src/server.ts`
  - tests: `src/__tests__/ws3-platform-integrations.test.ts`, `src/__tests__/ws3-ops-fixtures-providers.test.ts`
- data-governance-svc:
  - `src/routes/privacy-execution.ts`, `src/routes/dsar/index.ts`, `src/services/dsar-store.ts`, `src/routes/context.ts`, `src/server.ts`
  - tests: `test/ws3-privacy-jobs.test.ts`, `src/__tests__/ws3-privacy-requests.test.ts`, `test/p6-privacy-evidence.test.ts` (updated for the global list)
- status-page-svc:
  - `src/routes/public-summary.ts`
  - tests: `src/__tests__/ws3-statuspage-preview.test.ts`
- admin-svc:
  - `src/routes/support.ts`
  - tests: `tests/ws3-support-case-detail.test.ts`
- tutor-svc:
  - `src/routes/agentOps.ts`
  - tests: `tests/ws3-tutor-ops-outcomes-audit.test.ts`, `tests/ws3-ops-fixtures.test.ts`, `tests/agent-ops-routes.test.ts` (uuid trace ids)
- packages/db:
  - `src/local-fixture-guard.ts`, `src/seed-ops-fixtures.ts`, `src/index.ts`, `package.json` (`db:seed:ops-fixtures`)
  - tests: `src/__tests__/ops-fixtures.test.ts`
