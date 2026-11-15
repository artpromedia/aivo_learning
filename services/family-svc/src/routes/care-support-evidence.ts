import type { FastifyInstance } from "fastify";
import { authenticateRequest, isUuid, verifyLearnerAccess } from "../auth.js";
import { OBSERVATION_CONTRIBUTE } from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { careSupportRequestKey, parseCareSupportContribution, recordCareSupportEvidence } from "../services/care-support-evidence.js";
import { familyRouteLog } from "../lib/route-log.js";

const payload = { type: "object", additionalProperties: true } as const;
const schema = {
  tags: ["CareSupportEvidence"],
  operationId: "recordCareSupportEvidence",
  summary: "Record supports-only care context with a durable idempotent receipt",
  params: { type: "object", required: ["learnerId"], properties: { learnerId: { type: "string" } } },
  body: payload,
  response: { 200: payload, 201: payload, 400: payload, 401: payload, 403: payload, 409: payload, 500: payload },
} as const;
const error = (code: string, message: string) => ({ status: "error" as const, error: { code, message } });

export async function registerCareSupportEvidenceRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: any }).db;
  app.post("/api/family/learners/:learnerId/care-support-evidence", {
    schema,
    onRequest: async (_request, reply) => { reply.header("cache-control", "private, no-store"); },
  }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!["CAREGIVER", "THERAPIST"].includes(claims.role.toUpperCase())) {
      return reply.code(403).send(error("FORBIDDEN", "Care evidence is a care-team surface"));
    }
    const { learnerId } = request.params as { learnerId: string };
    const contribution = parseCareSupportContribution(request.body);
    const bodyKey = (request.body as { clientRequestId?: unknown } | null)?.clientRequestId;
    const headerKey = request.headers["idempotency-key"];
    const clientRequestId = careSupportRequestKey(headerKey ?? bodyKey);
    if (!isUuid(learnerId) || !contribution || !clientRequestId ||
      (headerKey !== undefined && bodyKey !== undefined && careSupportRequestKey(bodyKey) !== clientRequestId)) {
      return reply.code(400).send(error("VALIDATION", "A valid contribution, learner and consistent request key are required"));
    }
    // Scope gate (C01): the canonical verifyLearnerAccess union — parent
    // ownership, ACCEPTED care-team links/grants, district caseloads —
    // resolved per-action (OBSERVATION_CONTRIBUTE), tenant-scoped, fail
    // closed. The service revalidates the same policy inside its
    // transaction (after the advisory lock); this route-level gate keeps
    // the uniform 403 and leaves an audited trace of refused probes. The
    // denial body matches the service's FORBIDDEN exactly, so existence
    // stays hidden.
    const access = await verifyLearnerAccess(db, claims, learnerId, OBSERVATION_CONTRIBUTE);
    if (!access.allow) {
      await emitFamilyAudit({
        db,
        request,
        eventType: "ACCESS_DENIED",
        tenantId: claims.tenantId ?? null,
        learnerId,
        actor: { userId: claims.sub, role: claims.role },
        details: { surface: "care_support_evidence", reason: access.reason },
      });
      return reply.code(403).send(error("FORBIDDEN", "No access to this learner"));
    }
    try {
      // The success audit (CARE_SUPPORT_EVIDENCE_RECORDED) is appended
      // atomically INSIDE recordCareSupportEvidence's transaction — the
      // receipt and its audit row commit together, so no route-level emit
      // duplicates it here.
      const result = await recordCareSupportEvidence(db, { claims, learnerId, contribution, clientRequestId });
      if (!result.ok) {
        return result.code === "FORBIDDEN"
          ? reply.code(403).send(error(result.code, "No access to this learner"))
          : reply.code(409).send(error(result.code, "This request key was already used for different care evidence"));
      }
      return reply.code(result.deduped ? 200 : 201).send({
        status: "success",
        data: { receipt: result.receipt, deduped: result.deduped },
      });
    } catch {
      familyRouteLog.logger.error({ code: "CARE_SUPPORT_EVIDENCE_WRITE_FAILED" }, "care support evidence transaction failed");
      return reply.code(500).send(error("CARE_SUPPORT_EVIDENCE_WRITE_FAILED", "The contribution could not be confirmed; retry with the same request key"));
    }
  });
}

