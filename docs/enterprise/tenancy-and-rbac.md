# Tenancy & RBAC

## Tenancy model

The unit of physical tenancy is the **organization or family**, not the learner.

| `tenants.type` | Meaning | Seat model |
|---|---|---|
| `B2C_FAMILY` | A parent + their children | 1 learner per parent (B2C_PARENT_PAY) |
| `B2B_SCHOOL` | A single school | `seat_limit` |
| `B2B_DISTRICT` | A district / school system | `seat_limit` (+ seat pools) |
| `B2B_NONPROFIT` | A nonprofit sponsor | `seat_limit` |
| `B2B_FOUNDATION` | A foundation sponsor | `seat_limit` |

`tenants.licensing_tier` (`B2C_PARENT_PAY` | `B2B_SEAT_LICENSED`) drives seat
enforcement; `tenants.settings.orgKind` records `district|nonprofit|foundation`
for sponsor orgs.

### Learners are federated units, not tenants

Each learner (`learners.id`, a UUID shared verbatim across `apps/web` and
identity-svc) carries its own:

- **brain** (`learner_brain_profiles`),
- **curriculum** (`learners.curriculum_alignment` / `jurisdiction`, resolved by
  location — see [Flows](./flows.md#curriculum-by-location)),
- **credential** (`learner_pin_credentials`, argon2 + lockout, the single
  authoritative PIN store),
- **authorization** (`learner_access_grants` — one row per
  granting-parent × user × learner × relationship).

Isolation is enforced server-side by Postgres **RLS** (`withTenantContext`) plus
per-learner grant checks (`family-svc` `resolveLearnerAccess`, fail-closed). A
principal scoped to learner A gets nothing on learner B; nothing leaks across
tenants. Rationale and the decision to keep this model (vs. tenant-per-learner)
are recorded in [ADR 0001](../adr/0001-learners-as-federated-units.md).

## Roles

Roles are the `user_role` Postgres enum (`packages/db`) and the `Role` enum in
`@aivo/security`:

| Role | Scope |
|---|---|
| `PLATFORM_ADMIN` | Everything (control plane) |
| `DISTRICT_ADMIN` | One district tenant: its schools, staff, learners |
| `SCHOOL_ADMIN` | One school |
| `SPED_LEAD` | School-scoped IEP/SPED lead |
| `NONPROFIT_ADMIN` / `FOUNDATION_ADMIN` | One sponsor tenant (district-equivalent powers) |
| `TEACHER` | Assigned/shared learners (caseload) |
| `PARENT` / `CAREGIVER` / `THERAPIST` | Owned or granted learners |
| `LEARNER` | Self only (PIN session) |
| `SALES` / `MARKETING` / `SUPPORT` / `FINANCE` / `DEVOPS` / `ENGINEERING` | Internal platform teams |

Platform operator roles map to control-plane UX roles in
`apps/platform-admin/src/lib/rbac/roles.ts` (`super`, `devops`, `finance`,
`sales`, `marketing`, `security`, `support`).

## Permissions & enforcement (three layers)

1. **Nav filtering** — `apps/platform-admin` filters consoles by role before
   render (`ROLE_ACCESS`, `NAV_PERMISSION`).
2. **Route gate** — every service route re-authorizes from the signed JWT:
   `requirePermission` / `requirePlatformAdmin` (admin-svc),
   `requirePlatformActor` / `requireEnterpriseActor` namespace guards, and
   `requireStepUp` for high-risk operations.
3. **Data scope** — learner reads run inside `withTenantContext` (RLS) +
   per-learner grant checks. The client RBAC map is UX only; the authoritative
   permission set is `@aivo/security` `rolePermissions`.

Role→permission mappings live in `packages/security/src/permissions.ts`. High-risk
operations (impersonation, tenant suspend/delete, role change, billing/config
mutation, seat-cap change) additionally require a fresh **step-up** factor.

## Access rules (enforced server-side)

- Parent → only owned/accepted learners.
- Teacher → only assigned/shared learners.
- School admin → only their school; district admin → only their district;
  nonprofit/foundation admin → only their sponsor tenant.
- Platform admin → all.
- No cross-tenant access via guessed IDs (RLS + grant checks); covered by
  `apps/web/.../teacher-scope.test.ts`, `family-svc/.../therapist-scope.test.ts`,
  `family-svc/.../policy-resolver.test.ts`.
- **Class rosters drive teacher access (Prompt J2):** Every classroom write
  (school-admin `admin-svc` classrooms/roster, `POST /api/district/classrooms`,
  and SIS/SCIM `roster-core.ts`) validates `teacherId` tenant/role/active state
  and syncs `learner_teachers` (`source` = `classroom` | `district` | `sis`) in
  the same transaction without revoking `parent_invited` links.
- **Caseload staff roles & fail-closed login (Prompt J2):** `COUNSELOR`,
  `PARAPROFESSIONAL`, and `CASE_MANAGER` carry least-privilege caseload-only
  capabilities; `SPED_LEAD` can assign caseloads within assigned schools;
  unrecognized identity roles fail closed with HTTP 403 and never fall back to
  `parent`.
- **Canonical district home & first-run checklist:** `/admin` redirects
  `district_admin` to `/admin/district/overview`, which renders
  `DistrictFirstRunChecklist` backed by `GET /api/district/setup` and
  `PATCH /api/district/settings/complete`.
