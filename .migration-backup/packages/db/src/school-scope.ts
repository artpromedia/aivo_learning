/**
 * THE server-side school-scope resolver (school-scope canonicalization,
 * docs/school-scope-canonicalization.md).
 *
 * Every service that authorizes a school-scoped request — identity-svc's
 * `requireSchoolAdmin` hook, every admin-svc `/admin/schools/:schoolId/*`
 * route — resolves the requested school THROUGH THIS MODULE. There is one
 * implementation of the invariants, not eight:
 *
 *   - `tenantId` (customer organization) and `schoolId` (school record) are
 *     authorized INDEPENDENTLY; they are never compared for equality.
 *   - A school belongs to a tenant through `schools.tenant_id`; a district
 *     admin may address a school only when that row names their tenant.
 *   - School-scoped roles (SCHOOL_ADMIN / SPED_LEAD) additionally need an
 *     ACTIVE durable assignment (`school_admin_assignments`, merged with the
 *     legacy `users.school_id` pin) to the requested school.
 *   - Legacy single-school deployments — where the tenant id historically
 *     doubled as the school id — resolve through the explicit
 *     `school_tenant_aliases` mapping (or, pre-migration, through the
 *     tenant row's own B2B_SCHOOL type). Within such a tenant, tenant
 *     membership in a school-scoped role IS the campus assignment, because
 *     the tenant has exactly one campus by construction.
 *   - Everything else fails closed with a structured `ScopeErrorCode`.
 *
 * The resolver also answers the DATA question routes used to answer with
 * id equality: which keys select this campus's rows.
 *   - `tenantId` keys the org-scoped tables (`learners.tenant_id`,
 *     `lesson_sessions.tenant_id`, …). For a legacy school-tenant this is
 *     the same value the old code used — via the mapping, not equality.
 *   - `campusKeys` keys the campus-scoped tables (`admin_classrooms
 *     .school_id`, `learner_import_jobs.school_id`, `learners.school_id`,
 *     …): the canonical school id first, plus the legacy alias id when one
 *     exists, so rows written before the 0234 backfill keep resolving.
 *   - `singleCampusTenant` is true when the tenant's data plane IS the
 *     campus (B2B_SCHOOL): org-keyed reads need no additional campus
 *     predicate there, and requiring one would drop legacy rows whose
 *     `school_id` is NULL.
 */
import { and, eq, inArray, isNull, isNotNull, or, sql } from "drizzle-orm";
import {
  scopeDenial,
  type ScopeDenial,
  type ScopeErrorCode,
} from "@aivo/admin-contracts";
import { schools } from "./schema/schools.js";
import { tenants } from "./schema/tenants.js";
import { users } from "./schema/users.js";
import { learners } from "./schema/learners.js";
import { schoolAdminAssignments } from "./schema/school-admin-assignments.js";
import { schoolTenantAliases } from "./schema/school-tenant-aliases.js";

export type { ScopeDenial, ScopeErrorCode };
export { scopeDenial };

/** Roles whose school access is pinned by durable assignment. */
export const SCHOOL_SCOPED_ADMIN_ROLES = ["SCHOOL_ADMIN", "SPED_LEAD"] as const;
/** Roles that hold org-wide school access within their own tenant. */
export const ORG_SCOPED_ADMIN_ROLES = [
  "DISTRICT_ADMIN",
  "NONPROFIT_ADMIN",
  "FOUNDATION_ADMIN",
] as const;

// ---------------------------------------------------------------------------
// Durable assignments (moved here from identity-svc so every service shares
// ONE implementation; identity-svc re-exports these).
// ---------------------------------------------------------------------------

/** A single resolved school assignment for a user. */
export interface SchoolAssignment {
  schoolId: string;
  role: string;
  /** Distinguishes the legacy single-school pin from a durable row. */
  source: "users.school_id" | "school_admin_assignments";
}

