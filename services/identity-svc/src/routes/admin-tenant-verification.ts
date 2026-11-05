/**
 * SEC-4 — the platform review queue for self-registered district and
 * school tenants (FIX-2's screens call these).
 *
 *   GET  /api/admin/tenants/verification?status=pending|rejected|verified
 *   GET  /api/admin/tenants/:tenantId/verification
 *   POST /api/admin/tenants/:tenantId/verification/approve
 *        body { reason, jurisdiction?: { country, subdivision? } }
 *   POST /api/admin/tenants/:tenantId/verification/reject
 *        body { reason }
 *
 * Platform admins only (capability tenants.manage, the same gate as the
 * other tenant lifecycle routes; impersonated tokens are refused by the
 * capability check); decisions also pass requireStepUp("district:create")
 * under the platform step-up rollout flag, like every platform tenant
 * write. Every decision needs a reason and writes a hash-chained
 * admin_audit_log row with the previous and new status.
 *
 * pending → verified | rejected; rejected → verified (a reconsidered
 * application). A verified tenant is never moved back here: suspending one
 * is PUT /api/admin/tenants/:id. Approving can record the tenant's verified
 * jurisdiction (whole-learner policy packs key on it).
 */
import { FastifyInstance } from "fastify";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  adminAuditLog,
  appendAudit,
  learners,
  tenants,
  users,
  TENANT_VERIFICATION_STATUSES,
  type TenantVerificationStatus,
} from "@aivo/db";
import { platformCapabilityPreHandler } from "../lib/platform-authz.js";
import { requireStepUp } from "./step-up.js";

export const TENANT_VERIFICATION_BASE = "/api/admin/tenants";
const REQUESTER_ROLES = ["DISTRICT_ADMIN", "SCHOOL_ADMIN", "TEACHER"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

async function viewOf(db: any, tenant: any) {
  const requesters = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, emailVerified: users.emailVerified, createdAt: users.createdAt })
    .from(users)
    .where(and(eq(users.tenantId, tenant.id), inArray(users.role as any, REQUESTER_ROLES)))
    .orderBy(asc(users.createdAt))
    .limit(10);
  return {
    tenantId: tenant.id,
    name: tenant.name,
    type: tenant.type,
    status: tenant.status ?? "active",
    verificationStatus: tenant.verificationStatus,
    requestedAt: iso(tenant.verificationRequestedAt ?? tenant.createdAt),
    decidedAt: iso(tenant.verificationDecidedAt),
    decidedBy: tenant.verificationDecidedBy ?? null,
    reason: tenant.verificationReason ?? null,
    jurisdiction: tenant.jurisdictionCountry
      ? { country: tenant.jurisdictionCountry, subdivision: tenant.jurisdictionSubdivision ?? null }
      : null,
    requesters: requesters.map((u: any) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      emailVerified: u.emailVerified === true,
      createdAt: iso(u.createdAt),
    })),
    createdAt: iso(tenant.createdAt),
  };
}

function parseReason(body: Record<string, unknown>): string | null {
  const r = typeof body.reason === "string" ? body.reason.trim() : "";
  return r.length >= 3 && r.length <= 2000 ? r : null;
}

function parseJurisdiction(raw: unknown): { ok: true; value: { country: string; subdivision: string | null } | null } | { ok: false } {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "object" || Array.isArray(raw)) return { ok: false };
  const o = raw as Record<string, unknown>;
  const country = typeof o.country === "string" ? o.country.trim().toUpperCase() : "";
  if (!/^[A-Z]{2}$/.test(country)) return { ok: false };
  let subdivision: string | null = null;
  if (o.subdivision !== undefined && o.subdivision !== null && o.subdivision !== "") {
    const s = typeof o.subdivision === "string" ? o.subdivision.trim().toUpperCase() : "";
    if (!/^[A-Z]{2}-[A-Z0-9]{1,3}$/.test(s) || !s.startsWith(`${country}-`)) return { ok: false };
    subdivision = s;
  }
  return { ok: true, value: { country, subdivision } };
}

