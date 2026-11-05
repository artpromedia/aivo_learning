import { FastifyInstance } from "fastify";
import {
  parentAssessments,
  learners,
  learnerFunctioningLevels,
  learnerCaregivers,
  learnerParents,
  recordSubmissionInsertVersion,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { deriveLegacyAccessCompatLevel } from "../services/legacy-functioning-level.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  normalizeToCanonical,
  canonicalToSections,
  validateCanonicalAssessment,
} from "../services/canonical-assessment.js";
import {
  announceCanonicalCompletion,
  parentAssessmentIsRequirementGrade,
} from "../services/baseline-readiness.js";
import { assessmentSubmissionSyncTotal, recordCanonicalSubmissionLag } from "../lib/metrics.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

// Which relationship authorizes `userId` to take the parent assessment for
// `learnerId` (null = none). Three tiers share the instrument — their answers
// may differ and should be captured so the AI tutor sees every perspective:
//   - "primary_parent": learners.parentId — the ONLY submitter that carries
//     verified education decision authority (ADR 0009 §3).
//   - "co_parent": an ACCEPTED/ACTIVE learner_parents seat (the invited
//     "Other parent or guardian") — a parent voice, never decision authority.
//   - "caregiver": an ACCEPTED learner_caregivers link.
type ParentAssessmentSubmitter = "primary_parent" | "co_parent" | "caregiver";

