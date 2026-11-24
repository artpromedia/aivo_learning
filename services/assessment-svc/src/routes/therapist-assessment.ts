import { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { therapistAssessments, learners, learnerTherapists , recordSubmissionInsertVersion } from "@aivo/db";
import { verifyJWT, matchesLegacyInternalSecret } from "@aivo/security";
import { emitAssessmentAudit } from "../lib/audit.js";
import { hasReadinessSchoolScope } from "../lib/readiness-read-access.js";
import {
  enqueueCanonicalCompletionEvents,
  recomputeReadiness,
  therapistAssessmentIsRequirementGrade,
} from "../services/baseline-readiness.js";
import { maybeAutoSynthesizeProfile } from "../services/evidence-ledger.js";
import { assessmentSubmissionSyncTotal, recordCanonicalSubmissionLag } from "../lib/metrics.js";
import { assessmentRouteLog } from "../lib/route-log.js";

/**
 * Therapist-led intake feeding the adaptive baseline generator
 * (adaptive-learning E2E Sprint 6). Mirrors the teacher pathway.
 *
 * Required-ness is POLICY-DRIVEN (ADR 0014): whether a therapist's input is
 * required for a given learner — and for which discipline — is decided by
 * that learner's baseline requirement set and resolved by the canonical
 * readiness resolver, never hardcoded here. Partial submissions stay
 * accepted (every field except `learnerId` is optional, and the LLM prompt
 * builder degrades gracefully when no row exists), but a partial row never
 * satisfies a requirement: only requirement-grade completeness with an
 * ACCEPTED relationship — and a matching discipline for discipline_any
 * requirements — counts.
 *
 * Authorisation: only THERAPIST (with an ACCEPTED learner_therapists link),
 * SPED_LEAD within the learner's tenant, or PLATFORM_ADMIN may submit.
 * Parents intentionally cannot submit a therapist assessment on the
 * therapist's behalf.
 */

interface AuthClaims {
  sub: string;
  tenantId: string;
  role: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

const DISCIPLINES = new Set(["speech", "occupational", "behavioral", "physical", "other"]);

async function authenticate(req: any, reply: any): Promise<AuthClaims | null> {
  // Internal service-to-service bypass (same contract as learner-baseline):
  // the web-v2 BFF submits on behalf of a session-verified therapist after
  // enforcing caseload scope. The SERVICE principal carries no user sub, so
  // submittedBy stays null and the BFF passes the web identity in
  // additionalResponses for the audit trail.
  const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
  const presented = req.headers["x-service-token"];
  if (matchesLegacyInternalSecret(presented, internalToken)) {
    return {
      sub: `service:${req.headers["x-internal-service"] || "unknown"}`,
      role: "SERVICE",
      tenantId: "*",
    };
  }

  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  try {
    return (await verifyJWT(auth.slice(7))) as AuthClaims;
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }
}

async function isTherapistOf(db: any, userSub: string, learnerId: string): Promise<boolean> {
  if (!isUuid(userSub) || !isUuid(learnerId)) return false;
  const rows = await db
    .select()
    .from(learnerTherapists)
    .where(
      and(
        eq(learnerTherapists.learnerId, learnerId),
        eq(learnerTherapists.therapistUserId, userSub),
        eq(learnerTherapists.status, "ACCEPTED"),
      ),
    );
  return rows.length > 0;
}

async function canSubmitTherapistAssessment(
  db: any,
  claims: AuthClaims,
  learnerId: string,
): Promise<{ allowed: boolean; tenantId: string | null }> {
  const [learner] = await db
    .select({
      id: learners.id,
      tenantId: learners.tenantId,
      parentId: learners.parentId,
      userId: learners.userId,
      schoolId: learners.schoolId,
    })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return { allowed: false, tenantId: null };

  if (claims.role === "PLATFORM_ADMIN") return { allowed: true, tenantId: learner.tenantId };
  // Trusted internal caller — the BFF already verified the web session's
  // therapist role and caseload scope before proxying.
  if (claims.role === "SERVICE") return { allowed: true, tenantId: learner.tenantId };
  // A SPED lead enters a therapist's input only for a learner enrolled at a
  // campus in their scope; sharing the learner's tenant is not a relationship
  // to that learner (same rule as readiness and the teacher instrument).
  if (claims.role === "SPED_LEAD" && (await hasReadinessSchoolScope(db, claims, learner))) {
    return { allowed: true, tenantId: learner.tenantId };
  }
  if (claims.role === "THERAPIST" && (await isTherapistOf(db, claims.sub, learnerId))) {
    return { allowed: true, tenantId: learner.tenantId };
  }
  return { allowed: false, tenantId: learner.tenantId };
}

export async function registerTherapistAssessmentRoutes(app: FastifyInstance) {
  app.get(
    "/api/assessments/therapist/:learnerId/status",
    {
      schema: {
        tags: ["Therapist Assessment"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };
      if (!isUuid(learnerId)) {
        return reply.status(400).send({ error: "Invalid learnerId" });
      }

      // Reads share the submit policy (authoring/admin roles). The baseline
      // pipeline reads service-internally, not via this route.
      const { allowed } = await canSubmitTherapistAssessment(db, claims, learnerId);
      if (!allowed) return reply.status(403).send({ error: "Forbidden" });

      const [row] = await db
        .select({
          id: therapistAssessments.id,
          completedAt: therapistAssessments.completedAt,
          createdAt: therapistAssessments.createdAt,
          therapyDiscipline: therapistAssessments.therapyDiscipline,
        })
        .from(therapistAssessments)
        .where(and(eq(therapistAssessments.learnerId, learnerId),
          claims.role === "THERAPIST" ? eq(therapistAssessments.submittedBy,claims.sub) : undefined))
        .orderBy(desc(therapistAssessments.createdAt))
        .limit(1);

      return reply.send({
        // `completed` is a UI affordance only. Whether therapist input GATES
        // this learner's baseline is policy-driven — the canonical answer is
        // GET /api/assessments/baseline/:learnerId/readiness.
        completed: !!row?.completedAt,
        assessmentId: row?.id || null,
        completedAt: row?.completedAt || null,
        therapyDiscipline: row?.therapyDiscipline || null,
      });
    },
  );

  app.post(
    "/api/assessments/therapist",
    {
      schema: {
        tags: ["Therapist Assessment"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          // Only learnerId is required — partial submissions welcome.
          required: ["learnerId"],
          properties: {
            learnerId: { type: "string" },
            therapyDiscipline: {
              type: "string",
              enum: ["speech", "occupational", "behavioral", "physical", "other"],
            },
            areasOfFocus: { type: "array", items: { type: "string" } },
            strengths: { type: "array", items: { type: "string" } },
            challenges: { type: "array", items: { type: "string" } },
            sensoryNotes: { type: "string" },
            communicationNotes: { type: "string" },
            regulationStrategies: { type: "array", items: { type: "string" } },
            recommendedAccommodations: { type: "array", items: { type: "string" } },
            observations: { type: "string" },
            additionalResponses: { type: "object" },
            // ADR 0009 §3 — attribution + idempotency metadata.
            clientAssessmentId: { type: "string", maxLength: 160 },
            instrumentVersion: { type: "string", maxLength: 60 },
            sourcePlatform: { type: "string", maxLength: 30 },
            locale: { type: "string", maxLength: 20 },
            // Optional client-declared local submission instant — feeds the
            // canonical_submission_lag_seconds histogram (observability only).
            clientSubmittedAt: { type: "string", maxLength: 40 },
          },
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      const db = (app as any).db;
      const body = req.body as any;
      const receivedAtMs = Date.now();

      if (!isUuid(body.learnerId)) {
        return reply.status(400).send({ error: "Invalid learnerId" });
      }
      if (body.therapyDiscipline && !DISCIPLINES.has(body.therapyDiscipline)) {
        return reply.status(400).send({ error: "Invalid therapyDiscipline" });
      }

      const { allowed, tenantId } = await canSubmitTherapistAssessment(
        db,
        claims,
        body.learnerId,
      );
      if (!allowed || !tenantId) {
        return reply.status(403).send({
          error:
            "Only a connected therapist, SPED lead, or admin may submit a therapist assessment for this learner",
        });
      }

      // Idempotent replay for outbox retries (ADR 0009 §3, AA-07).
      if (typeof body.clientAssessmentId === "string" && body.clientAssessmentId) {
        const [existing] = await db
          .select({
            id: therapistAssessments.id,
            completedAt: therapistAssessments.completedAt,
            tenantId: therapistAssessments.tenantId,
            learnerId: therapistAssessments.learnerId,
            submittedBy: therapistAssessments.submittedBy,
            therapyDiscipline: therapistAssessments.therapyDiscipline,
            instrumentVersion: therapistAssessments.instrumentVersion,
            observations: therapistAssessments.observations,
          })
          .from(therapistAssessments)
          .where(eq(therapistAssessments.clientAssessmentId, body.clientAssessmentId))
          .limit(1);
        if (existing) {
          const expectedSubmitter = isUuid(claims.sub) ? claims.sub : null;
          const scopeMismatch =
            (existing.learnerId !== undefined && existing.learnerId !== body.learnerId) ||
            (existing.tenantId !== undefined && existing.tenantId !== tenantId) ||
            (existing.submittedBy !== undefined && existing.submittedBy !== expectedSubmitter) ||
            (existing.therapyDiscipline !== undefined &&
              existing.therapyDiscipline !== (body.therapyDiscipline || null)) ||
            (existing.instrumentVersion !== undefined &&
              existing.instrumentVersion !== (body.instrumentVersion ?? null));
          const payloadMismatch =
            existing.observations !== undefined &&
            existing.observations !== (body.observations || null);
          if (scopeMismatch || payloadMismatch) {
            return reply.status(409).send({
              error: "client_assessment_id_conflict",
              code: "client_assessment_id_conflict",
              message:
                "clientAssessmentId is already bound to a different learner, submitter, discipline, instrument version, or payload",
            });
          }
          assessmentSubmissionSyncTotal.increment(1, {
            role: "therapist",
            status: "idempotent_replay",
          });
          return reply.send({ assessment: existing, idempotent: true });
        }
      }

      const [assessment] = await db.transaction(async (tx: any) => {
        const [row] = await tx
          .insert(therapistAssessments)
          .values({
          tenantId,
          learnerId: body.learnerId,
          submittedBy: isUuid(claims.sub) ? claims.sub : null,
          clientAssessmentId: body.clientAssessmentId ?? null,
          instrumentVersion: body.instrumentVersion ?? null,
          sourcePlatform: body.sourcePlatform ?? null,
          locale: body.locale ?? null,
          therapyDiscipline: body.therapyDiscipline || null,
          areasOfFocus: Array.isArray(body.areasOfFocus) ? body.areasOfFocus : [],
          strengths: Array.isArray(body.strengths) ? body.strengths : [],
          challenges: Array.isArray(body.challenges) ? body.challenges : [],
          sensoryNotes: body.sensoryNotes || null,
          communicationNotes: body.communicationNotes || null,
          regulationStrategies: Array.isArray(body.regulationStrategies)
            ? body.regulationStrategies
            : [],
          recommendedAccommodations: Array.isArray(body.recommendedAccommodations)
            ? body.recommendedAccommodations
            : [],
          observations: body.observations || null,
          responses: body.additionalResponses || {},
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();
        await recordSubmissionInsertVersion(tx, {
          tenantId,
          learnerId: body.learnerId,
          sourceKind: "therapist_assessment",
          sourceId: row.id,
          submittedBy: row.submittedBy,
          snapshot: row as unknown as Record<string, unknown>,
          touchedFields: Object.keys(body).filter((k) => body[k as keyof typeof body] !== undefined),
        });
        // BD-1 item 5: the durable assessment.canonical_completed outbox rows
        // commit ATOMICALLY with the canonical row (idempotent on the
        // (sourceType, sourceId) key).
        await enqueueCanonicalCompletionEvents(tx, {
          learner: { id: body.learnerId, tenantId },
          canonicalSourceType: "therapist_assessments",
          canonicalSourceId: row.id,
          respondentUserId: isUuid(claims.sub) ? claims.sub : null,
          respondentRole: "therapist",
          instrumentVersion: row.instrumentVersion ?? null,
          requirementGrade: therapistAssessmentIsRequirementGrade(row),
        });
        return [row];
      });

      // Sync outcome + lag to the canonical row (ADR 0014 phase 10 metrics).
      assessmentSubmissionSyncTotal.increment(1, {
        role: "therapist",
        status: "canonical_committed",
      });
      {
        const clientTs = Date.parse(String(body.clientSubmittedAt ?? ""));
        recordCanonicalSubmissionLag(
          "therapist",
          Number.isFinite(clientTs) ? clientTs : receivedAtMs,
        );
      }

      await emitAssessmentAudit({
        db,
        request: req as any,
        eventType: "THERAPIST_ASSESSMENT_SUBMITTED",
        tenantId,
        learnerId: body.learnerId,
        resourceId: assessment.id,
        resourceType: "therapist_assessment",
        details: {
          submittedBy: isUuid(claims.sub) ? claims.sub : null,
          therapyDiscipline: body.therapyDiscipline || null,
        },
      });

      // ADR 0014 Decision 2: the durable outbox rows committed INSIDE the
      // insert transaction above (BD-1 item 5). Re-derive readiness here;
      // partial rows announced requirementGrade=false — they stay stored but
      // never satisfy a requirement. Failures log and never un-succeed the
      // canonical write.
      try {
        await recomputeReadiness(db, {
          learner: { id: body.learnerId, tenantId },
          trigger: "event_recompute",
          persist: "on_flip",
        });
      } catch (err: any) {
        assessmentRouteLog.logger.warn(
          { err_message: err?.message, assessment_id: assessment.id },
          "therapist_assessment_readiness_announce_failed",
        );
      }

      // BD-2 item 1: automatic evidence-profile synthesis (feature-gated,
      // idempotent per evidence set, best-effort).
      await maybeAutoSynthesizeProfile(db, {
        tenantId,
        learnerId: body.learnerId,
        requestedBy: isUuid(claims.sub) ? claims.sub : null,
        log: assessmentRouteLog.logger,
      });

      return reply.send({ assessment });
    },
  );
}
