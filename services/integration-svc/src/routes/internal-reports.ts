/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01).
 *
 * GET /api/internal/reports/sis-health?tenantId= →
 *   { tenantId, sisLastSyncAt, sisStatus }
 *
 * SIS facts from integration-svc's own tables (enterprise_sis_connections /
 * enterprise_sis_import_jobs are keyed by districtId). Import jobs are
 * written with districtId = the tenant id (services/sis-import-job.ts).
 * A connection's district_id has no foreign key, so (Round 2 D1) it counts
 * for the tenant when it IS the tenant id or is one of the tenant's
 * tenant-svc districts (tenant_service_districts.id):
 *   - sisLastSyncAt → latest completedAt of a succeeded import job, or null
 *                     when the tenant has never completed a sync (real
 *                     "never synced", distinct from source-unavailable).
 *   - sisStatus     → "not_connected" (no connection rows), "healthy"
 *                     (active connection, last finished job succeeded),
 *                     "failed" (last finished job failed), "degraded"
 *                     (connection inactive/error, or connected but no
 *                     completed job yet).
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer only; 503 fail-closed when unset.
 */
import type { FastifyInstance } from "fastify";
import { desc, eq, or, sql } from "drizzle-orm";
import { enterpriseSisConnections, enterpriseSisImportJobs } from "@aivo/db";
import { matchesLegacyInternalSecret } from "@aivo/security";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ") || !matchesLegacyInternalSecret(auth.slice(7), expected)) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

export function registerInternalReportsRoutes(app: FastifyInstance, db: any): void {
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/internal/reports/sis-health",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply.status(503).send({ error: "integration-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const connections: { status: string }[] = await db
        .select({ status: enterpriseSisConnections.status })
        .from(enterpriseSisConnections)
        .where(
          UUID_RE.test(tenantId)
            ? or(
                eq(enterpriseSisConnections.districtId, tenantId),
                sql`${enterpriseSisConnections.districtId} IN (SELECT id FROM tenant_service_districts WHERE tenant_id = ${tenantId}::uuid)`,
              )
            : eq(enterpriseSisConnections.districtId, tenantId),
        );

      if (connections.length === 0) {
        return reply.send({ tenantId, sisLastSyncAt: null, sisStatus: "not_connected" });
      }

      const jobs: { status: string; completedAt: Date | null }[] = await db
        .select({ status: enterpriseSisImportJobs.status, completedAt: enterpriseSisImportJobs.completedAt })
        .from(enterpriseSisImportJobs)
        .where(eq(enterpriseSisImportJobs.districtId, tenantId))
        .orderBy(desc(enterpriseSisImportJobs.startedAt))
        .limit(20);

      let lastSucceededAt: Date | null = null;
      let lastFinishedStatus: string | null = null;
      for (const job of jobs) {
        if (!job.completedAt) continue;
        if (lastFinishedStatus === null) lastFinishedStatus = job.status;
        if (job.status === "succeeded" && (lastSucceededAt === null || job.completedAt > lastSucceededAt)) {
          lastSucceededAt = job.completedAt;
        }
      }

      const anyActiveConnection = connections.some((c) => c.status === "active");
      let sisStatus: "healthy" | "degraded" | "failed";
      if (lastFinishedStatus === "failed") sisStatus = "failed";
      else if (anyActiveConnection && lastFinishedStatus === "succeeded") sisStatus = "healthy";
      else sisStatus = "degraded";

      return reply.send({
        tenantId,
        sisLastSyncAt: lastSucceededAt ? lastSucceededAt.toISOString() : null,
        sisStatus,
      });
    },
  );
}
