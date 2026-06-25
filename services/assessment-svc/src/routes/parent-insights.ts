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
 * The route is read-only and emits a `PARENT_INSIGHT_GENERATED` audit event so
 * sensitive-read access to protected learner information is traceable
 * (audit brief §18).
 *
 * The heavy lifting (rules, confidence, contradictions, clinical-boundary
 * guard) lives in the pure `../services/parent-insight.js` engine, which is
 * unit-tested without DB. This route only loads rows and normalizes both the
 * web (`${section}.${field}`) and legacy response-key conventions into the
 * canonical input shape.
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
import {
  generateParentInsightProfile,
  type CanonicalParentAssessment,
  type InformantSubmission,
  type ComfortBand,
  type CommunicationMode,
  type DeviceInteraction,
  type ResponseMethod,
} from "../services/parent-insight.js";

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
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

// --- response-bag readers (tolerant of both key conventions) ----------------

type Bag = Record<string, unknown>;

function readKey(bag: Bag, ...keys: string[]): unknown {
  for (const k of keys) {
    if (bag[k] !== undefined && bag[k] !== null) return bag[k];
  }
  return undefined;
}
function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v : undefined;
}
function asStringArray(v: unknown): string[] | undefined {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === "string");
  return undefined;
}
function asBool(v: unknown): boolean | undefined {
  return typeof v === "boolean" ? v : undefined;
}
function asNumber(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}
function orUndef<T>(v: T | null | undefined): T | undefined {
  return v == null ? undefined : v;
}

/** attentionSpan enum (typical|short|very_short|variable|task_dependent) → endurance bucket. */
function endurance(span?: string | null): "short" | "moderate" | "long" | undefined {
  switch (span) {
    case "short":
    case "very_short":
      return "short";
    case "typical":
      return "moderate";
    default:
      return undefined;
  }
}

function toCanonical(row: any): CanonicalParentAssessment {
  const bag: Bag = (row?.responses ?? {}) as Bag;
  const a: CanonicalParentAssessment = {
    submitterRelationship: "parent",
    diagnoses: asStringArray(row?.diagnoses) ?? [],
    communication: {
      mode: orUndef(row?.communicationMode) as CommunicationMode | undefined,
      aacUsed: row?.communicationMode === "aac_device" ? true : asBool(readKey(bag, "communication.aacUsed")),
    },
    deviceInteraction: orUndef(row?.deviceInteraction) as DeviceInteraction | undefined,
    responseMethod: orUndef(row?.responseMethod) as ResponseMethod | undefined,
    attention: {
      sustained: endurance(row?.attentionSpan),
      focusWindowMinutes: asNumber(readKey(bag, "attention.focusWindowMinutes")),
      movementHelps: asBool(readKey(bag, "attention.movementHelps")),
    },
    reading: { comfort: asString(readKey(bag, "comfort.reading_comfort", "reading.comfort", "reading_comfort")) as ComfortBand | undefined, notes: asString(readKey(bag, "reading.notes")) },
    writing: { comfort: asString(readKey(bag, "writing.comfort", "comfort.writing_comfort")) as ComfortBand | undefined },
    math: { comfort: asString(readKey(bag, "comfort.math_comfort", "math.comfort", "math_comfort")) as ComfortBand | undefined, notes: asString(readKey(bag, "math.notes")) },
    interests: asStringArray(readKey(bag, "interests.interests", "interests")),
    strengths: {
      loves: asString(readKey(bag, "strengths.loves")),
      goodAt: asStringArray(readKey(bag, "strengths.goodAt")),
      motivates: asString(readKey(bag, "strengths.motivates")),
    },
    sensory: {
      sensitivities: asStringArray(readKey(bag, "sensory.sensory", "sensory.sensitivities")),
      seekingOrAvoiding: asString(readKey(bag, "sensory.seekingOrAvoiding")),
    },
    frustration: {
      triggers: asStringArray(readKey(bag, "frustration.triggers")),
      calmingStrategies: asStringArray(readKey(bag, "frustration.calmingStrategies")),
    },
    motivation: {
      rewardsThatHelp: asStringArray(readKey(bag, "motivation.rewardsThatHelp")),
      avoidanceFactors: asStringArray(readKey(bag, "motivation.avoidanceFactors")),
    },
    accommodations: {
      known: asStringArray(readKey(bag, "accommodations.known")),
      extendedTime: asBool(readKey(bag, "accommodations.extendedTime")),
      readAloud: asBool(readKey(bag, "accommodations.readAloud")),
      speechToText: asBool(readKey(bag, "accommodations.speechToText")),
    },
    goals: asStringArray(readKey(bag, "goals.goals", "goals")),
    services: asStringArray(readKey(bag, "background.services", "services")),
    concerns: asString(readKey(bag, "concerns.concerns", "concerns")),
  };
  return a;
}

function toInformants(teacherRows: any[], therapistRows: any[]): InformantSubmission[] {
  const out: InformantSubmission[] = [];
  for (const t of teacherRows) {
    out.push({
      relationship: "teacher",
      submittedByUserId: orUndef(t?.submittedBy),
      strengths: asStringArray(t?.strengths),
      challenges: asStringArray(t?.challenges),
      observations: asString(t?.observations),
    });
  }
  for (const t of therapistRows) {
    out.push({
      relationship: "therapist",
      submittedByUserId: orUndef(t?.submittedBy),
      discipline: orUndef(t?.therapyDiscipline),
      strengths: asStringArray(t?.strengths),
      challenges: asStringArray(t?.challenges),
      observations: asString(t?.observations ?? t?.communicationNotes),
    });
  }
  return out;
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
          primary: toCanonical(row),
          informants: toInformants(teacherRows, therapistRows),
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
