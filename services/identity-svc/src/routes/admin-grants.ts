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
 * EVERY mutation appends to admin_audit_log via appendAudit exactly like
 * user-roles.ts — the append is NOT wrapped in a try/catch, so an audit
 * failure fails the mutation.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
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

      const grant = await db.transaction(async (tx: any) => {
      // Serialize grants for this subject and recheck the authorized tenancy.
      const [current] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
      if (!current || current.tenantId !== tenantId) {
        throw Object.assign(new Error("User changed; reload before retrying"), { statusCode: 409 });
      }
      if (isPlatformOperatorRole(current.role)) {
        throw Object.assign(new Error("managed_operator_lifecycle_required"), { statusCode: 409 });
      }
      const concurrent = await tx.select().from(delegatedAdminGrants).where(and(
        eq(delegatedAdminGrants.tenantId, tenantId), eq(delegatedAdminGrants.userId, userId),
        eq(delegatedAdminGrants.permission, permission), eq(delegatedAdminGrants.scopeType, scopeType),
        eq(delegatedAdminGrants.scopeId, scopeId),
      ));
      if (concurrent.some((row: any) => grantIsActive(row))) {
        throw Object.assign(new Error("An active grant already exists"), { statusCode: 409 });
      }
      const [grant] = await tx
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
      // Audit append failure MUST fail the mutation (no try/catch) — same
      // contract as user-roles.ts ROLE_GRANTED.
      await appendAudit(tx, "admin_audit_log", adminAuditLog, {
        action: "PERMISSION_GRANTED",
        actorId: admin.sub,
        actorEmail: admin.email || "",
        actorRole: admin.role,
        onBehalfOfId: userId,
        resourceType: "delegated_admin_grant",
        resourceId: grant.id,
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
      return grant;
      });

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
      if (!(await actorHoldsPermissionAtScope(req, db, admin, grant.permission,
        { scopeType: grant.scopeType, scopeId: grant.scopeId }, grant.tenantId))) {
        return reply.code(403).send({ error: "You do not hold this permission at the grant scope" });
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

      const result = await db.transaction(async (tx: any) => {
      const [current] = await tx.select().from(delegatedAdminGrants)
        .where(eq(delegatedAdminGrants.id, id)).for("update");
      if (current.revokedAt) return { grant: current, alreadyRevoked: true };
      const [updated] = await tx
        .update(delegatedAdminGrants)
        .set({ revokedAt: new Date(), revokedBy: admin.sub, revokeReason: reason })
        .where(eq(delegatedAdminGrants.id, id))
        .returning();
      // Audit append failure MUST fail the mutation (no try/catch).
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

      return { grant: serializeGrant(result.grant), revoked: true, alreadyRevoked: result.alreadyRevoked };
    },
  );
}
