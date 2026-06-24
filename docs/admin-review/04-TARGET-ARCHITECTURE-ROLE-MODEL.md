# Target Admin Architecture & Cross-Role Role Model

## Part 1 — Target architecture

### Guiding principle
Keep the (already strong) backend and security model. Replace the single role-switched `/admin` shell
with the **`AIVO-LMS/web-admin` pattern**: shared admin packages + thin server-component pages + **separate
platform / district / school route trees**, each wired to the endpoints that already exist.

### Routing structure

```
apps/web/src/app/admin/
├── layout.tsx                 # RoleAppShell; requireRole([platform_admin, district_admin, school_admin])
├── page.tsx                   # redirect to the caller's home tree (/admin/platform | /district | /school)
├── platform/                  # PlatformGate (requirePlatformPage)
│   ├── page.tsx               # overview (real /api/admin/overview/* — de-mocked)
│   ├── tenants/[id]/…         # tenant mgmt + entitlements + policy override
│   ├── users/[id]/…           # cross-role user mgmt + role grant (step-up)
│   ├── billing/{contracts,vault,finops,coupons}/…
│   ├── governance/{policies,dsar,legal-holds,retention,consent}/…
│   ├── safety/{moderation,incidents}/…
│   ├── audit/…  · soc2/…  · feature-flags/…  · ai/{costs,orchestration}/…
│   ├── support/{tickets,impersonate}/…
│   └── content/…  · assessments/…  · settings/{api-keys,sso-defaults}/…
├── district/                  # requirePageRole([district_admin, platform_admin]) → scoped to req.tenantId
│   ├── page.tsx               # overview (real GET /admin/districts/:id/overview)
│   ├── schools/[id]/…  · learners/[id]/…  · staff/[id]/…  · families/…  · classrooms/…
│   ├── iep/…  · interventions/…  · analytics/…  · usage/…  · activity/…
│   ├── integrations/…  · rostering/…
│   └── settings/{profile,admins,branding,sso,scim,notifications}/…
└── school/                    # requirePageRole([school_admin, sped_lead, district_admin, platform_admin]) → scoped to req.schoolId
    ├── page.tsx               # overview (real GET /admin/schools/:id/overview)
    ├── classes/[id]/…  · learners/[id]/…  · caseload/…
    ├── iep/…  · interventions/…  · analytics/…
    ├── teachers/…  · parents/…  · escalations/…
    └── rostering/…  · reports/…
```

> District/school admins are routed to **their** tree (full pages), not given a single mock card.
> Platform admins can deep-link into any district/school tree (impersonation/`?tenantId=`/`?schoolId=`),
> which the backend already supports.

### Layout hierarchy
- **`RoleAppShell`** (exists) — top-level chrome; nav group selected by role.
- **`AdminPageFrame`** (port from `@aivo/admin-ui`) — page header + breadcrumbs + actions slot.
- **`AdminCard` / `AdminMetricCard` / `AdminTable` / `AdminFilters` / `AdminEmpty` / `AdminError`** — shared
  primitives; **`AdminMetricCard` must take real values** (kill hardcoded KPIs).

### Navigation model
Role-aware nav config (one source of truth), e.g. `nav/admin.ts` keyed by role → sections → items, each item
declaring the `permission` it requires (drives both render and the server gate). District/school nav mirrors the
sibling repos' proven IA.

### Shared admin packages (create these workspace packages)
| Package | Responsibility |
| --- | --- |
| `@aivo/admin-api` | Typed BFF clients: `viaService("admin"/"identity", path, adapter, fallback)` + Zod-validated responses. One module per domain (tenants, billing, district, school, governance, audit…). |
| `@aivo/admin-auth` | `requirePlatformPage`, `requirePageRole(roles)`, `requirePermission(perm)`, `requireStepUp(scope)` — server-side page gates + a `useHasWriteAccess()` client hook. |
| `@aivo/admin-ui` | `AdminPageFrame`, `AdminCard`, `AdminMetricCard`, `AdminTable`, `AdminFilters`, `AdminEmpty/Error/Loading`, `PermissionDenied`. |

### Data-fetching pattern
- **Server components** fetch via `@aivo/admin-api` for first paint (already the pattern in `app/admin/page.tsx`).
- **Client interactivity** via the existing `useResult()` (loading/error/success) — extend to TanStack Query for
  cache/invalidation on mutations (the `web-platform-admin` pattern).
- **BFF organization**: keep `viaService(...)` with a single service map + per-call `adapter` and graceful
  `unavailable` fallback (already in `lib/api`); add a uniform `requirePlatformPage`/`requirePageRole` gate on
  every `app/api/admin/**` route (today most pages call services directly; standardize on BFF routes for write
  paths so auth/audit live in one place).

