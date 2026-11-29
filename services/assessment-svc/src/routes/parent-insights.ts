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
  learnerParents,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";
import { generateParentInsightProfile } from "../services/parent-insight.js";
import { backfillLegacyParentRow, normalizeInformants } from "../services/canonical-assessment.js";
import { assessmentRouteLog } from "../lib/route-log.js";

/**
 * Who is reading (LJ WS2, finding B-13).
 *
 *   - "parent": the primary parent, or an ACCEPTED / ACTIVE co-parent seat
 *     (learner_parents; equal standing, as in baseline-requirement-policy).
 *     Sees the whole profile.
 *   - "caregiver": an ACCEPTED caregiver who is not a parent. Sees the profile
 *     WITHOUT the learner's reported diagnoses and WITHOUT anything a teacher
 *     or therapist wrote: those rows are not read for them at all.
 *   - null: no relationship. 403.
 */
export type ParentInsightViewer = "parent" | "caregiver";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveInsightViewer(
  db: any,
  userId: string,
  learnerId: string,
): Promise<ParentInsightViewer | null> {
  const [learner] = await db
    .select({ parentId: learners.parentId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return null;
  if (learner.parentId === userId) return "parent";
  if (typeof userId !== "string" || !UUID_RE.test(userId)) return null;
  const [seat] = await db
    .select({ id: learnerParents.id })
    .from(learnerParents)
    .where(
      and(
        eq(learnerParents.learnerId, learnerId),
        eq(learnerParents.userId, userId),
        inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
      ),
    )
    .limit(1);
  if (seat) return "parent";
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
  return cg ? "caregiver" : null;
}

/** The canonical parent submission with the reported diagnoses removed. */
function withoutDiagnoses<T extends { diagnoses?: string[] }>(primary: T): T {
  return { ...primary, diagnoses: [] };
}

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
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

      const viewer = await resolveInsightViewer(db, userId, learnerId);
      if (!viewer) return reply.status(403).send({ error: "Forbidden" });
      // B-13: a caregiver who is not a parent never receives the reported
      // diagnoses or a teacher's / therapist's notes. Those rows are not read
      // for them, so nothing derived from them (informant insights,
      // cross-informant contradictions) can reach the response.
      const limited = viewer === "caregiver";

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

      const teacherRows = limited
        ? []
        : await db
            .select({
              submittedBy: teacherAssessments.submittedBy,
              strengths: teacherAssessments.strengths,
              challenges: teacherAssessments.challenges,
              observations: teacherAssessments.observations,
            })
            .from(teacherAssessments)
            .where(eq(teacherAssessments.learnerId, learnerId));

      const therapistRows = limited
        ? []
        : await db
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
        const primary = backfillLegacyParentRow(row);
        profile = generateParentInsightProfile({
          learnerId,
          assessmentId: row.id,
          tenantId: learner.tenantId,
          primary: limited ? withoutDiagnoses(primary) : primary,
          informants: normalizeInformants(teacherRows, therapistRows),
        });
        // Defence in depth: the limited view carries no documented condition,
        // whatever the engine derived.
        if (limited) profile = { ...profile, documentedConditions: [] };
      } catch (err: any) {
        // A clinical-boundary violation must never ship. Fail closed.
        assessmentRouteLog.logger.error({ err_message: err?.message }, "parent_insight_generation_failed");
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
          viewer,
          limitedView: limited,
        },
      });

      return reply.send({
        profile,
        // Typed and visible (rule 3): the reader is told the view is limited
        // and what was withheld, instead of seeing a silently shorter profile.
        access: limited
          ? { viewer, scope: "caregiver_limited", withheld: ["documented_conditions", "professional_notes"] }
          : { viewer, scope: "full", withheld: [] },
      });
    },
  );
}
