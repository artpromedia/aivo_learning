/**
 * School-scoped admin gate (preHandler).
 *
 * Admits SCHOOL_ADMIN, SPED_LEAD, and DISTRICT_ADMIN. The
 * hook is the role-gate — fine-grained permission boundaries (StaffRead,
 * TeacherCreate, LearnerCreate, etc.) are enforced per route by
 * `ensureSchoolPermission`, so this hook can safely admit SPED_LEAD even
 * though SPED leads MUST NOT manage staff: `permissionsForCurrentRole`
 * leaves Staff/Teacher/UserManage out of their set and the per-route gate
 * rejects them at the next layer.
 *
 * PLATFORM_ADMIN is deliberately not admitted (redesign P0-4): platform
 * operators reach school consoles only through the audited impersonation
 * workflow, whose token carries the customer role + tenant + schoolId +
 * `impersonatedBy` attribution — the former `?schoolId=` any-school
 * targeting is gone with it.
 *
 * Scope resolution (ADMIN-SCOPE-001 / Inc 24):
 *   - SCHOOL_ADMIN / SPED_LEAD: the requested schoolId (from query/body/
 *     params) defaults to the JWT's primary `schoolId`. Either way the
 *     hook calls `hasSchoolAssignment` against the durable
 *     `school_admin_assignments` table — so a multi-school admin can
 *     legitimately act on any of their assigned schools, and an admin
 *     who lost their assignment via soft-delete is rejected even if
 *     their old JWT still names that school.
 *   - DISTRICT_ADMIN: the requested schoolId is taken at face value; the
 *     route handler is responsible for verifying tenant ownership when
 *     it reads/writes school-scoped data.
 */
import { verifyJWT } from "@aivo/security";
import { hasSchoolAssignment } from "../lib/school-assignments.js";

const ADMITTED_ROLES = ["SCHOOL_ADMIN", "SPED_LEAD", "DISTRICT_ADMIN"];
const SCHOOL_SCOPED_ROLES = ["SCHOOL_ADMIN", "SPED_LEAD"];

export interface SchoolScopeResolution {
  ok: true;
  tenantId: string;
  schoolId: string | undefined;
}
export interface SchoolScopeRejection {
  ok: false;
  status: number;
  error: string;
}

/**
 * Pure resolution function — exported so unit tests can pin every branch
 * without booting Fastify or signing a real JWT. The hook below is a thin
 * Fastify-aware wrapper.
 *
 * Returns `{ ok: true, tenantId, schoolId }` for an admit, with `schoolId`
 * undefined when a DISTRICT_ADMIN request names no specific school (the
 * route handler then scopes by tenant).
 */
export async function resolveSchoolScope(
  db: any,
  payload: {
    role?: string;
    tenantId?: string;
    schoolId?: string;
    sub?: string;
  },
  requestedSchoolId: string | undefined,
): Promise<SchoolScopeResolution | SchoolScopeRejection> {
  const role = payload.role;
  if (!role || !ADMITTED_ROLES.includes(role)) {
    return { ok: false, status: 403, error: "School admin access required" };
  }

  const tid = payload.tenantId;
  if (!tid) {
    return { ok: false, status: 400, error: "No tenant context" };
  }

  if (SCHOOL_SCOPED_ROLES.includes(role)) {
    // The default is the JWT's primary schoolId; an explicit request can
    // override it (multi-school admin acting on a non-primary school).
    const target = requestedSchoolId || payload.schoolId;
    if (!target) {
      return {
        ok: false,
        status: 400,
        error: `${role} request is missing a schoolId`,
      };
    }
    if (!payload.sub || !tid) {
      // Defensive — verifyJWT should have populated both, but a malformed
      // token shouldn't slip past this gate just because the claim was
      // omitted upstream.
      return { ok: false, status: 401, error: "Invalid token" };
    }
    const allowed = await hasSchoolAssignment(
      db,
      payload.sub,
      tid,
      target,
      SCHOOL_SCOPED_ROLES,
    );
    if (!allowed) {
      return {
        ok: false,
        status: 403,
        error: "Not assigned to this school",
      };
    }
    return { ok: true, tenantId: tid, schoolId: target };
  }

  // DISTRICT_ADMIN — always tenant-scoped. The route handler still
  // verifies tenant ownership of any school it reads/writes.
  return { ok: true, tenantId: tid, schoolId: requestedSchoolId };
}

export async function requireSchoolAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization" });
  }
  let payload: any;
  try {
    payload = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }

  const requestedSchoolId =
    (req.query as any)?.schoolId ||
    (req.body as any)?.schoolId ||
    (req.params as any)?.schoolId ||
    undefined;

  const db = (req.server as any)?.db;
  const resolution = await resolveSchoolScope(db, payload, requestedSchoolId);
  if (!resolution.ok) {
    return reply.status(resolution.status).send({ error: resolution.error });
  }

  req.tenantId = resolution.tenantId;
  req.schoolId = resolution.schoolId;
  req.user = payload;
}