### State management
- Server state → TanStack Query (per-domain query keys; invalidate on mutation).
- UI state → local component state / Zustand only where cross-component (e.g. impersonation banner).
- No global Redux; no client-held identity (derive role from the server session, never localStorage — the
  agentic repos' mistake).

### Reusability vs role-specific
Reuse **primitives and table/filter/empty/error scaffolds** across all three trees; keep **pages and permission
gates role-specific**. A school's "Learners" page and a district's "Learners" page share `AdminTable` +
`LearnerRow` but differ in scope (`req.schoolId` vs `req.tenantId`) and available actions.

---

## Part 2 — Cross-role permission model (canonical)

The current `@aivo/security` model is the **best in the portfolio** — adopt it as the single source of truth and
delete the divergent role vocabularies from the other repos.

### Roles (canonical, `packages/db enums.ts` + `@aivo/security roles.ts`)
`PARENT, LEARNER, TEACHER, CAREGIVER, THERAPIST, PLATFORM_ADMIN, DISTRICT_ADMIN, SCHOOL_ADMIN, SPED_LEAD,
SALES, MARKETING, CUSTOMER_CARE, SUPPORT, FINANCE, DEVOPS, ENGINEERING.`

There is **no separate "super admin"** — `PLATFORM_ADMIN` holds `Permission.All` (`*`).

### Permission boundaries by admin role

| Capability | PLATFORM_ADMIN | DISTRICT_ADMIN | SCHOOL_ADMIN | SPED_LEAD |
| --- | --- | --- | --- | --- |
| Scope | system-wide (all tenants) | one tenant/district | one school (`users.school_id`) | one school (read-mostly) |
| Tenant create/suspend | ✅ (step-up) | ⬜ | ⬜ | ⬜ |
| District config / SSO / SCIM / branding | ✅ | ✅ | ⬜ | ⬜ |
| School create | ✅ | ✅ (`SchoolCreate`) | ⬜ (`SchoolWrite` only) | ⬜ |
| School config | ✅ | ✅ | ✅ (`SchoolWrite`) | ⬜ |
| Staff/teacher provision | ✅ | ✅ (`TeacherCreate`,`StaffProvision`) | ✅ (`TeacherCreate`) | ⬜ |
| User manage / role grant | ✅ | ✅ (`UserManage`,`RoleGrant`) | ✅ (`UserManage`,`RoleGrant`, school-scoped) | ⬜ |
| Learner read | ✅ | ✅ (district) | ✅ (school) | ✅ (school) |
| Reports read | ✅ | ✅ | ✅ | ✅ |
| Billing read | ✅ | ✅ (district) | ⬜ | ⬜ |
| Audit read | ✅ (cross-tenant) | ✅ (own tenant) | ✅ (own school) | ⬜ |
| Impersonation | ✅ (anyone; admins need break-glass) | own-district non-admins | own-school learner/teacher/parent | ⬜ |
| Policy / governance | ✅ | view tenant override | ⬜ | ⬜ |

### Scoping enforcement contract (must hold at the *service* layer, not just BFF)
1. **School admin → own school only.** `require-school-admin` pins `SCHOOL_ADMIN`/`SPED_LEAD` to `payload.schoolId`.
   **Fix:** extend this scoping to `admin-svc` `classrooms`/`learner-import`/`notifications`/`reports` (currently
   role-only → IDOR).
2. **District admin → own district only.** `require-district-admin` global hook already scopes all `/api/district/*`
   to `req.tenantId`; platform admins may pass `?tenantId=`.
3. **Platform admin → system-wide**, but destructive ops require **step-up** (`role:change`, `user:delete`,
   `tenant:suspend`, `user:impersonate`, `district:create`, `district:admin-mgmt`, `data:export`). **Turn
   `ADMIN_ENTERPRISE_STEP_UP_AUTH` ON.**
4. **Provisioning & content must be gated.** Add role auth to `tenant-svc` (wire the existing `tenant-policy.ts`)
   and to `admin-svc/content-cms`.
5. **Defense in depth:** keep the opt-in Postgres RLS (`withTenantContext` → `SET LOCAL app.tenant_id`) and turn it
   on for admin read paths so a missing app-layer filter cannot leak cross-tenant rows.

### Data-model hardening to support the model
- Add **FKs** for `users.school_id` / `learners.school_id` to a **single canonical `schools` table**; collapse the
  four competing school families (`schools` vs `enterprise_*` vs `tenant_service_*` vs `admin_classrooms`).
- Keep RBAC code-defined (it's fine), but consider a thin `role_grants` audit view for "who can grant what".
