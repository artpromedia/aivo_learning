/**
 * Learner-adaptive-profile revisions (ADR 0009 §§2–3) — the HTTP surface over
 * the evidence ledger + deterministic synthesizer:
 *
 *   POST /api/assessments/learner/:learnerId/profile/synthesize
 *        materialize evidence → snapshot bundle → append pending_review revision
 *   GET  /api/assessments/learner/:learnerId/profile/revisions[?status=]
 *   GET  /api/assessments/learner/:learnerId/profile/revisions/latest?status=approved
 *   POST /api/assessments/learner/:learnerId/profile/revisions/:revisionId/review
 *        { action: "approve" | "reject", note? } — ROLE-GATED human review
 *   GET  /api/assessments/learner/:learnerId/profile/evidence[?constructId=]
 *
 * Access (four-area Discovery contract §7): the READS return raw revision
 * rows — guardian review notes, field provenance and evidence ids,
 * parent-reported context, raw evidence rows — so they are raw review
 * surfaces (`authorizeProfileRead` surface raw_revision): the guardian
 * (owner / valid co-parent), a school-scoped reviewer, audited platform
 * support, and the SERVICE principal (the web brain build). LEARNER sessions
 * and care-team professionals are refused (they read the care-team
 * projection). Review is restricted to PLATFORM_ADMIN and to SPED_LEAD /
 * SCHOOL_ADMIN / DISTRICT_ADMIN assigned to the learner's campus
 * (`authorizeSchoolReview` — being the learner's guardian never stands in
 * for that assignment) — a synthesized revision never becomes brain input
 * without a human approval. A PLATFORM_ADMIN placement review also needs a
 * fresh single-use step-up grant (`x-step-up-token`, scope config:update)
 * when ADMIN_ENTERPRISE_STEP_UP_AUTH is on. The synthesis trigger keeps the
 * engine-based `canAccessLearner`. Every revision/evidence query is scoped to the
 * learner's tenant. Synthesis is feature-gated by
 * AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import {
  assessmentBundleSnapshots,
  assessmentEvidence,
  learnerAdaptiveProfiles,
  selectGoverningRevision,
} from "@aivo/db";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { canAccessLearner } from "../lib/learner-access.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  PROFILE_READ_CACHE_CONTROL,
  authenticateProfileCaller,
  authorizeRawProfileRead,
  authorizeSchoolReview,
  loadProfileLearner,
} from "../lib/profile-read-authorization.js";
import { rawRevisionWire } from "../services/adaptive-profile-writer.js";
import { stepUpRefused } from "./baseline-policy-templates.js";
import { runProfileSynthesis } from "../services/evidence-ledger.js";
import { assessmentRouteLog } from "../lib/route-log.js";

const REVIEWER_ROLES = new Set(["PLATFORM_ADMIN", "DISTRICT_ADMIN", "SCHOOL_ADMIN", "SPED_LEAD"]);

/** Bearer JWT or the SERVICE principal; the verified caller becomes the audit actor. */
async function authenticate(req: any, reply: any): Promise<any | null> {
  const claims = await authenticateProfileCaller(req, reply);
  if (claims) req.auth = claims;
  return claims;
}

/** Raw revision READS: the canonical raw_revision decision (lib/profile-read-authorization.ts). */
async function authorizeRawRead(db: any, claims: any, learnerId: string, req: any, reply: any): Promise<any | null> {
  reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);
  const authorized = await authorizeRawProfileRead(req, reply, db, claims, learnerId);
  return authorized?.row ?? null;
}

/**
 * The synthesis trigger (a write that returns only a revision summary):
 * SERVICE or `canAccessLearner`. A learner id that names nothing answers
 * exactly like an unauthorized one (403) — only the SERVICE principal and
 * platform support, who may reach any learner, are told it does not exist.
 */
async function authorizeSynthesis(db: any, claims: any, learnerId: string, reply: any): Promise<any | null> {
  const role = String(claims.role).toUpperCase();
  const learner = await loadProfileLearner(db, learnerId);
  if (!learner) {
    if (role === "SERVICE" || role === "PLATFORM_ADMIN") reply.status(404).send({ error: "Learner not found" });
    else reply.status(403).send({ error: "Forbidden" });
    return null;
  }
  if (role === "SERVICE") return learner;
  const allowed = await canAccessLearner(db, claims, learner);
  if (!allowed) {
    reply.status(403).send({ error: "Forbidden" });
    return null;
  }
  return learner;
}

