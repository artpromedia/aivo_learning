/**
 * School-scoped admin gate (preHandler) — canonicalized on the shared
 * resolver (school-scope canonicalization; @aivo/db
 * `resolveSchoolAccessContext`, docs/school-scope-canonicalization.md).
 *
 * Admits SCHOOL_ADMIN, SPED_LEAD, and DISTRICT_ADMIN. The hook is the
 * role + SCOPE gate — fine-grained permission boundaries (StaffRead,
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
 * Scope resolution (ADMIN-SCOPE-001 / Inc 24, canonicalized):
 *   - Organization and school are authorized INDEPENDENTLY: the requested
 *     school must resolve to a real school record (schools table, the
 *     school_tenant_aliases mapping, or — pre-migration — a B2B_SCHOOL
 *     tenant acting as its own sole campus) whose owning tenant is the
 *     caller's tenant. `tenantId === schoolId` is never an authorization.
 *   - SCHOOL_ADMIN / SPED_LEAD: the requested schoolId (query/body/params,
 *     defaulting to the JWT's primary `schoolId`) must additionally hold an
 *     ACTIVE durable assignment (`school_admin_assignments`, merged with
 *     the legacy users.school_id pin) — a multi-school admin can act on any
 *     assigned school; an admin whose assignment was soft-deleted is
 *     refused `assignment_revoked` even if their old JWT still names it.
 *   - DISTRICT_ADMIN: any school of THEIR OWN tenant; a foreign school is
 *     `school_not_in_tenant` HERE, not left to the route handler.
 *
 * Denials answer `{ error: <ScopeErrorCode>, message }` and emit a
 * security telemetry line (actor + requested school + code — never learner
 * data) so cross-scope attempts are countable.
 */
import { verifyJWT } from "@aivo/security";
import {
  resolveSchoolAccessContext,
  type SchoolAccessContext,
  type ScopeErrorCode,
} from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const logger = createLogger("identity-svc.school-scope");

const ADMITTED_ROLES = ["SCHOOL_ADMIN", "SPED_LEAD", "DISTRICT_ADMIN"];
const SCHOOL_SCOPED_ROLES = ["SCHOOL_ADMIN", "SPED_LEAD"];

export interface SchoolScopeResolution {
  ok: true;
  tenantId: string;
  /** Canonical schools.id; undefined for a tenant-wide DISTRICT_ADMIN request. */
  schoolId: string | undefined;
  /** Full resolved context when a school was addressed. */
  ctx: SchoolAccessContext | null;
}
export interface SchoolScopeRejection {
  ok: false;
  status: number;
  /** Structured code — the wire `error` field. */
  error: ScopeErrorCode | "invalid_token";
  message: string;
}

/**
 * Pure resolution function — exported so unit tests can pin every branch
 * without booting Fastify or signing a real JWT. The hook below is a thin
 * Fastify-aware wrapper.
 *
 * Returns `{ ok: true, tenantId, schoolId, ctx }` for an admit, with
 * `schoolId` undefined when a DISTRICT_ADMIN request names no specific
 * school (the route handler then scopes by tenant).
 */
export async function resolveSchoolScope(
  db: any,
  payload: {
    role?: string;
    tenantId?: string;
    schoolId?: string;
    sub?: string;
    email?: string;
    impersonatedBy?: string;
  },
  requestedSchoolId: string | undefined,
): Promise<SchoolScopeResolution | SchoolScopeRejection> {
  const role = payload.role;
  if (!role || !ADMITTED_ROLES.includes(role)) {
    return {
      ok: false,
      status: 403,
      error: "invalid_scope",
      message: "School admin access required",
    };
  }

  const tid = payload.tenantId;
  if (!tid) {
    return { ok: false, status: 400, error: "invalid_scope", message: "No tenant context" };
  }
  if (!payload.sub) {
    // Defensive — verifyJWT should have populated it, but a malformed token
    // shouldn't slip past this gate because the claim was omitted upstream.
    return { ok: false, status: 401, error: "invalid_token", message: "Invalid token" };
  }

  const schoolScoped = SCHOOL_SCOPED_ROLES.includes(role);
  if (!schoolScoped && !requestedSchoolId) {
    // DISTRICT_ADMIN acting tenant-wide: no school addressed, nothing to
    // resolve. Routes that need a school call resolveSchool and 400 there.
    return { ok: true, tenantId: tid, schoolId: undefined, ctx: null };
  }
  if (schoolScoped && !requestedSchoolId && !payload.schoolId) {
    return {
      ok: false,
      status: 400,
      error: "school_not_selected",
      message: `${role} request is missing a schoolId`,
    };
  }

  const resolution = await resolveSchoolAccessContext(db, payload, requestedSchoolId, {
    allowedRoles: ADMITTED_ROLES,
  });
  if (!resolution.ok) {
    return {
      ok: false,
      status: resolution.status,
      error: resolution.code,
      message: resolution.message,
    };
  }
  return {
    ok: true,
    tenantId: resolution.ctx.tenantId,
    schoolId: resolution.ctx.schoolId,
    ctx: resolution.ctx,
  };
}

export async function requireSchoolAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization" });
  }
  let payload: any;
  try {
    payload = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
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
    // Security telemetry for denied cross-scope attempts (no learner data):
    // who tried, from which tenant, toward which school id, and why.
    logger.warn("school scope denied", {
      code: resolution.error,
      actorId: payload?.sub ?? null,
      actorRole: payload?.role ?? null,
      tenantId: payload?.tenantId ?? null,
      requestedSchoolId: requestedSchoolId ?? null,
      impersonatedBy: payload?.impersonatedBy ?? null,
    });
    return reply
      .status(resolution.status)
      .send({ error: resolution.error, message: resolution.message });
  }

  req.tenantId = resolution.tenantId;
  req.schoolId = resolution.schoolId;
  req.schoolScope = resolution.ctx;
  req.user = payload;
}
