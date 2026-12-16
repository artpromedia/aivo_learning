/**
 * Sponsor license voucher, waitlist, dashboard, renewal, and aggregate-only
 * impact report routes (Prompt J1.3, J1.4, J1.6).
 *
 *   POST /api/billing/sponsors/:tenantId/vouchers
 *   GET  /api/billing/sponsors/:tenantId/vouchers
 *   POST /api/billing/sponsors/vouchers/redeem
 *   GET  /api/billing/sponsors/:tenantId/dashboard
 *   POST /api/billing/sponsors/:tenantId/renewal-request
 *   GET  /api/billing/sponsors/:tenantId/impact-report
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
} from "@aivo/security";
import {
  buildSponsorDashboard,
  buildSponsorImpactReport,
  formatSponsorImpactCsv,
  issueSponsorVouchers,
  listSponsorVouchers,
  redeemSponsorVoucher,
  requestSponsorRenewal,
} from "../lib/sponsor-vouchers.js";

/**
 * B2.1 sponsor admission (paired with apps/web/src/app/admin/sponsor/page.tsx):
 * - Direct PLATFORM_ADMIN cross-tenant bypass is removed; operators use audited
 *   impersonation (which carries the sponsor role and tenantId).
 * - DISTRICT_ADMIN remains until the owner sees the D4.3 read-only query
 *   confirming zero district tenants hold sponsor vouchers.
 */
const SPONSOR_MANAGEMENT_ROLES = new Set([
  "FOUNDATION_ADMIN",
  "NONPROFIT_ADMIN",
  "DISTRICT_ADMIN",
]);

async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<JWTPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Missing authorization header", code: "missing_bearer_token" });
    return null;
  }
  let user: JWTPayload;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    reply.code(401).send({ error: "Invalid token", code: "invalid_token" });
    return null;
  }
  const active = checkActiveRole(user.role, req.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: user.availableRoles,
  });
  if (!active.ok) {
    reply.code(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
    return null;
  }
  return user;
}

function ensureSponsorAdmin(user: JWTPayload, tenantId: string, reply: FastifyReply): boolean {
  const role = String(user.role ?? "").toUpperCase();
  if (SPONSOR_MANAGEMENT_ROLES.has(role) && user.tenantId === tenantId) return true;
  reply.code(403).send({ error: "Sponsor administrator access required for this tenant" });
  return false;
}