/**
 * Dual-read comparison (ADR 0009 migration §5): the synthesized revision must
 * carry IDENTICAL academic placements to the baseline-derived revision —
 * rule A means adult evidence can never move them, so any diff is a bug.
 * Pure; exported for tests.
 */
export function comparePlacements(
  baseline: Record<string, any> | null | undefined,
  synthesized: Record<string, any> | null | undefined,
): { consistent: boolean; diffs: Array<Record<string, unknown>> } {
  const a = baseline ?? {};
  const b = synthesized ?? {};
  const diffs: Array<Record<string, unknown>> = [];
  const subjects = new Set([...Object.keys(a), ...Object.keys(b)]);
  const FIELDS = ["targetGrade", "currentIndependentLevel", "currentSupportedLevel", "currentInstructionalLevel"];
  for (const subject of subjects) {
    const pa = a[subject];
    const pb = b[subject];
    if (!pa || !pb) {
      diffs.push({ subject, missingIn: pa ? "synthesized" : "baseline" });
      continue;
    }
    for (const f of FIELDS) {
      if (pa[f] !== pb[f]) {
        diffs.push({ subject, field: f, baseline: pa[f], synthesized: pb[f] });
      }
    }
  }
  return { consistent: diffs.length === 0, diffs };
}

function revisionSummary(row: any) {
  return {
    id: row.id,
    profileVersion: row.profileVersion,
    revisionReason: row.revisionReason,
    reviewStatus: row.reviewStatus,
    // The Discovery run this revision was finalized from (migration 0296), or
    // null for a revision from another source (evidence synthesis, a pre-0296
    // finalize). Profile review matches it against the session it just
    // finalized, so it never presents another run's revision as that run's.
    sourceSessionId: row.sourceBaselineSessionId ?? null,
    synthesisVersion: row.synthesisVersion,
    bundleSnapshotId: row.bundleSnapshotId,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
  };
}

