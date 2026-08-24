import { FastifyRequest, FastifyReply } from "fastify";
import { eq, and } from "drizzle-orm";
import {
  learners,
  learnerTeachers,
  learnerCaregivers,
  learnerTherapists,
  learnerAccessGrants,
  caseloadAssignments,
  withTenantContext,
  withoutTenantContext,
  type TenantTransaction,
} from "@aivo/db";
import {
  verifyJWT,
  JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
} from "@aivo/security";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export interface AuthUser {
  sub: string;
  tenantId: string;
  role: string;
  email?: string;
  name?: string;
  /** LEARNER tokens: the learners-ROW id (sub is the learner's users.id). */
  learnerId?: string;
}

export function extractToken(request: FastifyRequest): string | null {
  const auth = request.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  return null;
}

export async function authenticateRequest(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<AuthUser | null> {
  const token = extractToken(request);
  if (!token) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  let payload: JWTPayload;
  try {
    payload = await verifyJWT(token);
  } catch (_err) {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }

  // ADR 0020 — the `x-aivo-active-role` header is a hint only, never a
  // privilege grant. Reject (and audit) a header naming a role the token
  // does not grant. Single-role tokens make this a no-op for normal
  // callers (their app sends its own role); it catches spoofed headers.
  const activeRole = checkActiveRole(payload.role, request.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: payload.availableRoles,
  });
  if (!activeRole.ok) {
    request.log?.warn?.(
      {
        event: ACTIVE_ROLE_SPOOFING_EVENT,
        userId: payload.sub,
        tenantId: payload.tenantId,
        requested: activeRole.requested,
        granted: activeRole.granted,
      },
      "rejected x-aivo-active-role header (token does not grant the requested role)",
    );
    reply.code(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
    return null;
  }

  return payload as AuthUser;
}

/**
 * Sprint 14 (RLS reference adoption): ownership checks self-scope via
 * withTenantContext — on the app_runtime role the learners table is
 * row-level-secured, so the read below returns rows ONLY inside a tenant
 * context matching the row. A token whose tenantId doesn't own the
 * learner therefore fails ownership by RLS even before the WHERE clause.
 */
export async function verifyParentOwnership(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  tenantId: string,
  userSub: string,
  learnerId: string,
): Promise<boolean> {
  // The parent FK (learners.parent_id) IS the authorization for this read, so we
  // require a real parent + learner. The tenant claim is best-effort scoping:
  // when it is a UUID we run the check inside that tenant context; when it is
  // NOT a UUID (e.g. the web BFF's "tenant-demo" default for sessions whose
  // identity-svc tenant didn't resolve), ownership by parent_id is still
  // authoritative — so we fall back to an unscoped parent_id match rather than
  // 403'ing the parent out of their own learner's dashboard.
  if (!isUuid(userSub) || !isUuid(learnerId)) {
    return false;
  }
  // Project the id only — authorization keys on (id, parent_id) alone. A
  // bare select() maps EVERY column the Drizzle schema knows about, which
  // couples this check (and therefore every learner-scoped endpoint) to the
  // newest migration: code deployed ahead of the migration throws 42703 here
  // before authorization even runs. Fail-closed: a lookup error denies
  // rather than escaping as a 500.
  const checkOwnership = async (tx: TenantTransaction) => {
    const result = await tx
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.parentId, userSub)))
      .limit(1);
    return result.length > 0;
  };
  try {
    if (isUuid(tenantId)) {
      return await withTenantContext(db, tenantId, checkOwnership);
    }
    return await withoutTenantContext(db, "non-uuid tenant claim: parent-ownership check", checkOwnership);
  } catch {
    return false;
  }
}

/**
 * The learners-ROW id a LEARNER token acts for. pin-login mints `sub` as the
 * learner's users.id while every relationship table (learner_teachers,
 * quiz_submissions…) keys on learners.id — run #176's PIN session saw an
 * empty quiz list because the list route trusted `sub` verbatim. Resolution
 * order: the signed learnerId claim, then sub AS a learners.id (legacy
 * tokens), then sub as the learner's users.id. Null = not resolvable.
 */
export async function resolveLearnerRowId(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: Pick<AuthUser, "sub" | "role" | "learnerId">,
): Promise<string | null> {
  if (claims.role !== "LEARNER") return null;
  if (isUuid(claims.learnerId ?? "")) return claims.learnerId as string;
  if (!isUuid(claims.sub)) return null;
  try {
    const [byRow] = await db
      .select({ id: learners.id })
      .from(learners)
      .where(eq(learners.id, claims.sub))
      .limit(1);
    if (byRow) return byRow.id;
    const [byUser] = await db
      .select({ id: learners.id })
      .from(learners)
      .where(eq(learners.userId, claims.sub))
      .limit(1);
    return byUser?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * True iff `userSub` is a teacher with an ACCEPTED link to `learnerId` in
 * `learner_teachers`. Mirrors the connected-access check used by
 * assessment-svc so a teacher can read the same brain/EF-derived insights a
 * parent sees, gated on the invite they accepted rather than ownership.
 */
export async function verifyTeacherAccess(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  tenantId: string,
  userSub: string,
  learnerId: string,
): Promise<boolean> {
  if (!isUuid(tenantId) || !isUuid(userSub) || !isUuid(learnerId)) {
    return false;
  }
  try {
    return await withTenantContext(db, tenantId, async (tx) => {
      const [row] = await tx
        .select({ id: learnerTeachers.id })
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.learnerId, learnerId),
            eq(learnerTeachers.teacherUserId, userSub),
            eq(learnerTeachers.status, "ACCEPTED"),
          ),
        )
        .limit(1);
      return !!row;
    });
  } catch {
    return false;
  }
}

