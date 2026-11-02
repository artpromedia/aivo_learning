/**
 * Resolved education-context read (CTX delta).
 *
 * GET /api/family/learners/:learnerId/education-context
 *
 * The ONE runtime read of the canonical learner education context —
 * parents read their own learners; internal service callers read for
 * planning. Assistants and planners consume this instead of re-asking
 * confirmed foundational questions; when `complete` is false the UI
 * links to the assessment / context editor rather than improvising.
 */

import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";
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
        const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
        // 404 on absent AND foreign — existence never leaks cross-family.
        if (!learner) return reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
        const isParent = claims.role === "PARENT" && learner.parentId === claims.sub;
        if (!isParent) return reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
      }

      const ctx = await resolveEducationContext(db, learnerId, new Date());
      if (!ctx) return reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
      return ctx;
    },
  );
}