export async function registerLearnerAdaptiveProfileRoutes(app: FastifyInstance) {
  app.addHook("onRequest", async (req, reply) => {
    if (!req.url.includes("/profile/")) return;
    if (!req.url.startsWith("/api/assessments/learner/")) return;
    // Only the synthesis WRITE is feature-gated. Reads (revisions, latest,
    // dual-read, evidence) always answer: baseline revisions exist and
    // govern instruction with the synthesis feature off, and gating the
    // reads made every consumer (brain clone, family view, revision
    // timeline) silently fall back to legacy inputs — the exact dishonest
    // state the teach gate must never see.
    if (!(req.method === "POST" && req.url.includes("/profile/synthesize"))) return;
    const flags = resolveEnterpriseFlags(process.env);
    if (!flags.evidenceProfileSynthesis) {
      return reply.status(503).send({ error: "feature_disabled", feature: "evidenceProfileSynthesis" });
    }
  });

  app.post(
    "/api/assessments/learner/:learnerId/profile/synthesize",
    {
      schema: {
        tags: ["Learner Profile Revisions"],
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
      const learner = await authorizeSynthesis(db, claims, learnerId, reply);
      if (!learner) return;

      const result = await runProfileSynthesis(db, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
        requestedBy: claims.sub ?? null,
      });
      if ("error" in result) {
        return reply.status(409).send({
          error: "no_evidence",
          message:
            "No completed assessments, baseline, or official records exist to synthesize from. Nothing was fabricated.",
        });
      }
      if ("skipped" in result) {
        // Unreachable on this manual path (the route never passes
        // skipIfUnchanged); kept so the union narrows honestly.
        return reply.send({ unchanged: true });
      }

      await emitAssessmentAudit({
        db,
        request: req as any,
        eventType: "PROFILE_REVISION_SYNTHESIZED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceId: result.revision.id,
        resourceType: "learner_adaptive_profile",
        details: {
          profileVersion: result.revision.profileVersion,
          bundleSnapshotId: result.snapshot.id,
          evidenceCount: result.evidenceCount,
          contributors: result.contributorSummary.length,
        },
      });

      return reply.send({
        revision: revisionSummary(result.revision),
        bundleSnapshotId: result.snapshot.id,
        evidenceCount: result.evidenceCount,
      });
    },
  );

  app.get(
    "/api/assessments/learner/:learnerId/profile/revisions",
    {
      schema: {
        tags: ["Learner Profile Revisions"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        querystring: {
          type: "object",
          properties: {
            status: { type: "string", enum: ["pending_review", "approved", "superseded"] },
            limit: { type: "integer", minimum: 1, maximum: 50 },
          },
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };
      const { status, limit } = req.query as { status?: string; limit?: number };
      const learner = await authorizeRawRead(db, claims, learnerId, req, reply);
      if (!learner) return;

      const ownRows = and(
        eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
        eq(learnerAdaptiveProfiles.learnerId, learner.id),
      );
      const where = status ? and(ownRows, eq(learnerAdaptiveProfiles.reviewStatus, status)) : ownRows;
      const rows = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(where)
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(limit ?? 20);
      return reply.send({ revisions: rows.map(revisionSummary) });
    },
  );

  app.get(
    "/api/assessments/learner/:learnerId/profile/revisions/latest",
    {
      schema: {
        tags: ["Learner Profile Revisions"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        querystring: {
          type: "object",
          properties: {
            status: { type: "string", enum: ["pending_review", "approved", "any"] },
          },
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };
      const { status } = req.query as { status?: string };
      const learner = await authorizeRawRead(db, claims, learnerId, req, reply);
      if (!learner) return;

      const wanted = status ?? "approved";
      let row: any = null;
      if (wanted === "approved") {
        // The GOVERNING revision — the shared tenant-scoped selector, so this
        // answer is the same revision the family view and lessons use.
        row = await selectGoverningRevision(db, { tenantId: learner.tenantId, learnerId: learner.id });
      } else {
        const ownRows = and(
          eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
          eq(learnerAdaptiveProfiles.learnerId, learner.id),
        );
        const [latest] = await db
          .select()
          .from(learnerAdaptiveProfiles)
          .where(wanted === "any" ? ownRows : and(ownRows, eq(learnerAdaptiveProfiles.reviewStatus, wanted)))
          .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
          .limit(1);
        row = latest ?? null;
      }
      if (!row) return reply.status(404).send({ error: "no_revision", status: wanted });

      let snapshot = null;
      if (row.bundleSnapshotId) {
        const [snap] = await db
          .select()
          .from(assessmentBundleSnapshots)
          .where(
            and(
              eq(assessmentBundleSnapshots.id, row.bundleSnapshotId),
              eq(assessmentBundleSnapshots.tenantId, learner.tenantId),
            ),
          )
          .limit(1);
        snapshot = snap ?? null;
      }
      return reply.send({ revision: rawRevisionWire(row), bundleSnapshot: snapshot });
    },
  );

  app.post(
    "/api/assessments/learner/:learnerId/profile/revisions/:revisionId/review",
    {
      schema: {
        tags: ["Learner Profile Revisions"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId", "revisionId"],
          properties: { learnerId: { type: "string" }, revisionId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["action"],
          properties: {
            // "approve_presentation" (BD-2 / owner decision H-3): approves
            // ONLY the revision's presentation fields (read-aloud, AAC,
            // response method, pacing, sensory). The learner's PRIMARY PARENT
            // may perform it — homeschool families without a school reviewer
            // still get presentation accommodations — and it NEVER makes the
            // revision govern placements (reviewStatus is untouched).
            action: { type: "string", enum: ["approve", "reject", "approve_presentation"] },
            note: { type: "string", maxLength: 2000 },
          },
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      const db = (app as any).db;
      const { learnerId, revisionId } = req.params as { learnerId: string; revisionId: string };
      const body = req.body as {
        action: "approve" | "reject" | "approve_presentation";
        note?: string;
      };

      // Review is a HUMAN act — the service identity may synthesize but never
      // approve anything.
      const role = String(claims.role ?? "").toUpperCase();
      if (role === "SERVICE") {
        return reply.status(403).send({ error: "The service identity may not review revisions" });
      }

      // PRESENTATION-FIELD approval (owner decision H-3): the learner's
      // PRIMARY PARENT — or any placement reviewer — may approve ONLY the
      // presentation fields. Handled before the placement-reviewer gate
      // because the parent holds no reviewer role.
      if (body.action === "approve_presentation") {
        const learnerRow = await loadProfileLearner(db, learnerId);
        if (!learnerRow) {
          if (role === "PLATFORM_ADMIN") return reply.status(404).send({ error: "Learner not found" });
          return reply.status(403).send({ error: "Forbidden" });
        }
        const isPrimaryParent = learnerRow.parentId === claims.sub;
        if (!isPrimaryParent && !REVIEWER_ROLES.has(role)) {
          return reply.status(403).send({
            error:
              "Only the learner's primary parent or a placement reviewer may approve presentation fields",
          });
        }
        const ownRevisionRows = and(
          eq(learnerAdaptiveProfiles.tenantId, learnerRow.tenantId),
          eq(learnerAdaptiveProfiles.learnerId, learnerRow.id),
        );
        const [presRevision] = await db
          .select()
          .from(learnerAdaptiveProfiles)
          .where(and(eq(learnerAdaptiveProfiles.id, revisionId), ownRevisionRows))
          .limit(1);
        if (!presRevision) return reply.status(404).send({ error: "Revision not found" });
        if (presRevision.presentationApprovedAt) {
          return reply.status(409).send({ error: "presentation_already_approved" });
        }
        // ONLY the presentation axis is written. reviewStatus, effectiveAt,
        // academicPlacements and every other placement-affecting field are
        // deliberately untouched (pinned by
        // test/profile-presentation-approval.test.ts).
        const [presUpdated] = await db
          .update(learnerAdaptiveProfiles)
          .set({
            presentationApprovedBy: claims.sub ?? null,
            presentationApprovedAt: new Date(),
            presentationApprovalNote: body.note ?? null,
          })
          .where(and(eq(learnerAdaptiveProfiles.id, revisionId), ownRevisionRows))
          .returning();
        await emitAssessmentAudit({
          db,
          request: req as any,
          eventType: "PROFILE_REVISION_PRESENTATION_APPROVED",
          tenantId: learnerRow.tenantId,
          learnerId: learnerRow.id,
          resourceId: revisionId,
          resourceType: "learner_adaptive_profile",
          details: {
            profileVersion: presRevision.profileVersion,
            approvedByRole: isPrimaryParent ? "primary_parent" : role,
            note: body.note ?? null,
          },
        });
        return reply.send({
          revision: revisionSummary(presUpdated),
          presentationApprovedAt: presUpdated.presentationApprovedAt,
          // The placement review state is UNCHANGED — stated explicitly so no
          // client can mistake this for a full approval.
          reviewStatus: presUpdated.reviewStatus,
        });
      }

      // Placement review keeps its role gate unchanged.
      if (!REVIEWER_ROLES.has(role)) {
        return reply
          .status(403)
          .send({ error: "Only a SPED lead or admin may review profile revisions" });
      }
      // Platform review keeps its role gate (the review audit row carries the
      // reviewer); school/district reviewers must be scoped to the learner's
      // campus — tenant membership alone reviews no one's child, and being
      // the learner's parent or co-parent never stands in for that
      // assignment (the read decision's guardian allow never reaches here).
      let learner: any | null;
      if (role === "PLATFORM_ADMIN") {
        learner = await loadProfileLearner(db, learnerId);
        if (!learner) return reply.status(404).send({ error: "Learner not found" });
      } else {
        learner = await authorizeSchoolReview(req, reply, db, claims, learnerId);
        if (!learner) return;
      }

      const ownRows = and(
        eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
        eq(learnerAdaptiveProfiles.learnerId, learner.id),
      );
      const [revision] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(and(eq(learnerAdaptiveProfiles.id, revisionId), ownRows))
        .limit(1);
      if (!revision) return reply.status(404).send({ error: "Revision not found" });
      if (revision.reviewStatus !== "pending_review") {
        return reply.status(409).send({ error: "already_reviewed", reviewStatus: revision.reviewStatus });
      }
      // A platform reviewer acts cross-tenant from the platform console, so
      // the decision needs a fresh single-use step-up grant (scope
      // config:update, HIGH_RISK_OPERATIONS "learner.profile_review").
      // Checked last, so a 404/409 never burns the operator's grant.
      if (role === "PLATFORM_ADMIN" && (await stepUpRefused(req, reply, claims.sub))) return;

      const now = new Date();
      if (body.action === "approve") {
        // Supersede older approved synthesis revisions — history stays intact,
        // consumers read exactly one approved head.
        await db
          .update(learnerAdaptiveProfiles)
          .set({ reviewStatus: "superseded" })
          .where(
            and(
              ownRows,
              eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
              eq(learnerAdaptiveProfiles.revisionReason, "evidence_synthesis"),
            ),
          );
      }
      const [updated] = await db
        .update(learnerAdaptiveProfiles)
        .set({
          reviewStatus: body.action === "approve" ? "approved" : "superseded",
          reviewedBy: claims.sub ?? null,
          reviewedAt: now,
          reviewNote: body.note ?? null,
          // An approved revision begins governing NOW (effective_at); a
          // rejected one never governs, so its effective_at is left alone.
          // The review is an adult act: assessed_at (when the learner was
          // measured) is never touched here.
          ...(body.action === "approve" ? { effectiveAt: now } : {}),
        })
        .where(and(eq(learnerAdaptiveProfiles.id, revisionId), ownRows))
        .returning();

      await emitAssessmentAudit({
        db,
        request: req as any,
        eventType: body.action === "approve" ? "PROFILE_REVISION_APPROVED" : "PROFILE_REVISION_REJECTED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceId: revisionId,
        resourceType: "learner_adaptive_profile",
        details: { profileVersion: revision.profileVersion, action: body.action, note: body.note ?? null },
      });

      // The recorded decision closes the open brain_review task(s) so the
      // parent home's rung-2 primary action clears (best-effort; never
      // fails the review).
      const { resolveProfileReviewTasks } = await import("../services/brain-review-notifier.js");
      await resolveProfileReviewTasks(db, { learnerId: learner.id }, assessmentRouteLog.logger ?? undefined);

      return reply.send({ revision: revisionSummary(updated) });
    },
  );

  app.get(
    "/api/assessments/learner/:learnerId/profile/dual-read",
    {
      schema: {
        tags: ["Learner Profile Revisions"],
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
      const learner = await authorizeRawRead(db, claims, learnerId, req, reply);
      if (!learner) return;

      const [baselineRev] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
            eq(learnerAdaptiveProfiles.learnerId, learner.id),
            eq(learnerAdaptiveProfiles.revisionReason, "baseline"),
          ),
        )
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);
      const [synthRev] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
            eq(learnerAdaptiveProfiles.learnerId, learner.id),
            eq(learnerAdaptiveProfiles.revisionReason, "evidence_synthesis"),
          ),
        )
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);

      if (!baselineRev || !synthRev) {
        return reply.send({
          comparable: false,
          reason: !baselineRev ? "no_baseline_revision" : "no_synthesized_revision",
        });
      }

      const comparison = comparePlacements(
        baselineRev.academicPlacements as Record<string, any>,
        synthRev.academicPlacements as Record<string, any>,
      );
      if (!comparison.consistent) {
        // Rule A violated somewhere — this is the rollout alarm signal.
        assessmentRouteLog.logger.error(
          { learnerId: learner.id, diffs: comparison.diffs },
          "dual_read_placement_mismatch",
        );
      }
      return reply.send({
        comparable: true,
        consistent: comparison.consistent,
        placementDiffs: comparison.diffs,
        baselineRevision: { id: baselineRev.id, profileVersion: baselineRev.profileVersion },
        synthesizedRevision: { id: synthRev.id, profileVersion: synthRev.profileVersion },
      });
    },
  );

  app.get(
    "/api/assessments/learner/:learnerId/profile/evidence",
    {
      schema: {
        tags: ["Learner Profile Revisions"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        querystring: {
          type: "object",
          properties: {
            constructId: { type: "string", maxLength: 60 },
            limit: { type: "integer", minimum: 1, maximum: 500 },
          },
        },
      },
    },
    async (req, reply) => {
      const claims = await authenticate(req, reply);
      if (!claims) return;
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };
      const { constructId, limit } = req.query as { constructId?: string; limit?: number };
      const learner = await authorizeRawRead(db, claims, learnerId, req, reply);
      if (!learner) return;

      const ownEvidence = and(
        eq(assessmentEvidence.tenantId, learner.tenantId),
        eq(assessmentEvidence.learnerId, learner.id),
      );
      const where = constructId ? and(ownEvidence, eq(assessmentEvidence.constructId, constructId)) : ownEvidence;
      const rows = await db
        .select()
        .from(assessmentEvidence)
        .where(where)
        .orderBy(desc(assessmentEvidence.createdAt))
        .limit(limit ?? 200);
      return reply.send({ evidence: rows });
    },
  );
}
