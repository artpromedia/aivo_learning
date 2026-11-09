import { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { learners } from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { projectLensFor } from "../lib/brain-lens.js";
import { getLearnersByLearnerIdBrainLensSchema } from "./schemas.js";

/**
 * D04 role lens (brief P3): the single projection every Brain/progress
 * surface — web, mobile, exports — derives per-field capability from.
 *
 *   GET /api/family/learners/:learnerId/brain/lens
 *     → { role, relationshipId, scope{ domains[], fields[{id, capability}] },
 *        hiddenCount, provenance{ policy, grantId, grantedAt } }
 *
 * Errors (stable codes, never learner-identifying detail):
 *   no relationship       → 403 { code: 'relationship_not_found' }
 *   tenant mismatch       → 403 { code: 'learner_not_permitted' }
 *   grant suspended/ended → 401 { code: 'access_revoked', at }
 *
 * Hidden fields are COUNTED, never named, for non-guardian roles (§18).
 */
export async function registerBrainLensRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get("/api/family/learners/:learnerId/brain/lens", { schema: getLearnersByLearnerIdBrainLensSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    if (!learnerId) return reply.code(400).send({ error: "Missing learnerId" });

    // RBAC audit: the scoped id is caller input — the learner must exist in
    // THIS caller's tenant before the lens projection runs. No cross-tenant
    // read, ever.
    const tenantId = String(claims.tenantId ?? "");
    const [learnerRow] = await db
      .select({ id: learners.id })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, tenantId)))
      .limit(1);
    if (!learnerRow) {
      return reply.code(403).send({ error: "Access denied", code: "learner_not_permitted" });
    }

    const { decision, projection, provenance } = await projectLensFor(
      db,
      { sub: claims.sub, tenantId: String(claims.tenantId ?? ""), role: claims.role },
      learnerId,
    );

    if (!decision.allow || !projection) {
      if (decision.code === "access_revoked") {
        return reply.code(401).send({ error: "Access ended", code: "access_revoked", at: decision.at ?? null });
      }
      if (decision.code === "learner_not_permitted") {
        return reply.code(403).send({ error: "Access denied", code: "learner_not_permitted" });
      }
      return reply.code(403).send({ error: "Access denied", code: "relationship_not_found" });
    }

    const isGuardian = decision.isGuardian === true;
    return reply.send({
      ...projection,
      // Guardians see named rows; other roles get the visible rows only —
      // hiddenCount already carries what exists, names never leak.
      scope: {
        domains: projection.scope.domains,
        fields: projection.scope.fields.filter((f) => isGuardian || f.capability !== "hidden"),
      },
      provenance,
    });
  });
}
