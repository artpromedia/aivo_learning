/**
 * Family-facing canonical learning profile (WS5) — the guardian's view of the
 * EXACT learner_adaptive_profiles revision that governs instruction, plus the
 * append-only guardian acknowledgement that pins to it.
 *
 *   GET  /api/assessments/learner/:learnerId/profile/family-view
 *   POST /api/assessments/learner/:learnerId/profile/revisions/:revisionId/acknowledge
 *        { decision: "approved" | "changes_requested" | "context_added", note? }
 *
 * Three decisions stay separate by construction:
 *   - measured academic placement: produced only by the learner's own scored
 *     responses; NOTHING here can write a placement (the acknowledge body
 *     carries no levels — a guardian cannot type a higher or lower one);
 *   - guardian acknowledgement: this file — pinned to the revision uuid,
 *     append-only receipts + a denormalized guardian_review_status;
 *   - professional review: the existing role-gated
 *     /profile/revisions/:id/review (SPED/admin) — reported here as its own
 *     status, never conflated.
 *
 * Deliberately NOT behind AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS: baseline
 * revisions exist and govern instruction with the synthesis feature off.
 */
import { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import {
  learnerAdaptiveProfiles,
  learnerProfileAcknowledgements,
  learnerParents,
  learners,
  PROFILE_ACKNOWLEDGEMENT_DECISIONS,
} from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { resolveGradePrecision, normalizeGradeBand, type GradeBand } from "@aivo/scoring";
import { canAccessLearner } from "../lib/learner-access.js";
import { emitAssessmentAudit } from "../lib/audit.js";

async function authenticate(req: any, reply: any): Promise<any | null> {
  const serviceToken = req.headers["x-service-token"];
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (serviceToken && expected && serviceToken === expected) {
    return { sub: `service:${req.headers["x-internal-service"] || "unknown"}`, role: "SERVICE", tenantId: "*" };
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  try {
    return await verifyJWT(auth.slice(7));
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }
}

async function loadLearner(db: any, learnerId: string): Promise<any | null> {
  const [row] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (row) return row;
  const [byUser] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  return byUser ?? null;
}

/** True when the caller holds a live parent/guardian seat for this learner. */
async function isGuardianSeat(db: any, userId: string, learner: any): Promise<{ ok: boolean; relationshipId: string | null }> {
  if (learner.parentId === userId) return { ok: true, relationshipId: null };
  const [seat] = await db
    .select({ id: learnerParents.id })
    .from(learnerParents)
    .where(
      and(
        eq(learnerParents.learnerId, learner.id),
        eq(learnerParents.userId, userId),
        inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
      ),
    )
    .limit(1);
  return { ok: !!seat, relationshipId: seat?.id ?? null };
}

/** LEARNER tokens never read this surface — adult data, absent by construction. */
function refuseLearnerRole(claims: any, reply: any): boolean {
  if (String(claims.role ?? "").toUpperCase() === "LEARNER") {
    reply.status(403).send({ error: "Forbidden" });
    return true;
  }
  return false;
}

/**
 * Professional review status for the family view. Baseline revisions are
 * system-valid without a professional signature (ordinary B2C instruction
 * never dead-ends waiting for a district administrator); synthesized or
 * governed revisions surface the real review state.
 */
export function professionalReviewStatusFor(row: {
  reviewStatus: string;
  revisionReason: string;
  reviewedBy: string | null;
}): "not_required" | "pending" | "approved" | "rejected" | "superseded" {
  if (row.reviewStatus === "pending_review") return "pending";
  if (row.reviewStatus === "superseded") return "superseded";
  if (row.reviewStatus === "rejected") return "rejected";
  // approved: distinguish an actual human professional decision from the
  // baseline default (review_status defaults 'approved' with no reviewer).
  if (row.revisionReason === "baseline" && !row.reviewedBy) return "not_required";
  return "approved";
}

/** Per-subject family projection from a persisted DomainPlacement. */
function familyPlacement(subjectKey: string, placement: any, enrolledBand: GradeBand | null) {
  // New revisions persist calibration fields; legacy rows fall back to an
  // honest band derived from the persisted level (never a fabricated point).
  const calibration = placement.calibration === "point" ? "point" : "band";
  let bandLabel = typeof placement.bandLabel === "string" ? placement.bandLabel : null;
  if (!bandLabel && enrolledBand) {
    const precision = resolveGradePrecision({
      subjectKey,
      theta: null,
      independentItemCount: 0,
      enrolledBand,
    });
    bandLabel = precision.bandLabel;
  }
  return {
    subjectKey,
    targetGrade: placement.targetGrade ?? null,
    currentIndependentLevel: placement.currentIndependentLevel ?? null,
    currentSupportedLevel: placement.currentSupportedLevel ?? null,
    currentInstructionalLevel: placement.currentInstructionalLevel ?? null,
    confidence: typeof placement.confidence === "number" ? placement.confidence : null,
    evidenceSources: Array.isArray(placement.evidenceSources) ? placement.evidenceSources : [],
    calibration,
    bandLabel,
    exactGradeEquivalent: calibration === "point" ? (placement.exactGradeEquivalent ?? null) : null,
    precisionReason: placement.precisionReason ?? (placement.calibration ? null : "legacy_revision"),
    lastUpdatedAt: placement.lastUpdatedAt ?? null,
  };
}

/** Field-level provenance summarized for the family audience — counts and
 *  roles, never raw evidence ids or contributor identities. */
function summarizeFieldProvenance(fieldProvenance: Record<string, any> | null | undefined) {
  const out: Record<string, { evidenceCount: number; sourceRoles: string[]; contradiction: boolean }> = {};
  for (const [field, p] of Object.entries(fieldProvenance ?? {})) {
    if (!p || typeof p !== "object") continue;
    out[field] = {
      evidenceCount: Array.isArray((p as any).evidenceIds) ? (p as any).evidenceIds.length : 0,
      sourceRoles: Array.isArray((p as any).sourceRoles) ? (p as any).sourceRoles : [],
      contradiction: (p as any).contradiction === true,
    };
  }
  return out;
}

export async function registerFamilyLearningProfileRoutes(app: FastifyInstance) {
  app.get(
    "/api/assessments/learner/:learnerId/profile/family-view",
    {
      schema: {
        tags: ["Family Learning Profile"],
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
      if (refuseLearnerRole(claims, reply)) return;
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };
      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      if (String(claims.role).toUpperCase() !== "SERVICE") {
        const allowed = await canAccessLearner(db, claims, learner);
        if (!allowed) return reply.status(403).send({ error: "Forbidden" });
      }

      // The revision that GOVERNS instruction: newest approved (the same
      // selector lesson prepare uses). A newer pending revision is reported
      // beside it, never silently substituted.
      const revisions = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(eq(learnerAdaptiveProfiles.learnerId, learner.id))
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(10);
      const governing = revisions.find((r: any) => r.reviewStatus === "approved") ?? null;
      if (!governing) {
        return reply.status(404).send({
          error: "no_profile_revision",
          message: "No canonical learning-profile revision exists yet for this learner.",
        });
      }
      const newerPending = revisions.find(
        (r: any) => r.profileVersion > governing.profileVersion && r.reviewStatus === "pending_review",
      );

      const enrolledBand = normalizeGradeBand(governing.enrolledGrade) ?? null;
      const placements = Object.entries((governing.academicPlacements ?? {}) as Record<string, any>).map(
        ([subjectKey, placement]) => familyPlacement(subjectKey, placement, enrolledBand),
      );

      const [latestAck] = await db
        .select()
        .from(learnerProfileAcknowledgements)
        .where(
          and(
            eq(learnerProfileAcknowledgements.learnerId, learner.id),
            eq(learnerProfileAcknowledgements.profileRevisionId, governing.id),
          ),
        )
        .orderBy(desc(learnerProfileAcknowledgements.createdAt))
        .limit(1);

      const synthesis = (governing.synthesisProfile ?? {}) as Record<string, any>;
      return reply.send({
        familyViewVersion: "family-learning-profile/1.0",
        learnerId: learner.id,
        revisionId: governing.id,
        profileVersion: governing.profileVersion,
        revisionReason: governing.revisionReason,
        /** Exact enrolled grade as entered — separate from the band. */
        exactEnrolledGrade: learner.gradeLevel ?? null,
        normalizedAssessmentBand: governing.enrolledGrade,
        targetCurriculumGrade: governing.targetCurriculumGrade,
        curriculumFramework: governing.curriculumFramework,
        assessmentMethod: governing.assessmentMethod ?? null,
        calibrationVersion: governing.calibrationVersion ?? null,
        academicPlacements: placements,
        accessProfile: governing.accessProfile ?? {},
        accommodations: governing.accommodations ?? [],
        prerequisiteGaps: governing.prerequisiteGaps ?? [],
        communicationProfile: synthesis.communicationProfile ?? null,
        regulationSupports: synthesis.regulationSupports ?? [],
        strengths: synthesis.strengths ?? [],
        interestsAndMotivators: synthesis.interestsAndMotivators ?? [],
        evidenceSufficiency: synthesis.evidenceSufficiency ?? null,
        contradictions: synthesis.contradictions ?? [],
        missingEvidence: synthesis.missingEvidence ?? [],
        fieldProvenanceSummary: summarizeFieldProvenance(governing.fieldProvenance),
        evidenceProvenance: governing.evidenceProvenance ?? [],
        createdAt: governing.createdAt,
        effectiveAt: governing.effectiveAt ?? governing.createdAt,
        guardianReviewStatus: governing.guardianReviewStatus ?? "pending",
        guardianAcknowledgement: latestAck
          ? {
              decision: latestAck.decision,
              actorUserId: latestAck.actorUserId,
              actorRole: latestAck.actorRole,
              note: latestAck.note,
              at: latestAck.createdAt,
            }
          : null,
        professionalReviewStatus: professionalReviewStatusFor(governing),
        newerPendingRevision: newerPending
          ? { revisionId: newerPending.id, profileVersion: newerPending.profileVersion }
          : null,
      });
    },
  );

  app.post(
    "/api/assessments/learner/:learnerId/profile/revisions/:revisionId/acknowledge",
    {
      schema: {
        tags: ["Family Learning Profile"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId", "revisionId"],
          properties: { learnerId: { type: "string" }, revisionId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["decision"],
          properties: {
            decision: { type: "string", enum: [...PROFILE_ACKNOWLEDGEMENT_DECISIONS] },
            note: { type: "string", maxLength: 4000 },
          },
          additionalProperties: false,
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      if (refuseLearnerRole(claims, reply)) return;
      const db = (app as any).db;
      const { learnerId, revisionId } = req.params as { learnerId: string; revisionId: string };
      const { decision, note } = req.body as { decision: string; note?: string };
      const userId = claims.sub ?? claims.userId ?? claims.id;

      const learner = await loadLearner(db, learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });

      // GUARDIAN-ONLY: acknowledgement is a parent/guardian decision — a
      // teacher/caregiver/therapist relationship that can READ the profile
      // cannot acknowledge it.
      const seat = await isGuardianSeat(db, userId, learner);
      if (!seat.ok) return reply.status(403).send({ error: "guardian_seat_required" });

      const [revision] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.id, revisionId),
            eq(learnerAdaptiveProfiles.learnerId, learner.id),
          ),
        )
        .limit(1);
      if (!revision) return reply.status(404).send({ error: "revision_not_found" });

      // The guardian must be acknowledging the revision that GOVERNS
      // instruction — a stale acknowledgement of a superseded revision is a
      // typed conflict carrying the current one, never a silent re-target.
      const [newestApproved] = await db
        .select({ id: learnerAdaptiveProfiles.id, profileVersion: learnerAdaptiveProfiles.profileVersion })
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.learnerId, learner.id),
            eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
          ),
        )
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);
      if (!newestApproved || newestApproved.id !== revision.id) {
        return reply.status(409).send({
          error: "revision_superseded",
          currentRevisionId: newestApproved?.id ?? null,
          currentProfileVersion: newestApproved?.profileVersion ?? null,
        });
      }

      const clientKey = req.headers["x-idempotency-key"];
      const idempotencyKey = (typeof clientKey === "string" && clientKey.length > 0
        ? createHash("sha256").update(`client|${clientKey}`)
        : createHash("sha256").update(
            `ack|${revision.id}|${userId}|${decision}|${(note ?? "").trim()}`,
          )
      )
        .digest("hex")
        .slice(0, 64);

      const inserted = await db
        .insert(learnerProfileAcknowledgements)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          profileRevisionId: revision.id,
          profileVersion: revision.profileVersion,
          actorUserId: String(userId),
          actorRole: seat.relationshipId ? "guardian" : "parent",
          relationshipId: seat.relationshipId,
          decision,
          note: note?.trim() || null,
          idempotencyKey,
        })
        .onConflictDoNothing({
          target: learnerProfileAcknowledgements.idempotencyKey,
          // Match the PARTIAL unique index (uq_learner_profile_ack_idempotency)
          // — Postgres requires the predicate to select it as arbiter. The
          // installed drizzle emits the predicate only via this key.
          where: sql`${learnerProfileAcknowledgements.idempotencyKey} IS NOT NULL`,
        })
        .returning();
      const replayed = inserted.length === 0;

      // Denormalized fast-read status on the revision row. context_added
      // never changes the status — context is additive, not a decision.
      if (decision === "approved" || decision === "changes_requested") {
        await db
          .update(learnerAdaptiveProfiles)
          .set({
            guardianReviewStatus: decision === "approved" ? "acknowledged" : "changes_requested",
            guardianReviewedBy: String(userId),
            guardianReviewedAt: new Date(),
            guardianReviewNote: note?.trim() || null,
          })
          .where(eq(learnerAdaptiveProfiles.id, revision.id));
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "PROFILE_GUARDIAN_ACKNOWLEDGED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: revision.id,
        details: {
          profileVersion: revision.profileVersion,
          decision,
          replayed,
          actorRole: seat.relationshipId ? "guardian" : "parent",
        },
      });

      return reply.send({
        acknowledged: true,
        replayed,
        revisionId: revision.id,
        profileVersion: revision.profileVersion,
        decision,
        guardianReviewStatus:
          decision === "approved"
            ? "acknowledged"
            : decision === "changes_requested"
              ? "changes_requested"
              : (revision.guardianReviewStatus ?? "pending"),
      });
    },
  );
}
