# District Admin Dashboard

Operational reference for the district-admin console in `apps/web`. Pairs with
`docs/district-admin-saas-gap-audit.md` (state + fixes) and the deeper
`docs/admin-review/` plan.

## Audience & scope

This app (`app.aivolearning.com` / `district.aivolearning.com`) is the
**customer** admin surface. It serves exactly three roles: `district_admin`,
`school_admin`, `sped_lead`. Platform operators are served by the **isolated**
control plane (`apps/platform-admin`, `admin.aivolearning.com`) with its own
login, session, and RBAC. The two never share a session, and customer surfaces
must never call platform control-plane endpoints (enforced; see RBAC below).

## Role-aware routing

`/admin` (`app/admin/page.tsx`) dispatches on `session.role`:

- `district_admin` → `DistrictOverview` (district command center), scoped to
  `session.tenantId` (their district UUID).
- `school_admin` / `sped_lead` → `SchoolOverview`, scoped to their school UUID.
- anything else → redirect to `/signin` (no platform surface is rendered here).

`app/admin/layout.tsx` gates the whole `/admin` tree to the three customer roles
(`requireRole`). `app/admin/district/layout.tsx` further restricts
`/admin/district/*` to `district_admin` (plus `platform_admin` break-glass).

## District context resolution

Context comes from the authenticated session, never demo data:

- `session.tenantId` — the district UUID (identity-svc tenant), forwarded by the
  BFF as a signed service token.
- The real **district name** is resolved server-side and returned in the
  tenant-scoped overview payload (`DistrictOverview.districtName`); the school
  console likewise returns `SchoolOverview.schoolName`. The header renders that;
  if it has not yet resolved it shows a generic, non-identifying fallback label —
  never a seeded org name.
- No district page falls back to a sample district, demo tenant, or
  `listTenants()` directory.

### Multiple workspaces

An admin who operates more than one organization can switch workspaces:

- `users.tenant_id` is the **home** tenant; the `tenant_memberships` table holds
  any EXTRA tenants the user holds an active grant in (`role` may differ per
  tenant).
- `GET /api/auth/memberships` returns the caller's home + active workspaces
  (scoped to the user — **not** the platform tenant directory). The account menu
  renders a switcher only when this returns more than one.
- `POST /api/auth/switch-workspace { tenantId }` authorizes the move
  **server-side** (home tenant or an `active` membership; the token's tenant is
  never trusted as authority), mints a fresh access token scoped to the target
  tenant + the role held there, and audits it (`WORKSPACE_SWITCH`). The Next
  route `/api/auth/switch-workspace` then re-scopes the httpOnly session cookie
  and the UI re-enters `/admin` (role-aware). Impersonation tokens cannot switch;
  suspended/archived tenants and suspended/revoked memberships are refused.
- A single-tenant admin (the common case) sees exactly one workspace and no
  switcher.

## API surface (all district-scoped)

The customer client (`apps/web/src/lib/api/index.ts`) reaches services through
the BFF proxy `/api/bff/<svc>/<path>` (`app/api/bff/[svc]/[...path]/route.ts`).
Two service namespaces back the district console:

| Concern | Service (`svc`) | Path prefix |
|---|---|---|
| Overview read-models (district/school) | `admin` (admin-svc) | `/admin/districts/:id/*`, `/admin/schools/:id/*` |
| District CRUD: schools, learners, staff, school-assignments, activity, analytics, iep, interventions, classrooms, families, usage, settings | `identity` (identity-svc) | `/api/district/*` |

`viaService` surfaces upstream `4xx/5xx` as a typed error `Result`
(`SVC_<status>`) with a correlation `ref`; the UI renders retryable error /
empty / loading states rather than crashing.

> **Path note.** `/api/bff/admin/admin/districts/...` is correct, not a bug: the
> first `admin` is the BFF service name, the second is admin-svc's own
> `/admin/...` route prefix. The proxy strips `/api/bff/admin` and forwards
> `/admin/districts/...` upstream.

## RBAC (enforced server-side)

- **Customer → platform isolation.** admin-svc mounts all cross-tenant/platform
  routes inside a group with the `requirePlatformActor` preHandler
  (`services/admin-svc/src/lib/namespace-guards.ts`), which 403s any
  district/school/consumer role. A district admin calling
  `/api/admin/overview/tenants` (or any `/api/admin/overview/*`) gets **403** by
  design — and the customer app no longer makes that call.
- **Tenant scoping.** Every `/api/district/*` and `/admin/districts/:id/*`
  handler re-checks the actor's role and pins the query to the actor's tenant; a
  district admin cannot read another district's data even by guessing a UUID
  (see `services/admin-svc/tests/district-overview-authz.test.ts`).
- **Frontend hiding is not security.** UI gates (`requireRole`, layouts) are UX
  only; the services are the authority.

## Assisted access ("View as")

District/school admins can open a permission-gated, time-limited, fully audited
support session for users in their scope (school admins, teachers). The session
renders an `ImpersonationBanner` ("You are viewing as … Actions are audited")
with an explicit exit, and impersonation start/stop is recorded in the audit
trail. See `docs/admin-review/` for the impersonation contract and audit fields.

## Troubleshooting

**A district page returns 403.** It is calling a platform endpoint. District
pages must use `/api/district/*` or `/admin/districts/:id/*` only. The regression
guard `apps/web/src/lib/__tests__/district-platform-endpoint-isolation.test.ts`
fails the build if a customer surface references a platform endpoint
(`listTenants`, `/api/admin/overview/*`, `/api/admin-svc/settings/platform`, …).

**The overview returns 500.** `viaService` returns an error `Result` with a
`ref`. Find that ref in the admin-svc logs for the failing query. The
district-overview handler is null-safe for empty/newly-provisioned districts
(zero schools/learners/settings render setup states), so a 500 indicates a
genuine backend/data error, not an empty tenant.

**"Oakland Unified" (or any wrong org) appears.** This was the seeded demo tenant
leaking via the platform `listTenants()` call and a hardcoded i18n `scopeName`.
Both are removed; the header now uses the real `districtName`. If a wrong name
appears, verify `session.tenantId` and the overview payload's `districtName`.

## Local / staging QA

1. Sign in as a seeded `district_admin` (`apps/web/src/server/db/seed.ts`).
2. Open `/admin` → district overview loads; the eyebrow shows the **real**
   district name, KPI cards + charts render, no console 403/500.
3. Click every sidebar item (`components/shell/nav-config.tsx`) → each route
   loads a real page or a real empty state.
4. School admins → Add assignment → assign to a school → row appears, audit
   logged; Revoke → confirm + row removed.
5. `/admin/settings` → profile renders; district admins see an **Organization**
   card linking to `/admin/district/settings`; no platform policy toggles.
6. Confirm a direct call to `/api/bff/admin/api/admin/overview/tenants` as a
   district admin still returns **403**.

Run the guards: `pnpm prod:no-demo && pnpm clicks:audit && pnpm rbac:audit &&
pnpm admin:separation && pnpm route:audit` and the targeted regression test
`pnpm --filter @aivo/web exec vitest run src/lib/__tests__/district-platform-endpoint-isolation.test.ts`.
