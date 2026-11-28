/**
 * IEP oversight (read-only).
 *
 * Reads each tenant’s selected legal IEP plane and assessment-owned evidence.
 * No new tables, no mock — the IEP authoring/evaluation flow owns the writes;
 * this surface is admin oversight only.
 *
 *   GET /api/admin-svc/iep/evaluations   — pipeline counts + recent (role-scoped)
 *   GET /api/admin-svc/iep/profiles       — lifecycle counts + review-due list
 *
 * Platform admins see every tenant; district admins are scoped to their own.
 */
import { FastifyInstance } from "fastify";
import { evaluationOversight, profileOversight } from "../lib/iep-oversight.js";
import { verifyJWT } from "@aivo/security";
import { requireDistrictAdminPolicy, requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

// Two audiences, two routes, no blending (redesign P0-4):
//   /iep/evaluations — CUSTOMER read, DISTRICT_ADMIN only, always pinned to
//                      the caller's verified tenant. Operators arrive via
//                      audited impersonation carrying DISTRICT_ADMIN.
//   /iep/profiles    — PLATFORM read (cross-tenant rollup, no tenant column),
//                      PLATFORM_ADMIN only; never rendered to customers.
const IEP_ROLES = new Set(["PLATFORM_ADMIN", "DISTRICT_ADMIN"]);
const IEP_CUSTOMER_ROLES = new Set(["DISTRICT_ADMIN"]);

async function requireIepAdmin(req: any, reply: any): Promise<boolean> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header" });
    return false;
  }
  try {
    const payload = await verifyJWT<any>(auth.slice(7));
    if (!IEP_ROLES.has(payload.role as string)) {
      reply.status(403).send({ error: "IEP admin access required" });
      return false;
    }
    req.user = payload;
    return true;
  } catch {
    reply.status(401).send({ error: "Invalid token" });
    return false;
  }
}

export function registerIepRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/admin-svc/iep/evaluations",
    { schema: { tags: ["iep"], security: [{ bearerAuth: [] }] }, preHandler: requireDistrictAdminPolicy },
    async (req, reply) => {
      if (!(await requireIepAdmin(req, reply))) return;
      const actor = (req as any).user;
      // CUSTOMER read: district admins only, always pinned to their own
      // verified tenant (redesign P0-4 — no cross-tenant path).
      if (!IEP_CUSTOMER_ROLES.has(actor.role as string)) {
        return reply.status(403).send({ error: "District admin access required" });
      }
      if (!actor.tenantId) return reply.status(403).send({ error: "District tenant required" });
      try { return await evaluationOversight(db, actor.tenantId); }
      catch { return reply.status(503).send({ code: "iep_oversight_unavailable", retryable: true }); }
    },
  );

  app.get(
    "/api/admin-svc/iep/profiles",
    { schema: { tags: ["iep"], security: [{ bearerAuth: [] }] }, preHandler: requirePlatformPermissionPolicy },
    async (req, reply) => {
      // Profiles are not tenant-columned; restrict the cross-tenant view to
      // platform admins.
      if (!(await requireIepAdmin(req, reply))) return;
      const actor = (req as any).user;
      if (actor.role !== "PLATFORM_ADMIN") {
        return reply.status(403).send({ error: "Platform admin access required" });
      }

      try { return await profileOversight(db); }
      catch { return reply.status(503).send({ code: "iep_oversight_unavailable", retryable: true }); }
    },
  );
}