export function registerSponsorVoucherRoutes(app: FastifyInstance, db: any): void {
  // ── Issue single-use sponsor vouchers (codes + shareable links) ──────────
  app.post("/api/billing/sponsors/:tenantId/vouchers", async (req, reply) => {
    const user = await requireAuth(req, reply);
    if (!user) return;
    const { tenantId } = req.params as { tenantId: string };
    if (!ensureSponsorAdmin(user, tenantId, reply)) return;
    const body = (req.body ?? {}) as {
      count?: number;
      tier?: "pro" | "premium" | "enterprise";
      requireEligibilityAttestation?: boolean;
      eligibilityPrompt?: string | null;
      assignedEmail?: string | null;
      cohortName?: string | null;
      expiresAt?: string | null;
    };
    let expiresAt: Date | null = null;
    if (body.expiresAt) {
      expiresAt = new Date(body.expiresAt);
      if (Number.isNaN(expiresAt.getTime())) {
        return reply.code(400).send({ error: "expiresAt must be a valid ISO timestamp" });
      }
    }
    const res = await issueSponsorVouchers(db, {
      sponsorTenantId: tenantId,
      issuedBy: user.sub,
      count: body.count,
      tier: body.tier,
      requireEligibilityAttestation: body.requireEligibilityAttestation,
      eligibilityPrompt: body.eligibilityPrompt ?? null,
      assignedEmail: body.assignedEmail ?? null,
      cohortName: body.cohortName ?? null,
      expiresAt,
    });
    if (!res.ok) {
      return reply.code(res.code === "tenant_not_found" ? 404 : 409).send(res);
    }
    return reply.code(201).send(res);
  });

  // ── List sponsor vouchers & waitlist summary ──────────────────────────────
  app.get("/api/billing/sponsors/:tenantId/vouchers", async (req, reply) => {
    const user = await requireAuth(req, reply);
    if (!user) return;
    const { tenantId } = req.params as { tenantId: string };
    if (!ensureSponsorAdmin(user, tenantId, reply)) return;
    return listSponsorVouchers(db, tenantId);
  });

  // ── Family redeems a sponsor voucher (keeps/creates B2C_FAMILY tenant) ───
  app.post("/api/billing/sponsors/vouchers/redeem", async (req, reply) => {
    const user = await requireAuth(req, reply);
    if (!user) return;
    const role = String(user.role ?? "").toUpperCase();
    if (role !== "PARENT" && role !== "PLATFORM_ADMIN") {
      return reply
        .code(403)
        .send({ error: "Only a family guardian may redeem a sponsor voucher", code: "parent_required" });
    }
    const body = (req.body ?? {}) as {
      code?: string;
      learnerId?: string;
      eligibilityAttested?: boolean;
    };
    if (!body.code || !body.learnerId) {
      return reply.code(400).send({ error: "code and learnerId are required", code: "invalid_input" });
    }
    const res = await redeemSponsorVoucher(db, {
      code: body.code,
      parentUserId: user.sub,
      parentEmail: user.email ?? null,
      familyTenantId: user.tenantId ?? null,
      learnerId: body.learnerId,
      eligibilityAttested: body.eligibilityAttested,
      callerRole: role,
    });
    if (!res.ok) {
      return reply.code(res.status).send(res);
    }
    return reply.code(res.status === "waitlisted" ? 202 : 200).send(res);
  });

  // ── Sponsor dashboard (seats bought/assigned/active/dormant, $/active, term) ──
  app.get("/api/billing/sponsors/:tenantId/dashboard", async (req, reply) => {
    const user = await requireAuth(req, reply);
    if (!user) return;
    const { tenantId } = req.params as { tenantId: string };
    if (!ensureSponsorAdmin(user, tenantId, reply)) return;
    const dashboard = await buildSponsorDashboard(db, tenantId);
    if (!dashboard) return reply.code(404).send({ error: "Sponsor tenant not found" });
    return dashboard;
  });

  // ── Sponsor renewal request ──────────────────────────────────────────────
  app.post("/api/billing/sponsors/:tenantId/renewal-request", async (req, reply) => {
    const user = await requireAuth(req, reply);
    if (!user) return;
    const { tenantId } = req.params as { tenantId: string };
    if (!ensureSponsorAdmin(user, tenantId, reply)) return;
    const body = (req.body ?? {}) as { requestedSeats?: number; notes?: string };
    const res = await requestSponsorRenewal(db, {
      sponsorTenantId: tenantId,
      requestedBy: user.sub,
      requestedSeats: body.requestedSeats,
      notes: body.notes ?? null,
    });
    return reply.code(201).send(res);
  });

  // ── Funder impact report (aggregate-only, small-cell suppressed, JSON/CSV) ──
  app.get("/api/billing/sponsors/:tenantId/impact-report", async (req, reply) => {
    const user = await requireAuth(req, reply);
    if (!user) return;
    const { tenantId } = req.params as { tenantId: string };
    if (!ensureSponsorAdmin(user, tenantId, reply)) return;
    const query = (req.query ?? {}) as { windowDays?: string; format?: string };
    const windowDays = query.windowDays ? Number.parseInt(query.windowDays, 10) : 30;
    const report = await buildSponsorImpactReport(db, tenantId, {
      windowDays: Number.isFinite(windowDays) ? windowDays : 30,
    });
    if (!report) return reply.code(404).send({ error: "Sponsor tenant not found" });
    if (String(query.format ?? "").toLowerCase() === "csv") {
      return reply
        .header("content-type", "text/csv; charset=utf-8")
        .header("content-disposition", `attachment; filename="sponsor-impact-${tenantId}.csv"`)
        .send(formatSponsorImpactCsv(report));
    }
    return report;
  });
}
