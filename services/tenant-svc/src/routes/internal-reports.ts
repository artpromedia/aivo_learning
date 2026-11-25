/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01).
 *
 * GET /api/internal/reports/tenants → the tenant/school universe reports-svc
 * joins per-tenant facts onto: one row per school; a tenant with no school
 * rows appears once with schoolId === tenantId so tenant-level reports
 * (growth, MRR) still see it. districtId is the owning tenant's id — the
 * schema's hierarchy is tenants → schools with no separate district entity.
 *
 * Auth: service-to-service only (INTERNAL_SERVICE_TOKEN bearer, fail-closed
 * 503 when unset — same contract as identity-svc internal-roster). Reads are
 * from the canonical `tenants` + `schools` tables; no fixture fallback: with
 * no database this endpoint refuses (503) rather than inventing rows.
 */
import type { FastifyInstance } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { eq } from "drizzle-orm";
import { tenants, schools } from "@aivo/db";

async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    // Fail closed: without a configured token nothing may use this surface.
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ") || !matchesLegacyInternalSecret(auth.slice(7), expected)) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

export function registerInternalReportsRoutes(app: FastifyInstance, db: any): void {
  app.get(
    "/api/internal/reports/tenants",
    { preHandler: requireServiceToken },
    async (_req: any, reply: any) => {
      if (!db) {
        return reply.status(503).send({ error: "tenant-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const tenantRows: { id: string; name: string; createdAt: Date; status: string | null }[] = await db
        .select({ id: tenants.id, name: tenants.name, createdAt: tenants.createdAt, status: tenants.status })
        .from(tenants);
      const schoolRows: { id: string; tenantId: string; name: string; createdAt: Date }[] = await db
        .select({ id: schools.id, tenantId: schools.tenantId, name: schools.name, createdAt: schools.createdAt })
        .from(schools)
        .where(eq(schools.status, "active"));

      const schoolsByTenant = new Map<string, typeof schoolRows>();
      for (const s of schoolRows) {
        const list = schoolsByTenant.get(s.tenantId) ?? [];
        list.push(s);
        schoolsByTenant.set(s.tenantId, list);
      }

      const rows: { tenantName: string; tenantCreatedAt: string; tenantId: string; districtId: string; schoolId: string; name: string; createdAt: string }[] = [];
      for (const t of tenantRows) {
        if (t.status && t.status !== "active") continue;
        const tenantSchools = schoolsByTenant.get(t.id) ?? [];
        if (tenantSchools.length === 0) {
          rows.push({
            tenantId: t.id,
            tenantName: t.name,
            tenantCreatedAt: t.createdAt.toISOString(),
            districtId: t.id,
            schoolId: t.id,
            name: t.name,
            createdAt: t.createdAt.toISOString(),
          });
          continue;
        }
        for (const s of tenantSchools) {
          rows.push({
            tenantId: t.id,
            tenantName: t.name,
            tenantCreatedAt: t.createdAt.toISOString(),
            districtId: t.id,
            schoolId: s.id,
            name: s.name,
            // Tenant creation drives growth reports; school rows carry the
            // school's own provisioning date.
            createdAt: s.createdAt.toISOString(),
          });
        }
      }
      return reply.send({ rows });
    },
  );
}
