/**
 * DV2-2 (SE-05): Internal intake route for `iep.plan.accommodations_changed`
 * delivered by iep-svc's transactional outbox. Service-token authenticated
 * only (no JWT path).
 */
import type { FastifyInstance } from "fastify";
import { matchesInternalServiceToken } from "@aivo/security";
import {
  PLAN_ACCOMMODATION_CHANGES,
  type IepPlanAccommodationsChanged,
  type PlanAccommodationChange,
} from "@aivo/events";
import type { Database } from "@aivo/db";
import { applyIepAccommodationsChanged } from "../services/iep-accommodations-consumer.js";

export const IEP_ACCOMMODATIONS_INTERNAL_PATH = "/api/assessment/internal/iep-accommodations";

function extractPayload(body: unknown): IepPlanAccommodationsChanged | null {
  if (!body || typeof body !== "object") return null;
  const raw = body as Record<string, unknown>;
  const candidate =
    raw.payload && typeof raw.payload === "object"
      ? (raw.payload as Record<string, unknown>)
      : raw;
  const learnerId = typeof candidate.learnerId === "string" ? candidate.learnerId.trim() : "";
  const tenantId = typeof candidate.tenantId === "string" ? candidate.tenantId.trim() : "";
  const planId = typeof candidate.planId === "string" ? candidate.planId.trim() : "";
  const planVersionId = typeof candidate.planVersionId === "string" ? candidate.planVersionId.trim() : "";
  const change = typeof candidate.change === "string" ? candidate.change : "";
  if (
    !learnerId ||
    !tenantId ||
    !planId ||
    !planVersionId ||
    !(PLAN_ACCOMMODATION_CHANGES as readonly string[]).includes(change) ||
    !Array.isArray(candidate.added) ||
    !Array.isArray(candidate.removed)
  ) {
    return null;
  }
  return {
    learnerId,
    tenantId,
    planId,
    planVersionId,
    planType: typeof candidate.planType === "string" ? candidate.planType : "iep",
    change: change as PlanAccommodationChange,
    added: candidate.added.filter((x): x is string => typeof x === "string"),
    removed: candidate.removed.filter((x): x is string => typeof x === "string"),
    unmappedCount: typeof candidate.unmappedCount === "number" ? candidate.unmappedCount : 0,
    occurredAt: typeof candidate.occurredAt === "string" ? candidate.occurredAt : new Date().toISOString(),
  };
}

export async function registerIepAccommodationsInternalRoutes(app: FastifyInstance): Promise<void> {
  app.post(IEP_ACCOMMODATIONS_INTERNAL_PATH, async (req, reply) => {
    const token = req.headers["x-service-token"];
    if (!matchesInternalServiceToken(Array.isArray(token) ? token[0] : token)) {
      return reply.status(401).send({ error: "service_token_required" });
    }
    const payload = extractPayload(req.body);
    if (!payload) {
      return reply.status(400).send({ error: "invalid_accommodations_changed_payload" });
    }
    const activeDb = (app as unknown as { db?: Database }).db;
    if (!activeDb) {
      return reply.status(503).send({ error: "database_unavailable" });
    }
    const result = await applyIepAccommodationsChanged(activeDb, payload);
    return reply.status(200).send({ ok: true, ...result });
  });
}
