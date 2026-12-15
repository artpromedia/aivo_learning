# Gate B Proposal 8 — Unified Staff Activity Log (D18: OPS-1, OPS-2, OPS-3, CS-17)

**Status:** Gate B proposal (no product code, no migration applied).
**Phase 0 baseline:** T9 (`052b24990`) fixed `emitPlatformAuditAcked` service bearer auth, `emitPlatformAudit` return value, and learner-view operator reason; T11 (`18884e195`) fixed `status-page-svc` `actorUserId`.

## 1. What the screen shows without it
- `/platform/audit` ("Global audit") reads only `admin_audit_log` (1 of 6 audit stores), hiding writes from billing, identity, status-page, workforce, and district actions.
- `audit-svc` (`services/audit-svc/src/routes/events.ts:39-48`) refuses platform staff (`tenantScope` allows only `audit-svc` service or `district_admin`).
- Operators cannot filter activity by team (Sales, Marketing, Finance, Support, Care, DevOps, Security, Engineering, Super Admin).

## 2. Store & producer inventory (verified in code today)
| Store | Producers writing today |
| --- | --- |
| `admin_audit_log` | `services/admin-svc/src/routes/*` (settings, support, tenants, flags, content-cms, sales, security registers) |
| `audit_events` | `services/billing-svc/src/lib/audit.ts:152` (`emitBillingAudit`), `services/identity-svc/src/routes/auth.ts:1555` & `staff.ts`, `services/iep-svc/src/lib/audit.ts`, `services/status-page-svc/src/statuspage/audit.ts:49` -> `POST /api/audit-events` |
| `audit_events_v2` | `packages/audit-client/src/emit.ts:34` -> `audit-svc` `POST /events` (hash-chained events), `apps/platform-admin/src/lib/auth/audit.ts` (`emitPlatformAuditAcked`) |
| `enterprise_audit_events` | `services/audit-svc/src/routes/enterprise.ts` (enterprise/SSO/SCIM events) |
| `staff_audit_ledger` | `services/identity-svc/src/routes/workforce.ts:63` (`appendStaffAuditEvent`), `services/audit-svc/src/routes/staff-audit.ts` |
| `district_activity_log` | `services/identity-svc/src/routes/district.ts` (district/school staff lifecycle) |

## 3. Architecture comparison: Read model over 6 stores vs single-store routing
| Criterion | Option A: Unified read model / projection view over all 6 stores (recommended) | Option B: Rewrite every producer to write into 1 store |
| --- | --- | --- |
| Blast radius & risk | Low — existing hash chains (`audit_events`, `audit_events_v2`, `staff_audit_ledger`) and transactional writes stay intact. | High — breaks hash-chain continuity and forces cross-service writes outside local DB transactions. |
| Transaction atomicity (CS-17) | Preserved — each service keeps its audit insert inside its own DB transaction. | Weakened — remote HTTP writes cannot join a local Postgres transaction. |
| Query performance & team filter | Fast via a normalized SQL `UNION ALL` / materialized or indexed projection view (`platform_activity_view`) keyed by `(occurred_at DESC, id DESC)` with a derived `team` column. | Single table scan, but requires backfilling millions of rows across 6 schemas. |
| Recommendation | **Adopt Option A** (normalized read model in `audit-svc` + enforce transactional local audit on `support_ticket_comments` for CS-17). | Reject for Phase B; revisit only if legacy stores are retired. |

## 4. Team filter & resolving `audit-svc` platform-staff refusal
- **Team filter derivation:** Deterministic mapping from `actor_role` (fallback to producer domain when `actor_role = 'service'`):
  `SALES -> sales`, `MARKETING -> marketing`, `FINANCE -> finance`, `SUPPORT -> support`, `CUSTOMER_CARE -> care`, `DEVOPS -> devops`, `SECURITY -> security`, `ENGINEERING -> engineering`, `PLATFORM_ADMIN -> super_admin`.
- **Resolving `audit-svc/src/routes/events.ts:39-48`:** Add an explicit `platformAuditScope(req)` check on `GET /api/audit/activity` (new unified read route) accepting verified platform-staff JWTs holding `audit.read` (`PLATFORM_ADMIN`, `SECURITY`, `ENGINEERING`) for cross-team reads, and team leads/roles restricted strictly to their own `team` slice (`team = roleToTeam(actorRole)`). `tenantScope` on district `/events` stays untouched and strict.

## 5. Schema, routes, and refusal tests
- **Schema:** Additive SQL view / projection `platform_activity_entries` unifying `(id, source_store, occurred_at, actor_id, actor_role, team, action, target_type, target_id, tenant_id, reason, outcome, request_id)` + supporting composite indexes `(occurred_at DESC, id DESC)` on any store missing one.
- **Route:** `GET /api/audit/activity?team=&actorId=&action=&tenantId=&from=&to=&cursor=&size=` (`audit.read` for cross-team; own-team read for non-oversight staff).
- **Refusal tests:** Non-oversight role requesting another team (`SUPPORT` requesting `team=finance`) -> `403`; customer/district token -> `403`; missing `reason` on write routes -> `400`; `support_ticket_comments` insert + version bump + audit rolled back together on failure (CS-17).
