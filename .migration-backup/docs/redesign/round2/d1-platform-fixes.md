# Round 2, workstream D1: platform fixes

This round fixes the seven backend issues assigned to D1. The spec is the "Integrator (delegated)" table in `docs/redesign/backend-decisions-2026-11-02.md`. The issues were first reported in the addendum reports for WS2, WS3 and WS5.

Every fix is additive for existing clients: no field was removed or renamed, and no status code that a client already handles was changed. There is one commit per item. The api-client regeneration for item 1 is in its own commit.

Each payload below is real server output. It was captured from the route by its test (`WS2_CAPTURE_DIR` / `D1_CAPTURE_DIR`).

| # | Item | Service | Result |
|---|---|---|---|
| 1 | Audit verify loads every row | admin-svc | Bounded: keyset batches over an explicit seq range, with a server maximum span |
| 2 | Tutor-ops gate is a literal role check | tutor-svc | Reads are gated on `ai.read`; writes are unchanged |
| 3 | Pad waitlist `createdAt` uses driver text | admin-svc | Every date on the route is now ISO 8601 UTC |
| 4 | SIS `district_id` treated as the tenant id | integration-svc | Not guaranteed. The tenant is now resolved through the real mapping |
| 5 | Duplicate consent-revocation events | identity-svc | An event is recorded only when the state changes |
| 6 | Project capabilities had no handler auth | learning-svc | Typed 401 for anonymous callers. No real caller is affected |
| 7 | Impersonation history returns raw `ip` / `ua` | identity-svc | Masked to network prefix and client family |

## 1. Bounded audit verification (admin-svc)

**Before.** `GET /api/admin-svc/audit-log/verify` ran `db.select().from(table).orderBy(seq)` on `audit_events`, `admin_audit_log` and `district_activity_log`. Every row of all three tables was loaded into memory on every call.

**Now.** Each chain is walked in keyset batches of 1000 rows (`seq > last AND seq <= toSeq ORDER BY seq LIMIT 1000`). Memory holds at most one batch per table, whatever the table size. Every table already has a `seq` index.

**Query parameters.** All are optional:

- `table`: one of the three table names. The default is all three.
- `fromSeq`, `toSeq`: an inclusive range of positive integers.

**Range resolution, per table:**

- `fromSeq` defaults to the chain start, which is the first row with a hash. If only `toSeq` is given, it defaults to `toSeq - maxSpan + 1`.
- `toSeq` defaults to `fromSeq + maxSpan - 1`.

The server maximum span (`maxSpan`) is 100000 seq values per table.

**Typed 422s:**

- `invalid_table`, with the allowed list.
- `invalid_range`, when a bound is not a positive integer or when `toSeq` is before `fromSeq`.
- `range_too_large`, with `maxSpan`.

**Verdict semantics are unchanged.**

- A range that starts inside the chain is anchored on the stored hash of the last hashed row before it. The old full walk carried exactly that value as `prev` at that point, because it only moves past a row whose stored hash matched the recomputation.
- The first row in the range therefore gets the same hash check and the same `prevHash` link check as before.
- A range that contains the chain head seeds `prev` from that head row's own `prevHash`, as before.
- Legacy rows with a NULL hash are skipped, as before.

So a broken link anywhere in the range is reported at the same `brokenAtSeq`, with the same `lastVerifiedSeq`.

**Paging.** Callers page through a long chain by passing `fromSeq=<nextFromSeq>`. The response fields that support this are listed under "Body" below.

**Body.** The changes are additive. The old fields keep their meaning:

- `totalRows` and `chainStartSeq` still describe the whole table.
- `lastVerifiedSeq` and `brokenAtSeq` now describe the range.
- `ok`, `readAt` and the 503 on a store failure are kept.

New fields on each chain:

- `range`: the resolved `fromSeq` and `toSeq`.
- `checkedRows`
- `batches`
- `complete`: true when the range reaches the table's last row.
- `nextFromSeq`: where the next page starts, or null when complete.