function clientIp(req: any): string | null {
  return req.headers?.["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

export async function registerTenantVerificationRoutes(app: FastifyInstance) {
  const db = (app as any).db;
  const canManage = platformCapabilityPreHandler("tenants.manage");
  const stepUp = requireStepUp("district:create");

  app.get(`${TENANT_VERIFICATION_BASE}/verification`, { preHandler: [canManage] }, async (req: any, reply: any) => {
    const q = (req.query ?? {}) as { status?: string; limit?: string };
    const status = (q.status ?? "pending") as TenantVerificationStatus;
    if (!(TENANT_VERIFICATION_STATUSES as readonly string[]).includes(status)) {
      return reply.status(400).send({ error: "status must be pending, verified or rejected", code: "invalid_status" });
    }
    const limit = Math.min(Math.max(parseInt(q.limit ?? "50", 10) || 50, 1), 200);
    const rows = await db
      .select()
      .from(tenants)
      .where(and(eq(tenants.verificationStatus, status), inArray(tenants.type, ["B2B_SCHOOL", "B2B_DISTRICT"])))
      .orderBy(asc(tenants.verificationRequestedAt), asc(tenants.createdAt))
      .limit(limit);
    const items = [];
    for (const t of rows) items.push(await viewOf(db, t));
    return { status, items };
  });

  app.get(`${TENANT_VERIFICATION_BASE}/:tenantId/verification`, { preHandler: [canManage] }, async (req: any, reply: any) => {
    const { tenantId } = req.params as { tenantId: string };
    if (!UUID_RE.test(tenantId)) return reply.status(404).send({ error: "Tenant not found", code: "tenant_not_found" });
    const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
    if (!tenant) return reply.status(404).send({ error: "Tenant not found", code: "tenant_not_found" });
    return viewOf(db, tenant);
  });

  async function decide(req: any, reply: any, decision: "approve" | "reject") {
    const { tenantId } = req.params as { tenantId: string };
    if (!UUID_RE.test(tenantId)) return reply.status(404).send({ error: "Tenant not found", code: "tenant_not_found" });
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as Record<string, unknown>;
    const reason = parseReason(body);
    if (!reason) {
      return reply.status(400).send({ error: "reason (3–2000 characters) is required", code: "reason_required" });
    }
    const jurisdiction = decision === "approve" ? parseJurisdiction(body.jurisdiction) : { ok: true as const, value: null };
    if (!jurisdiction.ok) {
      return reply.status(400).send({ error: "jurisdiction must be { country: ISO 3166-1 alpha-2, subdivision?: ISO 3166-2 }", code: "invalid_jurisdiction" });
    }
    const actorId = req.user?.sub as string | undefined;
    if (!actorId) return reply.status(401).send({ error: "Unauthenticated" });

    const result = await db.transaction(async (tx: any) => {
      const [tenant] = await tx.select().from(tenants).where(eq(tenants.id, tenantId)).for("update").limit(1);
      if (!tenant) return { status: 404, body: { error: "Tenant not found", code: "tenant_not_found" } };
      const from = tenant.verificationStatus as TenantVerificationStatus;
      const allowed = decision === "approve" ? from === "pending" || from === "rejected" : from === "pending";
      if (!allowed) {
        return {
          status: 409,
          body: { error: `A ${from} tenant cannot be ${decision === "approve" ? "approved" : "rejected"}`, code: "verification_conflict", verificationStatus: from },
        };
      }
      const to: TenantVerificationStatus = decision === "approve" ? "verified" : "rejected";
      const now = new Date();
      const patch: Record<string, unknown> = {
        verificationStatus: to,
        verificationDecidedAt: now,
        verificationDecidedBy: actorId,
        verificationReason: reason,
        updatedAt: now,
      };
      if (jurisdiction.value) {
        patch.jurisdictionCountry = jurisdiction.value.country;
        patch.jurisdictionSubdivision = jurisdiction.value.subdivision;
      }
      const [updated] = await tx.update(tenants).set(patch).where(eq(tenants.id, tenantId)).returning();
      const [learnerCount] = await tx.select({ id: learners.id }).from(learners).where(eq(learners.tenantId, tenantId)).limit(1);
      await appendAudit(tx, "admin_audit_log", adminAuditLog, {
        action: decision === "approve" ? "tenant.verification_approved" : "tenant.verification_rejected",
        actorId,
        actorEmail: req.user?.email || "",
        actorRole: req.user?.role || "PLATFORM_ADMIN",
        onBehalfOfId: null,
        resourceType: "tenant",
        resourceId: tenantId,
        details: {
          from,
          to,
          reason,
          jurisdiction: jurisdiction.value,
          tenantType: tenant.type,
          hadLearners: !!learnerCount,
        },
        ipAddress: clientIp(req),
        userAgent: (req.headers?.["user-agent"] as string) || null,
        tenantId,
      });
      return { status: 200, body: await viewOf(tx, updated) };
    });
    return reply.status(result.status).send(result.body);
  }

  app.post(
    `${TENANT_VERIFICATION_BASE}/:tenantId/verification/approve`,
    { preHandler: [canManage, stepUp] },
    async (req: any, reply: any) => {
    return decide(req, reply, "approve");
  },
  );
  app.post(
    `${TENANT_VERIFICATION_BASE}/:tenantId/verification/reject`,
    { preHandler: [canManage, stepUp] },
    async (req: any, reply: any) => {
    return decide(req, reply, "reject");
  },
  );
}
