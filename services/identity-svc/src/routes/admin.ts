import { staffInviteUrl } from "../lib/staff-invite-url.js";
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { FastifyInstance } from "fastify";
import {
  users,
  learners,
  tenants,
  sensoryProfiles,
  consentRecords,
  sessions,
  adminAuditLog,
  appendAudit,
  districtAdminInvites,
  loadSchoolAssignments,
} from "@aivo/db";
import { isPlatformRole, signJWT, verifyJWT } from "@aivo/security";
import {
  getAdminStatsSchema,
  getAdminUsersSchema,
  getAdminUsersByIdSchema,
  updateAdminUsersByIdSchema,
  deleteAdminUsersByIdSchema,
  adminUsersByIdReactivateSchema,
  adminUsersByIdResetPasswordSchema,
  getAdminLearnersSchema,
  getAdminLearnersByIdSchema,
  getAdminTenantsSchema,
  getAdminTenantsByIdSchema,
  updateAdminTenantsByIdSchema,
  adminImpersonateEndSchema,
} from "./schemas.js";

function clientIp(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}
import { eq, sql, desc, ilike, or, and, count, asc, isNull, gt } from "drizzle-orm";
import argon2 from "argon2";
import crypto from "crypto";
import { requireStepUp } from "./step-up.js";
import { deprecateRoute } from "../lib/deprecation.js";
import { presentLearner } from "../lib/learner-grade.js";
import { decideTenantSessionAccess, tenantSessionRefusalBody } from "../lib/released-family.js";
import {
  recordDistrictInviteCreated,
  recordDistrictInviteRevoked,
} from "../lib/district-onboarding-observability.js";
import {
  ensureFirstAdminAvailable,
  createDistrictTenant,
  inviteFirstDistrictAdmin,
  DistrictInviteDeliveryError,
} from "../lib/district-onboarding.js";
import { platformCapabilityPreHandler } from "../lib/platform-authz.js";
import { inviteStateAfterMiss, markInviteRevoked } from "../lib/invite-revoke.js";
import {
  LegacyUserMutationError,
  mutateLegacyCustomerUser,
  type LegacyUserMutationInput,
} from "../lib/legacy-user-mutation.js";
import { createCounter, createLogger } from "@aivo/observability";
import { describeScimUserWriteFailure } from "../lib/scim-user-write.js";
import { identityRouteLog } from "../lib/route-log.js";

// create-team-member answers a failed create itself (500 create_failed), and
// Fastify runs with `logger: false` here, so the service's error handler never
// sees the failure: this logger and counter are where operators see it.
const teamMemberLogger = createLogger("identity-svc.admin");
const teamMemberCreateFailed = createCounter("identity_admin_team_member_create_failed_total", ["sqlstate"]);

// Sprint 10: legacy admin reads now live behind admin-svc. Mark them
// deprecated for one cycle (default 90 days). Mutations remain canonical
// here.
const dStats = deprecateRoute({ successor: "/api/admin-svc/stats" });
const dUsers = deprecateRoute({ successor: "/api/admin-svc/users" });
const dUserId = deprecateRoute({ successor: "/api/admin-svc/users/:id" });
const dLearn = deprecateRoute({ successor: "/api/admin-svc/learners" });
const dLearnId = deprecateRoute({ successor: "/api/admin-svc/learners/:id" });
const dTen = deprecateRoute({ successor: "/api/admin-svc/tenants" });
const dTenId = deprecateRoute({ successor: "/api/admin-svc/tenants/:id" });

const ADMIN_ROLES = ["PLATFORM_ADMIN", "DISTRICT_ADMIN"];
const INTERNAL_ROLES = [
  "PLATFORM_ADMIN",
  "DISTRICT_ADMIN",
  "SALES",
  "MARKETING",
  "CUSTOMER_CARE",
  "SUPPORT",
  "FINANCE",
  "DEVOPS",
];
const INVITE_TTL_HOURS = 72;
const COMMS_SVC_URL = process.env.COMMS_SVC_URL || "http://localhost:3003";

function hashInviteToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

async function sendDistrictAdminInvite(input: {
  to: string;
  name: string;
  districtName: string;
  inviteUrl: string;
}): Promise<{ inviteUrl?: string }> {
  const internalKey =
    internalSenderSecret("INTERNAL_SERVICE_KEY");
  const response = await fetch(`${COMMS_SVC_URL}/api/comms/internal/district-admin-invite`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-internal-key": internalKey },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(5000),
  });
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    throw new Error(
      typeof payload.error === "string" ? payload.error : "Failed to send district admin invite",
    );
  }
  if (payload.status === "dev_mode") {
    if (process.env.NODE_ENV !== "production" && typeof payload.inviteUrl === "string") {
      return { inviteUrl: payload.inviteUrl };
    }
    throw new Error("District invite email service is not configured");
  }
  return {};
}

