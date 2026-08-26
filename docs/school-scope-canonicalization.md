# School-scope canonicalization

One meaning for `tenantId` and `schoolId` across customer administration.
This document is the source of truth for the invariants, the resolver
architecture, the legacy adapter, and migration `0234`.

## The defect this removes

Two incompatible school models coexisted:

- **identity-svc** modeled schools correctly: `schools.tenant_id` ties a
  school record to its owning tenant; `school_admin_assignments` holds the
  durable set of schools a SCHOOL_ADMIN / SPED_LEAD may act on.
- **admin-svc** (and the `apps/web` customer console feeding it) treated the
  **tenant id as the school id**: every `/admin/schools/:schoolId/*` route
  authorized with the literal equality `payload.tenantId === :schoolId`
  ("the school IS a tenant"), eight separate guard implementations deep, and
  the web passed `session.tenantId` wherever a `schoolId` prop was needed.

The equality happened to hold for single-school customers (each provisioned
as its own `B2B_SCHOOL` tenant) and made multi-campus tenants impossible:
a district admin could never address a real campus, a multi-school admin
could never switch, and any code path that received a REAL `schools.id`
silently matched nothing.

## Invariants (normative)

1. `tenantId` identifies the **customer organization** (`tenants.id`).
2. `schoolId` identifies a **school record** (`schools.id`).
3. A school belongs to a tenant through `schools.tenant_id`.
4. A school administrator may be assigned to one or more schools;
   `availableSchoolIds` comes from durable `school_admin_assignments`
   rows (merged with the legacy `users.school_id` pin), **never from
   client input**.
5. `selectedSchoolId` (`?school=`, body fields) is a **preference** that
   must be a member of `availableSchoolIds`; anything else fails closed.
6. A district admin may address a school only when that school belongs to
   the district tenant.
7. A SPED lead acts only within the schools and caseload permissions
   granted to the actor.
8. Platform operators enter customer scope only through the audited
   impersonation contract (`impersonatedBy` attribution; the token carries
   the customer role, tenant, and — as of this work — the subject's school
   claims).
9. **`tenantId` and `schoolId` are never assumed equal.** Legacy ids are
   bridged by the explicit mapping below.

## The resolvers (one per plane)

| Plane | Resolver | Consumers |
| --- | --- | --- |
| Services (DB-backed) | `resolveSchoolAccessContext` in `@aivo/db` (`packages/db/src/school-scope.ts`) | identity-svc `requireSchoolAdmin` hook; admin-svc `requireSchoolScope` guard (`services/admin-svc/src/lib/school-scope.ts`) used by every `/admin/schools/:schoolId/*` route; `district-adaptive`'s pre-read validation |
| Web (claims-based) | `resolveCustomerAdmin` (`apps/web/src/lib/admin-dashboard/scope.ts`) and `resolveSchoolPageScope` (`apps/web/src/lib/admin/school-scope.ts`), both over the pure `selectSchoolForScope` from `@aivo/admin-contracts` | the customer dashboard; every `/admin/school/**` page |

The shared contract — `AdminActorScope`, `SchoolIdSource`,
`selectSchoolForScope`, and the structured error codes — lives in
`@aivo/admin-contracts` (`packages/admin-contracts/src/scope.ts`).

### Server resolution (fails closed at every step)

1. Role must be a customer admin role that can hold school scope
   (SCHOOL_ADMIN, SPED_LEAD, DISTRICT_ADMIN, NONPROFIT_ADMIN,
   FOUNDATION_ADMIN — per-route allowlists narrow further). PLATFORM_ADMIN
   is never admitted; operators arrive via impersonation tokens carrying a
   customer role.
2. The token must carry a tenant claim and a subject.
3. The requested school id (explicit request, else the token's primary
   `schoolId` claim for school-scoped roles) must resolve to a school
   record: `schools` table → `school_tenant_aliases` mapping →
   pre-migration `B2B_SCHOOL` tenant adapter.
4. The school's owning tenant must equal the actor's tenant
   (`school_not_in_tenant` otherwise — district admins included).
5. School-scoped roles must hold an ACTIVE durable assignment to the
   school (`school_not_assigned`, or `assignment_revoked` when a
   soft-deleted row exists) — except inside a **single-campus tenant**,
   where tenant membership *is* the campus assignment (the tenant has
   exactly one campus by construction).

The resolved `SchoolAccessContext` also answers the data-plane question the
old equality answered implicitly:

- `ctx.tenantId` keys the org-scoped tables (`learners.tenant_id`,
  `lesson_sessions.tenant_id`, `admin_audit_log.tenant_id`, …).
- `ctx.campusKeys` keys the campus-scoped tables
  (`admin_classrooms.school_id`, `learner_import_jobs.school_id`, …): the
  canonical school id first, plus the legacy alias id for rows written
  before the backfill.
- `ctx.singleCampusTenant` marks tenants whose data plane IS the campus:
  org-keyed reads need no campus predicate there (and adding one would drop
  legacy rows whose `school_id` is NULL); multi-campus tenants narrow
  org-keyed reads through learner/staff campus membership
  (`tenantCampusFilter`).

### Structured errors

Every denial answers `{ error: <code>, message }` with one of:

