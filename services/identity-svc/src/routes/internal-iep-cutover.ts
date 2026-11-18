/**
 * Internal cross-service read for the iep_canonical_cutover per-tenant flag
 * (docs/iep-platform/DATA_MIGRATION_PLAN.md §Pipeline step 7).
 *
 * GET /api/internal/iep/cutover?tenantId= → { tenantId, enabled }
 *
 * apps/web (a physically separate database from identity-svc's
 * district_settings — migration plan store #1) and family-svc call this to
 * decide whether a legacy IEP write for the request's tenant must 410. Auth:
 * the shared internal service token (@aivo/security), same contract as
 * every other identity-svc internal endpoint (learner-pin-login,
 * district-onboarding, ...). Unconfigured → 503 fail-closed, so a caller can
 * tell "no answer" apart from "flag is off" and never mis-read silence as
 * cutover-off.
 */
import type { FastifyInstance } from "fastify";
import { matchesInternalServiceToken, hasInternalServiceToken } from "@aivo/security";
import { isIepCanonicalCutoverEnabled, resolveTenantFlagsInternal } from "../lib/iep-cutover.js";

async function requireInternalKey(req: any, reply: any) {
  if (!hasInternalServiceToken()) {
    return reply.status(503).send({ error: "internal service token is not configured" });
  }
  if (!matchesInternalServiceToken(req.headers["x-internal-key"])) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

export function registerInternalIepCutoverRoutes(app: FastifyInstance, db: unknown): void {
  app.get<{ Querystring: { tenantId?: string } }>(
    "/api/internal/iep/cutover",
    { preHandler: requireInternalKey },
    async (req, reply) => {
      if (!db) {
        return reply
          .status(503)
          .send({ error: "identity-svc: database is not provisioned — cutover reads are unavailable" });
      }
      const tenantId = req.query.tenantId;
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const enabled = await isIepCanonicalCutoverEnabled(db, tenantId);
      return reply.send({ tenantId, enabled });
    },
  );

  app.get<{ Params: { tenantId: string } }>(
    "/api/internal/tenants/:tenantId/flags",
    { preHandler: requireInternalKey },
    async (req, reply) => {
      if (!db) {
        return reply
          .status(503)
          .send({ error: "identity-svc: database is not provisioned — tenant flags are unavailable" });
      }
      const tenantId = req.params.tenantId?.trim();
      if (!tenantId) return reply.status(400).send({ error: "tenantId is required" });

      const resolved = await resolveTenantFlagsInternal(db, tenantId);
      return reply.send(resolved);
    },
  );
}
