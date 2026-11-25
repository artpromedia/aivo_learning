# Addendum C6 (WS2) — Platform Admin console reads in admin-svc

Response to the C6 rows of `docs/redesign/backend-handoff-addendum.md` that admin-svc owns. Base: `claude/great-bardeen-kqpn14` @ `316dd5dbe`. Every payload in §Fixtures was produced by the route itself, captured from its test suite running against Postgres 16 on 2026-11-02; arrays are trimmed to their first entries and nothing was hand-written. Where this document differs from the addendum, this document is the published shape.

| C6 row | Route(s) | Status |
|---|---|---|
| AI costs | `GET /api/admin-svc/platform/ai-costs` | Done (filters, cursor, full-window spend by model family). Registry/version mutations: not built here (§AI costs) |
| Moderation | `GET /api/admin-svc/moderation` | Done |
| Audit log | `GET /api/admin-svc/audit-log`, new `GET /api/admin-svc/audit-log/receipts/:operationId` | Done |
| Audit verify | `GET /api/admin-svc/audit-log/verify` | Confirmed and documented; 503 added |
| Compliance | `GET /api/admin-svc/compliance/controls`, new `…/compliance/vendor-risk`, new `…/compliance/vulnerabilities` | Done |
| Exports | — | Not built: the list is owned by data-governance-svc (§Not done) |
| Emails | `GET /api/admin-svc/settings/emails`, new `…/settings/emails/daily` | Done |
| Leads | `GET /api/admin-svc/leads` (+`totals`), new `GET /api/admin-svc/leads/totals` | Done |
| Notifications | new `GET /api/admin-svc/notifications/unread-count` | Done |
| Pad waitlist | `GET /api/admin-svc/pad-waitlist` | Done (status filter not built, §Not done) |
| Security | new `GET /api/admin-svc/security/incidents/summary` | Done |
| Deployments | `GET /api/admin-svc/platform/deployments`, typed `launchScope`, new `…/:id/history`, new `…/:id/device-signal` | Done |
| Jobs | `POST /api/admin-svc/jobs/:jobName/run-now`, new `GET /api/admin-svc/jobs/run-requests` | Done (migration 0372) |
| Item bank | new `GET /api/admin-svc/domain-items/summary` | Done |
| Provision | — | Not built (§Not done) |

## Conventions shared by every changed route

**Session scope.** Actor and role come from the verified bearer token only. No route reads a tenant, actor or role from the query or body for authorization. Platform routes stay in the platform namespace (`requirePlatformActor` runs first) and keep their per-route permission or capability.

**Typed 403s.** The shared guards now add a `code` to their existing 403 bodies. This is additive; the other fields are unchanged.

| Guard | 403 body |
|---|---|
| `requirePermission` (wire permission) | `{error:"forbidden", code:"permission_required", required_permission}` |
| `requireCapability` / `requireAnyCapability` | `{error:"forbidden", code:"capability_required", required_capability, reason}` |
| platform.ts `requireAdmin` (notifications) | `{error:"Platform access required", code:"platform.forbidden"}` |
| leads `requireLeadAccess` | `{error:"forbidden", code:"lead_access_forbidden", required_role}` |
| namespace wall (unchanged) | `{error:"platform_namespace_forbidden", code:"platform.forbidden", role}` |

**Fail closed.** A read that cannot reach its store answers `503 {"error":"temporarily_unavailable","code":"temporarily_unavailable","retryable":true}`. Before this change most of these routes had no error handling, so a store failure surfaced as a Fastify 500. The deployment routes keep their programme envelope: `503 {"error":{"code":"temporarily_unavailable","message":…,"retryable":true}}`.

**Validation.** Malformed query values are `422 {"error":"validation","code":"invalid_<field>"}`, with `allowed` listed for enums. On deployments the same codes come in the programme envelope. A malformed cursor is always `422 invalid_cursor`; it never silently restarts at page one.

**Cursors.** Every new list uses an opaque base64url keyset cursor: send `cursor`, read `nextCursor` (`null` on the last page). Timestamp keysets compare at millisecond precision, with the row id as tie-break, so pages never skip or repeat rows. The tests seed rows that share a millisecond to prove this. Lists that already had a page-size parameter keep it: `size` on the audit log and the email grid, `page`/`perPage` on moderation, `page`/`pageSize` on leads.

**Freshness.** Every changed read returns `readAt`. Reads that return derived aggregates also return `sourceAsOf`: the newest source row the aggregate covered, or `null` when it covered none.

**Additive only.** No existing field was removed, renamed or re-typed. There are two deliberate contract tightenings on writes, both requested by the addendum: `launchScope` validation (§Deployments) and run-now refusing to dispatch when its lifecycle row cannot be written (§Jobs).

## AI costs — `GET /api/admin-svc/platform/ai-costs`

**Auth:** `ai:read` (unchanged).

**New query parameters**
- `cursor`: the keyset for the event list.
- `q`: matches provider, model, tutor key or tenant name.
- Type filters: `provider`, `modelFamily`, `tutorKey`, `tenantId`.
- `days`: 1–90, default 1. It sets the window of the spend aggregate.
- `limit` keeps its legacy clamp (1–100, default 50).

Invalid values return 422 with one of these codes: `invalid_days`, `invalid_q`, `invalid_provider`, `invalid_modelFamily`, `invalid_tutorKey`, `invalid_tenant_id` or `invalid_cursor`.

**New response fields**
- `events[].modelFamily` and `events[].tutorKey`.
- `eventsNextCursor` and `limit`.
- `filters`: echoes the filters applied.
- `spendByModelFamily`: `{windowStart, windowEnd, days, basis, familyRule, totalEstimatedCostUsd, requestCount, families[{family, provider, requestCount, estimatedCostUsd, unpricedRequests, inputTokens, outputTokens, models[]}], sourceAsOf}`.
- `modelRegistry` (see below), `readAt` and `sourceAsOf`.

**How spend by model family is computed.** It is one `GROUP BY` in SQL over every `ai_usage_log` row in `[windowStart, windowEnd)` that matches the same filters as the event list. It is never computed from the event sample: the test sets `limit=1` and still aggregates all five events in the window. The family of a model is the lowercased model id with a trailing release date (`-YYYYMMDD`, `-YYYY-MM-DD` or `@YYYYMMDD`) or `-latest` removed. The response states this rule in `familyRule`, and the same rule backs the `modelFamily` filter. `unpricedRequests` counts the rows with no `estimated_cost_usd`. Those rows add nothing to the spend and are never counted as $0 of real spend.

**Unchanged.** `summary` and `tenants` keep their 24-hour, all-tenant contract. The filters do not apply to them.

**Model registry and version mutations: not built here.** Registry tables do exist in `packages/db`: `rai_models` and `rai_model_versions` (written by responsible-ai-svc) and `base_model_registry` (the model-program registry, governed by the `model_program.*` capabilities and written by model-serving-svc). admin-svc has no registry table of its own and no registry write. Adding a second write path here would split ownership of those tables. The response says so in `modelRegistry: {state:"not_owned_here", reason}`. The mutation contract belongs to those services.

## Moderation — `GET /api/admin-svc/moderation`

**Auth:** `content.manage` (unchanged).

**New query parameters**
- `cursor` and `limit` (1–200, default 25). Sending either one switches the route to keyset mode.
- `q`: matches flag reason, content, content type, tutor SKU or model.
- `sort`: one of `createdAt:desc` (the default), `createdAt:asc`, `flagConfidence:desc` or `flagConfidence:asc`.

