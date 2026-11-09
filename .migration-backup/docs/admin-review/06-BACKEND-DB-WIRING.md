# Backend & Database Wiring Plan

End-to-end wiring: each admin capability → frontend component → BFF route → service method → DB entity, plus the
**security fixes**, **new tables/migrations**, and **endpoints to de-stub**.

## 1. Security & enforcement fixes (do first — Phase 1)

| Defect | Location | Fix |
| --- | --- | --- |
| `content-cms` unauthenticated | `admin-svc/src/routes/content-cms.ts` | Add `preHandler: requirePlatformAdmin` (or `requirePermission(CurriculumWrite)`); add a **global auth hook** in `admin-svc/src/index.ts` so no route can be exposed by omission. |
| `tenant-svc` no role auth | `tenant-svc/src/routes/{districts,schools,classes,rosters}.ts` | Wire the existing `tenant-policy.ts` (`decideRosterAccess` etc.) as `preHandler`s; require `district_admin`/`platform_admin` for create; `school_admin`+ for roster within own school. |
| `tenant-svc` in-memory stores | `tenant-svc/src/services/roster-importer.ts` | Switch route handlers to `persistence.ts` (`importRosterPersistent` already exists, transactional). Remove Map fallback in production. |
| IDOR (role-only, no tenant/school scope) | `admin-svc` `classrooms.ts`, `learner-import.ts`, `notifications.ts`, `reports.ts` | Add tenant/school scope check like `district-overview`/`school-overview` do (compare `:schoolId` to caller's `payload.schoolId`/tenant). |
| Step-up no-op | env | Enable `ADMIN_ENTERPRISE_STEP_UP_AUTH` (+ `…_DELEGATED_ADMIN_RBAC_V2`) in production; add a startup assertion that they're on in prod. |
| Consent ledger / deletion-requests in-memory | `data-governance-svc` | Implement `PostgresConsentStore` (table exists in migration) + persist deletion-request workflow; add role guards on transitions. |
| Impersonation/step-up state in-memory | `identity-svc` | Wire the DB-mirror `impersonation_sessions` (table + migration 0049 exist) as the default store; move step-up `jti` cache to Redis. |

## 2. De-stub real endpoints

| Endpoint | Current | Target |
| --- | --- | --- |
| `admin-svc/reports.ts` school reports | synthetic seeded-RNG (`dataSource:"estimated"`) | Real aggregates from `learners`/`lessonSessions`/`gradebookEntries`/`iepGoals`. |
| `identity-svc/district.ts analytics/engagement`+`mastery` | return zeros/empty | Wire to `analytics`/assessment services. |
| `admin-svc/platform-overview-demo.ts` | fabricated `flags`/`role-cards`/`districts`/`MRR` | Real flags from `@aivo/feature-flags`; real district rollups; MRR from billing. |
| `admin-svc/content-platform.ts /services` | hardcoded list | Live health from service registry. |

## 3. New tables / migrations (carry forward from legacy)

| Migration | Tables | Source pattern |
| --- | --- | --- |
| Canonical schools | collapse to one `schools` (FK from `users.school_id`, `learners.school_id`); deprecate `enterprise_*`/`admin_classrooms` duplicates | current `district.ts` schema |
| Billing depth | `contracts`, `contract_line_items`, `contract_allocations`, `contract_entitlements`, `seat_entitlements`, `license_assignments`, `license_bundles`, `bulk_invite_batches`, `price_books`, `price_book_entries`, `products` | `aivo-platform/billing-svc` (Prisma → Drizzle) |
| Governance | `policy_documents`, `policy_audit_logs` | `aivo-platform/ts-policy-engine` |
| Consent | durable `consents` ledger (COPPA: method, expiry, revocation, district/school scope) | `aivo-agentic-ai-platform/parental_consent.py` + existing migration 0001 |
| Escalations | `escalations` (teacher→school→district workflow) | greenfield |
| IEP oversight | extend `iep_records`/`iep_goals` with data-points | `aivo-agentic-ai-learning-app` IEPDataPoint |

> Keep Drizzle + the existing migration discipline (`packages/db/drizzle/*.sql`). **Do not** copy the
> agentic repos' broken Alembic chains.

## 4. Capability → wiring map (representative)

| Capability | FE component | BFF route | Service method | DB entity |
| --- | --- | --- | --- | --- |
| District overview | `district/page.tsx` | `GET /api/admin/districts/:id/overview` | `admin-svc district-overview` | tenants, schools, learners, pilots, `district_mastery_daily`, `district_activity_log`, integrations, invites |
| School overview | `school/page.tsx` | `GET /api/admin/schools/:id/overview` | `admin-svc school-overview` | learners, users, `admin_classrooms`, `lesson_sessions`, `gradebook_entries`, `iep_profiles`, `iep_goals` |
| Staff invite | `district/staff` | `POST /api/district/staff` (+admins via `district-admins`) | `identity-svc` | users, `staff_assignments`, `district_admin_invites` |
| Roster import | `school/rostering` | `integration-svc` connectors + `tenant-svc /rosters/import` | `importRosterPersistent` | `tenant_service_*`, `classroom_enrollments` |
| Seat request | `district/usage` | `POST /api/district/seats/request` | `identity-svc` | `seat_requests`, `seat_pools` |
| Contract / vault | `platform/billing/*` | new `billing-svc` routes | `enterpriseBillingService` | contracts, `seat_entitlements`, `license_assignments` |
| Policy override | `platform/governance/policies` | new `policy` routes | `PolicyEngine` | `policy_documents`, `policy_audit_logs` |
| DSAR | `platform/governance/dsar` | `data-governance-svc /dsar/*` | DSAR orchestrator | `dsar_requests`, `dsar_events` |
| Impersonation | `platform/support/impersonate` | `identity-svc /api/impersonation/*` | impersonation guard | `impersonation_sessions`, `admin_audit_log` |
| Audit view | `*/audit` | `audit-svc /events` | `DrizzleEventStore` | `audit_events_v2` (WORM) |

## 5. BFF/service organization principle

- **All admin *write* paths go through a BFF route** (`app/api/admin/**`) that enforces
  `requirePlatformPage`/`requirePageRole`/`requireStepUp` and emits an audit event — one place for auth + audit.
- **Reads** may call services directly via `@aivo/admin-api` (server components) but still pass the scoped token.
- **One service map** (`lib/api/client.ts`) with timeout/retry/abort/pagination (port the `web-platform-admin`
  client) — replaces ad-hoc `fetch` calls.

## 6. "Definition of wired" (acceptance gate for every feature)
A feature is **FULLY-WIRED** only when: (1) the page renders **real** server data (no `t.raw` fixtures, no
hardcoded KPI cards); (2) mutations call a BFF route that enforces role + step-up + audit; (3) the service method
queries the DB with the caller's tenant/school scope; (4) loading/error/empty/permission states exist; (5) an e2e
test proves the round-trip and a cross-tenant test proves isolation.
