/**
 * District-scoped school-admin / SPED-lead assignment management
 * (ADMIN-SCOPE-001 / Inc 27).
 *
 * Inc 23 created the durable `school_admin_assignments` table; Inc 24
 * wired it into `requireSchoolAdmin` so authorisation reads it. But
 * until this increment, the ONLY way to mint or revoke an assignment
 * was a SQL one-off — the migration backfilled existing
 * `users.school_id` pins and nothing more. This module exposes the
 * minimum-viable CRUD a district admin needs to actually manage
 * SCHOOL_ADMIN / SPED_LEAD assignments in their tenant.
 *
 * Endpoints (all under the global `/api/district/*` tenant-scope hook —
 * caller is DISTRICT_ADMIN or PLATFORM_ADMIN impersonating one):
 *   GET    /api/district/school-assignments[?schoolId=]
 *   POST   /api/district/school-assignments                (step-up)
 *   POST   /api/district/school-assignments/:id/revoke     (step-up)
 *
 * Tenant scope is enforced server-side: every read filters by
 * `req.tenantId` and every mutation writes the caller's tenantId, so a
 * cross-tenant assignment is structurally impossible. Step-up follows
 * the same `district:admin-mgmt` scope as the existing district-admin
 * management routes — adding a school admin or SPED lead is the same
 * sensitivity class as adding a peer district admin.
 *
 * Idempotency: `assignSchoolAdmin` uses ON CONFLICT DO NOTHING against
 * the partial-unique index, so re-creating an existing active
 * assignment is safe and returns the existing row.
 */
import type { FastifyInstance } from "fastify";
import {
  schoolAdminAssignments,
  schools,
  users,
  appendAudit,
  adminAuditLog,
} from "@aivo/db";
import { Permission } from "@aivo/security";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import {
  assignSchoolAdmin,
  hasSchoolAssignment,
  loadSchoolAssignments,
  removeSchoolAdminAssignment,
} from "../lib/school-assignments.js";
import { requestHasPermission } from "../lib/permissions.js";
import { requireStepUp } from "./step-up.js";

/**
 * Step-up scope required for assignment mutations (Inc 27 + Inc 39b).
 * Exported so the verification test can pin the constant — a future
 * rename to a less-strict scope (or accidentally dropping the
 * `as const` so it widens to `string`) would silently weaken the
 * authorization model and the test catches it.
 *
 * `role:change` is one of the canonical scopes declared by
 * `@aivo/security/STEP_UP_SCOPES`; verifyStepUp checks the presented
 * x-step-up-token matches both `purpose: "step-up"` and this scope
 * within the 5-minute single-use window.
 */
export const ASSIGNMENT_STEP_UP_SCOPE = "role:change" as const;
const STEP_UP_SCOPE = ASSIGNMENT_STEP_UP_SCOPE;

const ASSIGNABLE_ROLES = new Set(["SCHOOL_ADMIN", "SPED_LEAD"]);

function ensurePermission(req: any, reply: any, permission: Permission): boolean {
  if (requestHasPermission(req.user, permission)) return true;
  reply.status(403).send({ error: "Forbidden" });
  return false;
}

interface MintBody {
  userId?: unknown;
  schoolId?: unknown;
  role?: unknown;
}

/**
 * Exported for unit-test coverage. Validates the raw request body shape
 * for the mint endpoint without any DB access — pure decision function.
 */
export function parseMintBody(body: unknown): { userId: string; schoolId: string; role: string } | { error: string } {
  if (!body || typeof body !== "object") return { error: "Missing JSON body" };
  const { userId, schoolId, role } = body as MintBody;
  if (typeof userId !== "string" || !userId) return { error: "userId is required" };
  if (typeof schoolId !== "string" || !schoolId) return { error: "schoolId is required" };
  if (typeof role !== "string" || !role) return { error: "role is required" };
  if (!ASSIGNABLE_ROLES.has(role)) {
    return { error: `role must be one of ${[...ASSIGNABLE_ROLES].join(", ")}` };
  }
  return { userId, schoolId, role };
}

export async function registerDistrictSchoolAssignmentRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  const stepUp = requireStepUp(STEP_UP_SCOPE);

  // ----------------------------------------------------------------
  // LIST — active assignments in the caller's tenant, optionally
  // filtered to one school. Joined to users + schools so the UI can
  // render names without N+1 lookups.
  // ----------------------------------------------------------------
  app.get(
    "/api/district/school-assignments",
    async (req: any, reply: any) => {
      if (!ensurePermission(req, reply, Permission.UserRead)) return;
      const tid = req.tenantId as string;
      const filterSchoolId = (req.query as { schoolId?: unknown })?.schoolId;

      const where = and(
        eq(schoolAdminAssignments.tenantId, tid),
        isNull(schoolAdminAssignments.removedAt),
        typeof filterSchoolId === "string" && filterSchoolId
          ? eq(schoolAdminAssignments.schoolId, filterSchoolId)
          : undefined,
      );

      const rows = await db
        .select({
          id: schoolAdminAssignments.id,
          userId: schoolAdminAssignments.userId,
          userName: users.name,
          userEmail: users.email,
          userRole: users.role,
          schoolId: schoolAdminAssignments.schoolId,
          schoolName: schools.name,
          role: schoolAdminAssignments.role,
          assignedAt: schoolAdminAssignments.assignedAt,
          assignedBy: schoolAdminAssignments.assignedBy,
        })
        .from(schoolAdminAssignments)
        .innerJoin(users, eq(schoolAdminAssignments.userId, users.id))
        .innerJoin(schools, eq(schoolAdminAssignments.schoolId, schools.id))
        .where(where)
        .orderBy(asc(schools.name), asc(users.name), desc(schoolAdminAssignments.assignedAt));

      return { assignments: rows };
    },
  );

  // ----------------------------------------------------------------
  // MINT — create a new active assignment. Step-up required. Verifies
  // that the school belongs to the caller's tenant (DISTRICT_ADMIN
  // can't grant access to another district's school) and that the
  // target user belongs to the caller's tenant too. There is no
  // cross-tenant path: platform operators arrive only via audited
  // impersonation already scoped to the customer tenant (P0-4).
  // ----------------------------------------------------------------
  app.post(
    "/api/district/school-assignments",
    { preHandler: stepUp },
    async (req: any, reply: any) => {
      if (!ensurePermission(req, reply, Permission.RoleGrant)) return;
      const tid = req.tenantId as string;
      const parsed = parseMintBody(req.body);
      if ("error" in parsed) {
        return reply.status(400).send({ error: parsed.error });
      }

      // Verify school is in the caller's tenant before we write anything.
      const [school] = await db
        .select({ id: schools.id, tenantId: schools.tenantId, name: schools.name })
        .from(schools)
        .where(eq(schools.id, parsed.schoolId))
        .limit(1);
      if (!school) {
        return reply.status(404).send({ error: "School not found" });
      }
      if (school.tenantId !== tid) {
        return reply
          .status(403)
          .send({ error: "School belongs to a different tenant" });
      }

      // Verify target user is in the caller's tenant and isn't deactivated.
      const [target] = await db
        .select({ id: users.id, tenantId: users.tenantId, role: users.role, deactivatedAt: users.deactivatedAt })
        .from(users)
        .where(eq(users.id, parsed.userId))
        .limit(1);
      if (!target) {
        return reply.status(404).send({ error: "User not found" });
      }
      if (target.tenantId !== tid) {
        return reply
          .status(403)
          .send({ error: "User belongs to a different tenant" });
      }
      if (target.deactivatedAt) {
        return reply
          .status(400)
          .send({ error: "Cannot assign a deactivated user" });
      }

      await assignSchoolAdmin(db, {
        tenantId: tid,
        userId: parsed.userId,
        schoolId: parsed.schoolId,
        role: parsed.role,
        assignedBy: req.user?.sub ?? null,
      });

      // Read back the row that's now active. Idempotent — if the
      // assignment already existed, this returns it without surprise.
      const [created] = await db
        .select({
          id: schoolAdminAssignments.id,
          userId: schoolAdminAssignments.userId,
          schoolId: schoolAdminAssignments.schoolId,
          role: schoolAdminAssignments.role,
          assignedAt: schoolAdminAssignments.assignedAt,
        })
        .from(schoolAdminAssignments)
        .where(
          and(
            eq(schoolAdminAssignments.tenantId, tid),
            eq(schoolAdminAssignments.userId, parsed.userId),
            eq(schoolAdminAssignments.schoolId, parsed.schoolId),
            eq(schoolAdminAssignments.role, parsed.role),
            isNull(schoolAdminAssignments.removedAt),
          ),
        )
        .limit(1);

      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: tid,
          action: "school_assignment_create",
          actorId: req.user?.sub ?? "system",
          actorEmail: req.user?.email ?? "system",
          actorRole: req.user?.role ?? "unknown",
          onBehalfOfId: null,
          resourceType: "school_assignment",
          resourceId: created?.id ?? null,
          details: {
            userId: parsed.userId,
            schoolId: parsed.schoolId,
            schoolName: school.name,
            role: parsed.role,
          },
        });
      } catch {
        /* audit best-effort — the assignment is the source of truth */
      }

      return reply.status(201).send({ assignment: created });
    },
  );

  // ----------------------------------------------------------------
  // REVOKE — soft-remove an active assignment. Step-up required.
  // Looked up by id; tenant ownership verified before mutation. A
  // soft-deleted assignment can be re-minted later (the partial-unique
  // index only constrains active rows).
  // ----------------------------------------------------------------
  app.post(
    "/api/district/school-assignments/:id/revoke",
    { preHandler: stepUp },
    async (req: any, reply: any) => {
      if (!ensurePermission(req, reply, Permission.RoleGrant)) return;
      const tid = req.tenantId as string;
      const { id } = req.params as { id: string };
      if (!id) {
        return reply.status(400).send({ error: "Missing assignment id" });
      }

      const [existing] = await db
        .select({
          id: schoolAdminAssignments.id,
          tenantId: schoolAdminAssignments.tenantId,
          userId: schoolAdminAssignments.userId,
          schoolId: schoolAdminAssignments.schoolId,
          role: schoolAdminAssignments.role,
          removedAt: schoolAdminAssignments.removedAt,
        })
        .from(schoolAdminAssignments)
        .where(eq(schoolAdminAssignments.id, id))
        .limit(1);
      if (!existing) {
        return reply.status(404).send({ error: "Assignment not found" });
      }
      if (existing.tenantId !== tid) {
        return reply
          .status(403)
          .send({ error: "Assignment belongs to a different tenant" });
      }
      if (existing.removedAt) {
        // Already revoked — return 200 with the existing state rather
        // than 409, so a retry-storm or double-click is idempotent.
        return { assignment: existing };
      }

      await removeSchoolAdminAssignment(db, {
        tenantId: tid,
        userId: existing.userId,
        schoolId: existing.schoolId,
        role: existing.role,
        removedBy: req.user?.sub ?? null,
      });

      try {
        await appendAudit(db, "admin_audit_log", adminAuditLog, {
          tenantId: tid,
          action: "school_assignment_revoke",
          actorId: req.user?.sub ?? "system",
          actorEmail: req.user?.email ?? "system",
          actorRole: req.user?.role ?? "unknown",
          onBehalfOfId: null,
          resourceType: "school_assignment",
          resourceId: existing.id,
          details: {
            userId: existing.userId,
            schoolId: existing.schoolId,
            role: existing.role,
          },
        });
      } catch {
        /* audit best-effort */
      }

      const [updated] = await db
        .select({
          id: schoolAdminAssignments.id,
          userId: schoolAdminAssignments.userId,
          schoolId: schoolAdminAssignments.schoolId,
          role: schoolAdminAssignments.role,
          removedAt: schoolAdminAssignments.removedAt,
        })
        .from(schoolAdminAssignments)
        .where(eq(schoolAdminAssignments.id, id))
        .limit(1);

      return { assignment: updated };
    },
  );
}

// Re-export the helpers so route-level tests can construct fixtures
// against the same module surface a future caller will import.
export {
  assignSchoolAdmin,
  hasSchoolAssignment,
  loadSchoolAssignments,
  removeSchoolAdminAssignment,
};
