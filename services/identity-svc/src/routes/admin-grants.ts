/**
 * Delegated-admin capability grant management (RBAC v2).
 *
 *   POST   /api/admin/grants        create a scoped permission grant
 *   GET    /api/admin/grants        list grants incl. revoked history
 *   DELETE /api/admin/grants/:id    revoke a grant (with reason; idempotent)
 *
 * Grants are the normalized capability rows (`delegated_admin_grants`) that
 * `requestPermissionForScope` unions with the static role matrix when
 * ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2 is ON. Management is available
 * regardless of the flag so a district can stage grants before enforcement
 * flips on; ENFORCEMENT of the grants stays flag-gated in the route guards.
 *
 * Authorization model (mirrors user-roles.ts):
 *   - Route guard: district-grade admins (DISTRICT_ADMIN and the
 *     district-equivalent sponsor-org admins) + platform staff.
 *   - Tenancy: non-platform actors only manage grants inside their own
 *     tenant (`canManage`).
 *   - No privilege escalation: creating a grant requires the grantor to
 *     HOLD the permission being granted at an EQUAL-OR-WIDER scope — via
 *     the static matrix (their token bag / role) or via their own active
 *     grants. A school-X-scoped holder cannot mint district-wide grants,
 *     and nobody can delegate the `*` wildcard.
 *
 *   - Revocation follows the same rule: the actor must hold the grant's
 *     permission at the grant's scope — managing the tenant is not enough.
 *   - Platform staff are never grant subjects: their authority is owned by
 *     the managed operator lifecycle (/api/admin/staff).
 *
 * EVERY mutation appends to admin_audit_log via appendAudit INSIDE the
 * mutation's transaction — the grant row (or its revocation tombstone) and
 * its audit row commit together, so an audit failure leaves nothing behind.
 * Creation locks the subject's user row and revocation locks the grant row,
 * so concurrent requests are decided one at a time.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, isNull } from "drizzle-orm";
import { users, schools, delegatedAdminGrants, adminAuditLog, appendAudit } from "@aivo/db";
import { isPermission, verifyJWT } from "@aivo/security";
import {
  grantIsActive,
  grantsForRequest,
  isGrantScopeType,
  requestHasPermission,
  requestHasPermissionForScope,
  type GrantLike,
  type PermissionScope,
} from "../lib/permissions.js";

const DISTRICT_GRADE_ADMIN_ROLES = ["DISTRICT_ADMIN", "NONPROFIT_ADMIN", "FOUNDATION_ADMIN"] as const;
const PLATFORM_OPERATOR_ROLES = [
  "PLATFORM_ADMIN",
  "SALES",
  "MARKETING",
  "CUSTOMER_CARE",
  "SUPPORT",
  "FINANCE",
  "DEVOPS",
  "ENGINEERING",
  "SECURITY",
] as const;
const ROUTE_ROLES = [...DISTRICT_GRADE_ADMIN_ROLES, ...PLATFORM_OPERATOR_ROLES] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type JwtActor = {
  sub: string;
  email?: string;
  role: string;
  tenantId?: string;
  permissions?: string[];
};

function isPlatformOperatorRole(role: string): boolean {
  return (PLATFORM_OPERATOR_ROLES as readonly string[]).includes(role);
}

async function requireGrantAdmin(req: any, reply: any): Promise<JwtActor | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization" });
    return null;
  }
  let payload: any;
  try {
    payload = await verifyJWT(auth.slice(7));
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return null;
  }
  if (!(ROUTE_ROLES as readonly string[]).includes(payload.role)) {
    reply.status(403).send({ error: "Admin access required" });
    return null;
  }
  req.user = payload;
  return payload;
}

function adminFromRequest(req: unknown): JwtActor {
  return (req as { user: JwtActor }).user;
}

/** A refusal decided inside a grant transaction; the route sends `body`. */
class GrantWriteRefusal extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly body: Record<string, unknown>,
  ) {
    super(String(body.error ?? "grant write refused"));
    this.name = "GrantWriteRefusal";
  }
}

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

