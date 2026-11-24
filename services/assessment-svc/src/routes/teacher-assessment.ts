import { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { teacherAssessments, learners, learnerTeachers , recordSubmissionInsertVersion } from "@aivo/db";
import { verifyJWT, matchesLegacyInternalSecret } from "@aivo/security";
import { emitAssessmentAudit } from "../lib/audit.js";
import { hasReadinessSchoolScope } from "../lib/readiness-read-access.js";
import {
  enqueueCanonicalCompletionEvents,
  recomputeReadiness,
  teacherAssessmentIsRequirementGrade,
} from "../services/baseline-readiness.js";
import { maybeAutoSynthesizeProfile } from "../services/evidence-ledger.js";
import { assessmentSubmissionSyncTotal, recordCanonicalSubmissionLag } from "../lib/metrics.js";
import { assessmentRouteLog } from "../lib/route-log.js";

/**
 * Teacher-led intake feeding the adaptive baseline generator.
 *
 * Required-ness is POLICY-DRIVEN (ADR 0014): whether a teacher's input is
 * required or optional for a given learner is decided by that learner's
 * baseline requirement set and resolved by the canonical readiness resolver
 * (services/baseline-readiness.ts) — never hardcoded here. This route still
 * accepts partial submissions — every field except `learnerId` is optional,
 * and the LLM prompt builder degrades gracefully when no row exists — but a
 * partial row never satisfies a requirement: only requirement-grade
 * completeness (instrument version + at least one substantive section, with
 * an ACCEPTED relationship) counts.
 *
 * Authorisation: only TEACHER (with an ACCEPTED learner_teachers link),
 * SPED_LEAD, DISTRICT_ADMIN within the learner's tenant, or
 * PLATFORM_ADMIN may submit. Parents intentionally cannot submit a
 * teacher assessment on the teacher's behalf.
 */

interface AuthClaims {
  sub: string;
  tenantId: string;
  role: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

async function authenticate(req: any, reply: any): Promise<AuthClaims | null> {
  // Internal service-to-service path (parity with therapist-assessment — the
  // asymmetry that 403'd BFF-relayed teacher syncs was audit defect #2).
  const serviceToken = req.headers["x-service-token"];
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (matchesLegacyInternalSecret(serviceToken, expected)) {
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

async function isTeacherOf(db: any, userSub: string, learnerId: string): Promise<boolean> {
  if (!isUuid(userSub) || !isUuid(learnerId)) return false;
  const rows = await db
    .select()
    .from(learnerTeachers)
    .where(
      and(
        eq(learnerTeachers.learnerId, learnerId),
        eq(learnerTeachers.teacherUserId, userSub),
        eq(learnerTeachers.status, "ACCEPTED"),
      ),
    );
  return rows.length > 0;
}

async function canSubmitTeacherAssessment(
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
  // Internal services (e.g. the web BFF outbox relay) submit on behalf of an
  // authenticated teacher; the BFF enforced the relationship on its side.
  if (claims.role === "SERVICE") return { allowed: true, tenantId: learner.tenantId };
  // District and SPED staff enter a teacher's input only for a learner
  // enrolled at a campus in their scope. Sharing the learner's tenant used to
  // be enough, which let any district admin or SPED lead of a tenant satisfy a
  // required teacher input for a learner they hold no assignment to.
  if (
    (claims.role === "DISTRICT_ADMIN" || claims.role === "SPED_LEAD") &&
    (await hasReadinessSchoolScope(db, claims, learner))
  ) {
    return { allowed: true, tenantId: learner.tenantId };
  }
  if (claims.role === "TEACHER" && (await isTeacherOf(db, claims.sub, learnerId))) {
    return { allowed: true, tenantId: learner.tenantId };
  }
  return { allowed: false, tenantId: learner.tenantId };
}

async function canReadTeacherAssessment(
  db: any,
  claims: AuthClaims,
  learnerId: string,
): Promise<boolean> {
  // Reads share the submit policy: the same authoring/admin roles can
  // see the row. The baseline pipeline reads via a service-internal
  // path, not via this route, so we don't need to widen here for it.
  const { allowed } = await canSubmitTeacherAssessment(db, claims, learnerId);
  return allowed;
}

export async function registerTeacherAssessmentRoutes(app: FastifyInstance) {
  app.get(
    "/api/assessments/teacher/:learnerId/status",
    {
      schema: {
        tags: ["Teacher Assessment"],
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

      const allowed = await canReadTeacherAssessment(db, claims, learnerId);
      if (!allowed) return reply.status(403).send({ error: "Forbidden" });

      const [row] = await db
        .select({
          id: teacherAssessments.id,
          completedAt: teacherAssessments.completedAt,
          createdAt: teacherAssessments.createdAt,
          teacherRole: teacherAssessments.teacherRole,
        })
        .from(teacherAssessments)
        .where(and(eq(teacherAssessments.learnerId, learnerId),
          claims.role === "TEACHER" ? eq(teacherAssessments.submittedBy,claims.sub) : undefined))
        .orderBy(desc(teacherAssessments.createdAt))
        .limit(1);

      return reply.send({
        // `completed` is a UI affordance only. Whether teacher input GATES
        // this learner's baseline is policy-driven — the canonical answer is
        // GET /api/assessments/baseline/:learnerId/readiness.
        completed: !!row?.completedAt,
        assessmentId: row?.id || null,
        completedAt: row?.completedAt || null,
        teacherRole: row?.teacherRole || null,
      });
    },
  );

  app.post(
    "/api/assessments/teacher",
    {
      schema: {
        tags: ["Teacher Assessment"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          // Only learnerId is required. Teachers may submit with whatever
          // partial information they have — strengths only, observations
          // only, etc. — and the prompt builder will surface whatever is
          // present without demanding a full intake.
          required: ["learnerId"],
          properties: {
            learnerId: { type: "string" },
            teacherRole: { type: "string", maxLength: 100 },
            gradeLevel: { type: "string", maxLength: 20 },
            subjectArea: { type: "string", maxLength: 100 },
            strengths: { type: "array", items: { type: "string" } },
            challenges: { type: "array", items: { type: "string" } },
            accommodations: { type: "array", items: { type: "string" } },
            observations: { type: "string" },
            recommendedFocusAreas: { type: "array", items: { type: "string" } },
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

      const { allowed, tenantId } = await canSubmitTeacherAssessment(db, claims, body.learnerId);
      if (!allowed || !tenantId) {
        return reply.status(403).send({
          error:
            "Only an assigned teacher, SPED lead, or admin may submit a teacher assessment for this learner",
        });
      }

      // Idempotent replay for outbox retries: same clientAssessmentId →
      // return the existing row instead of appending a duplicate, ONLY when
      // scope and payload match (AA-07).
      if (typeof body.clientAssessmentId === "string" && body.clientAssessmentId) {
        const [existing] = await db
          .select({
            id: teacherAssessments.id,
            completedAt: teacherAssessments.completedAt,
            tenantId: teacherAssessments.tenantId,
            learnerId: teacherAssessments.learnerId,
            submittedBy: teacherAssessments.submittedBy,
            instrumentVersion: teacherAssessments.instrumentVersion,
            observations: teacherAssessments.observations,
          })
          .from(teacherAssessments)
          .where(eq(teacherAssessments.clientAssessmentId, body.clientAssessmentId))
          .limit(1);
        if (existing) {
          const expectedSubmitter = isUuid(claims.sub) ? claims.sub : null;
          const scopeMismatch =
            (existing.learnerId !== undefined && existing.learnerId !== body.learnerId) ||
            (existing.tenantId !== undefined && existing.tenantId !== tenantId) ||
            (existing.submittedBy !== undefined && existing.submittedBy !== expectedSubmitter) ||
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
                "clientAssessmentId is already bound to a different learner, submitter, instrument version, or payload",
            });
          }
          assessmentSubmissionSyncTotal.increment(1, {
            role: "teacher",
            status: "idempotent_replay",
          });
          return reply.send({ assessment: existing, idempotent: true });
        }
      }

      const [assessment] = await db.transaction(async (tx: any) => {
        const [row] = await tx
          .insert(teacherAssessments)
          .values({
            tenantId,
            learnerId: body.learnerId,
            submittedBy: isUuid(claims.sub) ? claims.sub : null,
          clientAssessmentId: body.clientAssessmentId ?? null,
          instrumentVersion: body.instrumentVersion ?? null,
          sourcePlatform: body.sourcePlatform ?? null,
          locale: body.locale ?? null,
          teacherRole: body.teacherRole || null,
          gradeLevel: body.gradeLevel || null,
          subjectArea: body.subjectArea || null,
          strengths: Array.isArray(body.strengths) ? body.strengths : [],
          challenges: Array.isArray(body.challenges) ? body.challenges : [],
          accommodations: Array.isArray(body.accommodations) ? body.accommodations : [],
          observations: body.observations || null,
          recommendedFocusAreas: Array.isArray(body.recommendedFocusAreas)
            ? body.recommendedFocusAreas
            : [],
            responses: body.additionalResponses || {},
            completedAt: new Date(),
            updatedAt: new Date(),
          })
          .returning();
        await recordSubmissionInsertVersion(tx, {
          tenantId,
          learnerId: body.learnerId,
          sourceKind: "teacher_assessment",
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
          canonicalSourceType: "teacher_assessments",
          canonicalSourceId: row.id,
          respondentUserId: isUuid(claims.sub) ? claims.sub : null,
          respondentRole: "teacher",
          instrumentVersion: row.instrumentVersion ?? null,
          requirementGrade: teacherAssessmentIsRequirementGrade(row),
        });
        return [row];
      });

      // Sync outcome + lag to the canonical row (ADR 0014 phase 10 metrics).
      assessmentSubmissionSyncTotal.increment(1, {
        role: "teacher",
        status: "canonical_committed",
      });
      {
        const clientTs = Date.parse(String(body.clientSubmittedAt ?? ""));
        recordCanonicalSubmissionLag("teacher", Number.isFinite(clientTs) ? clientTs : receivedAtMs);
      }

      await emitAssessmentAudit({
        db,
        request: req as any,
        eventType: "TEACHER_ASSESSMENT_SUBMITTED",
        tenantId,
        learnerId: body.learnerId,
        resourceId: assessment.id,
        resourceType: "teacher_assessment",
        details: { submittedBy: claims.sub, teacherRole: body.teacherRole || null },
      });

      // ADR 0014 Decision 2: the durable outbox rows committed INSIDE the
      // insert transaction above (BD-1 item 5). Re-derive readiness here;
      // partial rows announced requirementGrade=false — they remain stored
      // and readable but never satisfy a requirement. Failures log and never
      // un-succeed the canonical write.
      try {
        await recomputeReadiness(db, {
          learner: { id: body.learnerId, tenantId },
          trigger: "event_recompute",
          persist: "on_flip",
        });
      } catch (err: any) {
        assessmentRouteLog.logger.warn(
          { err_message: err?.message, assessment_id: assessment.id },
          "teacher_assessment_readiness_announce_failed",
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
