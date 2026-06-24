import { schoolAdminAssignments, users } from "@aivo/db";
import { and, eq, isNull, or, sql } from "drizzle-orm";

/**
 * School-scoped role assignments (ADMIN-SCOPE-001 / sections 5 + 7 of
 * docs/admin-review).
 *
 * Today: `users.school_id` is the single-school pin embedded in every JWT.
 *   - SCHOOL_ADMIN: their JWT carries `schoolId = users.school_id`.
 *   - SPED_LEAD: same. Without it, they have no school scope at all and
 *     `requireSchoolAdmin`-style hooks reject the request.
 *
 * Going forward (this module): the durable `school_admin_assignments` table
 * is the authoritative source for the FULL set of schools a school-scoped
 * admin may act on. The legacy `users.school_id` remains the primary (so the
 * existing wire-compat JWT claim doesn't break), but downstream code that
 * needs the full set asks the resolver below. Both sources are merged and
 * de-duplicated.
 *
 * Always tenant-filtered. A cross-tenant lookup leak is impossible because
 * the resolver requires the caller's tenantId and only returns rows whose
 * `tenant_id` matches.
 */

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
 * - Reads the legacy `users.school_id` pin first (so admins who haven't
 *   been migrated to the new table still resolve correctly).
 * - Reads every active (`removed_at IS NULL`) row from
 *   `school_admin_assignments`.
 * - Merges + de-duplicates by `schoolId` — if a school appears in both
 *   sources, the durable-row source wins.
 *
 * Returns an empty array (NOT throws) when:
 *   - tenantId is empty,
 *   - the user has no qualifying assignments,
 *   - the assignments table doesn't exist yet (pre-migration).
 *
 * Degrading instead of throwing means an admin login can't fail just
 * because the resolver hit a transient DB issue — the legacy `schoolId`
 * claim still works.
 */
export async function loadSchoolAssignments(
  db: any,
  userId: string,
  tenantId: string,
  roles: readonly string[] = ["SCHOOL_ADMIN", "SPED_LEAD"],
): Promise<SchoolAssignment[]> {
  if (!userId || !tenantId || roles.length === 0) return [];

  const byId = new Map<string, SchoolAssignment>();

  // Durable assignments first — they're authoritative when both sources
  // disagree.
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
    // Table missing (pre-migration) or transient DB failure — fall
    // through to the legacy pin so the login isn't blocked.
  }

  // Legacy single-school pin. Only honour it for the requested roles AND
  // the requested tenant.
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
      byId.set(pin.schoolId, {
        schoolId: pin.schoolId,
        role: String(pin.role),
        source: "users.school_id",
      });
    }
  } catch {
    // No-op — the durable-row path may still have populated the map.
  }

  return [...byId.values()];
}

/**
 * Verify the caller has an active assignment to `schoolId` for at least
 * one of the given roles. Used by route hooks that need to admit
 * SCHOOL_ADMIN AND SPED_LEAD without burning a separate hook for each.
 *
 * Always tenant-filtered.
 */
export async function hasSchoolAssignment(
  db: any,
  userId: string,
  tenantId: string,
  schoolId: string,
  roles: readonly string[] = ["SCHOOL_ADMIN", "SPED_LEAD"],
): Promise<boolean> {
  if (!userId || !tenantId || !schoolId || roles.length === 0) return false;
  const assignments = await loadSchoolAssignments(db, userId, tenantId, roles);
  return assignments.some((a) => a.schoolId === schoolId);
}

/**
 * Insert a new active assignment, or no-op if one already exists for the
 * same (user, school, role). Audit the actor as `assignedBy` when known.
 *
 * Uses the partial-unique index `uq_school_admin_assignments_active`:
 * `ON CONFLICT DO NOTHING` keeps the call idempotent so re-running an
 * onboarding step is safe.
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
