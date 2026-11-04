/**
 * Parent-assessment INSIGHTS route.
 *
 * `GET /api/assessments/parent/:learnerId/insights` derives a multidimensional,
 * evidence-backed `ParentAssessmentInsightProfile` from the canonical parent
 * assessment plus any teacher / therapist informant rows. This is the wiring
 * that replaces the single global "functioning level" shortcut: it does NOT
 * mutate `learners.functioningLevel`, and a reported diagnosis is surfaced as
 * documented context only — never as an ability/difficulty adjustment.
 *
 * Normalization (both response-key conventions → one canonical model) is
 * delegated to the shared `../services/canonical-assessment.js` so the route,
 * the parent-assessment POST, and the web/mobile clients all converge on one
 * schema. The clinical-safety guard and rules live in the pure
 * `../services/parent-insight.js` engine (unit-tested without DB).
 *
 * Read-only; emits `PARENT_INSIGHT_GENERATED` so sensitive-read access to
 * protected learner information is auditable (audit brief §18).
 */
import { FastifyInstance } from "fastify";
import {
  parentAssessments,
  teacherAssessments,
  therapistAssessments,
  learners,
  learnerCaregivers,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";
import { generateParentInsightProfile } from "../services/parent-insight.js";
import { backfillLegacyParentRow, normalizeInformants } from "../services/canonical-assessment.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

async function isParentOrAcceptedCaregiver(
  db: any,
  userId: string,
  learnerId: string,
): Promise<boolean> {
  const [learner] = await db
    .select({ parentId: learners.parentId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return false;
  if (learner.parentId === userId) return true;
  const [cg] = await db
    .select({ id: learnerCaregivers.id })
    .from(learnerCaregivers)
    .where(
      and(
        eq(learnerCaregivers.learnerId, learnerId),
        eq(learnerCaregivers.caregiverUserId, userId),
        eq(learnerCaregivers.status, "ACCEPTED"),
      ),
    )
    .limit(1);
  return !!cg;
}

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

export async function registerParentInsightRoutes(app: FastifyInstance) {
  app.get(
    "/api/assessments/parent/:learnerId/insights",
    {
      schema: {
        tags: ["Parent Assessment"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          properties: { learnerId: { type: "string" } },
          required: ["learnerId"],
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };
      const user = (req as any).user;
      const userId = user?.sub || user?.userId || user?.id;

      const [learner] = await db
        .select({ id: learners.id, parentId: learners.parentId, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });

      const allowed = await isParentOrAcceptedCaregiver(db, userId, learnerId);
      if (!allowed) return reply.status(403).send({ error: "Forbidden" });

      // Latest COMPLETED parent assessment is the canonical input.
      const [row] = await db
        .select()
        .from(parentAssessments)
        .where(
          and(eq(parentAssessments.learnerId, learnerId), isNotNull(parentAssessments.completedAt)),
        )
        .orderBy(desc(parentAssessments.completedAt))
        .limit(1);

      if (!row) {
        return reply.status(404).send({
          error: "No completed parent assessment for this learner",
          hint: "Submit the parent assessment before requesting insights.",
        });
      }

      const teacherRows = await db
        .select({
          submittedBy: teacherAssessments.submittedBy,
          strengths: teacherAssessments.strengths,
          challenges: teacherAssessments.challenges,
          observations: teacherAssessments.observations,
        })
        .from(teacherAssessments)
        .where(eq(teacherAssessments.learnerId, learnerId));

      const therapistRows = await db
        .select({
          submittedBy: therapistAssessments.submittedBy,
          therapyDiscipline: therapistAssessments.therapyDiscipline,
          strengths: therapistAssessments.strengths,
          challenges: therapistAssessments.challenges,
          communicationNotes: therapistAssessments.communicationNotes,
          observations: therapistAssessments.observations,
        })
        .from(therapistAssessments)
        .where(eq(therapistAssessments.learnerId, learnerId));

      let profile;
      try {
        profile = generateParentInsightProfile({
          learnerId,
          assessmentId: row.id,
          tenantId: learner.tenantId,
          primary: backfillLegacyParentRow(row),
          informants: normalizeInformants(teacherRows, therapistRows),
        });
      } catch (err: any) {
        // A clinical-boundary violation must never ship. Fail closed.
        req.log?.error?.({ err_message: err?.message }, "parent_insight_generation_failed");
        return reply.status(500).send({ error: "Insight generation failed safety validation" });
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "PARENT_INSIGHT_GENERATED",
        tenantId: learner.tenantId || null,
        learnerId,
        resourceId: row.id,
        resourceType: "parent_assessment_insight_profile",
        details: {
          version: profile.version,
          informantCount: teacherRows.length + therapistRows.length,
          contradictions: profile.contradictions.length,
          referralIndicators: profile.referralIndicators.length,
          documentedConditions: profile.documentedConditions.length,
        },
      });

      return reply.send({ profile });
    },
  );
}
