import type { FastifyInstance } from "fastify";
import { emitAuditEvent } from "@aivo/audit-svc";
import {
  decideRetentionForLearner,
  type RetentionPolicyConfig,
} from "../services/retention-policy.js";
import { actorOf, isPlatformAdmin, isDistrictAdmin } from "./context.js";

export function registerRetentionRoutes(app: FastifyInstance): void {
  app.post<{ Body: RetentionPolicyConfig }>("/api/retention/decide", async (request, reply) => {
    const body = request.body;
    if (!body?.districtId) {
      return reply.code(400).send({ error: "districtId is required" });
    }
    // FERPA/CCPA/COPPA disposition decisions must be made by a tenant-scoped
    // admin or the platform. Prior code accepted any authenticated principal
    // and emitted no audit — combined that was rbac-p1-6 + audit-trail-09.
    const actor = actorOf(request);
    if (!isPlatformAdmin(actor) && !isDistrictAdmin(actor)) {
      return reply.code(403).send({ error: "platform_admin or district_admin required" });
    }
    if (isDistrictAdmin(actor)) {
      const ownsDistrict = actor.tenantId === body.districtId;
      if (!ownsDistrict) {
        return reply.code(403).send({ error: "out of scope" });
      }
    }
    const decision = decideRetentionForLearner(body);
    void emitAuditEvent({
      actorId: actor.actorId ?? undefined,
      actorRole: actor.actorRole ?? "platform_admin",
      tenantId: body.districtId,
      action: "retention_decision",
      resourceType: "retention_decision",
      resourceId: body.districtId,
      metadata: {
        canDelete: decision.canDelete,
        blockingHolds: decision.blockingHolds.length,
      },
    });
    return decision;
  });
}