function platformInviteStatus(invite: {
  acceptedAt: Date | null;
  revokedAt: Date | null;
  expiresAt: Date;
}): "pending" | "accepted" | "expired" | "revoked" {
  if (invite.acceptedAt) return "accepted";
  if (invite.revokedAt) return "revoked";
  if (invite.expiresAt < new Date()) return "expired";
  return "pending";
}

async function requireAdmin(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    if (!INTERNAL_ROLES.includes(payload.role as string)) {
      return reply.status(403).send({ error: "Admin access required" });
    }
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

/**
 * Run one legacy `/api/admin/users/:id` mutation. Returns the updated safe
 * projection, or `null` after sending the refusal (`{ error, code }`) — the
 * refusal is answered here so it reads the same under any error handler.
 */
async function runLegacyUserMutation(
  db: any,
  req: any,
  reply: any,
  input: Pick<LegacyUserMutationInput, "id" | "action" | "patch">,
) {
  try {
    return await mutateLegacyCustomerUser(
      db,
      {
        ...input,
        actor: req.user,
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
      },
      // Runs inside the mutation's transaction: the hash-chained audit row
      // commits with the change, or the change does not happen.
      (tx, row) => appendAudit(tx, "admin_audit_log", adminAuditLog, row),
    );
  } catch (err) {
    if (err instanceof LegacyUserMutationError) {
      reply.status(err.statusCode).send({ error: err.message, code: err.code });
      return null;
    }
    throw err;
  }
}

export async function registerAdminRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get(
    "/api/admin/stats",
    { schema: getAdminStatsSchema, preHandler: [dStats, requireAdmin] },
    async () => {
      const [userCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(users);
      const [learnerCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(learners);
      const [tenantCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(tenants);

      const roleCounts = await db
        .select({ role: users.role, count: sql<number>`COUNT(*)` })
        .from(users)
        .groupBy(users.role);

      const recentUsers = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt))
        .limit(10);

      const recentLearners = await db
        .select({
          id: learners.id,
          name: learners.name,
          functioningLevel: learners.functioningLevel,
          gradeLevel: learners.gradeLevel,
          createdAt: learners.createdAt,
        })
        .from(learners)
        .orderBy(desc(learners.createdAt))
        .limit(10);

      return {
        totalUsers: Number(userCount.count),
        totalLearners: Number(learnerCount.count),
        totalTenants: Number(tenantCount.count),
        roleCounts: roleCounts.map((r: any) => ({ role: r.role, count: Number(r.count) })),
        recentUsers,
        recentLearners,
      };
    },
  );

  app.get(
    "/api/admin/users",
    { schema: getAdminUsersSchema, preHandler: [dUsers, requireAdmin] },
    async (req) => {
      const {
        role,
        page: pageStr,
        pageSize: pageSizeStr,
        search,
        sort,
        order,
      } = req.query as {
        role?: string;
        page?: string;
        pageSize?: string;
        search?: string;
        sort?: string;
        order?: string;
      };
      const page = Math.max(1, parseInt(pageStr || "1") || 1);
      const pageSize = Math.min(Math.max(1, parseInt(pageSizeStr || "50") || 50), 200);
      const offset = (page - 1) * pageSize;

      const conditions: any[] = [];
      if (role) conditions.push(eq(users.role, role as any));
      if (search) {
        conditions.push(or(ilike(users.name, `%${search}%`), ilike(users.email, `%${search}%`)));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const sortCol =
        sort === "name"
          ? users.name
          : sort === "email"
            ? users.email
            : sort === "role"
              ? users.role
              : users.createdAt;
      const sortDir = order === "asc" ? asc(sortCol) : desc(sortCol);

      const [totalResult] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(users)
        .where(whereClause);

      const rows = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          tenantId: users.tenantId,
          deactivatedAt: users.deactivatedAt,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(whereClause)
        .orderBy(sortDir)
        .limit(pageSize)
        .offset(offset);

      return { users: rows, total: Number(totalResult.count), page, pageSize };
    },
  );

  app.get(
    "/api/admin/users/:id",
    { schema: getAdminUsersByIdSchema, preHandler: [dUserId, requireAdmin] },
    async (req, reply) => {
      const { id } = req.params as { id: string };

      const [user] = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          tenantId: users.tenantId,
          emailVerified: users.emailVerified,
          avatarUrl: users.avatarUrl,
          hasGoogle: sql<boolean>`${users.googleId} IS NOT NULL`.as("has_google"),
          hasApple: sql<boolean>`${users.appleId} IS NOT NULL`.as("has_apple"),
          deactivatedAt: users.deactivatedAt,
          lastLoginAt: users.lastLoginAt,
          lastLoginIp: users.lastLoginIp,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(eq(users.id, id))
        .limit(1);

      if (!user) return reply.status(404).send({ error: "User not found" });

      const userLearners = await db
        .select({
          id: learners.id,
          name: learners.name,
          functioningLevel: learners.functioningLevel,
          gradeLevel: learners.gradeLevel,
          createdAt: learners.createdAt,
        })
        .from(learners)
        .where(eq(learners.parentId, id));

      let tenant = null;
      if (user.tenantId) {
        const [t] = await db.select().from(tenants).where(eq(tenants.id, user.tenantId)).limit(1);
        tenant = t || null;
      }

      const activeSessions = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(sessions)
        .where(and(eq(sessions.userId, id), sql`${sessions.expiresAt} > NOW()`));

      return {
        ...user,
        tenant,
        learners: userLearners,
        activeSessions: Number(activeSessions[0]?.count || 0),
      };
    },
  );

  app.put(
    "/api/admin/users/:id",
    {
      schema: updateAdminUsersByIdSchema,
      preHandler: [platformCapabilityPreHandler("users.manage"), requireStepUp("role:change")],
    },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };
      const body = (req.body ?? {}) as Record<string, unknown>;

      // Customer-account alias only: no role / tenant moves, no platform-staff
      // targets; row lock, session revocation and audit in one transaction.
      const updated = await runLegacyUserMutation(db, req, reply, {
        id,
        action: "update",
        patch: body,
      });
      if (!updated) return reply;

      return { user: updated };
    },
  );

  app.delete(
    "/api/admin/users/:id",
    {
      schema: deleteAdminUsersByIdSchema,
      preHandler: [platformCapabilityPreHandler("users.manage"), requireStepUp("user:delete")],
    },
    async (req, reply) => {
      const { id } = req.params as { id: string };

      const updated = await runLegacyUserMutation(db, req, reply, { id, action: "deactivate" });
      if (!updated) return reply;

      return { user: { id: updated.id, deactivatedAt: updated.deactivatedAt } };
    },
  );

  app.post(
    "/api/admin/users/:id/reactivate",
    {
      schema: adminUsersByIdReactivateSchema,
      // Restoring an account restores its authority: same fresh step-up the
      // managed staff reactivation requires.
      preHandler: [platformCapabilityPreHandler("users.manage"), requireStepUp("role:change")],
    },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };

      const updated = await runLegacyUserMutation(db, req, reply, { id, action: "reactivate" });
      if (!updated) return reply;

      return { user: { id: updated.id, deactivatedAt: updated.deactivatedAt } };
    },
  );

  app.post(
    "/api/admin/users/:id/reset-password",
    {
      schema: adminUsersByIdResetPasswordSchema,
      preHandler: [platformCapabilityPreHandler("users.manage"), requireStepUp("config:update")],
    },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };

      const tempPassword = crypto.randomBytes(8).toString("base64url");
      // The temporary password is single-purpose: every existing session is
      // revoked and the account must choose a new password at next sign-in.
      const updated = await runLegacyUserMutation(db, req, reply, {
        id,
        action: "reset-password",
        patch: { passwordHash: await argon2.hash(tempPassword) },
      });
      if (!updated) return reply;

      return { temporaryPassword: tempPassword, email: updated.email };
    },
  );

  app.get(
    "/api/admin/learners",
    { schema: getAdminLearnersSchema, preHandler: [dLearn, requireAdmin] },
    async (req) => {
      const {
        page: pageStr,
        pageSize: pageSizeStr,
        search,
        sort,
        order,
      } = req.query as {
        page?: string;
        pageSize?: string;
        search?: string;
        sort?: string;
        order?: string;
      };
      const page = Math.max(1, parseInt(pageStr || "1") || 1);
      const pageSize = Math.min(Math.max(1, parseInt(pageSizeStr || "50") || 50), 200);
      const offset = (page - 1) * pageSize;

      const conditions: any[] = [];
      if (search) {
        conditions.push(ilike(learners.name, `%${search}%`));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const sortCol =
        sort === "name"
          ? learners.name
          : sort === "gradeLevel"
            ? learners.gradeLevel
            : learners.createdAt;
      const sortDir = order === "asc" ? asc(sortCol) : desc(sortCol);

      const [totalResult] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(learners)
        .where(whereClause);

      const rows = await db
        .select({
          id: learners.id,
          name: learners.name,
          functioningLevel: learners.functioningLevel,
          gradeLevel: learners.gradeLevel,
          curriculumFramework: learners.curriculumFramework,
          parentId: learners.parentId,
          tenantId: learners.tenantId,
          createdAt: learners.createdAt,
        })
        .from(learners)
        .where(whereClause)
        .orderBy(sortDir)
        .limit(pageSize)
        .offset(offset);

      return { learners: rows, total: Number(totalResult.count), page, pageSize };
    },
  );

  app.get(
    "/api/admin/learners/:id",
    { schema: getAdminLearnersByIdSchema, preHandler: [dLearnId, requireAdmin] },
    async (req, reply) => {
      const { id } = req.params as { id: string };

      const [learner] = await db.select().from(learners).where(eq(learners.id, id)).limit(1);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });

      const [parent] = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
        })
        .from(users)
        .where(eq(users.id, learner.parentId))
        .limit(1);

      const [sensory] = await db
        .select()
        .from(sensoryProfiles)
        .where(eq(sensoryProfiles.learnerId, id))
        .limit(1);

      let tenant = null;
      if (learner.tenantId) {
        const [t] = await db
          .select({ id: tenants.id, name: tenants.name, type: tenants.type })
          .from(tenants)
          .where(eq(tenants.id, learner.tenantId))
          .limit(1);
        tenant = t || null;
      }

      return {
        // A platform admin is not the learner's guardian: the age band and
        // the placement fields, never the date of birth.
        ...presentLearner(learner, { includeDateOfBirth: false }),
        parent: parent || null,
        sensoryProfile: sensory || null,
        tenant,
      };
    },
  );

  app.get(
    "/api/admin/tenants",
    { schema: getAdminTenantsSchema, preHandler: [dTen, requireAdmin] },
    async (req) => {
      const {
        page: pageStr,
        pageSize: pageSizeStr,
        search,
        sort,
        order,
      } = req.query as {
        page?: string;
        pageSize?: string;
        search?: string;
        sort?: string;
        order?: string;
      };
      const page = Math.max(1, parseInt(pageStr || "1"));
      const pageSize = Math.min(Math.max(1, parseInt(pageSizeStr || "50")), 200);
      const offset = (page - 1) * pageSize;

      const conditions: any[] = [];
      if (search) {
        conditions.push(ilike(tenants.name, `%${search}%`));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const sortCol = sort === "name" ? tenants.name : tenants.createdAt;
      const sortDir = order === "asc" ? asc(sortCol) : desc(sortCol);

      const [totalResult] = await db
        .select({ count: sql<number>`COUNT(*)` })
        .from(tenants)
        .where(whereClause);

      const rows = await db
        .select()
        .from(tenants)
        .where(whereClause)
        .orderBy(sortDir)
        .limit(pageSize)
        .offset(offset);

      return { tenants: rows, total: Number(totalResult.count), page, pageSize };
    },
  );

  app.get(
    "/api/admin/tenants/:id",
    { schema: getAdminTenantsByIdSchema, preHandler: [dTenId, requireAdmin] },
    async (req, reply) => {
      const { id } = req.params as { id: string };

      const [tenant] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
      if (!tenant) return reply.status(404).send({ error: "Tenant not found" });

      const tenantUsers = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(eq(users.tenantId, id))
        .orderBy(desc(users.createdAt));

      const tenantLearners = await db
        .select({
          id: learners.id,
          name: learners.name,
          functioningLevel: learners.functioningLevel,
          gradeLevel: learners.gradeLevel,
          createdAt: learners.createdAt,
        })
        .from(learners)
        .where(eq(learners.tenantId, id))
        .orderBy(desc(learners.createdAt));

      return {
        ...tenant,
        users: tenantUsers,
        learners: tenantLearners,
        userCount: tenantUsers.length,
        learnerCount: tenantLearners.length,
      };
    },
  );

  app.put(
    "/api/admin/tenants/:id",
    {
      schema: updateAdminTenantsByIdSchema,
      preHandler: [platformCapabilityPreHandler("tenants.manage"), requireStepUp("tenant:suspend")],
    },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };
      const body = req.body as any;

      const [existing] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, id))
        .limit(1);
      if (!existing) return reply.status(404).send({ error: "Tenant not found" });

      const allowedFields: Record<string, any> = {};
      if (body.name !== undefined) allowedFields.name = body.name;
      if (body.settings !== undefined) allowedFields.settings = body.settings;
      if (body.status !== undefined) {
        allowedFields.status = body.status;
        if (body.status === "suspended") {
          allowedFields.suspendedAt = new Date();
          allowedFields.suspensionReason = body.suspensionReason || null;
        } else if (body.status === "active") {
          allowedFields.suspendedAt = null;
          allowedFields.suspensionReason = null;
        }
      }

      if (Object.keys(allowedFields).length === 0) {
        return reply.status(400).send({ error: "No valid fields to update" });
      }

      allowedFields.updatedAt = new Date();

      const [updated] = await db
        .update(tenants)
        .set(allowedFields)
        .where(eq(tenants.id, id))
        .returning();

      const action =
        body.status === "suspended"
          ? "tenant.suspended"
          : body.status === "active" && allowedFields.suspendedAt === null
            ? "tenant.unsuspended"
            : "tenant.updated";
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action,
        actorId: req.user.sub,
        actorEmail: req.user.email || "",
        actorRole: req.user.role,
        onBehalfOfId: null,
        resourceType: "tenant",
        resourceId: id,
        details: {
          changed: Object.keys(allowedFields).filter((k) => k !== "updatedAt"),
          suspensionReason: body.suspensionReason ?? null,
        },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
        tenantId: id,
      });

      return { tenant: updated };
    },
  );

  app.post(
    "/api/admin/impersonate",
    {
      preHandler: [platformCapabilityPreHandler("impersonation.start"), requireStepUp("user:impersonate")],
      schema: {
        tags: ["Admin"],
        body: {
          type: "object",
          required: ["userId"],
          properties: {
            userId: { type: "string", format: "uuid" },
          },
        },
      },
    },
    async (req, reply) => {
      const { userId } = req.body as any;
      const adminUser = (req as any).user;

      if (userId === adminUser.sub) {
        return reply.status(400).send({ error: "Cannot impersonate yourself" });
      }

      const [targetUser] = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          tenantId: users.tenantId,
          schoolId: users.schoolId,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

      if (!targetUser) {
        return reply.status(404).send({ error: "User not found" });
      }

      // Round 2 suspension enforcement (shared decision): the impersonation
      // token acts AS the customer user in the customer's tenant, so a
      // suspended workspace refuses it like that user's own sign-in.
      const tenantAccess = await decideTenantSessionAccess(db, targetUser);
      if (!tenantAccess.allowed) {
        return reply.status(tenantAccess.status).send(tenantSessionRefusalBody());
      }

      // School-scope canonicalization: the impersonation token must carry
      // the SUBJECT's school claims (primary + durable assignment set) so
      // an impersonated SCHOOL_ADMIN / SPED_LEAD session passes the same
      // school-scope gates the customer's own staff does — while the
      // `impersonatedBy` attribution below keeps every audit row naming
      // the operator. Assignments are the durable table's truth at mint
      // time, never client input.
      let targetSchoolIds: string[] | undefined;
      if (
        targetUser.tenantId
        && ["SCHOOL_ADMIN", "SPED_LEAD"].includes(String(targetUser.role))
      ) {
        const assignments = await loadSchoolAssignments(
          db,
          targetUser.id,
          targetUser.tenantId,
        );
        if (assignments.length > 0) {
          targetSchoolIds = assignments.map((a) => a.schoolId);
        }
      }

      const startedAt = Date.now();
      const impersonatedToken = await signJWT({
        sub: targetUser.id,
        tenantId: targetUser.tenantId || "",
        role: targetUser.role,
        email: targetUser.email || "",
        name: targetUser.name,
        ...(targetUser.schoolId ? { schoolId: targetUser.schoolId } : {}),
        ...(targetSchoolIds && targetSchoolIds.length > 0
          ? { availableSchoolIds: targetSchoolIds }
          : {}),
        impersonatedBy: adminUser.sub,
        impersonationStartedAt: startedAt,
        // The operator's own login session (R7): /impersonate/end hands the
        // operator a token for THIS session again, and only while it is
        // still live — ending an impersonation never resurrects a revoked
        // operator session.
        ...(typeof adminUser.sid === "string" ? { impersonatorSid: adminUser.sid } : {}),
      });

      // Sprint 4: write IMPERSONATION_STARTED into the hash-chained admin
      // audit log. Failure to audit MUST block impersonation — silently
      // dropping the trail would defeat the control.
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "IMPERSONATION_STARTED",
        actorId: adminUser.sub,
        actorEmail: adminUser.email || "",
        actorRole: adminUser.role,
        onBehalfOfId: targetUser.id,
        resourceType: "user",
        resourceId: targetUser.id,
        details: { startedAt, targetEmail: targetUser.email, targetRole: targetUser.role },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
        tenantId: adminUser.tenantId || null,
      });

      return {
        accessToken: impersonatedToken,
        user: {
          id: targetUser.id,
          email: targetUser.email,
          name: targetUser.name,
          role: targetUser.role,
          tenantId: targetUser.tenantId,
        },
      };
    },
  );

  /**
   * Sprint 4: end an impersonation session. Caller must present a Bearer
   * token issued by /api/admin/impersonate (i.e. the JWT carries
   * `impersonatedBy`). Writes an IMPERSONATION_ENDED audit row with the
   * session duration and returns a fresh admin token for the original
   * admin so the UI can keep working without a full re-auth.
   */
  app.post(
    "/api/admin/impersonate/end",
    { schema: adminImpersonateEndSchema },
    async (req: any, reply: any) => {
      const auth = req.headers.authorization;
      if (!auth?.startsWith("Bearer ")) {
        return reply.status(401).send({ error: "Missing authorization header" });
      }
      let payload: any;
      try {
        payload = await verifyJWT(auth.slice(7));
      } catch {
        return reply.status(401).send({ error: "Invalid token" });
      }
      if (!payload.impersonatedBy) {
        return reply.status(400).send({ error: "Token is not an impersonation token" });
      }

      const [admin] = await db
        .select({
          id: users.id,
          email: users.email,
          name: users.name,
          role: users.role,
          tenantId: users.tenantId,
        })
        .from(users)
        .where(eq(users.id, payload.impersonatedBy))
        .limit(1);
      if (!admin) {
        return reply.status(404).send({ error: "Original admin not found" });
      }
      // R7: the returned operator token must belong to a live operator
      // login session, or the per-request authority check refuses it on
      // first use. Bind it to the session that started the impersonation
      // and refuse (sign in again) when that session is gone, the account is
      // deactivated, or it no longer holds a platform role.
      const impersonatorSid =
        typeof payload.impersonatorSid === "string" ? payload.impersonatorSid : null;
      const [liveOperatorSession] = impersonatorSid
        ? await db
            .select({ id: sessions.id })
            .from(sessions)
            .innerJoin(users, eq(users.id, sessions.userId))
            .where(
              and(
                sql`${sessions.id}::text = ${impersonatorSid}`,
                eq(sessions.userId, admin.id),
                gt(sessions.expiresAt, new Date()),
                isNull(users.deactivatedAt),
              ),
            )
            .limit(1)
        : [];
      if (!liveOperatorSession || !isPlatformRole(admin.role)) {
        return reply.status(401).send({
          error: "The operator session that started this impersonation is no longer active; sign in again.",
          code: "operator_session_inactive",
        });
      }

      const durationMs = payload.impersonationStartedAt
        ? Date.now() - payload.impersonationStartedAt
        : null;

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        action: "IMPERSONATION_ENDED",
        actorId: admin.id,
        actorEmail: admin.email || "",
        actorRole: admin.role,
        onBehalfOfId: payload.sub,
        resourceType: "user",
        resourceId: payload.sub,
        details: { durationMs, startedAt: payload.impersonationStartedAt ?? null },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
        tenantId: admin.tenantId || null,
      });

      const adminToken = await signJWT({
        sub: admin.id,
        tenantId: admin.tenantId || "",
        role: admin.role,
        email: admin.email || "",
        name: admin.name,
        token_use: "access",
        sid: impersonatorSid,
      });

      return {
        accessToken: adminToken,
        user: {
          id: admin.id,
          email: admin.email,
          name: admin.name,
          role: admin.role,
          tenantId: admin.tenantId,
        },
        durationMs,
      };
    },
  );

  app.post(
    "/api/admin/create-team-member",
    {
      preHandler: platformCapabilityPreHandler("users.manage"),
      schema: {
        tags: ["Admin"],
        body: {
          type: "object",
          required: ["name", "email", "role"],
          properties: {
            name: { type: "string", minLength: 1 },
            email: { type: "string", format: "email" },
            role: {
              type: "string",
              // Customer roles only (X25). Platform staff are created through
              // the staff lifecycle (/api/admin/staff); a platform role is
              // refused by the schema, and the handler guard below stays as
              // defense in depth.
              enum: ["PARENT", "LEARNER", "TEACHER", "CAREGIVER", "THERAPIST"],
            },
            tenantId: { type: "string" },
          },
        },
      },
    },
    async (req: any, reply) => {
      const { name, email, role, tenantId } = req.body as any;

      // Platform staff are never minted here: this alias creates a row with a
      // temporary password and nothing else, while the staff lifecycle
      // (/api/admin/staff) owns invitation, MFA policy and session
      // governance. Refused before anything is read or written.
      if (isPlatformRole(role)) {
        return reply.status(409).send({
          error: "Platform staff accounts are created through the staff lifecycle",
          code: "managed_operator_lifecycle_required",
        });
      }

      const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (existing.length > 0) {
        return reply.status(409).send({ error: "A user with this email already exists" });
      }

      // Every role this alias still creates is a customer role: tenant-bound.
      if (!tenantId) {
        return reply.status(400).send({ error: "tenantId is required for non-internal roles" });
      }
      const [tenant] = await db
        .select({ id: tenants.id })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      if (!tenant) {
        return reply.status(400).send({ error: "Invalid tenantId — tenant not found" });
      }

      const tempPassword = crypto.randomBytes(6).toString("base64url");

      const passwordHash = await argon2.hash(tempPassword);

      // X25: the account and its audit row commit together. An account an
      // operator minted with a temporary password never exists without its
      // audit row; a failed append rolls the insert back.
      let member: any;
      try {
        member = await db.transaction(async (tx: any) => {
          const [inserted] = await tx
            .insert(users)
            .values({
              email,
              passwordHash,
              name,
              role: role as any,
              tenantId,
            })
            .returning();
          await appendAudit(tx, "admin_audit_log", adminAuditLog, {
            action: "user.created_by_admin",
            actorId: req.user.sub,
            actorEmail: req.user.email || "",
            actorRole: req.user.role,
            onBehalfOfId: null,
            resourceType: "user",
            resourceId: inserted.id,
            details: { email, role, tenantId: inserted.tenantId || null },
            ipAddress: clientIp(req),
            userAgent: (req.headers["user-agent"] as string) || null,
            tenantId: inserted.tenantId || null,
          });
          return inserted;
        });
      } catch (err) {
        // Shape-checked fields only: the driver message quotes the statement,
        // including the new account's email and password hash.
        const fields = describeScimUserWriteFailure(err);
        teamMemberCreateFailed.increment(1, { sqlstate: fields.sqlstate });
        teamMemberLogger.error("create-team-member failed; transaction rolled back", {
          ...fields,
          request_id: typeof req.id === "string" ? req.id : null,
          tenantId: tenantId ?? null,
        });
        return reply
          .status(500)
          .send({ error: "Team member could not be created; no change was applied", code: "create_failed" });
      }

      return {
        user: {
          id: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          tenantId: member.tenantId,
        },
        temporaryPassword: tempPassword,
      };
    },
  );

  app.post(
    "/api/admin/create-district",
    {
      preHandler: [platformCapabilityPreHandler("tenants.manage"), requireStepUp("district:create")],
      config: {
        rateLimit: {
          max: 10,
          timeWindow: "1 hour",
          keyGenerator: (request: any) => request.headers.authorization || request.ip,
        },
      },
      schema: {
        tags: ["Admin"],
        body: {
          type: "object",
          required: ["districtName", "adminName", "adminEmail"],
          properties: {
            districtName: { type: "string", minLength: 1 },
            adminName: { type: "string", minLength: 1 },
            adminEmail: { type: "string", format: "email" },
          },
        },
      },
    },
    async (req: any, reply) => {
      const { districtName, adminName, adminEmail } = req.body as {
        districtName: string;
        adminName: string;
        adminEmail: string;
      };
      const email = adminEmail.trim().toLowerCase();
      const actor = { sub: req.user.sub, email: req.user.email, role: req.user.role };
      const ip = clientIp(req);
      const userAgent = (req.headers["user-agent"] as string) || null;

      const avail = await ensureFirstAdminAvailable(db, email);
      if (!avail.ok) {
        // Same typed conflict shape as POST /api/admin/pilots so the platform-admin
        // wizard surfaces the error against the adminEmail field uniformly.
        return reply.status(409).send({
          error: avail.error,
          code: avail.code,
          field: avail.field,
        });
      }

      const tenant = await createDistrictTenant(db, {
        districtName,
        actor,
        clientIp: ip,
        userAgent,
      });

      try {
        const { invite, delivery } = await inviteFirstDistrictAdmin(db, {
          tenant,
          adminName,
          adminEmail: email,
          actor,
          clientIp: ip,
          userAgent,
        });
        return {
          district: {
            id: tenant.id,
            name: tenant.name,
            type: tenant.type,
            createdAt: tenant.createdAt,
          },
          invite: { id: invite.id, email: invite.email, expiresAt: invite.expiresAt, ...delivery },
        };
      } catch (err) {
        if (err instanceof DistrictInviteDeliveryError) {
          identityRouteLog.logger.error(
            { err: String(err), inviteId: err.invite.id },
            "district invite delivery failed",
          );
          return reply.status(502).send({
            error:
              "District created, but the invitation email could not be sent. Resend the invite.",
            district: { id: tenant.id, name: tenant.name, type: tenant.type },
            invite: { id: err.invite.id, email: err.invite.email, expiresAt: err.invite.expiresAt },
          });
        }
        throw err;
      }
    },
  );

  app.get(
    "/api/admin/district-invites",
    {
      preHandler: platformCapabilityPreHandler("tenants.read"),
      schema: {
        tags: ["Admin"],
        querystring: {
          type: "object",
          properties: {
            status: { type: "string", enum: ["pending", "accepted", "expired", "revoked"] },
          },
        },
      },
    },
    async (req: any) => {
      const requestedStatus = req.query?.status as string | undefined;
      const rows = await db
        .select({
          id: districtAdminInvites.id,
          tenantId: districtAdminInvites.tenantId,
          districtName: tenants.name,
          email: districtAdminInvites.email,
          name: districtAdminInvites.name,
          role: districtAdminInvites.role,
          invitedBy: districtAdminInvites.invitedBy,
          expiresAt: districtAdminInvites.expiresAt,
          acceptedAt: districtAdminInvites.acceptedAt,
          revokedAt: districtAdminInvites.revokedAt,
          createdAt: districtAdminInvites.createdAt,
        })
        .from(districtAdminInvites)
        .innerJoin(tenants, eq(tenants.id, districtAdminInvites.tenantId))
        .where(eq(districtAdminInvites.role, "DISTRICT_ADMIN"))
        .orderBy(desc(districtAdminInvites.createdAt))
        .limit(200);
      const invites = rows.map((row: any) => ({ ...row, status: platformInviteStatus(row) }));
      return {
        invites: requestedStatus
          ? invites.filter((invite: any) => invite.status === requestedStatus)
          : invites,
      };
    },
  );

  app.post(
    "/api/admin/district-invites/:id/resend",
    { preHandler: [platformCapabilityPreHandler("tenants.manage"), requireStepUp("district:admin-mgmt")] },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };
      const [invite] = await db
        .select({
          id: districtAdminInvites.id,
          tenantId: districtAdminInvites.tenantId,
          districtName: tenants.name,
          email: districtAdminInvites.email,
          name: districtAdminInvites.name,
          role: districtAdminInvites.role,
          expiresAt: districtAdminInvites.expiresAt,
          acceptedAt: districtAdminInvites.acceptedAt,
          revokedAt: districtAdminInvites.revokedAt,
        })
        .from(districtAdminInvites)
        .innerJoin(tenants, eq(tenants.id, districtAdminInvites.tenantId))
        .where(eq(districtAdminInvites.id, id))
        .limit(1);
      if (!invite || invite.role !== "DISTRICT_ADMIN") {
        return reply.status(404).send({ error: "Invite not found" });
      }
      if (invite.acceptedAt) return reply.status(409).send({ error: "Invite already accepted" });
      if (invite.revokedAt) return reply.status(409).send({ error: "Invite was revoked" });

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + INVITE_TTL_HOURS * 60 * 60 * 1000);
      await db
        .update(districtAdminInvites)
        .set({ tokenHash: hashInviteToken(rawToken), expiresAt })
        .where(eq(districtAdminInvites.id, id));

      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        tenantId: invite.tenantId,
        action: "district_admin.invite_resent",
        actorId: req.user.sub,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        onBehalfOfId: null,
        resourceType: "district_admin_invite",
        resourceId: id,
        details: { districtName: invite.districtName, email: invite.email },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      identityRouteLog.logger.info(
        { inviteId: id, tenantId: invite.tenantId, action: "district_admin.invite_resent" },
        "district invite resent",
      );

      const inviteUrl = staffInviteUrl(invite.role, rawToken);
      const delivery = await sendDistrictAdminInvite({
        to: invite.email,
        name: invite.name,
        districtName: invite.districtName,
        inviteUrl,
      });
      return { success: true, expiresAt, ...delivery };
    },
  );

  app.post(
    "/api/admin/district-invites/:id/revoke",
    { preHandler: [platformCapabilityPreHandler("tenants.manage"), requireStepUp("district:admin-mgmt")] },
    async (req: any, reply) => {
      const { id } = req.params as { id: string };
      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.id, id))
        .limit(1);
      if (!invite || invite.role !== "DISTRICT_ADMIN") {
        return reply.status(404).send({ error: "Invite not found" });
      }
      if (invite.acceptedAt) return reply.status(409).send({ error: "Invite already accepted" });
      if (invite.revokedAt) return reply.status(409).send({ error: "Invite already revoked" });

      // Only a pending invite (lib/invite-revoke.ts): the loser of two
      // concurrent revokes matches no row and answers as a sequential repeat
      // does, without overwriting revoked_at or writing a second audit row.
      if (!(await markInviteRevoked(db, id))) {
        if ((await inviteStateAfterMiss(db, id)) === "accepted")
          return reply.status(409).send({ error: "Invite already accepted" });
        return reply.status(409).send({ error: "Invite already revoked" });
      }
      await appendAudit(db, "admin_audit_log", adminAuditLog, {
        tenantId: invite.tenantId,
        action: "district_admin.invite_revoked",
        actorId: req.user.sub,
        actorEmail: req.user.email,
        actorRole: req.user.role,
        onBehalfOfId: null,
        resourceType: "district_admin_invite",
        resourceId: id,
        details: { email: invite.email },
        ipAddress: clientIp(req),
        userAgent: (req.headers["user-agent"] as string) || null,
      });
      recordDistrictInviteRevoked({
        inviteId: id,
        tenantId: invite.tenantId,
        source: "platform",
      });
      return { success: true };
    },
  );
}
