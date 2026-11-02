/**
 * Resolved education-context read (CTX delta).
 *
 * GET /api/family/learners/:learnerId/education-context
 *
 * The ONE runtime read of the canonical learner education context —
 * parents read their own learners, a caregiver whose grant covers the
 * curriculum hub reads it too (CURRICULUM_HUB_READ, decision 3 / workstream
 * G); internal service callers read for planning. Assistants and planners consume this instead of re-asking
 * confirmed foundational questions; when `complete` is false the UI
 * links to the assessment / context editor rather than improvising.
 */

import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { authenticateRequest, isUuid, verifyLearnerAccess } from "../auth.js";
import { CURRICULUM_HUB_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { resolveEducationContext } from "../lib/education-context.js";
import { errorResponse, passthroughObject } from "./schemas.js";

export async function registerEducationContextRoutes(app: FastifyInstance): Promise<void> {
  const db = (app as any).db;

  app.get(
    "/api/family/learners/:learnerId/education-context",
    {
      schema: {
        tags: ["EducationContext"],
        operationId: "getResolvedEducationContext",
        summary: "GET /api/family/learners/:learnerId/education-context",
        response: { 200: passthroughObject, 400: errorResponse, 401: errorResponse, 403: errorResponse, 404: errorResponse },
      },
    },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId } = request.params as { learnerId: string };
      if (!isUuid(learnerId)) return reply.code(400).send({ error: "Invalid learner id" });

      if (claims.role !== "service") {
        const [learner] = await db.select({ id: learners.id }).from(learners).where(eq(learners.id, learnerId));
        // 404 on absent AND foreign — existence never leaks cross-family.
        if (!learner) return reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
        // The education context (school, programme, curriculum identity) is
        // the curriculum hub's data — CURRICULUM_HUB_READ: the owner /
        // co-parent, self, PLATFORM_ADMIN, an active caseload, or a caregiver
        // grant carrying `caregiver.assignments.view` / `caregiver.resources.view`.
        // A caller holding NO authority for this read (no relationship, or a
        // relationship whose grant lacks the key) keeps the deliberate 404 —
        // absent and foreign stay indistinguishable. A caller whose
        // relationship was ended or narrowed (revoked / suspended / expired /
        // sensitivity) gets the typed policy denial instead.
        const decision = await verifyLearnerAccess(db, claims, learnerId, CURRICULUM_HUB_READ);
        if (!decision.allow) {
          if (decision.reason === "policy.denied_no_grant" || decision.reason === "no_relationship") {
            return reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
          }
          return sendLearnerReadDenied(reply, decision);
        }
      }

      const ctx = await resolveEducationContext(db, learnerId, new Date());
      if (!ctx) return reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
      return ctx;
    },
  );
}
