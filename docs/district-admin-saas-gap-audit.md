# District Admin SaaS Platform — Gap Audit

Branch: `claude/district-admin-dashboard-1o3z1t`
Scope: the **district admin** experience in `apps/web` (`/admin` + `/admin/district/*`)
and the backend routes that serve it (`services/admin-svc`, `services/identity-svc`).

## How to read this

The district console on this branch was already built out across ~90 prior
commits: every `/admin/district/*` route renders real, tenant-scoped data, every
mutation hits a durable backend, and the repo's own production guards
(`pnpm prod:no-demo`, `prod:gaps`, `clicks:audit`, `rbac:audit`, `route:audit`,
`admin:separation`) all pass. The failures described in the original request
(overview 500, `/api/.../tenants` 403, "Oakland Unified" stub, crashing
`/admin/district/admins` and `/admin/district/settings`) were reproduced against
**deployed `main`**, not this branch — most were already resolved here.

This audit records the **genuine remaining defects** found on this branch and the
fixes applied in this change, plus the verified state of each district-admin area.

## Root-cause analysis of the four reported failures

| # | Reported symptom | Root cause (this branch) | Resolution |
|---|---|---|---|
| 1 | `GET /api/bff/admin/admin/districts/:id/overview` → **500** | The doubled `admin/admin` is **not** malformed: `admin` is the BFF service name and `/admin/districts/...` is that service's route prefix, so the proxy forwards `/admin/districts/...` correctly. The deployed 500 came from the admin-svc district-overview handler. On this branch that handler (`services/admin-svc/src/routes/district-overview.ts`) was rewritten to be null-safe for freshly-provisioned/empty districts (every optional row uses `?.`/`?? fallback`, counts default to 0). `viaService` surfaces any upstream 5xx as a typed `SVC_500` error Result, which the overview component renders as a retryable `ErrorState` — never a hard crash. | No code change required on this branch; documented + covered by the empty-district expectation. The header no longer depends on a separate call that could fail it. |
| 2 | `GET /api/bff/admin/api/admin/overview/tenants` → **403** | The district overview header rendered `AdminAccountMenu`, which called `api.listTenants()` → `/api/admin/overview/tenants`. That route lives in the admin-svc **platform** namespace, gated by `requirePlatformActor`, which 403s every non-platform role. A customer (district) admin should never call it. | **Fixed.** Removed `listTenants()` from `AdminAccountMenu` and deleted it from the customer API client. The menu now shows the caller's own scoped workspace. |
| 3 | "Oakland Unified" shown for unrelated districts | Two leaks: (a) `AdminAccountMenu` fell back to `list[0].name` from the all-tenants response, whose first row is the seeded `Oakland Unified` tenant; (b) the overview header rendered the i18n key `admin.district.scopeName`, whose **value was the literal string `"Oakland Unified"`**. | **Fixed.** (a) resolved by #2. (b) the header now renders the real `districtName` from the tenant-scoped overview payload; `scopeName` is now a generic, non-identifying fallback label (`"District workspace"`). Same for the school side (`"Lincoln Elementary"` → `"School workspace"`). |
| 4 | `/admin/district/admins` and `/admin/district/settings` show "Something went wrong" | Crashed on deployed `main`. On this branch both render real data: admins → `DistrictSchoolAdmins` (real `GET/POST /api/district/school-assignments` with a working Add/Revoke flow), settings → `getDistrictSettings()` (real `GET /api/district/settings`). | No crash on this branch; verified working. A separate defect on the shared **account** page (`/admin/settings`) was fixed — see below. |

## Genuine defects found and fixed on this branch

| Feature Area | Route/API/Component | Expected Behavior | Current Behavior (before) | Gap Type | Fix Implemented | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| District overview header | `components/admin/AdminAccountMenu.tsx` | Show the admin's own scoped workspace; never call platform APIs | Called `listTenants()` → platform `/api/admin/overview/tenants` (403); leaked all tenant names incl. seeded "Oakland Unified" | Broken RBAC / Mock data leak | Rewrote menu to take a scoped `workspaceName`; removed the platform call; menu shows the bound tenant only | `district-platform-endpoint-isolation.test.ts` | Fixed |
| District overview header | `components/admin/DistrictOverview.tsx` | Display the real district name | Rendered i18n `scopeName` = hardcoded "Oakland Unified" | Mock data | Eyebrow + account menu now bind to `overview.data.districtName`, with a generic fallback label | `district-platform-endpoint-isolation.test.ts` | Fixed |
| School overview header | `components/admin/SchoolOverview.tsx` + i18n | Show the real school name | Rendered i18n `scopeName` = hardcoded "Lincoln Elementary" | Mock data | i18n `scopeName`/`scopeNameSped` changed to generic fallbacks; prop renamed to `workspaceName` | `district-platform-endpoint-isolation.test.ts` | Fixed |
| School overview name source | `services/admin-svc/src/routes/school-overview.ts` → `SchoolOverview` payload | Payload returns the real school name | Payload had no `schoolName` (header could only ever show a generic label) | Missing | Added an indexed `tenants.name` lookup; payload now returns `schoolName`; header binds to `overview.data.schoolName` with generic fallback | `district-platform-endpoint-isolation.test.ts` | Fixed |
| Customer API client | `lib/api/index.ts` | No platform control-plane calls exposed to customer admins | Exposed `listTenants`, `getAdminSettings`, `setAdminMfaRequired`, `setAuditLogging` (all platform endpoints) | Broken RBAC | Removed all four from the customer client; documented why | `district-platform-endpoint-isolation.test.ts` | Fixed |
| Admin account page | `app/admin/settings/page.tsx` + `components/admin/AdminSettingsClient.tsx` | Account profile + pointer to org-scoped settings | "Workspace settings" card called platform `/api/admin-svc/settings/platform` + MFA/audit toggles → 403 for every customer admin; copy said "platform team members" | Broken RBAC / wrong scope | Replaced platform card with a scoped **Organization** card (district admins link to `/admin/district/settings`; school admins see "managed by your district"); kept profile + edit | `district-platform-endpoint-isolation.test.ts` | Fixed |
| Platform overview routes (defense-in-depth) | `services/admin-svc/src/routes/platform-overview-demo.ts` | Inner guard consistent with the `requirePlatformActor` group guard | Inner `requireAdmin` accepted `DISTRICT_ADMIN`/`SCHOOL_ADMIN` (dead under the group guard, but a latent footgun returning the full tenant list) | Broken RBAC | Tightened inner guard to `isPlatformRole(...)` so it matches the namespace guard | `services/admin-svc` `namespace-guards.test.ts` (group 403) | Fixed |

