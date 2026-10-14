import { FastifyInstance } from "fastify";
import { assessmentAttempts, assessmentResponses, learners } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { eq } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function loadLearner(db: any, learnerId: string) {
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  return learner ?? null;
}

// Mirrors learner-profile.ts:62-66 — caller is authorized for the learner when
// they are the learner themselves, the parent of record, in the learner's
// tenant as teacher/therapist/admin, or a platform admin.
function checkAccess(user: any, learner: any): boolean {
  if (!user || !learner) return false;
  if (user.role === "PLATFORM_ADMIN") return true;
  if (user.role === "LEARNER") return user.sub === learner.userId;
  if (user.role === "PARENT") return learner.parentId === user.sub;
  if (user.tenantId && learner.tenantId && user.tenantId === learner.tenantId) {
    return ["TEACHER", "THERAPIST", "CAREGIVER", "DISTRICT_ADMIN", "SPED_LEAD"].includes(
      String(user.role),
    );
  }
  return false;
}

export async function registerAssessmentRoutes(app: FastifyInstance) {
  app.post(
    "/api/assessments",
    {
      schema: {
        tags: ["Assessments"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["learnerId", "type", "mode"],
          properties: {
            learnerId: { type: "string" },
            type: { type: "string" },
            mode: {
              type: "string",
              enum: [
                "STANDARD",
                "MODIFIED",
                "PICTURE_BASED",
                "SWITCH_SCAN",
                "PARTNER_ASSISTED",
                "OBSERVATIONAL",
              ],
            },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const body = req.body as any;
      if (body.type === "SUBJECT_ENTRY") return reply.code(409).send({ error: "use_subject_entry_contract" });

      const [attempt] = await db
        .insert(assessmentAttempts)
        .values({
          tenantId: user.tenantId,
          learnerId: body.learnerId,
          type: body.type,
          mode: body.mode,
          status: "IN_PROGRESS",
          startedAt: new Date(),
        })
        .returning();

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "ASSESSMENT_ATTEMPT_STARTED",
        tenantId: user.tenantId ?? null,
        learnerId: body.learnerId,
        resourceId: attempt.id,
        resourceType: "assessment_attempt",
        details: { type: body.type, mode: body.mode },
      });

      return attempt;
    },
  );

  app.post(
    "/api/assessments/:id/responses",
    {
      schema: {
        tags: ["Assessments"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["questionId", "response"],
          properties: {
            questionId: { type: "string" },
            domain: { type: "string" },
            response: { type: "object" },
            correct: { type: "integer" },
            responseTimeMs: { type: "integer" },
            confidence: { type: "number" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const { id } = req.params as any;
      const body = req.body as any;
      const [owned] = await db.select().from(assessmentAttempts).where(eq(assessmentAttempts.id, id)).limit(1);
      if (owned?.type === "SUBJECT_ENTRY") return reply.code(409).send({ error: "use_subject_entry_contract" });

      const [resp] = await db
        .insert(assessmentResponses)
        .values({
          attemptId: id,
          questionId: body.questionId,
          domain: body.domain,
          response: body.response,
          correct: body.correct,
          responseTimeMs: body.responseTimeMs,
          confidence: body.confidence,
        })
        .returning();

      // Resolve the owning learner for the audit row (metadata only — no
      // response content or correctness is recorded in the trail).
      const [attempt] = await db
        .select({ learnerId: assessmentAttempts.learnerId, tenantId: assessmentAttempts.tenantId })
        .from(assessmentAttempts)
        .where(eq(assessmentAttempts.id, id))
        .limit(1);
      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "ASSESSMENT_RESPONSE_RECORDED",
        tenantId: attempt?.tenantId ?? null,
        learnerId: attempt?.learnerId ?? id,
        resourceId: id,
        resourceType: "assessment_attempt",
        details: { questionId: body.questionId, domain: body.domain ?? null },
      });

      return resp;
    },
  );

  app.post(
    "/api/assessments/:id/complete",
    {
      schema: { tags: ["Assessments"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const { id } = req.params as any;

      const [owned] = await db.select().from(assessmentAttempts).where(eq(assessmentAttempts.id, id)).limit(1);
      if (owned?.type === "SUBJECT_ENTRY") return reply.code(409).send({ error: "use_subject_entry_contract" });
      const responses = await db
        .select()
        .from(assessmentResponses)
        .where(eq(assessmentResponses.attemptId, id));

      const domainScores: Record<string, { correct: number; total: number }> = {};
      for (const r of responses) {
        const domain = r.domain || "general";
        if (!domainScores[domain]) domainScores[domain] = { correct: 0, total: 0 };
        domainScores[domain].total++;
        if (r.correct === 1) domainScores[domain].correct++;
      }

      const [attempt] = await db
        .update(assessmentAttempts)
        .set({
          status: "COMPLETED",
          completedAt: new Date(),
          domainScores,
        })
        .where(eq(assessmentAttempts.id, id))
        .returning();

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "ASSESSMENT_ATTEMPT_COMPLETED",
        tenantId: attempt?.tenantId ?? null,
        learnerId: attempt?.learnerId ?? id,
        resourceId: id,
        resourceType: "assessment_attempt",
        details: { domains: Object.keys(domainScores), responseCount: responses.length },
      });

      return { attempt, domainScores };
    },
  );

  app.get(
    "/api/assessments/learner/:learnerId",
    {
      schema: { tags: ["Assessments"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as any;
      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (!checkAccess(user, learner)) {
        return reply.status(403).send({ error: "Access denied" });
      }
      return db
        .select()
        .from(assessmentAttempts)
        .where(eq(assessmentAttempts.learnerId, learner.id));
    },
  );
}
