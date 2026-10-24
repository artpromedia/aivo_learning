# [B12] Enforce impersonation claims everywhere; audit-svc read RBAC; admin-svc CORS

## Gaps closed
- G-020 Impersonation write-blocking, expiry and per-request audit not enforced in family-svc, identity-svc district routes, admin-svc enterprise routes (P1)
- G-019 audit-svc reads and exports open to any tenant role (P1)
- G-056 admin-svc CORS reflects any origin with credentials (P2)

## Prerequisites
B11 (provides `isImpersonationRevoked`).

## Context
An impersonation token carries `imp` (operator), `imp_exp`, and `imp_writes_ok`. The only enforcement lives in `packages/enterprise-core/src/fastify-auth.ts:292-356` (deny writes by default, `impWriteAllowlist`, `onImpersonatedRequest` audit hook), used by tenant-svc and audit-svc, and neither passes `onImpersonatedRequest`. family-svc authenticates in each handler through `services/family-svc/src/auth.ts:41-81`, which ignores `imp` entirely. identity-svc's district hook (`src/hooks/require-district-admin.ts`) and admin-svc's `requireEnterpriseActor` / `requirePermission` (`src/lib/namespace-guards.ts`, `lib/permissions.ts`) also ignore it.
audit-svc `GET /events` (`services/audit-svc/src/routes/events.ts:103-109`), `GET /export` (`:140-224`), `GET /api/audit-events` (`routes/audit-events.ts:56-75`) and `/receipts` reads apply tenant scoping but no role check; `ALL_TENANT_ROLES` includes learner and parent (`packages/enterprise-core/src/tenant-context.ts:31-45`).
admin-svc registers `cors` with `origin: true, credentials: true` (`services/admin-svc/src/index.ts:104`) while siblings use `corsPluginOptions()`.

## Files to read first
1. `packages/enterprise-core/src/fastify-auth.ts`
2. `services/family-svc/src/auth.ts`
3. `services/identity-svc/src/hooks/require-district-admin.ts`
4. `services/admin-svc/src/index.ts`, `src/lib/namespace-guards.ts`, `src/lib/permissions.ts`
5. `services/tenant-svc/src/server.ts:36-44`, `services/audit-svc/src/server.ts:39-57`
6. `services/audit-svc/src/routes/events.ts`, `routes/audit-events.ts`
7. `packages/security/src/index.ts` (`verifyJWT`, claim types)
8. `apps/platform-admin/src/lib/platform-api/server.ts` (calls audit-svc; confirm which identity it uses)

## Required changes
1. Create `packages/security/src/impersonation-guard.ts`: `enforceImpersonation(claims, { method, routeId, writeAllowlist, onAudit })` that (a) rejects when `imp_exp` is past, (b) rejects when `isImpersonationRevoked(jti)` (from B11), (c) rejects non-GET/HEAD unless `imp_writes_ok` and `routeId` is in the allowlist, (d) calls `onAudit` for every impersonated request with operator, subject, method, route, outcome. Reject → `403 { code: "impersonation.write_blocked" | "impersonation.expired" | "impersonation.revoked" }`.
2. Call it from family-svc `authenticateRequest`, identity-svc district/school hooks, admin-svc enterprise guards, and pass `onImpersonatedRequest` in tenant-svc and audit-svc so the existing hook audits. The audit sink is audit-svc via `@aivo/audit-client` with action `impersonation.request`.
3. Write allowlist: start empty (read-only impersonation) except routes product explicitly lists; document the list in `docs/admin/` next to the impersonation docs.
4. audit-svc: reads and exports require one of `district_admin`, `school_admin`, `sped_lead`, `org_admin`, `platform_admin`, or the producer service token. `school_admin` reads are filtered to their assigned schools where events carry `school_id`; otherwise to tenant. Everyone else 403. `/events/verify` gets the same tenant scope as `/events`.
5. admin-svc: replace the CORS registration with `corsPluginOptions()` from the shared package.

API contract changes: impersonated writes that previously succeeded now 403 with the codes above; audit reads by learner/parent/teacher/caregiver now 403. platform-admin is unaffected if it calls audit-svc with an admin or service identity (verify).

## Constraints
- Do not change impersonation token minting.
- Do not change audit-svc append behavior or hash-chain logic.
- No new dependencies.
- Run every touched service's test suite.

## Tests to write
`packages/security/src/__tests__/impersonation-guard.test.ts`: expired, revoked, write-blocked, allowlisted write, audit callback called.
`services/family-svc/test/impersonation-enforcement.test.ts`: impersonation token POST to consent/observations → 403; GET → 200 and audit row written.
`services/admin-svc/tests/impersonation-enforcement.test.ts` and an identity-svc district route equivalent.
`services/audit-svc/src/__tests__/read-rbac.test.ts`: learner, parent, teacher → 403 on `/events`, `/export`, `/api/audit-events`; district admin → 200 scoped; producer token → 200.
`services/admin-svc/tests/cors.test.ts`: disallowed origin gets no `access-control-allow-origin`.

## Verification commands
```
pnpm --filter @aivo/security test
pnpm --filter @aivo/family-svc test
pnpm --filter @aivo/identity-svc test
pnpm --filter @aivo/admin-svc test
pnpm --filter @aivo/tenant-svc test
pnpm --filter @aivo/audit-svc test
pnpm --filter @aivo/platform-admin test
node scripts/check-audit-trail.mjs && node scripts/check-rbac-audit.mjs
```

## Definition of done
- All verification commands pass.
- A read-only impersonation token cannot write in any of the five services, and every impersonated request leaves an audit row; non-admin tenant roles cannot read the audit trail.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B12`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