New at the top level: `range`, which echoes the request with `maxSpan` and `batchSize`.

The api-client OpenAPI document and its types were regenerated (`pnpm --filter @aivo/api-client run api:generate`). Only this route changed.

**Tests:** `services/admin-svc/tests/d1-audit-verify-bounded.test.ts`

- The old algorithm is kept verbatim in the test as a reference.
- It runs on 8 chains of 23 rows: intact, a legacy head, a legacy row in the middle, payload tampers at rows 5 and 6, a link break at row 11, a tampered head, and two faults.
- Each chain is run at batch sizes 1, 2, 5, 7, 23 and 100. The six legacy fields must be identical every time.
- The route test uses a 40-row chain tampered at row 11, with batch size 5. Row 11 is the first row of the third batch. The break is found in batch 3.
- The route test also covers explicit, paged and boundary ranges, the 422s, and the real tables.
- The chains live in scratch tables wired in through the route's `chains` option, because the real audit tables are append-only and shared.

`GET /api/admin-svc/audit-log/verify`, test configuration (batch size 5, maximum span 30). The first chain is intact; the second is tampered at row 11:

```json
{
  "ok": false,
  "chains": [
    {
      "table": "d1_verify_ok_1793626898363",
      "totalRows": 40,
      "chainStartSeq": 1,
      "lastVerifiedSeq": 30,
      "brokenAtSeq": null,
      "ok": true,
      "checkedRows": 30,
      "batches": 7,
      "range": { "fromSeq": 1, "toSeq": 30 },
      "complete": false,
      "nextFromSeq": 31
    },
    {
      "table": "d1_verify_bad_1793626898363",
      "totalRows": 40,
      "chainStartSeq": 1,
      "lastVerifiedSeq": 10,
      "brokenAtSeq": 11,
      "ok": false,
      "checkedRows": 10,
      "batches": 3,
      "range": { "fromSeq": 1, "toSeq": 30 },
      "complete": false,
      "nextFromSeq": 31
    }
  ],
  "range": { "table": "all", "fromSeq": null, "toSeq": null, "maxSpan": 30, "batchSize": 5 },
  "readAt": "2026-11-02T13:41:40.527Z"
}
```

`?fromSeq=1&toSeq=51` with a maximum span of 50:

```json
{ "error": "validation", "code": "range_too_large", "maxSpan": 50 }
```

**Decisions.**

- **Seq range, not dates.** The chain is ordered by `seq`, and `seq` is indexed on all three tables, so a range bound costs nothing. A date range would need a `created_at` lookup per table and has no index on `audit_events`.
- **Default starts at the chain head, not the newest window.** For any table within 100000 rows, a caller that sends nothing gets exactly the old answer. A larger chain is verified page by page.
- **`totalRows` is still a whole-table `count(*)`.** It is a constant-memory scan and its meaning is unchanged.
- **One residual case.** Suppose a range starts right after a row whose stored hash was itself altered. The break is then reported at the first row of the range, because its `prevHash` no longer links, rather than at the altered row. It is still reported. A range that includes the altered row reports it exactly.

## 2. Tutor-ops console reads gate on `ai.read` (tutor-svc)

**Before.** Every agent-ops route in `services/tutor-svc/src/routes/agentOps.ts` admitted only role `service` or the literal `PLATFORM_ADMIN`.

**Now.** The six reads use `requireAiReadOperator`, which calls `decidePlatformCapability(claims, "ai.read")`. This is the same decision `tutorOpsStatus.ts` uses. The reads are:

- `GET /readiness`
- `GET /:tutorKey/incidents`
- `GET /:tutorKey/traces`
- `GET /:tutorKey/traces/:traceId`
- `GET /:tutorKey/outcomes`
- `GET /:tutorKey/audit`

**Who is admitted:**

- Platform roles whose baseline holds `ai:read`: PLATFORM_ADMIN, DEVOPS, ENGINEERING, SECURITY and MARKETING.
- Any token whose explicit permission bag names `ai:read`.