## Verified-complete district-admin areas (built in prior commits)

Each was inspected on this branch; all render real, district-scoped data with
real mutations, search/filter/sort where applicable, and loading/empty/error
states. No no-op buttons (`pnpm clicks:audit` = 0 findings), no mock fallbacks in
production paths (`pnpm prod:no-demo` passes), RBAC enforced server-side
(`pnpm rbac:audit` = 0 findings).

| Feature Area | Route | Component / API | Status |
|---|---|---|---|
| Overview (KPIs, IEP card, setup signals, recent activity, SPED roll-up, learners-by-school) | `/admin` (district_admin) | `DistrictOverview` → `GET /admin/districts/:id/overview`, `…/iep-summary` | Complete |
| Schools | `/admin/district/schools`, `/schools/[id]`, `/schools/import` | `GET /api/district/schools` (+ detail, CSV import) | Complete |
| Learners (tenant-scoped) | `/admin/district/learners`, `/learners/[id]`, `/learners/provision` | `GET /api/district/learners` (+ detail, provisioning wizard) | Complete |
| Staff & teachers | `/admin/district/staff`, `/staff/[id]`, `/teachers/import` | `GET /api/district/staff` (+ detail, CSV import) | Complete |
| School admins / SPED leads | `/admin/district/admins` | `DistrictSchoolAdmins` → `GET/POST /api/district/school-assignments`, `…/:id/revoke` | Complete |
| Activity log | `/admin/district/activity` | `GET /api/district/activity` | Complete |
| Analytics | `/admin/district/analytics` | `GET /api/district/analytics/*` (engagement, cohorts, mastery) | Complete |
| IEP & Compliance | `/admin/district/iep` | `GET /api/district/iep/*` | Complete |
| Interventions | `/admin/district/interventions` | `GET /api/district/interventions` | Complete |
| Classrooms | `/admin/district/classrooms` | `GET /api/district/classrooms` | Complete |
| Families | `/admin/district/families` | `GET /api/district/families` | Complete |
| Usage & limits | `/admin/district/usage` | `GET /api/district/usage` | Complete |
| District settings | `/admin/district/settings` | `GET /api/district/settings` | Complete |
| Assisted access ("View as") | shared admin shell | `ImpersonationBanner` + identity-svc impersonation; audited, reversible | Complete (see `docs/admin-review/`) |

## Known limitations (true external/backend constraints, not unfinished UI)

1. **Multi-district workspace switcher.** This is a single-tenant-per-user data
   model: `users.tenantId` is one column and there is **no** membership join
   table (`packages/db/src/schema/users.ts`). A user — including a district admin
   — belongs to exactly one tenant; the `school_admin_assignments` table only
   maps a user to multiple *schools within* their district. The account menu
   therefore shows one workspace, which is correct for every admin today. True
   multi-district membership is not a "one endpoint" add: it requires a new
   user↔tenant membership table + migration, identity-svc login/session changes
   to enumerate memberships, and **JWT re-scoping on switch** (the access token
   carries a single `tenantId`, so selecting another workspace must mint a new
   token for that tenant) — i.e. a change to the auth security boundary. That is
   a deliberate product/auth decision, scoped separately and not implemented here
   precisely because it cannot be added safely without the full auth flow. The
   removed switcher was platform-scoped/cross-tenant — never a valid customer
   feature.
2. **District overview 500 (deployed).** Reproduced only against deployed `main`;
   the rewritten handler on this branch is null-safe for empty districts. If a
   500 recurs in an environment, capture the admin-svc log line — `viaService`
   returns a `ref` (`AIVO-…`) on the client error envelope for correlation.