const STAFF_SUBJECT_REFUSAL = {
  error: "Platform staff authority is managed through the staff lifecycle",
  code: "managed_operator_lifecycle_required",
} as const;

function canManage(admin: JwtActor, targetTenantId: string): boolean {
  return isPlatformOperatorRole(admin.role) || admin.tenantId === targetTenantId;
}

function grantStatus(row: {
  revokedAt: Date | null;
  expiresAt: Date | null;
}): "active" | "revoked" | "expired" {
  if (row.revokedAt) return "revoked";
  if (row.expiresAt && new Date(row.expiresAt).getTime() <= Date.now()) return "expired";
  return "active";
}

function serializeGrant(row: any) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    permission: row.permission,
    scopeType: row.scopeType,
    scopeId: row.scopeId,
    grantedBy: row.grantedBy,
    grantedAt: row.grantedAt,
    expiresAt: row.expiresAt,
    revokedAt: row.revokedAt,
    revokedBy: row.revokedBy,
    revokeReason: row.revokeReason,
    status: grantStatus(row),
  };
}

/**
 * No-escalation rule: the grantor must already hold `permission` at a scope
 * that covers `scope` — statically (role matrix / token bag) or through
 * their own ACTIVE grants in the same tenant. Request-cached.
 */
async function actorHoldsPermissionAtScope(
  req: any,
  db: any,
  actor: JwtActor,
  permission: string,
  scope: PermissionScope,
  tenantId: string,
): Promise<boolean> {
  if (requestHasPermission(actor, permission)) return true;
  const actorGrants: GrantLike[] = await grantsForRequest(req, db, {
    userId: actor.sub,
    tenantId,
  });
  return requestHasPermissionForScope(actor, permission, scope, actorGrants, tenantId);
}

