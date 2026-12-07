/**
 * DV11 (TM5, DB-12): typed provider disciplines and their data templates.
 * - The learner's parent, or the provider on the assignment, confirms the
 *   assignment's discipline. Nothing is guessed from the free-text specialty.
 * - A discipline's data template is served only once published and not
 *   retired. Without one the answer is an explicit "no published template",
 *   never a fabricated form.
 */
import type { FastifyInstance } from "fastify";
import { confirmTherapistDisciplineSchema, getDisciplineTemplateSchema } from "./schemas.js";
import { PROVIDER_DISCIPLINES } from "@aivo/iep-contracts";
import { disciplineDataTemplates, learnerTherapists, learners } from "@aivo/db";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { authenticateRequest, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";

const DISCIPLINES = new Set<string>(PROVIDER_DISCIPLINES);

export async function registerProviderDisciplineRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: any }).db;

  app.put("/api/family/learners/:learnerId/therapists/:assignmentId/discipline", { schema: confirmTherapistDisciplineSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (!claims.tenantId) return reply.code(403).send({ error: "FORBIDDEN" });
    const { learnerId, assignmentId } = request.params as { learnerId: string; assignmentId: string };
    const discipline = (request.body as { discipline?: string } | null)?.discipline;
    if (!isUuid(learnerId) || !isUuid(assignmentId)) return reply.code(404).send({ error: "not_found" });
    if (!discipline || !DISCIPLINES.has(discipline)) return reply.code(400).send({ error: "unknown_discipline", disciplines: [...DISCIPLINES] });
    const [row] = await db
      .select({ id: learnerTherapists.id, therapistUserId: learnerTherapists.therapistUserId, parentId: learners.parentId, tenantId: learnerTherapists.tenantId })
      .from(learnerTherapists)
      .innerJoin(learners, eq(learners.id, learnerTherapists.learnerId))
      .where(and(eq(learnerTherapists.id, assignmentId), eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.tenantId, claims.tenantId)))
      .limit(1);
    if (!row) return reply.code(404).send({ error: "not_found" });
    const role = String(claims.role).toUpperCase();
    const confirmer = role === "PARENT" && row.parentId === claims.sub ? "parent" : role === "THERAPIST" && row.therapistUserId === claims.sub ? "provider" : null;
    if (!confirmer) return reply.code(403).send({ error: "FORBIDDEN" });
    await db.update(learnerTherapists).set({ discipline }).where(and(eq(learnerTherapists.id, row.id), eq(learnerTherapists.tenantId, claims.tenantId)));
    await emitFamilyAudit({
      db,
      request,
      eventType: "THERAPIST_DISCIPLINE_CONFIRMED",
      tenantId: row.tenantId,
      learnerId,
      actor: { userId: claims.sub, role: claims.role },
      details: { assignmentId, discipline, confirmedBy: confirmer },
    });
    return { assignmentId, discipline, confirmedBy: confirmer };
  });

  app.get("/api/family/discipline-templates/:discipline", { schema: getDisciplineTemplateSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { discipline } = request.params as { discipline: string };
    if (!DISCIPLINES.has(discipline)) return reply.code(400).send({ error: "unknown_discipline", disciplines: [...DISCIPLINES] });
    const [template] = await db
      .select({
        id: disciplineDataTemplates.id, discipline: disciplineDataTemplates.discipline,
        version: disciplineDataTemplates.version, fields: disciplineDataTemplates.fields,
        publishedAt: disciplineDataTemplates.publishedAt, reviewedAt: disciplineDataTemplates.reviewedAt,
        reviewedBy: disciplineDataTemplates.reviewedBy, agentReviewedAt: disciplineDataTemplates.agentReviewedAt,
        agentBatch: disciplineDataTemplates.agentBatch,
      })
      .from(disciplineDataTemplates)
      .where(and(eq(disciplineDataTemplates.discipline, discipline), isNotNull(disciplineDataTemplates.publishedAt), isNull(disciplineDataTemplates.retiredAt)))
      .limit(1);
    if (!template) return reply.code(404).send({ error: "no_published_template", discipline });
    return template;
  });
}