| Code | Meaning | Status |
| --- | --- | --- |
| `school_not_selected` | school-scoped request with no resolvable campus | 400 |
| `school_not_assigned` | no ACTIVE durable assignment to the school | 403 |
| `school_not_in_tenant` | school exists outside the actor's tenant (indistinguishable from "no such school" by design) | 403 |
| `assignment_revoked` | the actor's assignment was soft-deleted (stale token) | 403 |
| `invalid_scope` | unknown role / missing tenant claim / malformed token | 400/403 |

Denied attempts emit security telemetry: the
`admin_school_scope_denials_total{reason,role}` counter plus a structured
log line (actor id, role, tenant, requested school id, impersonator —
never learner data) from `admin-svc.school-scope` and
`identity-svc.school-scope`.

## The legacy adapter (explicit mapping, not equality)

`school_tenant_aliases` (migration 0234) is the durable mapping for
single-school deployments whose tenant id historically doubled as the
school id:

```
legacy_tenant_id  →  school_id (canonical schools row)  +  tenant_id  +  created_school
```

- A request naming the legacy id resolves through the alias to the
  canonical school and is served under the canonical id from then on.
- Pre-migration data (an alias table that does not exist yet, or a fresh
  `B2B_SCHOOL` tenant) resolves through the tenant record's own type — an
  explicit typed lookup, not an id comparison; cross-tenant requests for
  such ids still fail `school_not_in_tenant`.
- Web sessions that predate school claims forward the tenant id as the
  requested campus with `schoolIdSource: "legacy_tenant_alias"` — a
  documented alias the server maps, never an assumption of equality.

## Migration 0234 (reversible)

`packages/db/drizzle/0234_school_scope_canonicalization.sql` /
`drizzle/down/0234_school_scope_canonicalization.down.sql`:

1. Creates `school_tenant_aliases`.
2. Creates a canonical `schools` row (fresh uuid — deliberately different
   from the tenant id) for every `B2B_SCHOOL` tenant that has none
   (`created_school = true`); adopts the oldest existing row otherwise
   (`created_school = false`).
3. Backfills `users.school_id` (SCHOOL_ADMIN / SPED_LEAD / TEACHER) and
   `learners.school_id` for created-school tenants only — for those,
   nothing could reference the new school before the migration, so the
   down path (NULL every reference to a created school, drop the created
   rows) restores the exact pre-migration state. The `users.school_id`
   backfill is what makes the next token mint carry a REAL `schools.id`.
4. Rewrites the campus-keyed admin-svc tables (`admin_classrooms`,
   `admin_notification_prefs`, `learner_import_jobs`,
   `learner_import_records`, `school_learners`) from the legacy tenant id
   to the canonical school id, via the alias mapping. The down migration
   maps them back (including rows written after the migration — which is
   what pre-0234 code expects).

Ordering: migrations run before rollout (repo convention); the runtime
adapter covers any window in between.

## Impersonation

Both impersonation minters now carry the SUBJECT's school claims:

- `POST /api/admin/impersonate` (legacy, `impersonatedBy` attribution)
  loads the subject's durable assignments at mint time and mints
  `schoolId` + `availableSchoolIds` alongside the customer role + tenant.
- The Sprint-9 minter (`buildImpersonationClaims`) forwards the subject's
  primary `schoolId` (durable assignments are re-verified server-side on
  every request regardless).

Attribution is unchanged: audit rows record the operator as `actorId` with
the subject in `onBehalfOfId` (or `act` in the Sprint-9 shape).

## Known, deliberate exceptions

- **tenant-svc `internal-reports` / reports-svc registry**: the platform
  reporting universe emits one row per school and represents a school-less
  tenant as a single row with `schoolId === tenantId`. That is a
  **reporting label** on an internal, service-token-guarded feed (growth /
  MRR roll-ups) — not an authorization decision — and its wire format has
  downstream consumers. Left as documented.
- **iep-svc** authorizes per-learner through its relationship model
  (`resolveIepLearnerAccess`); its coarse `requireSchoolScope` role gate is
  backed by tenant-conjunct queries on every read, so no cross-tenant path
  exists. Aligning its school-level gates with the shared resolver is that
  service's own workstream.
- **`readSchoolServeSources`** (`apps/web`) reads two tenant-keyed tables
  with no campus column; a multi-campus tenant sees organization-wide serve
  posture on those two cards until the tables grow a campus key. The scope
  identity on the envelope is honest about this.

## Testing

- `packages/db/src/__tests__/school-scope.test.ts` — the full resolver
  matrix (positive + negative) against `createSchoolScopeFakeDb`, the
  shared fixture db exported from `@aivo/db` test-helpers.
- `packages/admin-contracts/src/scope.test.ts` — the pure selection
  semantics.
- `services/identity-svc/tests/require-school-admin.test.ts` — the hook,
  both as a pure resolver and behind Fastify with real JWTs.
- `services/admin-svc/tests/school-admin-stores.test.ts`,
  `school-overview-authz.test.ts`, `school-actions.test.ts`,
  `caseload-drilldown-authz.test.ts` — route-level positive/negative
  coverage (the DATABASE_URL-gated suites exercise the legacy adapter on
  real `B2B_SCHOOL` tenants).
- `apps/web/src/lib/admin-dashboard/__tests__/scope.test.ts` — the web
  resolver: validated selection, fail-closed denials, the legacy alias,
  and the registry's read-nothing gate.

Every fixture uses deliberately different UUIDs for `tenantId` and
`schoolId`; the only same-id cases are the explicit legacy-adapter tests,
where the id is exercised as a mapping key.
