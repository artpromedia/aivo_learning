/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01).
 *
 * GET /api/internal/reports/enrollment?tenantId= → { tenantId, enrollment }
 *
 * enrollment = count of the tenant's learners (identity-svc owns the learner
 * registry). Tenant-scoped at the query; 0 is a real zero (no learners).
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer only (same contract as the
 * internal-roster surface in this service); 503 fail-closed when unset.
 */
import type { FastifyInstance } from "fastify";
import { and, count, eq, isNull } from "drizzle-orm";
import { learners } from "@aivo/db";
import { matchesLegacyInternalSecret } from "@aivo/security";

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
    "/api/internal/reports/enrollment",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply.status(503).send({ error: "identity-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const [row] = await db
        .select({ n: count() })
        .from(learners)
        // A learner released from the district (round 2 / R) is no longer
        // enrolled in it.
        .where(and(eq(learners.tenantId, tenantId), isNull(learners.districtReleasedAt)));

      return reply.send({ tenantId, enrollment: Number(row?.n ?? 0) });
    },
  );
}