**Who is refused, with a 403:**

- SALES, CUSTOMER_CARE, SUPPORT and FINANCE (`missing_permission`).
- Every customer role (`not_platform_role`).
- Impersonation tokens (`impersonated_token`).
- Narrowed bags without `ai:read`, including a PLATFORM_ADMIN's (`missing_permission`).

The 403 keeps its code, `platform_operator_required`, and adds `required_capability: "ai.read"` and `reason`.

**Service callers.** Callers that use the shared `x-service-token` transport are admitted as before. Named callers keep working.

**Writes.** Pause, resume, kill, restore, stage actions, tool switches, recertification, and incident create and resolve keep `requirePlatformOperator`: service, or a direct PLATFORM_ADMIN.

**Tests:** `services/tutor-svc/tests/d1-agent-ops-ai-read-gate.test.ts`

- Every role in `PLATFORM_ADMIN_ROLES` is checked against its `@aivo/security` baseline on all six reads. The holder set is pinned so that a baseline change is noticed.
- Customer roles, both impersonation claim forms, narrowed bags (with and without `ai:read`), named and unnamed service callers, and anonymous callers are covered.
- A write test shows that ENGINEERING, DEVOPS, SECURITY and MARKETING still get the unchanged write 403 on `pause`, and that PLATFORM_ADMIN passes.

**Decisions.**

- **MARKETING gains read access.** MARKETING holds `ai:read` in the canonical baseline, so it can now read the console. The trace reads carry no learner content, so this is consistent with that capability.
- **Unnamed service callers are still admitted.** The `tutorOpsStatus.ts` reads require a caller name, but I did not add that requirement here. It would make the reads stricter than the writes for service callers. It would also break existing suites that call the reads with an unnamed service identity. No production caller of these reads uses a service token; the console sends the operator's bearer.

## 3. Pad waitlist dates are ISO 8601 (admin-svc)

**Before.** `GET /api/admin-svc/pad-waitlist` returned `rows[].createdAt` as the postgres driver's text form, for example `2026-11-02 10:34:53.454+00`. `refund.requestedAt` and `refund.confirmedAt` went through a helper that also passed driver text through unchanged.

**Now.** Every date field on the route is ISO 8601 UTC with milliseconds:

- `rows[].createdAt`
- `rows[].refund.requestedAt`
- `rows[].refund.confirmedAt`
- `readAt`, which was already ISO.

All three source columns are `timestamptz`. The conversion is done in SQL with `to_char(col AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`. A defensive `padIso` helper accepts a `Date`, an ISO string or driver text. Sub-millisecond digits are truncated, matching `Date#toISOString`. A null confirmation stays null. The keyset cursor already used its own ISO column and is unchanged.

**Test:** `services/admin-svc/tests/d1-pad-waitlist-iso.test.ts`. The test stores values with non-UTC offsets and microseconds (`+02`, `-05`) and checks the exact instants that come back.

Excerpt from `GET /api/admin-svc/pad-waitlist?q=…`:

```json
{
  "id": "d1pad1793626901974-a",
  "createdAt": "2026-10-30T07:15:42.123Z",
  "status": "refund_pending",
  "refund": {
    "status": "pending",
    "attempt": 0,
    "failureReason": null,
    "requestedVia": "operator",
    "requestedAt": "2026-10-31T23:00:00.500Z",
    "confirmedAt": null
  },
  "reservationId": "d1pad1793626901974-rsv"
}
```

The stored values were `2026-10-30 09:15:42.123456+02` and `2026-10-31 18:00:00.5-05`.

## 4. SIS `district_id` is resolved, not assumed (integration-svc)

**Finding.** `enterprise_sis_connections.district_id` is not guaranteed to be a tenant id:

- **No constraint.** The column is `uuid NOT NULL` with no foreign key. This is true in `packages/db/migrations/enterprise_tenancy_integrations.sql`, in drizzle `0062`, and in the live schema.
- **No creation path.** No service in the repository inserts into the table; only tests do. Nothing establishes what the id means.
- **Separate district id spaces exist.** The Sprint 08 migration that created the table also created `enterprise_districts`, which has its own `id` and no tenant link. tenant-svc's district hierarchy, `tenant_service_districts`, has its own `id` and an owning `tenant_id`.
- **Only the sibling table follows the convention.** `enterprise_sis_import_jobs.district_id` is always written as the tenant id (`services/sis-import-job.ts`). That convention is not enforced on connections.

**Now.** The drill-down's SIS query left-joins `tenants` and `tenant_service_districts`. Each row is resolved in this order:

- A `district_id` that is a `tenants.id` belongs to that tenant: `tenantResolution: "tenant"`.
- Otherwise, a `district_id` that is a tenant-svc district belongs to that district's `tenant_id`: `tenantResolution: "district"`.
- Anything else is `tenantResolution: "unresolved"`. Its `tenantId` is `null`.

What each view does with the result:

- **Tenant detail** (`GET /api/platform/integrations/tenants/:tenantId`) selects SIS rows whose `district_id` is the tenant or one of its tenant-svc districts.
- **Provider view** (`GET /api/platform/integrations/providers/:providerId/tenants`) groups only resolved rows by their real tenant. It reports the rest as `unresolvedConnections`; they never appear under an invented tenant.
- **Items** gain `tenantResolution` and `districtId`. Both are additive. LMS rows are always `"tenant"` with `districtId: null`.

**Other reads with the same assumption.**

- The internal SIS-health report (`GET /api/internal/reports/sis-health`) also equated `district_id` with the tenant id. It now counts a connection for the tenant when its `district_id` is the tenant id or one of the tenant's tenant-svc districts.
- The admin-svc fleet read (`GET /api/admin-svc/integrations`) is the one the drill-down copied its status model from. It only aggregates SIS rows per provider and never attributes them to a tenant, so the assumption does not arise there and it is unchanged.

**Test:** `services/integration-svc/src/__tests__/d1-sis-tenant-resolution.test.ts`

- Three SIS connections are created: one keyed by a tenant id, one by a tenant-svc district id, and one by a stray id.
- Each resolved row appears under the right tenant, with the right resolution.
- The stray id is counted and never treated as a tenant. Its tenant-detail URL is a 404.
- The SIS-health report counts the district-mapped connection for its owning tenant.

Provider view:

```json
{
  "contract": "integration-provider-tenants/v1",
  "providerId": "d1sis_mvzaqqmv",
  "kind": null,
  "items": [
    { "tenantId": "2db9f7d8-7b43-40e4-b4ea-3e2e7c9e4acb", "tenantName": "D1 SIS owner", "tenantType": "B2B_DISTRICT", "connections": 1, "statusCounts": { "connected": 1 }, "health": "connected", "freshCount": 0, "staleCount": 0, "neverSyncedCount": 0, "notTrackedCount": 1, "lastSuccessfulSyncAt": null, "lastSyncAt": null, "sourceAsOf": "2026-11-02T13:30:22.580Z" },
    { "tenantId": "53284c97-269d-484e-a2e1-fb82f8b5af19", "tenantName": "D1 SIS direct", "tenantType": "B2B_DISTRICT", "connections": 1, "statusCounts": { "connected": 1 }, "health": "connected", "freshCount": 0, "staleCount": 0, "neverSyncedCount": 0, "notTrackedCount": 1, "lastSuccessfulSyncAt": null, "lastSyncAt": null, "sourceAsOf": "2026-11-02T13:30:22.577Z" }
  ],
  "nextCursor": null,
  "total": 2,
  "unresolvedConnections": 1,
  "truncated": false,
  "staleAfterHours": 26,
  "readAt": "2026-11-02T13:30:22.699Z",
  "sourceAsOf": "2026-11-02T13:30:22.582Z"
}
```

A tenant-detail item for the district-mapped connection:

```json
{
  "connectionId": "fadbf42d-d182-4fd7-84b9-fd6020ae143e",
  "source": "sis",
  "tenantId": "2db9f7d8-7b43-40e4-b4ea-3e2e7c9e4acb",
  "tenantResolution": "district",
  "districtId": "2c4cc9fa-0849-4a25-9b64-026ddf039959",
  "providerId": "d1sis_mvzaqqmv",
  "kind": "sis",
  "status": "active",
  "health": "connected",
  "syncMode": null,
  "connectedAt": "2026-11-02T13:30:22.580Z",
  "lastSuccessfulSyncAt": null,
  "lastSyncAt": null,
  "lastSyncStatus": null,
  "freshness": "not_tracked",
  "updatedAt": "2026-11-02T13:30:22.580Z"
}
```

**Decision: no foreign key.** I did not add one. Production rows of unknown origin could hold `enterprise_districts` ids, and the table has no writer in this repository that a constraint would protect. Resolving at read time is correct for every possible value. A constraint, or a writer that stores the tenant id, should be added together with the first real SIS-connection writer.

## 5. A repeated consent revoke records no second event (identity-svc)

**Before.** `DELETE /api/impersonation/consents/:id` set `revoked_at = COALESCE(revoked_at, now())` and appended `support.consent.revoked` on every call.

**Now.** Inside the transaction, the handler:

1. Locks the consent row (`SELECT … FOR UPDATE`).
2. If `revoked_at` was NULL, sets it and appends the event.
3. Otherwise returns the same 200 with no event.

Ending the consent's impersonation sessions is idempotent (`COALESCE`) and still runs on every call. Concurrent revokes serialize on the row lock, so exactly one of them records the event.

The body gains `alreadyRevoked` and `revokedAt`. Both are additive. Unknown or foreign consents are still a 404.

**Test:** `services/identity-svc/tests/d1-consent-revoke-once.test.ts`. It covers a sequential repeat (three DELETEs, one event, the original `revokedAt` kept), three concurrent DELETEs (one `alreadyRevoked: false`, one event), and a 404 with no event.

First and repeated DELETE:

```json
{ "revoked": true, "id": "78041452-e891-4ed1-8ee3-2dd9c0860ba1", "alreadyRevoked": false, "revokedAt": "2026-11-02T13:31:34.977Z" }
```

```json
{ "revoked": true, "id": "78041452-e891-4ed1-8ee3-2dd9c0860ba1", "alreadyRevoked": true, "revokedAt": "2026-11-02T13:31:34.977Z" }
```

## 6. Project capabilities requires an authenticated caller (learning-svc)

**Before.** `GET /api/learning/projects/capabilities` was the only learning-experience read with no caller check in its handler.

**Now.** The handler calls `callerOf(request)`, the shared helper in `src/lib/learning-experience.ts`, as the other learning-experience reads do. An anonymous request gets the typed 401:

```json
{ "error": { "code": "authentication_required", "message": "sign in to continue", "retryable": false } }
```

Any signed-in principal or internal service caller still reads the catalog.

**Callers.** No real caller is affected; I checked both clients without changing them.

- In the assembled server, the global auth hook (`registerAuthHook`) already refused anonymous requests to this path before the handler ran. It still does, with its own 401 body.
- apps/web reads the route through the BFF (`learningRead` → `viaService`), which sends the session.
- apps/mobile reads it through `lxCall`, whose transport adds `authHeaders()`.

The typed body is what an in-process caller sees when the route is not mounted behind the hook.

**Test:** `services/learning-svc/tests/d1-project-capabilities-auth.test.ts`. It covers the handler-level 401, then PARENT, LEARNER, TEACHER and service callers passing the gate. It also covers the route behind the real hook (anonymous refused; bearer and service token admitted) and a 200 against the real store.

## 7. Impersonation history masks `ip` and `ua` (identity-svc)

**Before.** `GET /api/impersonation/history` returned each session's raw client IP and user agent to every impersonation reviewer.

**Do operators need the raw values?** No:

- The console's history adapters (`apps/platform-admin`: `ImpersonationClient.tsx` `adaptSession` and `server.ts` `adaptImpersonationRows`) read neither field.
- The raw values remain available where an investigation needs them. They are on the `impersonation_sessions` row, and they are in the hash-chained audit events written on start, stop and history reads, which are read under `audit.read`.
- The platform's privacy rules minimise operator-visible personal data. Examples are the content-free operator reads, and the analytics rule that raw values never leave their source.

A list that any impersonation reviewer can page through only needs to tell sessions apart.

**Now.** History rows carry coarse forms in the same keys, with the same `string | null` types:

- `ip` is the client's /24 network for IPv4, or /48 for IPv6. An IPv4-mapped IPv6 address is treated as IPv4. Unparseable input becomes `null` and is never echoed.
- `ua` is the client family from a fixed vocabulary, for example `Chrome on macOS`, `Safari on iOS`, `Mobile app` or `curl`. Anything else is `Other`. There are no versions or device models.

The body gains `clientMasking: { ip: "network_prefix_v4_24_v6_48", ua: "client_family" }`. Stored rows, `/api/impersonation/active` (the actor's own session) and the audit events are unchanged. The helpers are in `services/identity-svc/src/lib/client-masking.ts`.

**Test:** `services/identity-svc/tests/d1-impersonation-history-masking.test.ts`. It covers the helper cases (IPv4, mapped, IPv6 with `::`, brackets with a port, zone ids, forwarded lists, invalid input, and UA families with no digits). It also checks that the route never emits the raw IPv4, the IPv6 host part or the UA string, and that the stored row keeps the raw values.

Excerpt from `GET /api/impersonation/history`:

```json
{
  "id": "imp_3ec1cc42-1e31-45b2-b717-afe5f864e8de",
  "actorId": "admin-1",
  "subjectId": "learner-0",
  "tenantId": "t1",
  "startedAt": "2026-11-01T10:00:00.000Z",
  "endsAt": "2026-11-01T10:15:00.000Z",
  "endedAt": "2026-11-01T10:05:00.000Z",
  "reason": "ticket SUP-2000",
  "allowWrites": false,
  "consentBasis": "GUARDIAN_CONSENT",
  "ip": "203.0.113.0/24",
  "ua": "Chrome on macOS",
  "justificationTicketId": null
}
```

The stored values were `203.0.113.57` and a full Chrome 129 macOS user-agent string. The body also carries `"clientMasking": { "ip": "network_prefix_v4_24_v6_48", "ua": "client_family" }`.

## Tests and typecheck

Every suite ran against `postgres://postgres:postgres@localhost:5432/aivo_r2_5`, using each service's `pnpm run test`. Each service passes `tsc --noEmit`.

| Service | Command | Result |
|---|---|---|
| admin-svc | `pnpm --filter @aivo/admin-svc run test` | 426 tests, 426 pass |
| tutor-svc | `pnpm --filter @aivo/tutor-svc run test` | 1345 tests, 1343 pass, 2 fail (see below) |
| identity-svc | `pnpm --filter @aivo/identity-svc run test` | 831 tests, 831 pass |
| integration-svc | `pnpm --filter @aivo/integration-svc run test` (vitest) | 806 pass, 10 skipped (4 files skipped by their own environment gates), 0 fail |
| learning-svc | `pnpm --filter @aivo/learning-svc run test` | 1029 tests, 1029 pass |

Both tutor-svc failures come from one file, `tests/c05-probe-verify2-fencing.test.ts`:

- Its W1 probe asserts a race through `sleep(150)`. It failed under the load of the full suite, with other worktrees' suites running on the same machine.
- The file then hung on the probe's unresolved model gate, and I stopped it after 50 minutes. That stop is the second failure.
- Run alone afterwards, the file passes, 2 of 2.
- It exercises the turn route's effect fencing, not the agent-ops routes. Its result is the same with or without the D1 change.

No migration was added.