export async function registerAdminGrantRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  // ---------------------------------------------------------------- CREATE
  app.post(
    "/api/admin/grants",
    {
      schema: {
        tags: ["Admin"],
        body: {
          type: "object",
          required: ["userId", "permission", "scopeType"],
          additionalProperties: true,
          properties: {
            userId: { type: "string" },
            permission: { type: "string" },
            scopeType: { type: "string" },
            scopeId: { type: "string" },
            expiresAt: { type: "string" },
          },
        },
      },
      preHandler: requireGrantAdmin as any,
    },
    async (req, reply) => {
      const admin = adminFromRequest(req);
      const body = (req.body || {}) as {
        userId?: string;
        permission?: string;
        scopeType?: string;
        scopeId?: string;
        expiresAt?: string;
      };

      const permission = String(body.permission || "");
      if (!isPermission(permission)) {
        return reply.code(400).send({
          error: "permission must be a known permission identifier (wildcard is not grantable)",
        });
      }
      const scopeType = String(body.scopeType || "").toLowerCase();
      if (!isGrantScopeType(scopeType)) {
        return reply.code(400).send({ error: "scopeType must be one of tenant, district, school" });
      }
      const userId = String(body.userId || "");
      if (!UUID_RE.test(userId)) {
        return reply.code(400).send({ error: "userId must be a UUID" });
      }

      let expiresAt: Date | null = null;
      if (body.expiresAt !== undefined && body.expiresAt !== null && body.expiresAt !== "") {
        expiresAt = new Date(String(body.expiresAt));
        if (Number.isNaN(expiresAt.getTime())) {
          return reply.code(400).send({ error: "expiresAt must be an ISO-8601 timestamp" });
        }
        if (expiresAt.getTime() <= Date.now()) {
          return reply.code(400).send({ error: "expiresAt must be in the future" });
        }
      }

      const [target] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!target) return reply.code(404).send({ error: "User not found" });
      if (!target.tenantId) {
        return reply.code(400).send({ error: "Target user has no tenant; grants are tenant-scoped" });
      }
      if (!canManage(admin, target.tenantId)) {
        return reply.code(403).send({ error: "Forbidden" });
      }
      // A platform operator is never a delegated-grant subject, even when
      // the account carries a tenant id.
      if (isPlatformOperatorRole(target.role)) {
        return reply.code(409).send(STAFF_SUBJECT_REFUSAL);
      }
      const tenantId: string = target.tenantId;

      // Resolve + validate the scope target inside the grant's tenant.
      let scopeId: string;
      if (scopeType === "school") {
        scopeId = String(body.scopeId || "");
        if (!UUID_RE.test(scopeId)) {
          return reply.code(400).send({ error: "scopeId (school id) is required for school scope" });
        }
        const [school] = await db
          .select({ id: schools.id })
          .from(schools)
          .where(and(eq(schools.id, scopeId), eq(schools.tenantId, tenantId)))
          .limit(1);
        if (!school) {
          return reply.code(404).send({ error: "School not found in the target user's tenant" });
        }
      } else {
        // tenant/district scope is pinned to the target's tenant — a caller
        // cannot mint a grant pointing at some other tenant's id.
        scopeId = String(body.scopeId || tenantId);
        if (scopeId !== tenantId) {
          return reply
            .code(400)
            .send({ error: `scopeId must be the target tenant id for ${scopeType} scope` });
        }
      }

      // No privilege escalation: grantor must hold the permission at an
      // equal-or-wider scope than the grant being minted.
      const holds = await actorHoldsPermissionAtScope(
        req,
        db,
        admin,
        permission,
        { scopeType, scopeId },
        tenantId,
      );
      if (!holds) {
        return reply
          .code(403)
          .send({ error: "You cannot grant a permission you do not hold at that scope" });
      }

      const existing = await db
        .select()
        .from(delegatedAdminGrants)
        .where(
          and(
            eq(delegatedAdminGrants.tenantId, tenantId),
            eq(delegatedAdminGrants.userId, userId),
            eq(delegatedAdminGrants.permission, permission),
            eq(delegatedAdminGrants.scopeType, scopeType),
            eq(delegatedAdminGrants.scopeId, scopeId),
          ),
        );
      const active = (existing as any[]).find((row) => grantIsActive(row));
      if (active) {
        return reply.code(409).send({ error: "An active grant for that capability already exists", grantId: active.id });
      }

      let grant: any;
      try {
        grant = await db.transaction(async (tx: any) => {
          // Serialize grants for this subject and re-verify, against the
          // locked row, the tenancy and role the checks above authorized.
          const [subject] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
          if (!subject || subject.tenantId !== tenantId) {
            throw new GrantWriteRefusal(409, {
              error: "User changed; reload before retrying",
              code: "user_changed",
            });
          }
          if (isPlatformOperatorRole(subject.role)) {
            throw new GrantWriteRefusal(409, STAFF_SUBJECT_REFUSAL);
          }
          // Re-check under the lock. The partial unique index
          // (uniq_delegated_admin_grants_active) covers every un-revoked
          // row, expired ones included, so both cases are answered here as
          // a 409 instead of surfacing as a constraint violation.
          const open: any[] = await tx
            .select()
            .from(delegatedAdminGrants)
            .where(
              and(
                eq(delegatedAdminGrants.tenantId, tenantId),
                eq(delegatedAdminGrants.userId, userId),
                eq(delegatedAdminGrants.permission, permission),
                eq(delegatedAdminGrants.scopeType, scopeType),
                eq(delegatedAdminGrants.scopeId, scopeId),
                isNull(delegatedAdminGrants.revokedAt),
              ),
            );
          const stillActive = open.find((row) => grantIsActive(row));
          if (stillActive) {
            throw new GrantWriteRefusal(409, {
              error: "An active grant for that capability already exists",
              grantId: stillActive.id,
            });
          }
          if (open.length > 0) {
            throw new GrantWriteRefusal(409, {
              error: "An expired grant for that capability must be revoked before it is granted again",
              code: "expired_grant_not_revoked",
              grantId: open[0].id,
            });
          }

          const [created] = await tx
            .insert(delegatedAdminGrants)
            .values({
              tenantId,
              userId,
              permission,
              scopeType,
              scopeId,
              grantedBy: admin.sub,
              expiresAt,
            })
            .returning();
          // Audit append failure MUST fail the mutation (no try/catch, same
          // transaction) — same contract as user-roles.ts ROLE_GRANTED.
          await appendAudit(tx, "admin_audit_log", adminAuditLog, {
            action: "PERMISSION_GRANTED",
            actorId: admin.sub,
            actorEmail: admin.email || "",
            actorRole: admin.role,
            onBehalfOfId: userId,
            resourceType: "delegated_admin_grant",
            resourceId: created.id,
            details: {
              targetUserId: userId,
              permission,
              scopeType,
              scopeId,
              expiresAt: expiresAt ? expiresAt.toISOString() : null,
            },
            ipAddress: null,
            userAgent: (req.headers["user-agent"] as string) || null,
            tenantId,
          });
          return created;
        });
      } catch (err) {
        if (err instanceof GrantWriteRefusal) return reply.code(err.statusCode).send(err.body);
        // Backstop: a writer that bypassed the subject lock won the index.
        if (isUniqueViolation(err)) {
          return reply.code(409).send({
            error: "An active grant for that capability already exists",
            code: "grant_already_exists",
          });
        }
        throw err;
      }

      return reply.code(201).send({ grant: serializeGrant(grant) });
    },
  );

  // ------------------------------------------------------------------ LIST
  app.get(
    "/api/admin/grants",
    {
      schema: {
        tags: ["Admin"],
        querystring: {
          type: "object",
          additionalProperties: true,
          properties: {
            userId: { type: "string" },
            scope: { type: "string" },
            tenantId: { type: "string" },
          },
        },
      },
      preHandler: requireGrantAdmin as any,
    },
    async (req, reply) => {
      const admin = adminFromRequest(req);
      const query = (req.query || {}) as { userId?: string; scope?: string; tenantId?: string };

      // Platform staff may inspect any tenant via ?tenantId=; everyone else
      // is pinned to their own.
      const tenantId = isPlatformOperatorRole(admin.role)
        ? query.tenantId || admin.tenantId
        : admin.tenantId;
      if (!tenantId) {
        return reply.code(400).send({ error: "No tenant context" });
      }
      if (!canManage(admin, tenantId)) {
        return reply.code(403).send({ error: "Forbidden" });
      }

      const conditions = [eq(delegatedAdminGrants.tenantId, tenantId)];
      if (query.userId) {
        if (!UUID_RE.test(query.userId)) {
          return reply.code(400).send({ error: "userId must be a UUID" });
        }
        conditions.push(eq(delegatedAdminGrants.userId, query.userId));
      }
      if (query.scope) {
        const [scopeType, scopeId] = String(query.scope).split(":", 2);
        if (!isGrantScopeType(scopeType) || !scopeId || !UUID_RE.test(scopeId)) {
          return reply
            .code(400)
            .send({ error: "scope must be <tenant|district|school>:<uuid>" });
        }
        conditions.push(eq(delegatedAdminGrants.scopeType, scopeType));
        conditions.push(eq(delegatedAdminGrants.scopeId, scopeId));
      }

      // History INCLUDES revoked + expired rows — status is derived, never
      // filtered out, so revocations stay visible for audit.
      const rows = await db
        .select()
        .from(delegatedAdminGrants)
        .where(and(...conditions))
        .orderBy(desc(delegatedAdminGrants.grantedAt));

      return { tenantId, grants: (rows as any[]).map(serializeGrant) };
    },
  );

  // ---------------------------------------------------------------- REVOKE
  app.delete(
    "/api/admin/grants/:id",
    {
      schema: {
        tags: ["Admin"],
        params: {
          type: "object",
          required: ["id"],
          additionalProperties: true,
          properties: { id: { type: "string" } },
        },
      },
      preHandler: requireGrantAdmin as any,
    },
    async (req, reply) => {
      const admin = adminFromRequest(req);
      const { id } = req.params as { id: string };
      if (!UUID_RE.test(id)) {
        return reply.code(400).send({ error: "grant id must be a UUID" });
      }
      const reason = String(
        (req.body as any)?.reason ?? (req.query as any)?.reason ?? "",
      ).trim();

      const [grant] = await db
        .select()
        .from(delegatedAdminGrants)
        .where(eq(delegatedAdminGrants.id, id))
        .limit(1);
      if (!grant) return reply.code(404).send({ error: "Grant not found" });
      if (!canManage(admin, grant.tenantId)) {
        return reply.code(403).send({ error: "Forbidden" });
      }
      // Same no-escalation rule as creation, in reverse: only an actor who
      // holds the permission at the grant's scope may take it away. Managing
      // the tenant is not enough — an admin whose own authority was narrowed
      // must not be able to strip grants they could not have issued.
      const grantScopeType: unknown = grant.scopeType;
      if (
        // A stored scope type this service does not know covers nothing.
        !isGrantScopeType(grantScopeType) ||
        !(await actorHoldsPermissionAtScope(
          req,
          db,
          admin,
          grant.permission,
          { scopeType: grantScopeType, scopeId: grant.scopeId },
          grant.tenantId,
        ))
      ) {
        return reply
          .code(403)
          .send({ error: "You cannot revoke a permission you do not hold at that scope" });
      }

      // Idempotent: re-revoking an already-revoked grant succeeds without
      // rewriting the tombstone or double-logging the audit trail.
      if (grant.revokedAt) {
        return {
          grant: serializeGrant(grant),
          revoked: true,
          alreadyRevoked: true,
        };
      }
      if (!reason) {
        return reply.code(400).send({ error: "reason is required to revoke a grant" });
      }

      let result: { grant: any; alreadyRevoked: boolean };
      try {
        result = await db.transaction(async (tx: any) => {
          // Lock the grant: of two concurrent revocations exactly one
          // writes the tombstone and the audit row; the other sees it.
          const [current] = await tx
            .select()
            .from(delegatedAdminGrants)
            .where(eq(delegatedAdminGrants.id, id))
            .for("update");
          if (!current) throw new GrantWriteRefusal(404, { error: "Grant not found" });
          if (current.revokedAt) return { grant: current, alreadyRevoked: true };
          const [updated] = await tx
            .update(delegatedAdminGrants)
            .set({ revokedAt: new Date(), revokedBy: admin.sub, revokeReason: reason })
            .where(eq(delegatedAdminGrants.id, id))
            .returning();
          // Audit append failure MUST fail the mutation (no try/catch, same
          // transaction).
          await appendAudit(tx, "admin_audit_log", adminAuditLog, {
            action: "PERMISSION_GRANT_REVOKED",
            actorId: admin.sub,
            actorEmail: admin.email || "",
            actorRole: admin.role,
            onBehalfOfId: grant.userId,
            resourceType: "delegated_admin_grant",
            resourceId: id,
            details: {
              targetUserId: grant.userId,
              permission: grant.permission,
              scopeType: grant.scopeType,
              scopeId: grant.scopeId,
              reason,
            },
            ipAddress: null,
            userAgent: (req.headers["user-agent"] as string) || null,
            tenantId: grant.tenantId,
          });
          return { grant: updated, alreadyRevoked: false };
        });
      } catch (err) {
        if (err instanceof GrantWriteRefusal) return reply.code(err.statusCode).send(err.body);
        throw err;
      }

      return {
        grant: serializeGrant(result.grant),
        revoked: true,
        alreadyRevoked: result.alreadyRevoked,
      };
    },
  );
}
