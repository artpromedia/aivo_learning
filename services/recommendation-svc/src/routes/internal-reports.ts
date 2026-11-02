/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01).
 *
 * GET /api/internal/reports/interventions?tenantId= →
 *   { tenantId, interventions }
 *
 * Count of intervention records for the tenant's learners (the
 * `interventions` table is keyed by learnerId; the tenant scope is applied
 * via the learners join — a single tenant-scoped SQL statement, never a
 * cross-tenant read filtered in memory). Feeds the school-scope
 * intervention-summary report (lineage: recommendation-svc /
 * intervention_summary). Zero is a real zero (no interventions on file).
 *
 * Auth: shared requireServiceToken (x-service-token, INTERNAL_SERVICE_TOKEN
 * bearer via the service's custom verifier, or platform_admin context).
 */
import type { FastifyInstance } from "fastify";
import { and, count, eq, isNull } from "drizzle-orm";
import { interventions, learners } from "@aivo/db";
import { requireServiceToken } from "./require-service-token.js";

export function registerInternalReportsRoutes(app: FastifyInstance, db: any): void {
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/internal/reports/interventions",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply.status(503).send({ error: "recommendation-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const [row] = await db
        .select({ n: count() })
        .from(interventions)
        .innerJoin(learners, eq(interventions.learnerId, learners.id))
        // Round 2 / R: a released learner is no longer the district's.
        .where(and(eq(learners.tenantId, tenantId), isNull(learners.districtReleasedAt)));

      return reply.send({ tenantId, interventions: Number(row?.n ?? 0) });
    },
  );
}
