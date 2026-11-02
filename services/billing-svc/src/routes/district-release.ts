/**
 * Round 2 / workstream R — billing half of a learner's district release.
 *
 *   POST /api/billing/internal/learners/:learnerId/district-release
 *
 * Service-to-service only: identity-svc's transactional-outbox drain worker
 * calls it after a school or district admin released the learner (see
 * services/identity-svc/src/lib/learner-release.ts). The caller presents the
 * canonical internal service headers (audience billing-svc) and the learner's
 * tenant in x-tenant-id. The learner must already be released
 * (learners.district_released_at set) — this route never decides a release,
 * it only ends the district's coverage of one. See ../lib/district-release.ts.
 */
import type { FastifyInstance } from "fastify";
import { resolveServiceIdentity } from "@aivo/security";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { loadLearnerRow } from "../lib/learner-assignments.js";
import { endDistrictCoverage } from "../lib/district-release.js";

const log = createLogger("billing-svc.district-release");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Only identity-svc releases learners. */
const DISTRICT_RELEASE_CALLERS = new Set(["identity-svc"]);

export function registerDistrictReleaseRoutes(app: FastifyInstance, db: any): void {
  app.post<{ Params: { learnerId: string }; Body: Record<string, unknown> }>(
    "/api/billing/internal/learners/:learnerId/district-release",
    async (req, reply) => {
      const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "billing-svc" });
      if (resolved.kind === "invalid") {
        return reply.status(401).send({ error: "Invalid service token", code: "SERVICE_TOKEN_INVALID" });
      }
      if (resolved.kind === "none") {
        return reply.status(401).send({ error: "Service token required", code: "SERVICE_TOKEN_REQUIRED" });
      }
      const service = resolved.identity;
      if (!DISTRICT_RELEASE_CALLERS.has(service.serviceName)) {
        return reply.status(403).send({ error: "This service may not end district coverage", code: "SERVICE_NOT_ALLOWED" });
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
      if (!learner.districtReleasedAt) {
        // Never end coverage for a learner the district still holds.
        return reply.status(409).send({ error: "Learner has not been released", code: "LEARNER_NOT_RELEASED" });
      }

      const result = await endDistrictCoverage(db, { learnerId });
      const body = (req.body ?? {}) as Record<string, unknown>;
      await emitBillingAudit(db, log, {
        eventType: "billing.learner.district_coverage_ended",
        tenantId: learner.tenantId,
        userId: null,
        resourceId: learnerId,
        details: {
          actor: service.actorId,
          callerService: service.serviceName,
          idempotencyKey: service.idempotencyKey ?? null,
          correlationId: service.correlationId ?? null,
          operationId: typeof body.operationId === "string" ? body.operationId : null,
          reason: typeof body.reason === "string" ? body.reason : null,
          ...result,
        },
      });
      return {
        learnerId,
        coverage: "ended",
        seatsReleased: result.seatsReleased,
        sponsoredAssignmentsEnded: result.sponsoredAssignmentsEnded,
        sponsoredSubscriptionsEnded: result.sponsoredSubscriptionsEnded,
        manualReview: result.manualReview,
      };
    },
  );
}
