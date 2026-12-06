import { FastifyInstance } from "fastify";
import {
  parentAssessments,
  learners,
  learnerFunctioningLevels,
  learnerCaregivers,
  learnerParents,
  recordSubmissionInsertVersion,
  selectGoverningRevision,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { deriveLegacyAccessCompatLevel } from "../services/legacy-functioning-level.js";
import { recordIntakeSupportProfile } from "../services/support-profile.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  normalizeToCanonical,
  canonicalToSections,
  validateCanonicalAssessment,
} from "../services/canonical-assessment.js";
import {
  enqueueCanonicalCompletionEvents,
  parentAssessmentIsRequirementGrade,
  recomputeReadiness,
} from "../services/baseline-readiness.js";
import { maybeAutoSynthesizeProfile } from "../services/evidence-ledger.js";
import { assessmentSubmissionSyncTotal, recordCanonicalSubmissionLag } from "../lib/metrics.js";
import { assessmentRouteLog } from "../lib/route-log.js";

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
    req.user = await verifyJWT(auth.slice(7));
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
          and(eq(parentAssessments.learnerId, learnerId), isNotNull(parentAssessments.completedAt),
            submitter === "primary_parent" ? undefined : eq(parentAssessments.submittedBy,userId)),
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
            // "unknown" is the explicit no-signal value for an adult who
            // answered "I'm not sure / not observed / doesn't apply" (BD-1
            // item 1). It is a COMPLETE answer — nobody is forced to guess —
            // and presentation simply falls back to defaults downstream.
            communicationMode: {
              type: "string",
              enum: [
                "verbal",
                "mixed",
                "limited_verbal",
                "non_verbal",
                "pre_symbolic",
                "aac_device",
                "sign_language",
                "unknown",
              ],
            },
            deviceInteraction: {
              type: "string",
              enum: [
                "independent",
                "with_prompts",
                "guided",
                "switch_access",
                "eye_gaze",
                "partner_assisted",
                "hand_over_hand",
                "unknown",
              ],
            },
            responseMethod: {
              type: "string",
              enum: [
                "typing",
                "voice",
                "touch_select",
                "switch_scan",
                "eye_gaze",
                "partner_response",
                "unknown",
              ],
            },
            supportLevel: { type: "string", maxLength: 40 },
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
      // canonical row instead of appending a duplicate (outbox retries), ONLY
      // when scope and payload match (AA-07).
      if (typeof body.clientAssessmentId === "string" && body.clientAssessmentId) {
        const [existing] = await db
          .select({
            id: parentAssessments.id,
            completedAt: parentAssessments.completedAt,
            tenantId: parentAssessments.tenantId,
            learnerId: parentAssessments.learnerId,
            submittedBy: parentAssessments.submittedBy,
            submitterRelationship: parentAssessments.submitterRelationship,
            instrumentVersion: parentAssessments.instrumentVersion,
            communicationMode: parentAssessments.communicationMode,
            deviceInteraction: parentAssessments.deviceInteraction,
            responseMethod: parentAssessments.responseMethod,
          })
          .from(parentAssessments)
          .where(eq(parentAssessments.clientAssessmentId, body.clientAssessmentId))
          .limit(1);
        if (existing) {
          const scopeMismatch =
            (existing.learnerId !== undefined && existing.learnerId !== body.learnerId) ||
            (existing.tenantId !== undefined && existing.tenantId !== learnerTenantId) ||
            (existing.submittedBy !== undefined && existing.submittedBy !== (submitterId ?? null)) ||
            (existing.submitterRelationship !== undefined &&
              existing.submitterRelationship !== submitterRelationship) ||
            (existing.instrumentVersion !== undefined &&
              existing.instrumentVersion !== (body.instrumentVersion ?? null));
          const payloadMismatch =
            (existing.communicationMode !== undefined &&
              existing.communicationMode !== body.communicationMode) ||
            (existing.deviceInteraction !== undefined &&
              existing.deviceInteraction !== body.deviceInteraction) ||
            (existing.responseMethod !== undefined &&
              existing.responseMethod !== body.responseMethod);
          if (scopeMismatch || payloadMismatch) {
            return reply.status(409).send({
              error: "client_assessment_id_conflict",
              code: "client_assessment_id_conflict",
              message:
                "clientAssessmentId is already bound to a different learner, submitter, instrument version, or payload",
            });
          }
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
        // BD-1 item 5: the durable assessment.canonical_completed outbox rows
        // commit ATOMICALLY with the canonical row — a committed submission
        // can never exist without its announcement intent. Idempotent on the
        // (sourceType, sourceId) key, so the reconciler and any legacy
        // announce path never double-enqueue.
        await enqueueCanonicalCompletionEvents(tx, {
          learner: { id: body.learnerId, tenantId: learnerTenantId },
          canonicalSourceType: "parent_assessments",
          canonicalSourceId: row.id,
          respondentUserId: submitterId ?? null,
          respondentRole,
          instrumentVersion: row.instrumentVersion ?? null,
          requirementGrade: parentAssessmentIsRequirementGrade(row),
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

      // BD-1 item 4: learners.functioningLevel / learners.communicationMode
      // derive from the PRIMARY PARENT's latest row only — a caregiver or
      // co-parent submission records their own view (the canonical row above,
      // plus the history row below) but never overwrites the learner-scoped
      // fields. And when a human-APPROVED adaptive-profile revision governs,
      // even the primary parent's new submission leaves the legacy fields
      // alone: the approved revision is the governing access record until a
      // reviewer approves a newer one.
      let legacyCompatApplied = false;
      if (isPrimaryParent) {
        const governing = await selectGoverningRevision(db, {
          tenantId: learnerTenantId,
          learnerId: body.learnerId,
        });
        if (!governing) {
          await db
            .update(learners)
            .set({ functioningLevel: level.level, communicationMode: body.communicationMode })
            .where(eq(learners.id, body.learnerId));
          legacyCompatApplied = true;
        }
      }

      // DV4: every submitter's answers become support-profile evidence; only
      // the same writer the legacy fields allow (primary parent, no governing
      // reviewed revision) changes the stored profile. Best-effort, like the
      // synthesis below: a failure never un-succeeds the submission.
      try {
        await recordIntakeSupportProfile(db, {
          learnerId: body.learnerId,
          tenantId: learnerTenantId,
          answers: {
            communicationMode: body.communicationMode,
            deviceInteraction: body.deviceInteraction,
            responseMethod: body.responseMethod,
            diagnoses: Array.isArray(body.diagnoses) ? body.diagnoses : undefined,
            additionalResponses: body.additionalResponses && typeof body.additionalResponses === "object" ? body.additionalResponses : undefined,
          },
          sourceRef: String(assessment.id),
          reporterRole: String(respondentRole),
          recordedBy: submitterId ?? null,
          applyProfile: legacyCompatApplied,
        });
      } catch (err) {
        assessmentRouteLog.logger.error({ err: err instanceof Error ? err.message : String(err), learnerId: body.learnerId }, "support profile write failed");
      }

      // Every submitter's derived view is recorded in its own history row —
      // attribution preserved — whether or not it changed learners.*.
      await db.insert(learnerFunctioningLevels).values({
        learnerId: body.learnerId,
        level: level.level,
        determinedBy: "parent_assessment_access_compat",
        parentSignals: {
          communicationMode: body.communicationMode,
          deviceInteraction: body.deviceInteraction,
          responseMethod: body.responseMethod,
          submitterRelationship,
          appliedToLearner: legacyCompatApplied,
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

      // ADR 0014 Decision 2: the durable outbox rows committed INSIDE the
      // insert transaction above (BD-1 item 5). Re-derive readiness here —
      // snapshotting + announcing baseline.readiness_changed iff
      // canStart/canFinalize flipped. The canonical row IS the state change;
      // recompute failures log and never un-succeed the submission (the
      // outbox/reconciler recover the projection).
      try {
        await recomputeReadiness(db, {
          learner: { id: body.learnerId, tenantId: learnerTenantId },
          trigger: "event_recompute",
          persist: "on_flip",
        });
      } catch (err: any) {
        assessmentRouteLog.logger.warn(
          { err_message: err?.message, assessment_id: assessment.id },
          "parent_assessment_readiness_announce_failed",
        );
      }

      // BD-2 item 1: run the evidence-profile synthesis automatically on each
      // completed canonical submission (feature-gated; idempotent per evidence
      // set — an unchanged bundle appends no new revision). Best-effort: a
      // synthesis failure never un-succeeds the submission.
      await maybeAutoSynthesizeProfile(db, {
        tenantId: learnerTenantId,
        learnerId: body.learnerId,
        requestedBy: submitterId ?? null,
        log: assessmentRouteLog.logger,
      });

      return {
        assessment,
        functioningLevel: level,
      };
    },
  );
}
