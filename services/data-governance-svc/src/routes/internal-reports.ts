/**
 * Internal reporting endpoint (reports-svc wiring, RS-P0 PR3-P0-01).
 *
 * GET /api/internal/reports/dsar?tenantId= → { tenantId, dsarOpen, dsarClosed }
 *
 * Counts DSAR requests from the canonical dsar_requests table, tenant-scoped
 * at the query. Terminal statuses (fulfilled | rejected) count as closed;
 * every other lifecycle stage (intake → fulfilling) counts as open. Zeros are
 * real zeros (no requests on file).
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer only; 503 fail-closed when unset.
 */
import type { FastifyInstance } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { eq } from "drizzle-orm";
import { dsarRequests } from "@aivo/db";
import { reconcileConsentStores } from "../services/consent-reconciliation.js";

const CLOSED_STATUSES = new Set(["fulfilled", "rejected"]);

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
    "/api/internal/reports/dsar",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply.status(503).send({ error: "data-governance-svc: database is not provisioned — reporting reads are unavailable" });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const rows: { status: string }[] = await db
        .select({ status: dsarRequests.status })
        .from(dsarRequests)
        .where(eq(dsarRequests.tenantId, tenantId));

      let dsarOpen = 0;
      let dsarClosed = 0;
      for (const row of rows) {
        if (CLOSED_STATUSES.has(row.status)) dsarClosed++;
        else dsarOpen++;
      }
      return reply.send({ tenantId, dsarOpen, dsarClosed });
    },
  );

  /**
   * GL-A3-3 — three-store consent reconciliation. Classifies every
   * divergence between the canonical governance ledger and the two legacy
   * stores (missing_canonical / state_conflict / orphaned); agreement is
   * counted. Read-only: migration decisions stay with humans.
   */
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/internal/reports/consent-reconciliation",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply.status(503).send({
          error:
            "data-governance-svc: database is not provisioned — reporting reads are unavailable",
        });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });
      return reconcileConsentStores(db, tenantId);
    },
  );
}