/**
 * Resolve every active school assignment for `userId` within `tenantId`,
 * for one or more of the given roles.
 *
 * - Reads every active (`removed_at IS NULL`) row from
 *   `school_admin_assignments` (authoritative).
 * - Reads the legacy `users.school_id` pin (so admins who haven't been
 *   migrated to the new table still resolve correctly).
 * - Merges + de-duplicates by `schoolId`; the durable-row source wins.
 *
 * Returns an empty array (NOT throws) when tenantId is empty, the user has
 * no qualifying assignments, or the assignments table doesn't exist yet
 * (pre-migration) — an admin login can't fail on a transient resolver
 * issue; the legacy `schoolId` claim still works.
 */
export async function loadSchoolAssignments(
  db: any,
  userId: string,
  tenantId: string,
  roles: readonly string[] = SCHOOL_SCOPED_ADMIN_ROLES,
): Promise<SchoolAssignment[]> {
  if (!userId || !tenantId || roles.length === 0) return [];

  const byId = new Map<string, SchoolAssignment>();

  try {
    const roleClause = roles.length === 1
      ? eq(schoolAdminAssignments.role, roles[0])
      : or(...roles.map((r) => eq(schoolAdminAssignments.role, r)));
    const rows = await db
      .select({
        schoolId: schoolAdminAssignments.schoolId,
        role: schoolAdminAssignments.role,
      })
      .from(schoolAdminAssignments)
      .where(
        and(
          eq(schoolAdminAssignments.userId, userId),
          eq(schoolAdminAssignments.tenantId, tenantId),
          isNull(schoolAdminAssignments.removedAt),
          roleClause,
        ),
      );
    for (const r of rows as Array<{ schoolId: string; role: string }>) {
      byId.set(r.schoolId, {
        schoolId: r.schoolId,
        role: r.role,
        source: "school_admin_assignments",
      });
    }
  } catch {
    // Table missing (pre-migration) or transient DB failure — fall through
    // to the legacy pin so the login isn't blocked.
  }

  try {
    const [pin] = await db
      .select({
        schoolId: users.schoolId,
        role: users.role,
        tenantId: users.tenantId,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (
      pin
      && pin.schoolId
      && pin.tenantId === tenantId
      && pin.role
      && roles.includes(String(pin.role))
      && !byId.has(pin.schoolId)
    ) {
      // An EXPLICIT revocation beats the implicit legacy pin: when a
      // durable assignment row for this exact campus exists but was
      // soft-removed, the stale `users.school_id` pin must not resurrect
      // the access (release-certification stale-role finding — the pin
      // fallback exists only for admins who predate the assignments
      // table, i.e. who have NO row for the campus at all).
      let explicitlyRevoked = false;
      try {
        const [revoked] = await db
          .select({ id: schoolAdminAssignments.id })
          .from(schoolAdminAssignments)
          .where(
            and(
              eq(schoolAdminAssignments.userId, userId),
              eq(schoolAdminAssignments.tenantId, tenantId),
              eq(schoolAdminAssignments.schoolId, pin.schoolId),
              isNotNull(schoolAdminAssignments.removedAt),
            ),
          )
          .limit(1);
        explicitlyRevoked = !!revoked;
      } catch {
        // Assignments table missing (pre-migration) — no revocation can
        // exist, the pin stands.
      }
      if (!explicitlyRevoked) {
        byId.set(pin.schoolId, {
          schoolId: pin.schoolId,
          role: String(pin.role),
          source: "users.school_id",
        });
      }
    }
  } catch {
    // No-op — the durable-row path may still have populated the map.
  }

  return [...byId.values()];
}

/**
 * Verify the caller has an active assignment to `schoolId` for at least one
 * of the given roles. Always tenant-filtered.
 */
export async function hasSchoolAssignment(
  db: any,
  userId: string,
  tenantId: string,
  schoolId: string,
  roles: readonly string[] = SCHOOL_SCOPED_ADMIN_ROLES,
): Promise<boolean> {
  if (!userId || !tenantId || !schoolId || roles.length === 0) return false;
  const assignments = await loadSchoolAssignments(db, userId, tenantId, roles);
  return assignments.some((a) => a.schoolId === schoolId);
}

/**
 * True when the caller USED to hold an assignment to `schoolId` that was
 * soft-removed — lets denials distinguish `assignment_revoked` (an old
 * token outliving a revocation) from plain `school_not_assigned`.
 */
export async function hasRevokedSchoolAssignment(
  db: any,
  userId: string,
  tenantId: string,
  schoolId: string,
): Promise<boolean> {
  if (!userId || !tenantId || !schoolId) return false;
  try {
    const [row] = await db
      .select({ id: schoolAdminAssignments.id })
      .from(schoolAdminAssignments)
      .where(
        and(
          eq(schoolAdminAssignments.userId, userId),
          eq(schoolAdminAssignments.tenantId, tenantId),
          eq(schoolAdminAssignments.schoolId, schoolId),
          isNotNull(schoolAdminAssignments.removedAt),
        ),
      )
      .limit(1);
    return Boolean(row);
  } catch {
    return false;
  }
}

/**
 * Insert a new active assignment, or no-op if one already exists for the
 * same (user, school, role). Idempotent via the partial-unique index.
 */
export async function assignSchoolAdmin(
  db: any,
  input: {
    tenantId: string;
    userId: string;
    schoolId: string;
    role: "SCHOOL_ADMIN" | "SPED_LEAD" | string;
    assignedBy?: string | null;
  },
): Promise<void> {
  await db
    .insert(schoolAdminAssignments)
    .values({
      tenantId: input.tenantId,
      userId: input.userId,
      schoolId: input.schoolId,
      role: input.role,
      assignedBy: input.assignedBy ?? null,
    })
    .onConflictDoNothing({
      target: [
        schoolAdminAssignments.userId,
        schoolAdminAssignments.schoolId,
        schoolAdminAssignments.role,
      ],
      where: sql`removed_at IS NULL`,
    });
}

/**
 * Soft-remove every active assignment matching the predicate. Preserves
 * history (`removed_at` / `removed_by` are set instead of DELETE).
 */
export async function removeSchoolAdminAssignment(
  db: any,
  input: {
    tenantId: string;
    userId: string;
    schoolId: string;
    role: string;
    removedBy?: string | null;
  },
): Promise<void> {
  await db
    .update(schoolAdminAssignments)
    .set({
      removedAt: new Date(),
      removedBy: input.removedBy ?? null,
    })
    .where(
      and(
        eq(schoolAdminAssignments.tenantId, input.tenantId),
        eq(schoolAdminAssignments.userId, input.userId),
        eq(schoolAdminAssignments.schoolId, input.schoolId),
        eq(schoolAdminAssignments.role, input.role),
        isNull(schoolAdminAssignments.removedAt),
      ),
    );
}

// ---------------------------------------------------------------------------
// School record resolution (schools table → alias mapping → legacy tenant)
// ---------------------------------------------------------------------------

/** How a requested school id resolved to a canonical school record. */
export type SchoolMappingKind =
  /** The id is a `schools.id` row. */
  | "schools_table"
  /** The id was a legacy tenant id, mapped via `school_tenant_aliases`. */
  | "alias"
  /** Pre-migration: the id is a B2B_SCHOOL tenant acting as its own campus. */
  | "legacy_school_tenant";

export interface ResolvedSchoolRecord {
  /** Canonical campus id — a `schools.id` except in the pre-migration
   *  `legacy_school_tenant` case, where the tenant id stands in until the
   *  0234 backfill creates the schools row. */
  schoolId: string;
  /** The owning customer organization. */
  tenantId: string;
  name: string | null;
  mapping: SchoolMappingKind;
  /**
   * Every key under which this campus's rows may be stored in
   * campus-keyed tables: the canonical id first, then the legacy alias id
   * when one exists (rows written before the backfill).
   */
  campusKeys: string[];
  /** True when the owning tenant's data plane IS this single campus. */
  singleCampusTenant: boolean;
}

/**
 * Resolve a requested school id to its canonical record + owning tenant.
 * Pure lookup — NO authorization here; callers authorize against the
 * returned `tenantId` and the durable assignments. Returns null when the id
 * names nothing (unknown id / non-school tenant).
 */
export async function resolveSchoolRecord(
  db: any,
  requestedSchoolId: string,
): Promise<ResolvedSchoolRecord | null> {
  if (!requestedSchoolId) return null;

  // 1. Canonical: a schools row.
  try {
    const [school] = await db
      .select({ id: schools.id, tenantId: schools.tenantId, name: schools.name })
      .from(schools)
      .where(eq(schools.id, requestedSchoolId))
      .limit(1);
    if (school) {
      const campusKeys = [school.id];
      let singleCampusTenant = false;
      // A canonical id may still be the campus of a legacy school-tenant:
      // surface the alias key so pre-backfill rows keep resolving, and mark
      // the tenant single-campus so org-keyed reads stay complete.
      try {
        const [alias] = await db
          .select({ legacyTenantId: schoolTenantAliases.legacyTenantId })
          .from(schoolTenantAliases)
          .where(eq(schoolTenantAliases.schoolId, school.id))
          .limit(1);
        if (alias) {
          campusKeys.push(alias.legacyTenantId);
          singleCampusTenant = true;
        } else {
          const [tenant] = await db
            .select({ type: tenants.type })
            .from(tenants)
            .where(eq(tenants.id, school.tenantId))
            .limit(1);
          singleCampusTenant = tenant?.type === "B2B_SCHOOL";
          if (singleCampusTenant) campusKeys.push(school.tenantId);
        }
      } catch {
        // Alias table missing (pre-migration) — canonical resolution stands.
      }
      return {
        schoolId: school.id,
        tenantId: school.tenantId,
        name: school.name ?? null,
        mapping: "schools_table",
        campusKeys: [...new Set(campusKeys)],
        singleCampusTenant,
      };
    }
  } catch {
    return null;
  }

  // 2. Alias: a legacy tenant id mapped to its canonical campus.
  try {
    const [alias] = await db
      .select({
        legacyTenantId: schoolTenantAliases.legacyTenantId,
        schoolId: schoolTenantAliases.schoolId,
        tenantId: schoolTenantAliases.tenantId,
      })
      .from(schoolTenantAliases)
      .where(eq(schoolTenantAliases.legacyTenantId, requestedSchoolId))
      .limit(1);
    if (alias) {
      let name: string | null = null;
      try {
        const [school] = await db
          .select({ name: schools.name })
          .from(schools)
          .where(eq(schools.id, alias.schoolId))
          .limit(1);
        name = school?.name ?? null;
      } catch {
        /* name is presentation only */
      }
      return {
        schoolId: alias.schoolId,
        tenantId: alias.tenantId,
        name,
        mapping: "alias",
        campusKeys: [alias.schoolId, alias.legacyTenantId],
        singleCampusTenant: true,
      };
    }
  } catch {
    // Alias table missing — fall through to the pre-migration adapter.
  }

  // 3. Pre-migration adapter: a B2B_SCHOOL tenant is its own sole campus.
  //    This is an EXPLICIT typed lookup on the tenant record — the id is
  //    accepted because the record says "this tenant IS a single school",
  //    never because it happens to equal the caller's tenant id.
  try {
    const [tenant] = await db
      .select({ id: tenants.id, name: tenants.name, type: tenants.type })
      .from(tenants)
      .where(and(eq(tenants.id, requestedSchoolId), eq(tenants.type, "B2B_SCHOOL")))
      .limit(1);
    if (tenant) {
      return {
        schoolId: tenant.id,
        tenantId: tenant.id,
        name: tenant.name ?? null,
        mapping: "legacy_school_tenant",
        campusKeys: [tenant.id],
        singleCampusTenant: true,
      };
    }
  } catch {
    return null;
  }

  return null;
}

// ---------------------------------------------------------------------------
// The access-context resolver
// ---------------------------------------------------------------------------

/** The authenticated claims the resolver authorizes against. */
export interface SchoolScopeActor {
  /** users.id (JWT `sub`). */
  sub?: string;
  role?: string;
  /** Customer organization claim. */
  tenantId?: string;
  /** Primary school claim (schools.id). */
  schoolId?: string;
  /** Durable assignment set minted into the token. Advisory only — the
   *  resolver re-verifies against the assignments table. */
  availableSchoolIds?: readonly string[];
  email?: string;
  /** Platform-operator attribution when this token is an impersonation. */
  impersonatedBy?: string;
}

/**
 * The normalized scope every school-scoped route consumes. Authorization
 * of the ORGANIZATION (tenant) and the SCHOOL are both already proven when
 * a context exists — routes never re-derive either from request input.
 */
export interface SchoolAccessContext {
  /** Customer organization that owns the school. */
  tenantId: string;
  /** Canonical campus id. */
  schoolId: string;
  /** Display name when resolvable (presentation only). */
  schoolName: string | null;
  /** Keys under which campus-scoped tables may store this campus's rows. */
  campusKeys: string[];
  /** True when the tenant's data plane IS this single campus. */
  singleCampusTenant: boolean;
  /** How the requested id resolved. */
  mapping: SchoolMappingKind;
  /** The verified actor (subject of the token). */
  actor: {
    sub: string;
    role: string;
    email?: string;
    impersonatedBy?: string;
  };
}

export type SchoolScopeResolution =
  | { ok: true; ctx: SchoolAccessContext }
  | ScopeDenial;

export interface ResolveSchoolAccessOptions {
  /**
   * Roles admitted by the calling route. Defaults to every customer admin
   * role that can hold school scope. Unknown roles ALWAYS fail closed
   * regardless of this list.
   */
  allowedRoles?: readonly string[];
}

const DEFAULT_ALLOWED_ROLES: readonly string[] = [
  ...SCHOOL_SCOPED_ADMIN_ROLES,
  ...ORG_SCOPED_ADMIN_ROLES,
];

/**
 * Resolve + authorize a school-scoped request. Fails closed: every path
 * that cannot PROVE both the organization and the school ends in a typed
 * denial.
 *
 *   1. Role must be admitted (school-scoped or org-scoped customer admin).
 *      PLATFORM_ADMIN is never admitted — operators enter through audited
 *      impersonation tokens that carry the customer role + tenant.
 *   2. The token must carry a tenant claim.
 *   3. The requested id (explicit request, else the token's primary school
 *      claim) must resolve to a school record via `resolveSchoolRecord`.
 *   4. The school's owning tenant must be the actor's tenant
 *      (`school_not_in_tenant` otherwise — for org and school roles alike).
 *   5. School-scoped roles must hold an ACTIVE durable assignment to the
 *      school (`school_not_assigned` / `assignment_revoked`), except within
 *      a single-campus tenant, where tenant membership IS the campus
 *      assignment (the tenant has exactly one campus by construction).
 */
export async function resolveSchoolAccessContext(
  db: any,
  actor: SchoolScopeActor,
  requestedSchoolId: string | undefined | null,
  options: ResolveSchoolAccessOptions = {},
): Promise<SchoolScopeResolution> {
  const allowed = options.allowedRoles ?? DEFAULT_ALLOWED_ROLES;
  const role = actor.role;
  if (!role || !allowed.includes(role) || !DEFAULT_ALLOWED_ROLES.includes(role)) {
    return scopeDenial("invalid_scope", "This role has no school scope.");
  }
  if (!actor.sub) {
    return scopeDenial("invalid_scope", "The token names no subject.");
  }
  const tenantId = actor.tenantId;
  if (!tenantId) {
    return scopeDenial("invalid_scope", "The token carries no tenant context.", 400);
  }

  const schoolScopedRole = (SCHOOL_SCOPED_ADMIN_ROLES as readonly string[]).includes(role);
  const target = (requestedSchoolId || "").trim() || (schoolScopedRole ? actor.schoolId : undefined);
  if (!target) {
    return scopeDenial(
      "school_not_selected",
      schoolScopedRole
        ? "This request names no school and the session has no primary school."
        : "This request names no school.",
    );
  }

  const record = await resolveSchoolRecord(db, target);
  if (!record) {
    // Unknown ids and foreign-tenant ids are indistinguishable to the
    // caller by DESIGN where possible; an id that resolves to nothing is
    // simply not in scope.
    return scopeDenial("school_not_in_tenant", "School not found in your scope.");
  }
  if (record.tenantId !== tenantId) {
    return scopeDenial("school_not_in_tenant", "School not found in your scope.");
  }

  if (schoolScopedRole) {
    // Within a single-campus tenant, tenant membership IS the campus
    // assignment: the tenant has exactly one campus by construction, and
    // requiring a durable row would lock out every legacy deployment that
    // predates the assignments table.
    if (!record.singleCampusTenant) {
      const assigned = await hasSchoolAssignment(db, actor.sub, tenantId, record.schoolId);
      if (!assigned) {
        // Also honour assignments recorded under the legacy alias key
        // (rows written before the 0234 backfill).
        const aliasAssigned = record.campusKeys.length > 1
          ? await hasSchoolAssignment(db, actor.sub, tenantId, record.campusKeys[1])
          : false;
        if (!aliasAssigned) {
          const revoked = await hasRevokedSchoolAssignment(db, actor.sub, tenantId, record.schoolId);
          return revoked
            ? scopeDenial("assignment_revoked", "Your assignment to this school was removed.")
            : scopeDenial("school_not_assigned", "You are not assigned to this school.");
        }
      }
    }
  }

  return {
    ok: true,
    ctx: {
      tenantId,
      schoolId: record.schoolId,
      schoolName: record.name,
      campusKeys: record.campusKeys,
      singleCampusTenant: record.singleCampusTenant,
      mapping: record.mapping,
      actor: {
        sub: actor.sub,
        role,
        email: actor.email,
        impersonatedBy: actor.impersonatedBy,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// Query helpers
// ---------------------------------------------------------------------------

/**
 * Drizzle predicate selecting rows of a CAMPUS-KEYED column (e.g.
 * `admin_classrooms.school_id`, `learner_import_jobs.school_id`) for the
 * resolved campus — under every key the campus may be stored as.
 */
export function campusKeyFilter(ctx: SchoolAccessContext, column: any) {
  return ctx.campusKeys.length === 1
    ? eq(column, ctx.campusKeys[0])
    : inArray(column, ctx.campusKeys);
}

/**
 * Drizzle predicate selecting a TENANT-KEYED row set (e.g. `learners`)
 * narrowed to the resolved campus:
 *   - single-campus tenant → tenant filter only (the tenant IS the campus;
 *     a campus predicate would drop legacy rows with NULL school_id);
 *   - multi-campus tenant → tenant filter AND campus membership.
 */
export function tenantCampusFilter(
  ctx: SchoolAccessContext,
  tenantColumn: any,
  schoolColumn: any,
) {
  if (ctx.singleCampusTenant) return eq(tenantColumn, ctx.tenantId);
  return and(eq(tenantColumn, ctx.tenantId), campusKeyFilter(ctx, schoolColumn));
}

/**
 * Round 2 / R: the CAMPUS'S LEARNERS — `tenantCampusFilter` over
 * `learners` minus every learner released from the district (left /
 * graduated). On a single-campus tenant the campus predicate is the tenant
 * alone, so without this a released learner (school_id cleared, tenant
 * kept) would still count as the school's. Use it wherever a school or
 * district is the subject of a learner read or aggregate.
 */
export function campusLearnerFilter(ctx: SchoolAccessContext) {
  return and(tenantCampusFilter(ctx, learners.tenantId, learners.schoolId), isNull(learners.districtReleasedAt));
}

/** Round 2 / R: a district's (unreleased) learners, for tenant-wide aggregates. */
export function districtLearnerFilter(tenantId: string) {
  return and(eq(learners.tenantId, tenantId), isNull(learners.districtReleasedAt));
}
