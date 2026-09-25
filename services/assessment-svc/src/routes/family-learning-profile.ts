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
 *
 * Authorization (four-area Discovery contract §7): the family view is the
 * GUARDIAN surface — the owner or a guardian seat (primary AND valid
 * secondary guardians), decided by the canonical @aivo/db policy engine
 * through lib/profile-read-authorization.ts, plus audited platform support.
 * Care-team professionals read their own projection (care-team-view); a
 * revoked or expired canonical grant beside a stale ACCEPTED legacy link, an
 * unrelated same-tenant role and a learner session are denied with the
 * uniform policy 403 (a missing learner answers exactly the same), and a
 * policy lookup failure is a 503 `authorization_unavailable`. Every
 * revision/acknowledgement query is scoped to the LEARNER's tenant, and every
 * response is `cache-control: private, no-store`.
 */
import { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  learnerAdaptiveProfiles,
  learnerProfileAcknowledgements,
  PROFILE_ACKNOWLEDGEMENT_DECISIONS,
  resolveGuardianSeat,
  selectGoverningRevision,
  selectNewestPendingRevision,
} from "@aivo/db";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  AUTHORIZATION_UNAVAILABLE_BODY,
  PROFILE_READ_CACHE_CONTROL,
  auditPlatformSupportRead,
  authenticateProfileCaller,
  authorizationUnavailable,
  authorizeProfileRead,
  guardianSeatId,
  isLearnerSessionClaim,
  loadProfileLearner,
  profileLearnerOf,
  sendProfileReadDenial,
  supportReasonFrom,
  type ProfileReadDecision,
} from "../lib/profile-read-authorization.js";

type AcknowledgingGuardian =
  | { ok: true; actorRole: "parent" | "guardian"; relationshipId: string | null }
  | { ok: false; code: string };

/**
 * The acknowledging guardian: the owner (learners.parent_id, actorRole
 * "parent") or a guardian seat decided by the canonical engine
 * (`resolveGuardianSeat` — a primary or valid secondary guardian, tombstoned
 * by an ended row in either store; actorRole "guardian", relationshipId = the
 * live learner_parents seat when one exists). LEARNER sessions never
 * acknowledge — the route refuses them before any learner lookup. Throws on a
 * lookup failure.
 */
