# Current Repo Gap Analysis — `AIVO-LEARNING-ENTERPRISE-READY`

How the admin layer is actually built today, what's real, what's mocked, and what's missing — by layer.

## A. Admin frontend (`apps/web`)

### Architecture
A **single unified `/admin` shell**, role-gated at `app/admin/layout.tsx`
(`requireRole(["platform_admin","district_admin","school_admin"])` → `RoleAppShell`). The index
`app/admin/page.tsx` **role-switches the entire experience**:

```
district_admin → <DistrictOverview/>
school_admin   → <SchoolOverview/>
else           → <PlatformOverview/>
```

Platform sub-consoles live at `app/admin/{users,learners,districts,content,billing,integrations,brain,reports,trust,devices,settings}`
and are wrapped in `PlatformGate` (server gate → `PermissionDenied` unless `role === "platform_admin"`).

### Per-surface maturity

| Surface | Component | Data source | Maturity |
| --- | --- | --- | --- |
| Platform overview | `PlatformOverview.tsx` | `getAdminKpis`/`getAdminActivity`/`listTenants`/`listServices`/`listPilots` → `/api/admin/overview/*` + `admin-svc/platform/system-health` | 🟡 **PARTIAL** — wired, but the `/api/admin/overview/*` source (`platform-overview-demo.ts`) fabricates fields: hardcoded `flags`, static `role-cards`, `districts` with `schools:1`/`plan:"family"`, `MRR=learners×40` |
| Platform · Users | `PlatformUsers.tsx` | real (`api`/`useResult` ×5) | ✅ FULLY-WIRED |
| Platform · Tenants/Districts | `TenantsView.tsx` | real (×3) | ✅ FULLY-WIRED |
| Platform · Integrations | `IntegrationsView.tsx` | real (×6) | ✅ FULLY-WIRED |
| Platform · Trust & Safety | `TrustSafety.tsx` | real (×8) | ✅ FULLY-WIRED |
| Platform · Content | `ContentStudio.tsx` | real (×10) | ✅ FULLY-WIRED |
| Platform · Devices/Billing | `DeviceBilling.tsx` | real (×5) | ✅ FULLY-WIRED |
| Platform · Learners | `app/admin/learners/page.tsx` | table real (`listAdminLearners`); **KPI cards hardcoded** (`1,584/389/74%/1,043`) | 🟡 PARTIAL |
| Platform · Billing | `app/admin/billing/page.tsx` | table real (`listAdminBilling`); **KPI cards hardcoded** (`$428k/$5.1M/112%`) | 🟡 PARTIAL |
| Platform · Reports | `app/admin/reports/page.tsx` | report list from i18n `t.raw`; `runReports()` real | 🟡 PARTIAL |
| Impersonation | `ImpersonationBanner` + `StepUpImpersonateModal` | real → `identity-svc /api/admin/impersonate` + step-up | ✅ FULLY-WIRED |
| **District overview** | `DistrictOverview.tsx` | **KPIs hardcoded** (`schools:24, learners:8,900, pilots:3, setup:80%, compliance:96%`); steps/activity from i18n; **only `listTenants()` is real** | 🟠 **MOCK-heavy** |
| **School overview** | `SchoolOverview.tsx` | **KPIs hardcoded** (`learners:1,240, classes:52, completion:78%, iep:142`); support/classes from i18n; **only `connectIntegration` + `runRosterSync` modals call APIs** | 🔴 **MOCK** |

### The core frontend gaps
1. **District & school admins get a single mock landing page each.** They cannot reach the
   `PlatformGate`-protected sub-consoles, so for those roles the *entire product* is one mostly-fake
   screen. The legacy sibling `aivo-ai-learning` gives district admins **23 real pages**; that depth
   did not get ported.
2. **Real backend overview endpoints are unused (BACKEND-ONLY).** `admin-svc/district-overview.ts`
   (`GET /admin/districts/:id/overview`) and `school-overview.ts` (`GET /admin/schools/:id/overview`)
   return real, tenant-scoped DB aggregates — and **no component calls them**. `DistrictOverview`/
   `SchoolOverview` invent numbers instead.
3. **KPI/summary cards are decorative** on several platform pages too (learners, billing) even where the
   underlying table is real.
4. **No school-admin workflow surface** at all: no teacher/classroom drilldown, learner caseload, IEP/
   accommodation oversight, intervention planning/monitoring, school analytics (attendance/engagement/
   homework/baseline/risk), teacher-support, parent-engagement, or escalation flows.

## B. Admin backend (`services/`) — mostly strong, with sharp edges

### Mature & real
- **`identity-svc`** — the authorization hub. `admin.ts` (platform), `district.ts` (**1,012 lines**, fully
  tenant-scoped via a global `onRequest` hook), `district-admins.ts` (delegated admin mgmt, all step-up),
  `scim.ts` (SCIM 2.0), `sso.ts` (SAML), `oidc-provider.ts` + `oidc-rp.ts` (full OIDC), `impersonation.ts`
  (RBAC matrix + consent), `step-up.ts` (WebAuthn/TOTP/email/recovery). RS256 JWT; admin session hardening
  (12h refresh, 240m idle, 12h MFA freshness, device fingerprint).
- **`admin-svc`** — security console (controls/incidents/risks/vendors/vulnerabilities), audit (+hash-chain
  verify), api-keys (rotate/revoke), moderation, leads, scim-tokens, compliance probes, SOC-2 evidence,
  settings, content-platform — all real DB, every mutation hash-chained to `admin_audit_log`.