**Offset mode still works.** Without `cursor` or `limit`, `page`/`perPage` behave as before. Every response now also carries `nextCursor`, so a client can switch to keyset paging from any page.

**Keyset.** The sort key, then `created_at` (ms), then `id`. A null confidence sorts as -1. A cursor carries the sort it was minted under, so reusing it under another sort is 422.

**New response fields**
- `limit`, `nextCursor`, `sort` and `q`.
- `totals: {all, byStatus:{PENDING, APPROVED, REJECTED, ESCALATED, LOW_CONFIDENCE}, scope:"global"}`, counted over the whole log. These counts do not change with the page or the filters.
- `readAt`.

`total` keeps counting the current filter.

**New validation.** Unknown `status` values are now 422 `invalid_status`. Before, they reached the enum cast and returned a 500. `sort`, `tenantId`, `from`, `to`, `cursor` and `limit` are also validated.

## Audit log — `GET /api/admin-svc/audit-log`

**Auth:** `audit:read` (unchanged). The route is in the shared namespace, as before.

**New query parameters**
- `tenantId`: must be a UUID, else 422 `invalid_tenant_id`.
- `result`: `success`, `failure` or `partial`, else 422 `invalid_result`.
- Malformed `from` / `to` are now 422 `invalid_from` / `invalid_to`.

**`outcome` on every row.** Every row now carries `outcome` (`success | failure | partial`) and `outcomeSource`, which names the rule that decided it. The outcome is computed in SQL, so the `result` filter, `total` and the rows always agree. The rules apply in this order:
1. `receipt`: the row's id is an `operation_receipts.audit_ref`. The receipt's `result` decides: `ok` is success, `partial` is partial, `blocked` and `error` are failure.
2. `details`: the writer recorded `details.outcome` or `details.result`. `ok`, `success` and `succeeded` are success; `partial` is partial; `failure`, `failed`, `error`, `denied`, `refused` and `blocked` are failure.
3. `action`: the action name matches `fail`, `denied` or `refused`. The outcome is failure.
4. `recorded`: otherwise success. The row records an action that happened.

**Receipt link.** Every row also carries `receipt: {operationId, result, href} | null`. The link is set when an `operation_receipts` row has `audit_ref` equal to the row's id; `runAdminOperation` writes that link for every receipted mutation.

**Envelope.** The envelope adds `readAt` and `filters`. `rows`, `nextCursor`, `prevCursor`, `total`, `offset` and `asOf` are unchanged.

**New: `GET /api/admin-svc/audit-log/receipts/:operationId`** is the platform-scope target of `receipt.href`.
- **Auth.** It needs the same `audit:read` permission. The audit log already shows cross-tenant audit rows to that permission, and this route reads the receipt behind one of them.
- **Delivery.** Tenant-owned receipts are read through `getAdminOperationReceipt`, so delivery state is recomputed live from the outbox, exactly as the tenant read does.
- **Errors.** Unknown id: 404 `receipt_not_found`. Store failure: 503.
- **Why a new route.** The existing `GET /admin/receipts/:operationId` sits in the enterprise namespace, which platform staff cannot reach.

**Index.** Migration 0371 adds `operation_receipts(audit_ref)` for the correlated receipt lookup and `admin_audit_log(tenant_id, seq)` for tenant-filtered pages.

## Audit verify — `GET /api/admin-svc/audit-log/verify`

**Who can call it, from the code.**
- **Guard.** The route is registered in the shared namespace and gated by `capabilityPreHandler("audit.read")` (`src/routes/audit-verify.ts`). That runs `decidePlatformCapability`, which fails closed.
- **Allowed.** Only platform-family roles whose baseline holds `audit:read`: PLATFORM_ADMIN, DEVOPS, ENGINEERING and SECURITY. A narrowed token is allowed only if its explicit permission bag names `audit:read`.
- **Refused, with the typed 403 `capability_required`:** SALES, MARKETING, CUSTOMER_CARE, SUPPORT, FINANCE and every customer role. Impersonation tokens and empty (revoked) bags are refused too.
- **Tests.** `tests/ws2-compliance-security.test.ts` pins this matrix: four roles reach the handler, and seven roles get 403. `tests/platform-capability-authz.test.ts` already covered revoked bags and impersonation.

**Is it safe for platform staff?** On disclosure, yes. The body is `{ok, chains:[{table, totalRows, chainStartSeq, lastVerifiedSeq, brokenAtSeq, ok}]}` plus the new `readAt`. It holds counts, sequence numbers and booleans only: no row content, actor, tenant id or hash.

On cost, there is a caveat that is not fixed here. `verifyChain` loads every row of `audit_events`, `admin_audit_log` and `district_activity_log` into memory on each call, with no bound or cache. Any `audit.read` holder can trigger three full-table reads. Before this route is added to the Platform Admin allowlist, it should be bounded: verify incrementally from a stored checkpoint, rate-limit it, or run it as a job whose result the page reads. I did not change the algorithm.

