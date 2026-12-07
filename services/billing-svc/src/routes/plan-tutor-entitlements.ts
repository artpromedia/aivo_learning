/**
 * CX1: the tutors a learner's plan allows, apart from usage.
 *
 *   GET /api/billing/internal/learners/:learnerId/plan-tutor-entitlements
 *
 * Service-to-service only. brain-svc's legacy seed restoration
 * (services/brain-svc/src/brain_svc/services/plan_tutor_entitlements.py)
 * calls it with the internal service token, `x-internal-service: brain-svc`
 * and the learner's tenant in `x-tenant-id`, and answers
 * `{ tenantId, learnerId, allowedTutorKeys }` from the plan, subscription,
 * contract and subject selections (see resolvePlanTutorEntitlements). Brain
 * treats any other status, or a body naming another tenant or learner, as no
 * authority and holds the restoration.
 */
import type { FastifyInstance } from "fastify";
import { resolveServiceIdentity } from "@aivo/security";
import { loadLearnerRow } from "../lib/learner-assignments.js";
import { resolvePlanTutorEntitlements } from "../lib/learner-access.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Only Brain's seed restoration reads plan-only entitlements. */
const PLAN_TUTOR_ENTITLEMENT_CALLERS = new Set(["brain-svc"]);

export function registerPlanTutorEntitlementRoutes(app: FastifyInstance, db: any): void {
  app.get<{ Params: { learnerId: string } }>(
    "/api/billing/internal/learners/:learnerId/plan-tutor-entitlements",
    async (req, reply) => {
      reply.header("cache-control", "no-store");
      const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "billing-svc" });
      if (resolved.kind === "invalid") {
        return reply.status(401).send({ error: "Invalid service token", code: "SERVICE_TOKEN_INVALID" });
      }
      if (resolved.kind === "none") {
        return reply.status(401).send({ error: "Service token required", code: "SERVICE_TOKEN_REQUIRED" });
      }
      const service = resolved.identity;
      if (!PLAN_TUTOR_ENTITLEMENT_CALLERS.has(service.serviceName)) {
        return reply.status(403).send({ error: "This service may not read plan entitlements", code: "SERVICE_NOT_ALLOWED" });
      }
      if (!service.tenantId) {
        return reply.status(400).send({ error: "x-tenant-id is required", code: "TENANT_REQUIRED" });
      }
      const { learnerId } = req.params;
      if (!UUID_RE.test(learnerId)) {
        return reply.status(404).send({ error: "Learner not found", code: "UNKNOWN_LEARNER" });
      }
      const learner = await loadLearnerRow(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found", code: "UNKNOWN_LEARNER" });
      if (learner.tenantId !== service.tenantId) {
        return reply.status(403).send({ error: "Learner is outside the declared tenant", code: "TENANT_MISMATCH" });
      }
      const allowedTutorKeys = await resolvePlanTutorEntitlements(db, learnerId, learner.tenantId, new Date());
      return { tenantId: learner.tenantId, learnerId, allowedTutorKeys };
    },
  );
}