- **`audit-svc`** — tamper-evident: serializable append to monthly-partitioned `audit_events_v2` with a
  SQL trigger that **blocks UPDATE/DELETE**; nightly chain verify; **WORM S3 (Object Lock COMPLIANCE, 7yr)**.
- **`data-governance-svc`** — DSAR (intake → verify → approve → fulfill with cross-service erase/export
  fan-out + checksum), DPA acceptances, retention policies.
- **`integration-svc`** — **real SIS sync** (Clever v3, ClassLink/OneRoster OAuth2, Google Classroom/Canvas/
  Schoology/PowerSchool) + roster pipeline (transform→diff→apply w/ mutation-cap + checkpoint resume, BullMQ)
  + **LTI 1.3** (JWKS-verified launch, deep-linking, AGS grade write-back).

### Weak / broken (fix early)
- **`tenant-svc` — no role authorization.** A grep for `verifyJWT|requirePermission|requireAdmin|preHandler`
  across its routes returns **zero** matches; only token-presence is checked. Any authenticated principal can
  `POST /api/rosters/import` or create districts/schools/classes. `tenant-policy.ts` (`decideRosterAccess` etc.)
  exists but is **dead code** (tests-only). Districts/schools/classes use **in-memory Maps**; the roster importer
  doesn't write the DB (real schema exists, unused).
- **`admin-svc/content-cms.ts` — unauthenticated.** Real DB writes (create/publish content packs) with **no
  `preHandler`, no `verifyJWT`, no role check** — only a cosmetic `bearerAuth` in the OpenAPI schema. `admin-svc`
  has **no global auth hook** to catch it.
- **IDOR at service boundary.** `admin-svc` `classrooms.ts` / `learner-import.ts` / `notifications.ts` /
  `reports.ts` check role but **not tenant/school scope** (ownership "enforced at the BFF/identity layer").
  A valid `SCHOOL_ADMIN` token can target any `:schoolId`.
- **Stubs:** `admin-svc/reports.ts` (school reports = synthetic seeded-RNG, `dataSource:"estimated"`),
  `district.ts` analytics `engagement`/`mastery` (return zeros/empty), `content-platform.ts /services`
  (hardcoded list).
- **Flag-gated-off security.** `requireStepUp(...)` is a **no-op** unless `ADMIN_ENTERPRISE_STEP_UP_AUTH` is on;
  delegated-admin RBAC v2 falls back to legacy role lists unless `ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2` is on.
- **In-memory, not HA-safe:** impersonation session store (DB mirror table exists, not wired), step-up `jti`
  cache, integration connector catalogue/waitlist, **data-governance consent + deletion-request stores** (COPPA
  consent ledger resets on restart; deletion-request transitions lack role guards).

## C. Database & shared packages (`packages/`)

- **Roles/permissions** — ✅ mature, but **code-defined, not table-backed**. `enums.ts` `userRoleEnum` (16
  roles incl. `SCHOOL_ADMIN`, `SPED_LEAD`); `@aivo/security` `permissions.ts` role→permission matrix;
  `@aivo/enterprise-core` capability policy. **There is no `permissions`/`roles`/`role_permissions` catalog
  table** — fine, but means no runtime-editable RBAC.
- **Hierarchy** — `tenants` (the org root; no separate `organizations` table) → `users.tenantId` + **`users.school_id`
  (the SCHOOL_ADMIN scoping handle, *no FK*)**. School scoping works but rests on **four competing school table
  families** (`schools`/`classrooms` with real FKs; `enterprise_*` with none; `tenant_service_*` SIS mirror;
  `admin_classrooms` opaque varchar) and un-FK'd `users.school_id`/`learners.school_id`.
- **Billing** — `subscriptions`, `tutorSubscriptions`, `seatPools`, `seatAllocations(+History)`, `seatRequests`,
  `invoices`. Two plans (`family`, `enterprise`) as **code constants** in `@aivo/billing-entitlements`; **no
  `plans`/`entitlements` tables**, no contracts/price-books/license-vault (cf. `aivo-platform/billing-svc`).
- **Audit** — `admin_audit_log`, `audit_events(_v2)`, `district_activity_log`, `impersonation_sessions` — all
  hash-chained. ✅
- **Missing tables** (vs legacy): `contracts`/`contract_line_items`/`seat_entitlements`/`license_assignments`/
  `license_bundles`/`price_books` (billing depth); a `policy_documents`/`policy_audit_logs` governance store; a
  durable `consent` ledger; a single canonical `schools` table with FKs.

## D. RBAC & scoping — enforcement gaps

| Expectation | Reality |
| --- | --- |
| School admin sees only their school | ✅ `require-school-admin` pins `SCHOOL_ADMIN` to `payload.schoolId`; ✅ `school-overview` scoped — but ❌ `classrooms`/`learner-import`/`notifications`/`reports` are role-only (IDOR) |
| District admin sees only their district | ✅ `require-district-admin` global hook scopes all `/api/district/*` to `req.tenantId` |
| Platform admin manages tenants/system | ✅ `requirePlatformAdmin` + step-up scopes on destructive ops |
| Tenant provisioning is gated | ❌ `tenant-svc` has no role auth at all |
| Content management is gated | ❌ `content-cms` unauthenticated |
| Destructive ops require MFA/step-up | ⚠️ only if `ADMIN_ENTERPRISE_STEP_UP_AUTH` is enabled (off by default) |

See [`03-FEATURE-MATRIX.md`](./03-FEATURE-MATRIX.md) for the full feature-by-feature comparison and
[`06-BACKEND-DB-WIRING.md`](./06-BACKEND-DB-WIRING.md) for the endpoint↔component↔table wiring plan.