**Changed here.** A store failure now returns 503 instead of a 500, and the body gains `readAt`. The apps/** allowlist was not edited.

## Compliance

**`GET /api/admin-svc/compliance/controls`** (`compliance.read`, unchanged).
- **New query parameters.** `category` (`Auth | Access | Network | Encryption | Audit | Scanning`) and `evidenceState` (`configured | observed | verified | stale | unknown`). Each takes a comma-separated list. An unknown value is 422 `invalid_category` / `invalid_evidence_state`.
- **New response fields.** `controls` is filtered. `summary` stays over every control, as before. `matched` counts the filtered list, `filters` echoes the request, and `readAt` is added.

**Vendor-risk and vulnerability findings.** These have a data source: the Security register tables `security_vendors` and `security_vulnerabilities`. The Security console already reads them. So I built two compliance reads over them rather than returning `not_configured`.

**AuthZ policy:** both reads require `security.read`, the source's own authority (PLATFORM_ADMIN, DEVOPS, ENGINEERING, SECURITY). `compliance.read` alone does not widen access to the vendor and vulnerability register. FINANCE holds `compliance.read` but not `security.read`, so it gets `403 capability_required` (`required_capability:"security.read"`). If product wants FINANCE to see these findings, that is a capability-matrix decision in `packages/security`, not a route change.

**`GET /api/admin-svc/compliance/vendor-risk`**
- **Query.** `cursor`, `limit` (1–200, default 50), `riskTier` (`tier1|tier2|tier3`), `approved` (`true|false`) and `q` (vendor name).
- **Order.** By `(name, id)`.
- **Response.** `{state: "empty"|"available", items[], nextCursor, limit, totals, filters, readAt, sourceAsOf}`.
- **Totals.** `totals` covers the whole register, independent of page and filters. It has `vendors`, `approved`, `unapproved`, `byRiskTier`, `processesLearnerData`, `learnerDataWithoutDpa`, `reviewOverdue` and `reviewOverdueRule`. A vendor's review is overdue when its last review is more than 365 days old.

**`GET /api/admin-svc/compliance/vulnerabilities`**
- **Query.** `cursor`, `limit`, `severity` (a comma list of `low|medium|high|critical`), `status` (a comma list of `open|triaged|fixed|wontfix`) and `q` (title, CVE or component).
- **Order.** Newest `discovered_at` first.
- **Totals.** `totals` covers the whole register: `vulnerabilities`, `byStatus`, `openBySeverity` (where open means `open` or `triaged`) and `oldestOpenDiscoveredAt`.

## Emails — `GET /api/admin-svc/settings/emails`

**Auth:** `platform.read` (unchanged).

**Template filter and sort.** The new `template` parameter takes an alias, or `none` for raw sends; a malformed value is 422 `invalid_template`. `templateAlias` is a new sort key (`sort=templateAlias:asc|desc`). The shared `keysetEnvelope` gained an opt-in `coalesce` per sort key, so a nullable sort column still gives a total keyset order; a null boundary used to compare ids only. Other grids are unaffected: the option is off unless a route sets it.

**Response.** The response adds `filters` and `readAt`. `counts` stays over the whole outbox. A store failure is now 503.

**New: `GET /api/admin-svc/settings/emails/daily`** (`platform.read`).
- **Query.** `days` (1–90, default 14) and an optional `template`.
- **Response.** `{days:[{day, total, byStatus:{pending, sending, sent, failed, dead_letter, bounced, complained, superseded}, failed}], range:{from, to, days, bucket:"UTC day of created_at"}, filters, readAt, sourceAsOf}`.
- **Computation.** One SQL `GROUP BY` over every outbox row in the window. Days with no rows are zero-filled. `failed` sums `failed`, `dead_letter`, `bounced` and `complained`, which is the grid's Failed tab.

## Leads

**`GET /api/admin-svc/leads`.** The list adds `totals` and `readAt`.
- **Totals.** `totals` is `{all, assignedToMe, unassigned, byStatus, byOwner:[{ownerId, ownerEmail, count}], otherOwners, scope:"queue"}`. It covers the whole lead queue and does not change with the page or the filters. `byOwner` lists the 50 largest owners; `otherOwners` is the remainder.
- **assignedToMe.** It is computed from the caller's own id in the verified token.
- **Filtered totals.** `total` keeps counting the current filter. For "assigned to me within this view", send `owner=me` and read `total`.
- **New route.** `GET /api/admin-svc/leads/totals` returns the same totals without a page, for KPI tiles.
- **Auth.** PLATFORM_ADMIN or SALES (unchanged). The admin-svc owner route policy answers first: the 403 carries `code:"platform.forbidden"` and `required_roles` (a platform role without the route's permission gets `code:"permission_required"` and `required_permission`). A store failure is 503.

## Notifications — `GET /api/admin-svc/notifications/unread-count`

**Auth.** The same platform-role guard as the feed.

**Response.** `{unreadCount, bySource:{incidents, audit}, exact:true, basis, readAt, sourceAsOf}`.

**What "exact" means.** The count is exact over the same feed the list serves, not capped at the list's 50-item page. That feed is:
- open incidents among the 30 most recently detected;
- plus the 60 most recent audit events (operator notification-state events excluded);
- minus this operator's dismissals.

The count applies the operator's own read state. The feed itself is bounded by those source windows: an item outside them cannot appear in the bell, so it is not counted. `basis` states this in the payload.

**Failure.** If any source is degraded, or the read-state table cannot be read, the count would not be exact. The route then answers 503 with `degraded:[…]` rather than a number. The list route keeps its own behaviour.

## Pad waitlist — `GET /api/admin-svc/pad-waitlist`

**Auth:** `billing:read` (unchanged).

**New query parameters**
- `q`: email, first or last name, organization or country. Emails stay masked in the output, even when matched.
- `plan`: `free` or `deposit`. A sign-up counts as a deposit when it has a reservation or its plan is `deposit`.
- `country`.
- `color`: the displayed color, i.e. the preferred color, else the reservation color.
- `cursor` and `limit`. The default and maximum are both 1000, the old fixed cap.

**New response fields.** `matched` (rows matching the filters, independent of the page), `nextCursor`, `limit`, `filters`, `state` and `readAt`. `kpis` and `colorMix` stay global.

**`state` values.**
- `available`, or `empty` when there are no sign-ups.
- `not_configured`, with a `reason`, when the web-owned tables are missing. Before, this returned an all-zero view that looked identical to "empty".

**Failure.** A store failure is now 503 instead of a 500.

## Security — `GET /api/admin-svc/security/incidents/summary`

**Auth:** `security.read`.

**The explicit range.** "Resolved (90 days)" is now a server count over a range the response echoes:
- `days`: 1–366, default 90, ending now; or
- `from` / `to`: ISO timestamps, `from` inclusive and `to` exclusive (`to` defaults to now).

Sending both forms, or a range whose end is not after its start, is 422 `invalid_range`.

**What counts as resolved.** An incident counts when its status is `resolved` or `post_mortem` AND its `resolved_at` falls in the range. The status condition matters: a reopened incident keeps a stale `resolved_at`, because nothing clears it on reopen, and the test proves such an incident is not counted.

**Response.** `{resolved:{count, range:{from, to, days|null}, basis}, open:{count, bySeverity}, readAt}`. The open count is current state; no range applies to it.

## Deployments — `/api/admin-svc/platform/deployments`

**Auth.** Reads need `tenants.read` or `tenants.manage`; writes need `tenants.manage` (all unchanged). Errors keep the F7 programme envelope `{error:{code, message, retryable, fields?}}`.

**List.**
- **New query parameters.** `q` matches the school contact's name or email, the tenant name or the school name. `cursor` and `limit` (default and maximum 200, the old cap) page newest first by `(created_at, id)`.
- **New response fields.** `nextCursor`, `limit`, `filters` and `readAt`. A store failure is 503.

**Typed config: `launchScope` is the `launch-scope.v1` contract** (`src/lib/school-deployments/launch-scope.ts`).
- **Fields (all optional).** `subjects[]`, `gradeBands[]`, `grades[] | "all"`, `learnersPlanned` (an integer from 0 to 1,000,000), `language` (a BCP 47-style tag), `accommodations[]` and `contentScopeKey`.
- **On write** (create and patch): an unknown key or a wrong type is a field issue in `400 VALIDATION`, one issue per problem. From now on nothing untyped is stored.
- **On read:** every deployment view adds `launchScopeConfig`, the typed projection. It lists `unrecognizedKeys` that a pre-contract row stores and `invalidFields` whose stored value fails validation, so legacy rows are visible rather than dropped. The raw `launchScope` stays on the wire, unchanged.
- **Breaking-change check.** Every shape I found in the frontend and the tests is valid under v1: `{grades:["4"]}`, `{grades:"all"}`, and `{subjects, gradeBands, learnersPlanned, language, accommodations}`.

**New: `GET /:id/history`** (deployment audit history).
- **Content.** The `admin_audit_log` rows this route family wrote for the deployment and its milestones, tasks and reviews, newest first. The keyset is `seq` (`limit` 1–200, default 50).
- **Each event.** `{id, seq, at, action, actor:{id, email, role}, onBehalfOfId, resource:{type, id}, operationId, details}`. `operationId` links the event to its receipt. Correlation and impersonation bookkeeping keys are lifted out of `details`.
- **Errors.** An unknown deployment is 404 `DEPLOYMENT_NOT_FOUND`.

**New: `GET /:id/device-signal`** (a device signal with provenance).
- **Source.** Device enrollments are owned by apps/web (the `devices` table, read-only here). admin-svc already reaches that database through `WEB_DATABASE_URL` for Focus Ops, and this read counts the tenant's devices there.
- **Response.** `{deploymentId, schoolId, device, readAt}`. `device` is one of two shapes:
  - `{state:"available", scope:"tenant", tenantId, total, seenLast7Days, byStatus, lastSeenAt, provenance:{source, database, readAt, note}}`;
  - `{state:"not_configured", reason}`, when `WEB_DATABASE_URL` is unset or the web database has no `devices` table.
- **Scope.** The scope is the tenant, never the campus. The web `devices` table has no school column, so a per-school number would be invented, and `provenance.note` says so.
- **Errors.** A failed read is 503.
- **Not changed.** The existing `devices_ready` milestone still reads `unavailable` and must still be attested. Wiring this signal into milestone observation is a separate decision.

## Jobs — explicit run lifecycle (migration 0372)

The runner can observe the outcome. The owning service's `/internal/jobs/:jobName/run-now` runs one tick synchronously and returns `ran`, `reason` and the job's own `outcome.status`. The default requester used to drop that outcome; it now keeps it as `jobOutcome`.

**`POST /api/admin-svc/jobs/:jobName/run-now`** (`jobs.manage`) persists a `job_run_requests` row through these states:

| State | When |
|---|---|
| `requested` | Written before anything is dispatched. If it cannot be written, the run is refused with 503 and nothing is dispatched. |
| `running` | Set (with `started_at`) immediately before dispatch. The test proves the requester sees `running` in the store. |
| `succeeded` | The tick ran and the job reported `ok`. |
| `failed` | The tick ran and reported `failed` or `partial`, or the dispatch failed (configuration, transport or a service error). `error` is stored. |
| `cancelled` | The scheduler declined to run (`not-leader`, `lock-lost`, `stopped`). `reason` is stored. |
| `unknown` | The service answered `ran` without an outcome. This state was added to the requested five so a missing outcome is never called success. |

**Response.** The run-now response, including the 502, gains `runRequest`. The existing fields are unchanged.

**If admin-svc stops mid-dispatch.** The row stays `running`. Reads then flag `stale:true` once it is older than 15 minutes, rather than inventing a terminal state.

**New: `GET /api/admin-svc/jobs/run-requests`** (`jobs.read`).
- **Query.** `jobName`, `state` (a comma list), `cursor` and `limit` (1–200, default 50).
- **Response.** Items newest first, plus `states`, `filters` and `readAt`.

## Item bank — `GET /api/admin-svc/domain-items/summary`

**Auth:** `content.manage`, like every item-bank route.

**Response.** `{state, totals:{draft, in_review, approved, retired, total, unrecognizedStatus}, bySchema:[{schema, draft, in_review, approved, retired}], basis, readAt, sourceAsOf}`.

**Computation.** Aggregated in SQL over every `domain_items` row; each item version counts once. The summary reads the shared table learning-svc owns directly, and reads only status, schema and timestamps: no payload or answer key. The other item-bank routes still proxy to learning-svc.

## Not done, and why

- **Exports list.** There is no platform exports list in admin-svc. The console reads `GET /api/governance/exports`, served by data-governance-svc (`services/data-governance-svc/src/routes/export-jobs.ts`), which is WS3's scope. The cursor and status/dataset filters belong there.
- **Provision: a read-only operator grant and read contract.**
  - The Provision wizard makes exactly one backend call, `createPilot` (identity-svc `POST /api/admin/pilots`). admin-svc serves no provisioning read to wire a view-only permission to.
  - Adding a wire permission to `packages/security` would also need identity-svc role baselines and token bags (WS3), plus the platform-admin RBAC map (`apps/platform-admin/src/lib/rbac/roles.ts`), which is out of scope.
  - My recommendation is to map the console's read level to the existing `tenants.read` capability (`tenant:read`). SALES, MARKETING, CUSTOMER_CARE, SUPPORT, FINANCE and DEVOPS already hold it. Writes stay on `tenants.manage` plus step-up. This needs no new permission.
  - If a separate grant is still wanted, it should be added in `packages/security` together with the identity-svc provisioning reads it gates.
- **AI model registry and version mutation contract.** See §AI costs: the tables exist but are owned elsewhere.
- **Pad waitlist `status` filter.** A row's status is derived in TypeScript (`derivePadDepositState`) from reservation and refund states. Filtering it after paging would break the cursor's exhaustiveness, and porting the derivation into SQL would duplicate a contract owned by `@aivo/admin-contracts`. Not built.
- **Audit-verify cost.** Documented above, not changed.

## Pre-existing issues seen, not changed

- Pad-waitlist `rows[].createdAt` is the driver's text form of a `timestamptz` (for example `"2026-11-02 10:34:53.454+00"`), not ISO 8601. It is visible in the fixture. Normalizing it changes an existing field's format, so I left it for the client owner to decide.
- The AI-costs `tenants` summary calls ai-svc once per tenant for the budget snapshot. On the test database that is 154 calls, made in parallel. It is unchanged.
- `GET /api/admin-svc/audit-log/verify` loads all audit rows (see above).

## Migrations

| # | File | What |
|---|---|---|
| 0371 | `0371_ws2_console_read_indexes.sql` | Indexes `operation_receipts(audit_ref)`, `admin_audit_log(tenant_id, seq)` and `ai_usage_log(created_at, id)`. Additive and idempotent. |
| 0372 | `0372_ws2_job_run_requests.sql` | Creates the `job_run_requests` table, with a state CHECK constraint and two indexes. |

Both have hand-written downs in `drizzle/down/`. 0372 (job_run_requests) down is destructive, so it is listed in `destructive-exports.json`, which exports the rows first. Both are journaled; the integrator renumbered them from 0372/0373 to 0371/0372 (idx 371 and 372) so they follow WS1's 0369/0370. I applied both to `aivo_ws2`. I also ran each down then up inside a rolled-back transaction, and ran `schema-migration-parity.test.ts` with `AIVO_TEST_DATABASE_URL=aivo_ws2`; it passed. `packages/db` was rebuilt.

## Tests

The new suites, all in `services/admin-svc/tests/`:
- `ws2-audit-log`
- `ws2-moderation`
- `ws2-ai-costs`
- `ws2-compliance-security`
- `ws2-notifications-unread`
- `ws2-leads-pad`
- `ws2-emails`
- `ws2-deployments`
- `ws2-jobs`
- `ws2-item-bank`

Shared helpers are in `ws2-helpers.ts`: a fixture capture, a throwing db and a token helper.

**What they cover.** For each changed route, the suites test:
- every new filter;
- cursor pages, which must be disjoint and exhaustive (including rows sharing a millisecond);
- totals that do not change with the page or the filters;
- typed 403s and 422s;
- 503 when the store is down.

**Existing tests updated.** Four existing test files pinned exact bodies that are now additively extended, and I updated their assertions:
- the capability 403 body, in `content-sufficiency-routes`, `school-deployments` and `platform-capability-authz`;
- the run-now requester's `jobOutcome`, in `internal-jobs-auth`.

**Full run.** The full admin-svc suite (`node --test --import tsx tests/*.test.ts`, `DATABASE_URL=…/aivo_ws2`) ran 403 tests: 403 passed, 0 failed. `npx tsc --noEmit -p services/admin-svc` is clean.

## Fixtures

Each block is a real response from a test run (2026-11-02). Ids and markers are the test's own. Arrays are trimmed to their first one or two entries.

#### `GET /api/admin-svc/audit-log?tenantId=…&size=2`

`200`:

```json
{
  "rows": [
    {
      "id": "916b24e3-2e8b-41b2-a925-7be7bbd72008",
      "seq": 571,
      "action": "ws2aud1793619271816.policy.apply",
      "actorId": "c6a10000-3333-4000-8000-0000000000c1",
      "actorEmail": "ws2-audit@aivo.dev",
      "actorRole": "PLATFORM_ADMIN",
      "onBehalfOfId": null,
      "resourceType": "ws2_test",
      "resourceId": "ws2aud1793619271816",
      "details": {
        "marker": "ws2aud1793619271816"
      },
      "ipAddress": null,
      "userAgent": null,
      "tenantId": "c6a10000-1111-4000-8000-0000000000a1",
      "prevHash": "8cf1ce84e73434c748a74ddd767654d0776caaa367a844af34f0cc632b28a593",
      "hash": "46689d0c4ad8ea13cfe6028b8a7d4af6e7aef86d3b5733ff4d6ad02c5bf7a938",
      "createdAt": "2026-11-02T11:34:31.910Z",
      "outcome": "failure",
      "outcomeSource": "receipt",
      "receipt": {
        "operationId": "ws2aud1793619271816-error",
        "result": "error",
        "href": "/api/admin-svc/audit-log/receipts/ws2aud1793619271816-error"
      }
    }
  ],
  "nextCursor": "eyJzZXEiOjU3MCwiZGlyIjoibmV4dCJ9",
  "prevCursor": null,
  "total": 6,
  "offset": 1,
  "hiddenColumns": [],
  "missingSources": [],
  "asOf": "2026-11-02T11:34:32.015Z",
  "readAt": "2026-11-02T11:34:32.015Z",
  "filters": {
    "tenantId": "c6a10000-1111-4000-8000-0000000000a1",
    "result": null
  }
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "permission_required",
  "required_permission": "audit:read"
}
```

#### `GET /api/admin-svc/audit-log/receipts/:operationId`

`200`:

```json
{
  "operationId": "ws2aud1793619271816-ok",
  "tenantId": "c6a10000-1111-4000-8000-0000000000a1",
  "actionKey": "ws2.test",
  "auditRef": "924e82ce-f4ff-4211-aca3-1872a6105a29",
  "auditStatus": "confirmed",
  "persistenceStatus": "committed",
  "deliveryStatus": "none",
  "retryable": false,
  "createdAt": "2026-11-02T11:34:31.933Z",
  "receipt": {
    "result": "ok",
    "delivery": {
      "failed": 0,
      "queued": 0,
      "accepted": 0,
      "retryable": false
    },
    "actionKey": "ws2.test",
    "operationId": "ws2aud1793619271816-ok"
  },
  "readAt": "2026-11-02T11:34:32.049Z"
}
```

`404`:

```json
{
  "error": "not_found",
  "code": "receipt_not_found"
}
```

#### `GET /api/admin-svc/audit-log/verify`

`403`:

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "audit.read",
  "reason": "missing_permission"
}
```

`503`:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

#### `GET /api/admin-svc/moderation?q=…&sort=flagConfidence:desc&limit=3`

`200`:

```json
{
  "items": [
    {
      "id": "4cc8b79e-22aa-4578-aed6-0b86a20b8e0a",
      "tenantId": null,
      "learnerId": null,
      "sessionId": null,
      "contentType": "tutor_reply",
      "content": "content 6",
      "flagReason": "ws2mod1793619292505-pii",
      "flagConfidence": "0.700",
      "gateResults": null,
      "tutorSku": "ws2-tutor",
      "modelUsed": null,
      "status": "LOW_CONFIDENCE",
      "reviewedBy": null,
      "reviewedAt": null,
      "reviewNotes": null,
      "createdAt": "2026-11-02T10:34:58.505Z"
    }
  ],
  "page": 1,
  "perPage": 3,
  "total": 7,
  "limit": 3,
  "nextCursor": "eyJzIjoiZmxhZ0NvbmZpZGVuY2U6ZGVzYyIsImsiOjAuNSwidCI6IjIwMjYtMTEtMDJUMTA6MzQ6NTYuNTA1WiIsImlkIjoiYTU5YTY2M2MtMDU4MS00MjkwLTlmNzgtMmQyNjkyNDNmNDgzIn0",
  "sort": "flagConfidence:desc",
  "q": "ws2mod1793619292505",
  "totals": {
    "all": 7,
    "byStatus": {
      "PENDING": 3,
      "APPROVED": 1,
      "REJECTED": 1,
      "ESCALATED": 1,
      "LOW_CONFIDENCE": 1
    },
    "scope": "global"
  },
  "readAt": "2026-11-02T11:34:52.614Z"
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "content.manage",
  "reason": "missing_permission"
}
```

#### `GET /api/admin-svc/platform/ai-costs?tutorKey=…&limit=1`

`200`:

```json
{
  "summary": {
    "totalEstimatedCostUsd24h": 0.061,
    "requestCount24h": 4,
    "activeTenants24h": 1,
    "warningTenants": 0,
    "overCapTenants": 0,
    "trackedTenants": 154,
    "budgetsAvailable": 0
  },
  "tenants": [
    {
      "tenantId": "70ca41be-f129-4979-9ac6-c68333c87629",
      "tenantName": "0000-seat-1793616921252-c866",
      "tenantType": "B2B_DISTRICT",
      "requestCount24h": 0,
      "estimatedCostUsd24h": 0,
      "inputTokens24h": 0,
      "outputTokens24h": 0,
      "avgLatencyMs24h": 0,
      "budget": {
        "budgetAvailable": false,
        "tenantId": "70ca41be-f129-4979-9ac6-c68333c87629",
        "day": null,
        "spendCents": null,
        "spendUsd": null,
        "warnCents": null,
        "warnUsd": null,
        "capCents": null,
        "capUsd": null,
        "completionCount": null,
        "blockedCount": null,
        "warned": false,
        "exceeded": false,
        "error": "INTERNAL_SERVICE_TOKEN not configured"
      }
    }
  ],
  "events": [
    {
      "id": "1ef49009-1557-431a-8a87-a90f355840fd",
      "provider": "anthropic",
      "model": "claude-3-5-sonnet-20241022",
      "modelFamily": "claude-3-5-sonnet",
      "tutorKey": "ws2ai1793619268628",
      "inputTokens": 100,
      "outputTokens": 50,
      "latencyMs": 300,
      "estimatedCostUsd": "0.010000",
      "learnerId": "c573b637-93e9-4c35-834e-51ad8fdff7ac",
      "tenantId": "c6c10000-1111-4000-8000-0000000000a1",
      "tenantName": "WS2 AI Tenant",
      "createdAt": "2026-11-02T11:29:28.689Z"
    }
  ],
  "eventsNextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxMToyOToyOC42ODlaIiwiaWQiOiIxZWY0OTAwOS0xNTU3LTQzMWEtOGE4Ny1hOTBmMzU1ODQwZmQifQ",
  "limit": 1,
  "filters": {
    "q": null,
    "provider": null,
    "modelFamily": null,
    "tutorKey": "ws2ai1793619268628",
    "tenantId": null
  },
  "spendByModelFamily": {
    "windowStart": "2026-11-01T11:34:28.706Z",
    "windowEnd": "2026-11-02T11:34:28.706Z",
    "days": 1,
    "basis": "all ai_usage_log events in [windowStart, windowEnd) matching the filters, aggregated in SQL",
    "familyRule": "lowercase(model) with a trailing release date (-YYYYMMDD, -YYYY-MM-DD, @YYYYMMDD) or -latest removed",
    "totalEstimatedCostUsd": 0.061,
    "requestCount": 5,
    "families": [
      {
        "family": "claude-3-5-sonnet",
        "provider": "anthropic",
        "requestCount": 3,
        "estimatedCostUsd": 0.06,
        "unpricedRequests": 0,
        "inputTokens": 300,
        "outputTokens": 150,
        "models": [
          "claude-3-5-sonnet-20240620"
        ]
      }
    ],
    "sourceAsOf": "2026-11-02T11:29:28.689Z"
  },
  "modelRegistry": {
    "state": "not_owned_here",
    "reason": "Model registry and version mutations are owned by model-serving-svc (model_program.* capabilities) and responsible-ai-svc (rai_models); admin-svc exposes no registry write."
  },
  "readAt": "2026-11-02T11:34:28.706Z",
  "sourceAsOf": "2026-11-02T11:29:28.689Z"
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "permission_required",
  "required_permission": "ai:read"
}
```

#### `GET /api/admin-svc/compliance/controls?category=Auth,Audit&evidenceState=configured`

`200`:

```json
{
  "controls": [
    {
      "id": "step-up-enforcement",
      "label": "Step-up auth required for sensitive operations",
      "category": "Auth",
      "status": "fail",
      "evidenceState": "configured",
      "evidence": "STEP_UP_AUTH=false; 5 routes declared (PUT /api/admin/users/:id, DELETE /api/admin/users/:id, POST /api/admin/users/:id/reset-password, PUT /api/admin/tenants/:id, POST /api/admin/impersonate). Configuration indicator only — verification requires a fresh enforcement test receipt.",
      "runbook": "https://github.com/aivo/aivo/blob/main/docs/runbooks/step-up.md",
      "lastCheckedAt": "2026-11-02T11:34:34.698Z"
    },
    {
      "id": "audit-immutable",
      "label": "Audit log entries append-only / hash-chained",
      "category": "Audit",
      "status": "fail",
      "evidenceState": "configured",
      "evidence": "AUDIT_IMMUTABLE=false. Configuration indicator only — run the audit chain verification (audit-verify) for verified evidence.",
      "runbook": "https://github.com/aivo/aivo/blob/main/docs/runbooks/audit-immutability.md",
      "lastCheckedAt": "2026-11-02T11:34:34.698Z"
    }
  ],
  "summary": {
    "pass": 1,
    "fail": 5,
    "unknown": 2,
    "warn": 2
  },
  "generatedAt": "2026-11-02T11:34:34.698Z",
  "matched": 2,
  "filters": {
    "category": [
      "Auth",
      "Audit"
    ],
    "evidenceState": [
      "configured"
    ]
  },
  "readAt": "2026-11-02T11:34:34.698Z"
}
```

#### `GET /api/admin-svc/compliance/vendor-risk?q=…&limit=2`

`200`:

```json
{
  "state": "available",
  "items": [
    {
      "id": "8d3accac-8e78-43a5-8e17-5da5294a702e",
      "name": "ws2sec1793619274791-a",
      "category": "other",
      "riskTier": "tier1",
      "approved": true,
      "processesLearnerData": true,
      "dpaSigned": false,
      "dataResidency": "",
      "lastReviewedAt": "2026-11-02T11:34:34.833Z",
      "updatedAt": "2026-11-02T11:34:34.833Z"
    },
    {
      "id": "6747cf72-c2fb-4d5b-adf7-8e10f8e785da",
      "name": "ws2sec1793619274791-b",
      "category": "other",
      "riskTier": "tier2",
      "approved": false,
      "processesLearnerData": false,
      "dpaSigned": false,
      "dataResidency": "",
      "lastReviewedAt": "2026-11-02T11:34:34.833Z",
      "updatedAt": "2026-11-02T11:34:34.833Z"
    }
  ],
  "nextCursor": "eyJuYW1lIjoid3Myc2VjMTc5MzYxOTI3NDc5MS1iIiwiaWQiOiI2NzQ3Y2Y3Mi1jMmZiLTRkNWItYWRmNy04ZTEwZjhlNzg1ZGEifQ",
  "limit": 2,
  "totals": {
    "vendors": 5,
    "approved": 3,
    "unapproved": 2,
    "byRiskTier": {
      "tier1": 3,
      "tier2": 1,
      "tier3": 1
    },
    "processesLearnerData": 1,
    "learnerDataWithoutDpa": 1,
    "reviewOverdue": 1,
    "reviewOverdueRule": "last_reviewed_at older than 365 days"
  },
  "filters": {
    "riskTier": null,
    "approved": null,
    "q": "ws2sec1793619274791"
  },
  "readAt": "2026-11-02T11:34:34.853Z",
  "sourceAsOf": "2026-11-02T11:34:34.833Z"
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "security.read",
  "reason": "missing_permission"
}
```

#### `GET /api/admin-svc/compliance/vulnerabilities?q=…&limit=2`

`200`:

```json
{
  "state": "available",
  "items": [
    {
      "id": "ebccb72b-bb0c-43f0-829b-bad92a35c8f1",
      "title": "ws2sec1793619274791 vuln 4",
      "cveId": null,
      "severity": "medium",
      "status": "triaged",
      "source": "internal",
      "affectedComponent": "ws2-component",
      "fixedIn": null,
      "discoveredAt": "2026-11-01T11:34:38.837Z",
      "resolvedAt": null
    }
  ],
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMVQxMTozNDozNy44MzdaIiwiaWQiOiJhZmRjMTQxYy1hYTAxLTRkNDEtYjZmYy02YjcxYzg1ODIxNjcifQ",
  "limit": 2,
  "totals": {
    "vulnerabilities": 5,
    "byStatus": {
      "open": 3,
      "triaged": 1,
      "fixed": 1,
      "wontfix": 0
    },
    "openBySeverity": {
      "low": 0,
      "medium": 1,
      "high": 2,
      "critical": 1
    },
    "openRule": "status in (open, triaged)",
    "oldestOpenDiscoveredAt": "2026-11-01T11:34:34.837Z"
  },
  "filters": {
    "q": "ws2sec1793619274791"
  },
  "readAt": "2026-11-02T11:34:34.876Z",
  "sourceAsOf": "2026-11-02T11:34:34.838Z"
}
```

`503`:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

#### `GET /api/admin-svc/security/incidents/summary`

`200`:

```json
{
  "resolved": {
    "count": 0,
    "range": {
      "from": "2026-08-04T11:34:34.975Z",
      "to": "2026-11-02T11:34:34.975Z",
      "days": 90
    },
    "basis": "status in (resolved, post_mortem) and resolved_at in [from, to)"
  },
  "open": {
    "count": 1,
    "bySeverity": {
      "sev1": 0,
      "sev2": 0,
      "sev3": 1,
      "sev4": 0
    }
  },
  "readAt": "2026-11-02T11:34:34.975Z"
}
```

`503`:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

#### `GET /api/admin-svc/notifications/unread-count`

`200`:

```json
{
  "unreadCount": 0,
  "bySource": {
    "incidents": 0,
    "audit": 0
  },
  "exact": true,
  "basis": {
    "incidents": "open incidents among the 30 most recently detected",
    "audit": "the 60 most recent audit events (operator notification-state events excluded)",
    "excludes": "items this operator dismissed"
  },
  "readAt": "2026-11-02T11:34:56.044Z",
  "sourceAsOf": "2026-11-02T11:34:46.274Z"
}
```

`403`:

```json
{
  "error": "Platform access required",
  "code": "platform.forbidden"
}
```

#### `GET /api/admin-svc/leads/totals`

`200`:

```json
{
  "all": 4,
  "assignedToMe": 2,
  "unassigned": 1,
  "byStatus": {
    "new": 2,
    "contacted": 1,
    "qualified": 1,
    "pilot": 0,
    "won": 0,
    "lost": 0
  },
  "byOwner": [
    {
      "ownerId": "c6f10000-3333-4000-8000-0000000000c1",
      "ownerEmail": "ws2-sales@aivo.dev",
      "count": 2
    }
  ],
  "otherOwners": 0,
  "scope": "queue",
  "readAt": "2026-11-02T11:34:49.282Z"
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "lead_access_forbidden",
  "required_role": "PLATFORM_ADMIN or SALES"
}
```

#### `GET /api/admin-svc/pad-waitlist?q=…&limit=2`

`200`:

```json
{
  "kpis": {
    "signups": 31,
    "depositsHeld": 13,
    "depositValueCents": 130000,
    "conversionPct": 42,
    "refundsInFlight": 4
  },
  "rows": [
    {
      "id": "ws2pad1793619289454-4",
      "maskedEmail": "ws•••@example.com",
      "live": true,
      "country": "GB",
      "relationship": "",
      "plan": "free",
      "depositCents": 0,
      "color": "midnight-navy",
      "colorName": "Midnight Navy",
      "createdAt": "2026-11-02 10:34:53.454+00",
      "status": "subscribed",
      "refundable": false,
      "refund": null,
      "reservationId": null
    }
  ],
  "colorMix": [
    {
      "color": "aivo-violet",
      "name": "AIVO Violet",
      "count": 3
    }
  ],
  "state": "available",
  "matched": 5,
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxMDozNDo1MS40NTRaIiwiaWQiOiJ3czJwYWQxNzkzNjE5Mjg5NDU0LTIifQ",
  "limit": 2,
  "filters": {
    "q": "ws2pad1793619289454",
    "plan": null,
    "country": null,
    "color": null
  },
  "readAt": "2026-11-02T11:34:49.578Z"
}
```

`503`:

```json
{
  "error": "temporarily_unavailable",
  "code": "temporarily_unavailable",
  "retryable": true
}
```

#### `GET /api/admin-svc/settings/emails?q=…&template=…`

`200`:

```json
{
  "rows": [
    {
      "id": "66a0389b-7971-4b14-bc68-1af14adcd64b",
      "toEmail": "ws2mail1793619280574-0@example.test",
      "subject": null,
      "sendKind": "template",
      "templateAlias": "ws2mail1793619280574_a",
      "tag": null,
      "status": "sent",
      "attempt": 0,
      "maxAttempts": 6,
      "lastError": null,
      "providerMessageId": null,
      "tenantId": null,
      "createdAt": "2026-11-02T11:34:40.574Z",
      "sentAt": null,
      "failedAt": null,
      "nextRetryAt": "2026-11-02T11:34:40.611Z"
    }
  ],
  "nextCursor": null,
  "prevCursor": null,
  "total": 2,
  "offset": 1,
  "hiddenColumns": [],
  "missingSources": [],
  "asOf": "2026-11-02T11:34:40.646Z",
  "emails": [
    {
      "id": "66a0389b-7971-4b14-bc68-1af14adcd64b",
      "toEmail": "ws2mail1793619280574-0@example.test",
      "subject": null,
      "sendKind": "template",
      "templateAlias": "ws2mail1793619280574_a",
      "tag": null,
      "status": "sent",
      "attempt": 0,
      "maxAttempts": 6,
      "lastError": null,
      "providerMessageId": null,
      "tenantId": null,
      "createdAt": "2026-11-02T11:34:40.574Z",
      "sentAt": null,
      "failedAt": null,
      "nextRetryAt": "2026-11-02T11:34:40.611Z"
    }
  ],
  "counts": {
    "sent": 3,
    "failed": 1,
    "pending": 1,
    "dead_letter": 1
  },
  "filters": {
    "template": "ws2mail1793619280574_a"
  },
  "readAt": "2026-11-02T11:34:40.646Z"
}
```

#### `GET /api/admin-svc/settings/emails/daily?days=3&template=…`

`200`:

```json
{
  "days": [
    {
      "day": "2026-10-31",
      "total": 0,
      "byStatus": {
        "pending": 0,
        "sending": 0,
        "sent": 0,
        "failed": 0,
        "dead_letter": 0,
        "bounced": 0,
        "complained": 0,
        "superseded": 0
      },
      "failed": 0
    }
  ],
  "range": {
    "from": "2026-10-31T00:00:00.000Z",
    "to": "2026-11-03T00:00:00.000Z",
    "days": 3,
    "bucket": "UTC day of created_at"
  },
  "filters": {
    "template": "ws2mail1793619280574_a"
  },
  "readAt": "2026-11-02T11:34:40.680Z",
  "sourceAsOf": "2026-11-02T11:34:40.574Z"
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "platform.read",
  "reason": "not_platform_role"
}
```

#### `GET /api/admin-svc/platform/deployments?q=…&limit=2`

`200`:

```json
{
  "deployments": [
    {
      "id": "5a4854d3-10c5-48ad-9123-f19561ce6df8",
      "tenantId": "c6b20000-1111-4000-8000-0000000000a1",
      "schoolId": null,
      "enterpriseContractId": null,
      "subscriptionId": null,
      "status": "planning",
      "schoolContact": {
        "name": "ws2dep1793619277979 Contact 1",
        "role": "Principal",
        "email": "ws2dep1793619277979-1@school.test"
      },
      "aivoOwnerUserId": "c6b20000-3333-4000-8000-0000000000c1",
      "aivoOwnerRole": "CS",
      "launchScope": {
        "grades": "all",
        "language": "en",
        "learnersPlanned": 40
      },
      "launchScopeConfig": {
        "schema": "launch-scope.v1",
        "subjects": [],
        "gradeBands": [],
        "grades": "all",
        "learnersPlanned": 40,
        "language": "en",
        "accommodations": [],
        "contentScopeKey": null,
        "unrecognizedKeys": [],
        "invalidFields": []
      },
      "objectives": [],
      "milestonePlan": {},
      "reviewSchedule": [],
      "nextReviewAt": null,
      "signals": {},
      "signalsAsOf": null,
      "entitlementPreviews": [],
      "version": 1,
      "createdBy": "c6b20000-3333-4000-8000-0000000000c1",
      "createdAt": "2026-11-02T11:34:38.031Z",
      "updatedAt": "2026-11-02T11:34:38.031Z"
    }
  ],
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxMDozNDo0My4wNTRaIiwiaWQiOiJkMTBmZWQwNi1kZWU0LTQ2ODctODM4Ni1kYjlmNGFiZWJlYmIifQ",
  "limit": 2,
  "filters": {
    "tenantId": null,
    "status": null,
    "q": "ws2dep1793619277979"
  },
  "readAt": "2026-11-02T11:34:38.078Z",
  "source": {
    "service": "admin-svc",
    "contract": "product-success/f7@1"
  },
  "asOf": "2026-11-02T11:34:38.078Z"
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "tenants.read",
  "reason": "missing_permission"
}
```

#### `POST /api/admin-svc/platform/deployments (launchScope refused)`

`400`:

```json
{
  "error": {
    "code": "VALIDATION",
    "message": "invalid deployment",
    "retryable": false,
    "fields": [
      {
        "field": "launchScope.colour",
        "message": "unknown key; launch-scope.v1 accepts subjects, gradeBands, grades, learnersPlanned, language, accommodations, contentScopeKey"
      },
      {
        "field": "launchScope.grades",
        "message": "must be an array of up to 50 short strings"
      }
    ]
  }
}
```

#### `GET /api/admin-svc/platform/deployments/:id/history?limit=1`

`200`:

```json
{
  "deploymentId": "5a4854d3-10c5-48ad-9123-f19561ce6df8",
  "events": [
    {
      "id": "1dc7ab0c-f060-436b-9fac-6ae96b97d8ab",
      "seq": 575,
      "at": "2026-11-02T11:34:38.100Z",
      "action": "school_deployment_updated",
      "actor": {
        "id": "c6b20000-3333-4000-8000-0000000000c1",
        "email": "ws2-deploy@aivo.dev",
        "role": "PLATFORM_ADMIN"
      },
      "onBehalfOfId": null,
      "resource": {
        "type": "school_deployment",
        "id": "5a4854d3-10c5-48ad-9123-f19561ce6df8"
      },
      "operationId": "99229415-a5f5-4c1d-a766-78d2354fa302",
      "details": {
        "fields": [
          "launchScope"
        ],
        "toStatus": "planning",
        "fromStatus": "planning",
        "fromVersion": 1
      }
    }
  ],
  "nextCursor": "eyJzZXEiOjU3NX0",
  "limit": 1,
  "readAt": "2026-11-02T11:34:38.143Z",
  "source": {
    "service": "admin-svc",
    "contract": "product-success/f7@1"
  },
  "asOf": "2026-11-02T11:34:38.143Z"
}
```

`404`:

```json
{
  "error": {
    "code": "DEPLOYMENT_NOT_FOUND",
    "message": "deployment not found",
    "retryable": false
  }
}
```

#### `GET /api/admin-svc/platform/deployments/:id/device-signal`

`200`:

```json
{
  "deploymentId": "5a4854d3-10c5-48ad-9123-f19561ce6df8",
  "schoolId": null,
  "device": {
    "state": "available",
    "scope": "tenant",
    "tenantId": "c6b20000-1111-4000-8000-0000000000a1",
    "total": 12,
    "seenLast7Days": 10,
    "byStatus": {
      "compliant": 11,
      "needs_attention": 1
    },
    "lastSeenAt": "2026-11-01T12:00:00.000Z",
    "provenance": {
      "source": "apps/web devices (read-only)",
      "database": "WEB_DATABASE_URL",
      "readAt": "2026-11-02T11:34:38.172Z",
      "note": "Tenant-wide."
    }
  },
  "readAt": "2026-11-02T11:34:38.172Z",
  "source": {
    "service": "admin-svc",
    "contract": "product-success/f7@1"
  },
  "asOf": "2026-11-02T11:34:38.172Z"
}
```

`200`:

```json
{
  "deploymentId": "5a4854d3-10c5-48ad-9123-f19561ce6df8",
  "schoolId": null,
  "device": {
    "state": "not_configured",
    "reason": "WEB_DATABASE_URL is not configured for admin-svc; device enrollments are unreadable here."
  },
  "readAt": "2026-11-02T11:34:38.174Z",
  "source": {
    "service": "admin-svc",
    "contract": "product-success/f7@1"
  },
  "asOf": "2026-11-02T11:34:38.174Z"
}
```

`503`:

```json
{
  "error": {
    "code": "temporarily_unavailable",
    "message": "the device source is temporarily unavailable",
    "retryable": true
  }
}
```

#### `POST /api/admin-svc/jobs/:jobName/run-now`

`200`:

```json
{
  "ok": true,
  "status": "ran",
  "ran": true,
  "reason": null,
  "runRequest": {
    "id": "9ad650e4-20c2-4e71-a30b-f9a6d1e78357",
    "jobName": "research.weekly-aggregation",
    "service": "research-svc",
    "state": "succeeded",
    "jobOutcome": "ok",
    "reason": null,
    "error": null,
    "requestedBy": {
      "id": "c6c20000-3333-4000-8000-0000000000c1",
      "role": "PLATFORM_ADMIN"
    },
    "requestedAt": "2026-11-02T11:34:46.165Z",
    "startedAt": "2026-11-02T11:34:46.168Z",
    "finishedAt": "2026-11-02T11:34:46.175Z",
    "stale": false
  }
}
```

#### `GET /api/admin-svc/jobs/run-requests?jobName=…&limit=3`

`200`:

```json
{
  "items": [
    {
      "id": "8e87ba52-c502-4a7d-a49e-d7c6add372a6",
      "jobName": "research.weekly-aggregation",
      "service": "research-svc",
      "state": "failed",
      "jobOutcome": null,
      "reason": null,
      "error": "service returned 500",
      "requestedBy": {
        "id": "c6c20000-3333-4000-8000-0000000000c1",
        "role": "PLATFORM_ADMIN"
      },
      "requestedAt": "2026-11-02T11:34:46.255Z",
      "startedAt": "2026-11-02T11:34:46.262Z",
      "finishedAt": "2026-11-02T11:34:46.269Z",
      "stale": false
    },
    {
      "id": "b25be55c-7349-4094-8629-62d72fbf3d05",
      "jobName": "research.weekly-aggregation",
      "service": "research-svc",
      "state": "cancelled",
      "jobOutcome": null,
      "reason": "not-leader",
      "error": null,
      "requestedBy": {
        "id": "c6c20000-3333-4000-8000-0000000000c1",
        "role": "PLATFORM_ADMIN"
      },
      "requestedAt": "2026-11-02T11:34:46.217Z",
      "startedAt": "2026-11-02T11:34:46.221Z",
      "finishedAt": "2026-11-02T11:34:46.231Z",
      "stale": false
    }
  ],
  "nextCursor": "eyJ0IjoiMjAyNi0xMS0wMlQxMTozNDo0Ni4xOTdaIiwiaWQiOiI4MmMwMzcxZS0zNTA2LTRlMDUtYjk0Yi0wOWM3NDhkYmQyNjgifQ",
  "limit": 3,
  "states": [
    "requested",
    "running"
  ],
  "filters": {
    "jobName": "research.weekly-aggregation",
    "state": null
  },
  "readAt": "2026-11-02T11:34:46.289Z"
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "jobs.read",
  "reason": "missing_permission"
}
```

#### `GET /api/admin-svc/domain-items/summary`

`200`:

```json
{
  "state": "available",
  "totals": {
    "draft": 2,
    "in_review": 1,
    "approved": 2,
    "retired": 1,
    "total": 6,
    "unrecognizedStatus": 0
  },
  "bySchema": [
    {
      "schema": "ws2item1793619283360-A@v1",
      "draft": 2,
      "in_review": 1,
      "approved": 1,
      "retired": 0
    }
  ],
  "basis": "every domain_items row (each item version counts once), grouped by status",
  "readAt": "2026-11-02T11:34:43.405Z",
  "sourceAsOf": "2026-11-02T11:34:43.389Z"
}
```

`403`:

```json
{
  "error": "forbidden",
  "code": "capability_required",
  "required_capability": "content.manage",
  "reason": "missing_permission"
}
```

