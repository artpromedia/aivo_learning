import { FastifyInstance } from "fastify";
import { assessmentAttempts, assessmentResponses, learners } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { eq } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";
import { canAccessLearner } from "../lib/learner-access.js";
import { emitAssessmentCompletedLmsEvent } from "../services/lms-activity-event.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** IX04: an activity/skill id — slug-shaped, never free text. */
const ACTIVITY_ID_RE = /^[A-Za-z0-9_.:\-/]{1,256}$/;

/**
 * IX04: the LMS provenance an attempt may be started with (the LMS
 * activity page passes the assignment's AIVO activity). Stored on the
 * attempt's metadata and read back, field by field, by the
 * `assessment.completed` LMS event. Ids only; a learner-supplied hint, never
 * an authority — the integration-svc intake still matches tenant, enrollment
 * and activity before anything is posted.
 */
function lmsStartMetadata(body: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof body?.assessmentKey === "string" && ACTIVITY_ID_RE.test(body.assessmentKey)) {
    out.assessmentKey = body.assessmentKey;
  }
  if (Array.isArray(body?.skillIds)) {
    const skillIds = [...new Set(body.skillIds.filter((x: unknown) => typeof x === "string" && ACTIVITY_ID_RE.test(x)))].slice(0, 50);
    if (skillIds.length > 0) out.skillIds = skillIds;
  }
  if (typeof body?.lmsAssignmentId === "string" && UUID_RE.test(body.lmsAssignmentId)) {
    out.lmsAssignmentId = body.lmsAssignmentId;
  }
  return out;
}

/** Every denial on these routes — unknown, unrelated, other tenant — is this one 404. */
const NOT_FOUND = Object.freeze({ error: "not_found" });

async function loadLearner(db: any, learnerId: unknown) {
  if (typeof learnerId !== "string" || !UUID_RE.test(learnerId)) return null;
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  return learner ?? null;
}

/**
 * The caller is authorized for the learner when they are PLATFORM_ADMIN, the
 * learner themselves, the parent of record, or hold a live relationship per
 * the canonical learner-policy engine (`canAccessLearner`: guardian seat,
 * accepted teacher link/grant, therapist/caregiver grant or caseload,
 * school-scoped admin). Same-tenant membership alone never qualifies (ADR
 * 0011). A policy lookup that cannot decide throws (503), never allows.
 */
async function checkAccess(user: any, learner: any, db: any): Promise<boolean> {
  if (!user || !learner) return false;
  if (user.role === "PLATFORM_ADMIN") return true;
  if (user.role === "LEARNER") return user.sub === learner.userId;
  if (user.role === "PARENT" && learner.parentId === user.sub) return true;
  return canAccessLearner(db, user, learner);
}

/** The attempt and its learner, when the caller may act on them; else null. */
async function loadAuthorizedAttempt(db: any, user: any, attemptId: unknown) {
  if (typeof attemptId !== "string" || !UUID_RE.test(attemptId)) return null;
  const [attempt] = await db
    .select()
    .from(assessmentAttempts)
    .where(eq(assessmentAttempts.id, attemptId))
    .limit(1);
  if (!attempt) return null;
  const [learner] = await db
    .select()
    .from(learners)
    .where(eq(learners.id, attempt.learnerId))
    .limit(1);
  if (!learner || learner.tenantId !== attempt.tenantId) return null;
  if (!(await checkAccess(user, learner, db))) return null;
  return { attempt, learner };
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
            // IX04 — optional LMS provenance (see lmsStartMetadata).
            assessmentKey: { type: "string", maxLength: 256 },
            skillIds: { type: "array", maxItems: 50, items: { type: "string", maxLength: 256 } },
            lmsAssignmentId: { type: "string", maxLength: 36 },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const body = req.body as any;

      const learner = await loadLearner(db, body.learnerId);
      if (!learner || !(await checkAccess(user, learner, db))) {
        return reply.status(404).send(NOT_FOUND);
      }

      // Learner and tenant come from the learners row, never the body.
      const [attempt] = await db
        .insert(assessmentAttempts)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          type: body.type,
          mode: body.mode,
          status: "IN_PROGRESS",
          startedAt: new Date(),
          metadata: lmsStartMetadata(body),
        })
        .returning();

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "ASSESSMENT_ATTEMPT_STARTED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceId: attempt.id,
        resourceType: "assessment_attempt",
        details: { type: body.type, mode: body.mode },
      });

      return reply.status(201).send(attempt);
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
      const user = (req as any).user;
      const { id } = req.params as any;
      const body = req.body as any;

      const authorized = await loadAuthorizedAttempt(db, user, id);
      if (!authorized) return reply.status(404).send(NOT_FOUND);
      const { attempt } = authorized;
      if (attempt.status === "COMPLETED") {
        return reply.status(409).send({ error: "assessment.completed" });
      }

      const [resp] = await db
        .insert(assessmentResponses)
        .values({
          attemptId: attempt.id,
          questionId: body.questionId,
          domain: body.domain,
          response: body.response,
          correct: body.correct,
          responseTimeMs: body.responseTimeMs,
          confidence: body.confidence,
        })
        .returning();

      // Metadata only — no response content or correctness in the trail.
      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "ASSESSMENT_RESPONSE_RECORDED",
        tenantId: attempt.tenantId,
        learnerId: attempt.learnerId,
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
      const user = (req as any).user;
      const { id } = req.params as any;

      const authorized = await loadAuthorizedAttempt(db, user, id);
      if (!authorized) return reply.status(404).send(NOT_FOUND);

      const responses = await db
        .select()
        .from(assessmentResponses)
        .where(eq(assessmentResponses.attemptId, authorized.attempt.id));

      const domainScores: Record<string, { correct: number; total: number }> = {};
      for (const r of responses) {
        const domain = r.domain || "general";
        if (!domainScores[domain]) domainScores[domain] = { correct: 0, total: 0 };
        domainScores[domain].total++;
        if (r.correct === 1) domainScores[domain].correct++;
      }

      // IX04: the COMPLETED flip and the `assessment.completed` LMS event
      // (transactional outbox → integration-svc) commit together or not at
      // all; the event is keyed on the attempt id, so a repeated complete
      // never enqueues a second one.
      const attempt = await db.transaction(async (tx: any) => {
        const [completed] = await tx
          .update(assessmentAttempts)
          .set({
            status: "COMPLETED",
            completedAt: new Date(),
            domainScores,
          })
          .where(eq(assessmentAttempts.id, authorized.attempt.id))
          .returning();
        if (completed) {
          await emitAssessmentCompletedLmsEvent(tx, {
            id: completed.id,
            // Tenant and learner from the verified attempt row (never the request).
            tenantId: authorized.attempt.tenantId,
            learnerId: authorized.attempt.learnerId,
            type: completed.type,
            completedAt: completed.completedAt,
            domainScores,
            metadata: completed.metadata,
            responseCount: responses.length,
            // This route stores the caller's own `correct` flag per response
            // — client-asserted, so the LMS event is completion only.
            correctnessSource: "client",
          });
        }
        return completed;
      });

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
      if (!learner || !(await checkAccess(user, learner, db))) {
        return reply.status(404).send(NOT_FOUND);
      }
      return db
        .select()
        .from(assessmentAttempts)
        .where(eq(assessmentAttempts.learnerId, learner.id));
    },
  );
}