/**
 * Learner-scoped READ authorization — the union of every relationship that
 * legitimately grants visibility into a learner's data:
 *
 *   - the parent-owner (`learners.parent_id`),
 *   - the learner themself (token sub === learnerId),
 *   - PLATFORM_ADMIN,
 *   - an ACCEPTED `learner_teachers` / `learner_caregivers` /
 *     `learner_therapists` care-team link (the collaboration invite system),
 *   - an ACCEPTED `learner_access_grants` row (the access-grant system),
 *   - an active district `caseload_assignments` row (district therapists).
 *
 * Use this on learner-scoped READ endpoints (engagement / mastery /
 * lesson-runs / dashboard / activity / reports / recommendations / IEP
 * progress+profile). Write endpoints keep their own, stricter checks — this
 * helper must never gate a mutation on its own.
 *
 * Fail-closed: any lookup error denies. The relationship-table reads run on
 * the service connection (same pattern as the routes' own data reads and
 * suggestions.ts' verifyContributorAccess) because care-team links can span
 * tenants — the caregiver's token tenant is not always the learner's tenant.
 */
export async function verifyLearnerAccess(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: Pick<AuthUser, "tenantId" | "sub" | "role" | "learnerId">,
  learnerId: string,
): Promise<boolean> {
  if (claims.role === "PLATFORM_ADMIN") return true;
  if (typeof learnerId === "string" && learnerId.length > 0 && claims.sub === learnerId) {
    return true;
  }
  // pin-login mints sub = the learner's users.id and carries the
  // learners-row id in the signed learnerId claim (mobile-e2e run #176).
  if (isUuid(claims.learnerId ?? "") && claims.learnerId === learnerId) return true;
  if (!isUuid(claims.sub) || !isUuid(learnerId)) return false;

  if (await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId)) return true;

  try {
    const [teacher] = await db
      .select({ id: learnerTeachers.id })
      .from(learnerTeachers)
      .where(
        and(
          eq(learnerTeachers.learnerId, learnerId),
          eq(learnerTeachers.teacherUserId, claims.sub),
          eq(learnerTeachers.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    if (teacher) return true;

    const [caregiver] = await db
      .select({ id: learnerCaregivers.id })
      .from(learnerCaregivers)
      .where(
        and(
          eq(learnerCaregivers.learnerId, learnerId),
          eq(learnerCaregivers.caregiverUserId, claims.sub),
          eq(learnerCaregivers.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    if (caregiver) return true;

    const [therapist] = await db
      .select({ id: learnerTherapists.id })
      .from(learnerTherapists)
      .where(
        and(
          eq(learnerTherapists.learnerId, learnerId),
          eq(learnerTherapists.therapistUserId, claims.sub),
          eq(learnerTherapists.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    if (therapist) return true;

    const [grant] = await db
      .select({ id: learnerAccessGrants.id })
      .from(learnerAccessGrants)
      .where(
        and(
          eq(learnerAccessGrants.learnerId, learnerId),
          eq(learnerAccessGrants.userId, claims.sub),
          eq(learnerAccessGrants.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    if (grant) return true;

    const [caseload] = await db
      .select({ id: caseloadAssignments.id })
      .from(caseloadAssignments)
      .where(
        and(
          eq(caseloadAssignments.learnerId, learnerId),
          eq(caseloadAssignments.therapistUserId, claims.sub),
          eq(caseloadAssignments.status, "active"),
        ),
      )
      .limit(1);
    if (caseload) return true;
  } catch {
    return false;
  }
  return false;
}

/**
 * Sprint 14 (RLS): run a DB batch in the caller's tenant context with
 * app.user_id set (the learners_collaboration_read policy keys on it for
 * cross-tenant ACCEPTED team links). Platform-staff tokens carry no
 * tenant uuid — their access runs explicitly unscoped, which on the
 * app_runtime role yields zero RLS rows (and is unchanged on owner-role
 * deployments). One shared seam so every route file scopes identically.
 */
export function runScoped<T>(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: Pick<AuthUser, "tenantId" | "sub" | "role">,
  fn: (tx: TenantTransaction) => Promise<T>,
): Promise<T> {
  return isUuid(claims.tenantId)
    ? withTenantContext(db, claims.tenantId, fn, {
        userId: isUuid(claims.sub) ? claims.sub : undefined,
      })
    : withoutTenantContext(db, `platform-scoped caller (${claims.role})`, fn);
}