async function resolveParentAssessmentSubmitter(
  db: any,
  userId: string,
  learnerId: string,
): Promise<ParentAssessmentSubmitter | null> {
  const [learner] = await db
    .select({ parentId: learners.parentId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return null;
  if (learner.parentId === userId) return "primary_parent";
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
  if (seat) return "co_parent";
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

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

export async function registerParentAssessmentRoutes(app: FastifyInstance) {
  app.get(
    "/api/assessments/parent/:learnerId/status",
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
        .select({ id: learners.id, parentId: learners.parentId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);

      // No learner row — return shaped empty status with 200 (see
      // learner-baseline.ts for rationale). The parent dashboard iterates
      // status fetches across cached learner ids and a stale id should
      // not surface as a console error.
      if (!learner) {
        return {
          completed: false,
          completedAt: null,
          assessmentId: null,
          mine: { completed: false, completedAt: null, assessmentId: null },
          submitters: [],
        };
      }
      const submitter = await resolveParentAssessmentSubmitter(db, userId, learnerId);
      if (!submitter) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select({
          id: parentAssessments.id,
          completedAt: parentAssessments.completedAt,
          submittedBy: parentAssessments.submittedBy,
          submitterRelationship: parentAssessments.submitterRelationship,
        })
        .from(parentAssessments)
        .where(
          and(eq(parentAssessments.learnerId, learnerId), isNotNull(parentAssessments.completedAt)),
        )
        .orderBy(desc(parentAssessments.completedAt));

      const [latest] = rows;
      const mine = rows.find((r: any) => r.submittedBy === userId);
      // One entry per submitter (their most recent completion) so a second
      // parent's completion is visible and distinguishable from the first's.
      const seen = new Set<string>();
      const submitters: Array<{
        submittedBy: string | null;
        submitterRelationship: string | null;
        completedAt: Date | null;
      }> = [];
      for (const r of rows) {
        const key = r.submittedBy ?? "";
        if (seen.has(key)) continue;
        seen.add(key);
        submitters.push({
          submittedBy: r.submittedBy,
          submitterRelationship: r.submitterRelationship,
          completedAt: r.completedAt,
        });
      }

      // The learner-scoped legacy fields (any completed submission counts)
      // keep their exact shape; `mine` scopes the same answer to the caller.
      return {
        completed: !!latest,
        completedAt: latest?.completedAt || null,
        assessmentId: latest?.id || null,
        mine: {
          completed: !!mine,
          completedAt: mine?.completedAt || null,
          assessmentId: mine?.id || null,
        },
        submitters,
      };
    },
  );

  app.post(
    "/api/assessments/parent",
    {
      schema: {
        tags: ["Parent Assessment"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["learnerId", "communicationMode", "deviceInteraction", "responseMethod"],
          properties: {
            learnerId: { type: "string" },
            communicationMode: {
              type: "string",
              enum: [
                "verbal",
                "limited_verbal",
                "non_verbal",
                "pre_symbolic",
                "aac_device",
                "sign_language",
              ],
            },
            deviceInteraction: {
              type: "string",
              enum: ["independent", "guided", "switch_access", "eye_gaze", "partner_assisted"],
            },
            responseMethod: {
              type: "string",
              enum: ["typing", "voice", "touch_select", "switch_scan", "partner_response"],
            },
            attentionSpan: {
              type: "string",
              enum: ["typical", "short", "very_short", "variable", "task_dependent"],
            },
            diagnoses: { type: "array", items: { type: "string" } },
            additionalResponses: { type: "object" },
            // Optional already-canonical section payload (web/mobile parity).
            sections: { type: "object" },
            sourcePlatform: { type: "string" },
            // ADR 0009 §3 — attribution + idempotency metadata.
            submitterRelationship: { type: "string", maxLength: 30 },
            clientAssessmentId: { type: "string", maxLength: 160 },
            instrumentVersion: { type: "string", maxLength: 60 },
            locale: { type: "string", maxLength: 20 },
            // Optional client-declared local submission instant — feeds the
            // canonical_submission_lag_seconds histogram (observability only,
            // never trusted for ordering or completion).
            clientSubmittedAt: { type: "string", maxLength: 40 },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const body = req.body as any;
      const receivedAtMs = Date.now();

      const submitterId = user?.sub || user?.userId || user?.id;
      const submitter = await resolveParentAssessmentSubmitter(db, submitterId, body.learnerId);
      if (!submitter)
        throw {
          statusCode: 403,
          message:
            "Only the parent, an accepted co-parent, or an accepted caregiver can submit assessments for this learner",
        };

      // Tenant must follow the learner, not the submitter — caregivers may
      // belong to a different tenant than the learner's primary parent.
      const [learnerRow] = await db
        .select({ tenantId: learners.tenantId, parentId: learners.parentId })
        .from(learners)
        .where(eq(learners.id, body.learnerId))
        .limit(1);
      const learnerTenantId = learnerRow?.tenantId || user.tenantId;

      // Attribution (ADR 0009 §3): the verified-education-decision-authority
      // flag is STRICTLY "submitter is learners.parentId". A co-parent seat
      // defaults to the "parent" relationship (equal standing on this
      // instrument) but — like a caregiver's stated relationship — NEVER
      // implies decision authority.
      const isPrimaryParent = learnerRow?.parentId === submitterId;
      const submitterRelationship: string =
        typeof body.submitterRelationship === "string" && body.submitterRelationship.trim()
          ? body.submitterRelationship.trim()
          : isPrimaryParent || submitter === "co_parent"
            ? "parent"
            : "caregiver";
      // Metrics + canonical-completion role tracks the attribution rule, so a
      // co-parent's submission counts as a parent voice everywhere downstream.
      const respondentRole: "parent" | "caregiver" =
        submitterRelationship === "parent" ? "parent" : "caregiver";

      // Idempotent replay: the same clientAssessmentId returns the existing
      // canonical row instead of appending a duplicate (outbox retries).
      if (typeof body.clientAssessmentId === "string" && body.clientAssessmentId) {
        const [existing] = await db
          .select({ id: parentAssessments.id, completedAt: parentAssessments.completedAt })
          .from(parentAssessments)
          .where(eq(parentAssessments.clientAssessmentId, body.clientAssessmentId))
          .limit(1);
        if (existing) {
          assessmentSubmissionSyncTotal.increment(1, {
            role: respondentRole,
            status: "idempotent_replay",
          });
          return { assessment: existing, idempotent: true };
        }
      }

      // Normalize the submission into the ONE canonical model and validate it.
      // Persistence stores the flat legacy keys AND the versioned canonical
      // envelope side-by-side, so legacy readers are unaffected while the
      // insight pipeline reads the canonical sections.
      const canonical = normalizeToCanonical({
        sourcePlatform: body.sourcePlatform ?? "service",
        communicationMode: body.communicationMode,
        deviceInteraction: body.deviceInteraction,
        responseMethod: body.responseMethod,
        attentionSpan: body.attentionSpan,
        diagnoses: body.diagnoses,
        responses: body.additionalResponses,
        sections: body.sections,
      });
      const validation = validateCanonicalAssessment(canonical);
      if (!validation.valid) {
        assessmentSubmissionSyncTotal.increment(1, {
          role: respondentRole,
          status: "rejected",
        });
        return reply.status(400).send({ error: "invalid_assessment", details: validation.errors });
      }
      const envelope = canonicalToSections(canonical, body.sourcePlatform ?? "service");
      const responsesToStore = {
        ...(body.additionalResponses || {}),
        schemaVersion: envelope.schemaVersion,
        sourcePlatform: envelope.sourcePlatform,
        sections: envelope.sections,
      };

      const [assessment] = await db.transaction(async (tx: any) => {
        const [row] = await tx
          .insert(parentAssessments)
          .values({
          tenantId: learnerTenantId,
          learnerId: body.learnerId,
          submittedBy: submitterId,
          submitterRelationship,
          verifiedEducationDecisionAuthority: isPrimaryParent,
          sourcePlatform: body.sourcePlatform ?? "service",
          clientAssessmentId: body.clientAssessmentId ?? null,
          instrumentVersion: body.instrumentVersion ?? null,
          locale: body.locale ?? null,
          communicationMode: body.communicationMode,
          deviceInteraction: body.deviceInteraction,
          responseMethod: body.responseMethod,
          attentionSpan: body.attentionSpan,
          diagnoses: body.diagnoses || [],
          responses: responsesToStore,
          completedAt: new Date(),
        })
        .returning();
        await recordSubmissionInsertVersion(tx, {
          tenantId: learnerTenantId,
          learnerId: body.learnerId,
          sourceKind: "parent_assessment",
          sourceId: row.id,
          submittedBy: row.submittedBy,
          snapshot: row as unknown as Record<string, unknown>,
          touchedFields: Object.keys(body).filter((k) => body[k as keyof typeof body] !== undefined),
        });
        return [row];
      });

      // Sync outcome + lag to the canonical row (ADR 0014 phase 10 metrics).
      {
        assessmentSubmissionSyncTotal.increment(1, {
          role: respondentRole,
          status: "canonical_committed",
        });
        const clientTs = Date.parse(String(body.clientSubmittedAt ?? ""));
        recordCanonicalSubmissionLag(
          respondentRole,
          Number.isFinite(clientTs) ? clientTs : receivedAtMs,
        );
      }

      // DEPRECATED access-compat adapter (ADR 0009 §4): keeps the legacy
      // learners.functioningLevel populated for consumers that still read it
      // (stage say-guard, pedagogy choice caps). It is a communication/access
      // proxy ONLY — never an ability or cognitive-capacity classification.
      const level = deriveLegacyAccessCompatLevel({
        communicationMode: body.communicationMode,
        deviceInteraction: body.deviceInteraction,
        responseMethod: body.responseMethod,
        attentionSpan: body.attentionSpan,
      });

      await db
        .update(learners)
        .set({ functioningLevel: level.level, communicationMode: body.communicationMode })
        .where(eq(learners.id, body.learnerId));

      await db.insert(learnerFunctioningLevels).values({
        learnerId: body.learnerId,
        level: level.level,
        determinedBy: "parent_assessment_access_compat",
        parentSignals: {
          communicationMode: body.communicationMode,
          deviceInteraction: body.deviceInteraction,
          responseMethod: body.responseMethod,
        },
        confidence: level.confidence,
      });

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "PARENT_ASSESSMENT_SUBMITTED",
        tenantId: learnerTenantId,
        learnerId: body.learnerId,
        resourceId: assessment.id,
        details: {
          submittedBy: submitterId,
          submitterRelationship,
          verifiedEducationDecisionAuthority: isPrimaryParent,
          functioningLevel: level.level,
          confidence: level.confidence,
          diagnosisCount: (body.diagnoses ?? []).length,
        },
      });

      // ADR 0014 Decision 2: announce the canonical completion (durable
      // outbox) and re-derive readiness — snapshotting + announcing
      // baseline.readiness_changed iff canStart/canFinalize flipped. The
      // canonical row above IS the state change; announcement failures log
      // and never un-succeed the submission (the outbox/relationship
      // triggers recover the projection).
      try {
        await announceCanonicalCompletion(db, {
          learner: { id: body.learnerId, tenantId: learnerTenantId },
          canonicalSourceType: "parent_assessments",
          canonicalSourceId: assessment.id,
          respondentUserId: submitterId ?? null,
          respondentRole,
          instrumentVersion: assessment.instrumentVersion ?? null,
          requirementGrade: parentAssessmentIsRequirementGrade(assessment),
        });
      } catch (err: any) {
        req.log?.warn?.(
          { err_message: err?.message, assessment_id: assessment.id },
          "parent_assessment_readiness_announce_failed",
        );
      }

      return {
        assessment,
        functioningLevel: level,
      };
    },
  );
}