async function acknowledgingGuardian(
  db: any,
  claims: any,
  learner: { id: string; parentId: string | null },
): Promise<AcknowledgingGuardian> {
  if (typeof claims.sub === "string" && learner.parentId !== null && learner.parentId === claims.sub) {
    return { ok: true, actorRole: "parent", relationshipId: null };
  }
  const seat = await resolveGuardianSeat(db, { sub: claims.sub, tenantId: claims.tenantId }, learner.id);
  if (!seat.allow) return { ok: false, code: seat.reason };
  return { ok: true, actorRole: "guardian", relationshipId: await guardianSeatId(db, claims.sub, learner.id) };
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
function familyPlacement(subjectKey: string, placement: any) {
  // Legacy placements (written before the calibration fields existed) have
  // no precision record at all, and say exactly that: no band, no point,
  // reason "legacy_revision", stored levels passed through verbatim. A band
  // is never invented for them — the old fallback centred one on the
  // ENROLLED grade ("5-7" beside a stored independent level of 3 in grade
  // 7), contradicting the learner's own measured placement.
  const legacy = !placement.calibration;
  const calibration = placement.calibration === "point" ? "point" : "band";
  return {
    subjectKey,
    targetGrade: placement.targetGrade ?? null,
    currentIndependentLevel: placement.currentIndependentLevel ?? null,
    currentSupportedLevel: placement.currentSupportedLevel ?? null,
    currentInstructionalLevel: placement.currentInstructionalLevel ?? null,
    confidence: typeof placement.confidence === "number" ? placement.confidence : null,
    evidenceSources: Array.isArray(placement.evidenceSources) ? placement.evidenceSources : [],
    calibration,
    bandLabel: !legacy && typeof placement.bandLabel === "string" ? placement.bandLabel : null,
    exactGradeEquivalent:
      !legacy && calibration === "point" ? (placement.exactGradeEquivalent ?? null) : null,
    precisionReason: legacy ? "legacy_revision" : (placement.precisionReason ?? null),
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
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);
      const claims = await authenticateProfileCaller(req, reply);
      if (!claims) return;
      // The verified caller is the audit actor (emitAssessmentAudit reads req.auth).
      (req as any).auth = claims;
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };

      let row: any | null = null;
      let decision: ProfileReadDecision;
      try {
        row = await loadProfileLearner(db, learnerId);
        decision = await authorizeProfileRead(db, claims, profileLearnerOf(row), {
          surface: "family_view",
          supportReason: supportReasonFrom(req),
        });
      } catch {
        decision = authorizationUnavailable();
      }
      const profileLearner = profileLearnerOf(row);
      if (!decision.allow) {
        return sendProfileReadDenial(req, reply, db, {
          decision,
          surface: "family_view",
          learner: profileLearner,
          requestedLearnerId: learnerId,
          claims,
        });
      }
      // Only audited platform support reaches a missing learner.
      if (!row || !profileLearner) return reply.status(404).send({ error: "Learner not found" });
      await auditPlatformSupportRead(req, db, decision, profileLearner);
      const learner = row;

      // The revision that GOVERNS instruction: newest approved, tenant-scoped
      // (the shared @aivo/db selector every governing reader uses). The newest
      // pending revision above it comes from its own query and is reported
      // beside it — never substituted, and never able to hide it. (The 1.0
      // wire carries no newer-revision count, so none is queried.)
      const scope = { tenantId: learner.tenantId, learnerId: learner.id };
      const governing = await selectGoverningRevision(db, scope);
      if (!governing) {
        return reply.status(404).send({
          error: "no_profile_revision",
          message: "No canonical learning-profile revision exists yet for this learner.",
        });
      }
      const newestPending = await selectNewestPendingRevision(db, {
        ...scope,
        governingVersion: governing.profileVersion,
      });

      // `all` is not a subject: legacy recommendation_effect revisions stored a
      // subject-less instructional override under that key (it now lives in
      // accessProfile.instructionalOverride). It is never a placement row.
      const placements = Object.entries((governing.academicPlacements ?? {}) as Record<string, any>)
        .filter(([subjectKey]) => subjectKey !== "all")
        .map(([subjectKey, placement]) => familyPlacement(subjectKey, placement));

      const [latestAck] = await db
        .select()
        .from(learnerProfileAcknowledgements)
        .where(
          and(
            eq(learnerProfileAcknowledgements.tenantId, learner.tenantId),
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
        fieldProvenanceSummary: summarizeFieldProvenance(
          governing.fieldProvenance as Record<string, any> | null,
        ),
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
        newerPendingRevision: newestPending
          ? { revisionId: newestPending.id, profileVersion: newestPending.profileVersion }
          : null,
        /** Additive (1.x): the proven audience + grant fingerprint — clients key caches on it. */
        authorization: { audience: decision.audience, fingerprint: decision.fingerprint },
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
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);
      const claims = await authenticateProfileCaller(req, reply);
      if (!claims) return;
      // The verified caller is the audit actor: the acknowledgement audit row
      // records who decided (user_id was NULL while req.auth was never set).
      (req as any).auth = claims;
      const db = (app as any).db;
      const { learnerId, revisionId } = req.params as { learnerId: string; revisionId: string };
      const { decision, note } = req.body as { decision: string; note?: string };
      const userId = claims.sub;

      // GUARDIAN-ONLY: acknowledgement is a parent/guardian decision — a
      // teacher/caregiver/therapist relationship cannot acknowledge. A
      // missing learner answers exactly like a learner the caller holds no
      // seat for (no existence oracle) — so a learner session is refused from
      // its claims alone, BEFORE the id is looked up: refusing it only once a
      // learner row was found would answer a missing id differently.
      if (isLearnerSessionClaim(claims)) {
        return reply.status(403).send({ error: "guardian_seat_required", code: "learner_token_refused" });
      }
      let learner: any | null = null;
      let seat: AcknowledgingGuardian;
      try {
        learner = await loadProfileLearner(db, learnerId);
        seat = learner ? await acknowledgingGuardian(db, claims, learner) : { ok: false, code: "policy.denied_no_grant" };
      } catch {
        return reply.status(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
      }
      if (!seat.ok || !learner) {
        return reply.status(403).send({ error: "guardian_seat_required", code: seat.ok ? "policy.denied_no_grant" : seat.code });
      }

      const [revision] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.id, revisionId),
            eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
            eq(learnerAdaptiveProfiles.learnerId, learner.id),
          ),
        )
        .limit(1);
      if (!revision) return reply.status(404).send({ error: "revision_not_found" });

      // The guardian must be acknowledging the revision that GOVERNS
      // instruction — resolved by the same shared selector the family view
      // serves, so the two can never disagree. A stale acknowledgement of a
      // superseded revision is a typed conflict carrying the current one,
      // never a silent re-target.
      const governing = await selectGoverningRevision(db, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
      });
      if (!governing || governing.id !== revision.id) {
        return reply.status(409).send({
          error: "revision_superseded",
          currentRevisionId: governing?.id ?? null,
          currentProfileVersion: governing?.profileVersion ?? null,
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
          actorRole: seat.actorRole,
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
          .where(
            and(
              eq(learnerAdaptiveProfiles.id, revision.id),
              eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
              eq(learnerAdaptiveProfiles.learnerId, learner.id),
            ),
          );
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
          actorRole: seat.actorRole,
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
