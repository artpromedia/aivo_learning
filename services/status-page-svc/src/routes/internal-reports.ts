/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01).
 *
 * GET /api/internal/reports/incident-frequency →
 *   { rows: [{ month, count, sev1, sev2 }] }   (platform-wide, no tenant param)
 *
 * Aggregates the status-page incident history by month. Severity mapping from
 * the impact enum (there is no sev column): critical → sev1, major → sev2;
 * minor/none incidents count toward `count` only. Reads the service's own
 * durable rows (Postgres via the StatusPageRepository) so the numbers match
 * what the status page itself serves.
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer only; 503 fail-closed when unset.
 */
import type { FastifyInstance } from "fastify";
import { getStatusRepo } from "../statuspage/repository.js";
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

export function registerInternalReportsRoutes(app: FastifyInstance): void {
  app.get(
    "/api/internal/reports/incident-frequency",
    { preHandler: requireServiceToken },
    async (_req: any, reply: any) => {
      const incidents = await getStatusRepo().listIncidents();
      const byMonth = new Map<string, { count: number; sev1: number; sev2: number }>();
      for (const incident of incidents) {
        const month = incident.createdAt.slice(0, 7); // YYYY-MM
        let bucket = byMonth.get(month);
        if (!bucket) {
          bucket = { count: 0, sev1: 0, sev2: 0 };
          byMonth.set(month, bucket);
        }
        bucket.count++;
        if (incident.impact === "critical") bucket.sev1++;
        else if (incident.impact === "major") bucket.sev2++;
      }
      const rows = [...byMonth.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, v]) => ({ month, ...v }));
      return reply.send({ rows });
    },
  );
}
