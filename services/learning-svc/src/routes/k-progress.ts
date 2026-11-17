/**
 * K4 — `GET /api/learning/learners/:learnerId/k-progress?subject=`
 * (docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md § K4).
 *
 * Adults with access to the learner, or the learner themself, read the
 * Kindergarten progress projection (services/k-progress.ts). Every denial
 * is the shared learner-access 404 (never an existence oracle); a
 * tutor-svc outage is a 200 with `source.tutorEvidence: "unavailable"` so
 * the parent screen shows its retry state instead of an invented status.
 */
import type { FastifyInstance } from "fastify";
import { requireLearnerAccess } from "../lib/tenant.js";
import { buildKProgress, type KProgressDeps } from "../services/k-progress.js";

const LOOSE = { type: "object", properties: {}, additionalProperties: true } as const;
const SUBJECT_RE = /^[a-z][a-z-]{0,40}$/;

export function registerKProgressRoutes(app: FastifyInstance, db: any, deps: KProgressDeps = {}): void {
  app.get("/api/learning/learners/:learnerId/k-progress", {
    schema: {
      tags: ["Learners"],
      operationId: "getLearnerKProgress",
      summary: "Kindergarten progress projection (k-progress/1)",
      params: LOOSE,
      querystring: LOOSE,
    },
  }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const q = request.query as { subject?: unknown };
    const access = await requireLearnerAccess(request, reply, db, learnerId, "read");
    if (!access) return;
    const subject = typeof q.subject === "string" && SUBJECT_RE.test(q.subject) ? q.subject : null;
    return buildKProgress(db, { tenantId: access.tenantId, learnerId, subject }, deps);
  });
}
