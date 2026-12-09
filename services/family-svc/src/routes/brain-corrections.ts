import { FastifyInstance } from "fastify";
import { and, eq, desc } from "drizzle-orm";
import crypto from "node:crypto";
import {
  brainProfileParentCorrections,
  brainProfileApprovals,
  learnerBrainProfiles,
  learners,
  brainStates,
} from "@aivo/db";
import { authenticateRequest, verifyLearnerAccess } from "../auth.js";
import { BRAIN_CORRECTION_SUBMIT, CLINICAL_PROFILE_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { lensCapabilityFor } from "../lib/brain-lens.js";
import { emitFamilyAudit } from "../lib/audit.js";
import {
  getLearnersByLearnerIdBrainCorrectionsSchema,
  postLearnersByLearnerIdBrainCorrectionsSchema,
} from "./schemas.js";

/**
 * Parent field-level corrections on a child's AIVO Learning Brain profile
 * (design: Adult & Admin Console parent lens — "Approved · revision 4 ·
 * approved by you Jul 12 · 1 correction under review"; handoff §7 "corrections
 * keep their source and AIVO inferences are labeled").
 *
 * THE INVARIANT: a correction is a REVIEW REQUEST, never an edit. These routes
 * only ever append to `brain_profile_parent_corrections`; they never touch
 * `brain_states`, `learner_brain_profiles`, or any approval record. The
 * governed learner profile changes exclusively through the authorized review
 * path (brain-approval.ts / brain-svc), so a submitted correction is visible,
 * attributable, and inert until a reviewer folds it into a revision.
 *
 *   GET  /api/family/learners/:learnerId/brain/corrections
 *        → { profile, approval, corrections[] } — the state line's real inputs
 *          (revision, who approved it and when) plus every recorded correction.
 *   POST /api/family/learners/:learnerId/brain/corrections
 *        → appends one correction row, status "under_review".
 *
 * Status is DERIVED, not stored: the table's `approval_id` links a correction
 * to the approval it was folded into, so `approval_id IS NULL` is exactly
 * "still under review". No migration, no second source of truth.
 */

/** Longest accepted corrected value / note — parents write a phrase, not a document. */
const MAX_VALUE = 500;
const MAX_NOTE = 2000;
/** Field paths the parent lens can correct (the rows the brain-profile page renders). */
const CORRECTABLE_FIELDS = new Set([
  "sensory.pattern",
  "sensory.sensitivities",
  "attention.focusWindowMin",
  "attention.breakStyle",
  "attention.movementHelps",
  "comfort.reading",
  "comfort.math",
  "modalities",
  "supports",
  "motivators",
  "tutorPersona",
]);

/** A correction is "under review" until an approval folds it in. */
export type CorrectionStatus = "under_review" | "applied";

export interface ParentCorrectionView {
  id: string;
  learnerId: string;
  fieldPath: string;
  originalValue: string | null;
  correctedValue: string | null;
  note: string | null;
  status: CorrectionStatus;
  profileRevision: number;
  /** True when the reading caller is the person who submitted it ("Your correction"). */
  submittedByYou: boolean;
  createdAt: string;
}

/** JSONB round-trips as unknown; only a real string is ever shown to a parent. */
function asText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function toView(
  row: typeof brainProfileParentCorrections.$inferSelect,
  readerUserId: string,
): ParentCorrectionView {
  return {
    id: row.id,
    learnerId: row.learnerId,
    fieldPath: row.fieldPath,
    originalValue: asText(row.originalValue),
    correctedValue: asText(row.correctedValue),
    note: row.note ?? null,
    status: row.approvalId ? "applied" : "under_review",
    profileRevision: row.profileRevision,
    submittedByYou: row.actorUserId === readerUserId,
    createdAt: row.createdAt,
  };
}

export interface BrainProfileAnchor {
  brainProfileId: string;
  revision: number;
  approvalStatus: string | null;
}

/**
 * The profile revision a correction anchors to. `learner_brain_profiles` is the
 * web-domain profile spine (what brain_profile_changes / approvals key off); a
 * learner built through brain-svc only has the canonical `brain_states` row, so
 * that is the fallback. Returns null when the learner has no profile at all —
 * callers answer honestly rather than inventing a revision.
 */
export async function resolveBrainProfileAnchor(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  learnerId: string,
  tenantId: string,
): Promise<BrainProfileAnchor | null> {
  const [profile] = await db
    .select({
      id: learnerBrainProfiles.id,
      revision: learnerBrainProfiles.revision,
      approvalStatus: learnerBrainProfiles.approvalStatus,
    })
    .from(learnerBrainProfiles)
    .where(and(eq(learnerBrainProfiles.learnerId, learnerId), eq(learnerBrainProfiles.tenantId, tenantId)))
    .orderBy(desc(learnerBrainProfiles.revision))
    .limit(1);
  if (profile) {
    return {
      brainProfileId: profile.id,
      revision: profile.revision,
      approvalStatus: profile.approvalStatus ?? null,
    };
  }

  const [state] = await db
    .select({
      id: brainStates.id,
      version: brainStates.version,
      approvalStatus: brainStates.approvalStatus,
    })
    .from(brainStates)
    .where(and(eq(brainStates.learnerId, learnerId), eq(brainStates.tenantId, tenantId)))
    .orderBy(desc(brainStates.version))
    .limit(1);
  if (!state) return null;
  return {
    brainProfileId: state.id,
    revision: state.version ?? 1,
    approvalStatus: state.approvalStatus ?? null,
  };
}

export async function registerBrainCorrectionRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  // The state line's real inputs + every recorded correction for this learner.
  app.get(
    "/api/family/learners/:learnerId/brain/corrections",
    { schema: getLearnersByLearnerIdBrainCorrectionsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as { learnerId: string };
      // C01: the correction ledger embeds the brain-profile anchor — a
      // clinical read, gated exactly like GET /brain.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, CLINICAL_PROFILE_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      // The learner's own tenant also governs an authorized cross-workspace read.
      const [learner] = await db.select({ tenantId: learners.tenantId }).from(learners)
        .where(eq(learners.id, learnerId)).limit(1);
      if (!learner) return { learnerId, profile: null, approval: null, corrections: [] };
      const anchor = await resolveBrainProfileAnchor(db, learnerId, learner.tenantId);

      // "approved by you {date}" — from the append-only approval ledger, never
      // guessed from a status flag. Only a teaching decision counts as an
      // approval; a decline is recorded but is not an approval.
      const [approval] = anchor ? await db
        .select({
          action: brainProfileApprovals.action,
          actorUserId: brainProfileApprovals.actorUserId,
          profileRevision: brainProfileApprovals.profileRevision,
          createdAt: brainProfileApprovals.createdAt,
        })
        .from(brainProfileApprovals)
        .where(
          and(
            eq(brainProfileApprovals.learnerId, learnerId),
            eq(brainProfileApprovals.tenantId, learner.tenantId),
            eq(brainProfileApprovals.brainProfileId, anchor.brainProfileId),
            eq(brainProfileApprovals.profileRevision, anchor.revision),
          ),
        )
        .orderBy(desc(brainProfileApprovals.createdAt))
        .limit(1) : [];

      const rows = await db
        .select()
        .from(brainProfileParentCorrections)
        .where(and(
          eq(brainProfileParentCorrections.learnerId, learnerId),
          eq(brainProfileParentCorrections.tenantId, learner.tenantId),
        ))
        .orderBy(desc(brainProfileParentCorrections.createdAt));

      return {
        learnerId,
        profile: anchor,
        approval: approval && (approval.action === "approved" || approval.action === "amended")
          ? {
              action: approval.action,
              approvedByYou: approval.actorUserId === claims.sub,
              approvedAt: approval.createdAt,
              profileRevision: approval.profileRevision,
            }
          : null,
        corrections: rows.map((r) => toView(r, claims.sub)),
      };
    },
  );

  // Submit one field-level correction. Appends a review request — it does NOT
  // change the profile the tutors teach from.
  app.post(
    "/api/family/learners/:learnerId/brain/corrections",
    { schema: postLearnersByLearnerIdBrainCorrectionsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as { learnerId: string };
      // C01: EXPLICIT write authority (BRAIN_CORRECTION_SUBMIT) — never the
      // read union. Proposing a correction requires the clinical read scope;
      // the profile the tutors teach from changes only on parent review.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, BRAIN_CORRECTION_SUBMIT);
      const queuedAt = request.headers["x-aivo-queued-at"];
      if (!readDecision.allow) {
        // P3 §1 queued writes: an offline-queued submission is RE-AUTHORIZED
        // at flush time; a deny then is a 409 so the device can dead-letter
        // with the reason instead of retrying forever.
        if (typeof queuedAt === "string" && queuedAt) {
          return reply.code(409).send({
            error: "Queued write failed reauthorization",
            code: "reauthorization_failed",
            reason: (readDecision as { reason?: string }).reason ?? "denied",
          });
        }
        return sendLearnerReadDenied(reply, readDecision);
      }

      const body = (request.body ?? {}) as {
        brainProfileId?: unknown;
        profileRevision?: unknown;
        fieldPath?: unknown;
        correctedValue?: unknown;
        originalValue?: unknown;
        note?: unknown;
      };
      const fieldPath = typeof body.fieldPath === "string" ? body.fieldPath.trim() : "";
      const correctedValue =
        typeof body.correctedValue === "string" ? body.correctedValue.trim() : "";
      const originalValue =
        typeof body.originalValue === "string" ? body.originalValue.trim() : "";
      const note = typeof body.note === "string" ? body.note.trim() : "";

      if (!fieldPath || !CORRECTABLE_FIELDS.has(fieldPath)) {
        return reply.code(400).send({ error: "fieldPath is not a correctable profile field" });
      }

      // D04 field-scoped capability: the lens projection decides whether THIS
      // caller may request a correction on a field — a view-only relationship
      // (e.g. caregiver.view_only) is denied here, not just at the read gate.
      const lens = await lensCapabilityFor(
        db,
        { sub: claims.sub, tenantId: String(claims.tenantId ?? ""), role: claims.role },
        learnerId,
        fieldPath,
      );
      if (!lens.allowed) {
        return reply.code(403).send({ error: "Field not shared for correction", code: "field_not_permitted" });
      }
      if (!correctedValue) {
        return reply.code(400).send({ error: "correctedValue is required" });
      }
      if (correctedValue.length > MAX_VALUE || originalValue.length > MAX_VALUE) {
        return reply.code(400).send({ error: `values must be ${MAX_VALUE} characters or fewer` });
      }
      if (note.length > MAX_NOTE) {
        return reply.code(400).send({ error: `note must be ${MAX_NOTE} characters or fewer` });
      }

      const anchor = await resolveBrainProfileAnchor(db, learnerId, claims.tenantId);
      if (!anchor) {
        return reply.code(404).send({ error: "No brain profile found for this learner" });
      }

      // Older clients omit both fields. Never attach an edit that names a
      // different profile or revision to whatever now happens to be current.
      if ((body.brainProfileId !== undefined || body.profileRevision !== undefined) &&
          (body.brainProfileId !== anchor.brainProfileId || body.profileRevision !== anchor.revision)) {
        return reply.code(409).send({
          code: "stale_profile_revision",
          error: "This profile changed. Reload it before submitting a correction.",
        });
      }

      const now = new Date().toISOString();
      const id = `bpc-corr-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
      // approvalId stays NULL — that IS "under review". Nothing else is written:
      // the governed profile is untouched by construction.
      const [row] = await db
        .insert(brainProfileParentCorrections)
        .values({
          id,
          tenantId: claims.tenantId,
          learnerId,
          brainProfileId: anchor.brainProfileId,
          profileRevision: anchor.revision,
          approvalId: null,
          actorUserId: claims.sub,
          fieldPath,
          originalValue: originalValue || null,
          correctedValue,
          note: note || null,
          createdAt: now,
        })
        .returning();

      await emitFamilyAudit({
        db,
        request,
        eventType: "PARENT_BRAIN_CORRECTION_SUBMITTED",
        tenantId: claims.tenantId,
        learnerId,
        resourceId: id,
        actor: { userId: claims.sub, role: claims.role ?? null },
        // Field NAME + revision only — the corrected value is child data and
        // stays in the corrections row, never duplicated into the audit log.
        details: {
          fieldPath,
          brainProfileId: anchor.brainProfileId,
          profileRevision: anchor.revision,
          hasNote: Boolean(note),
        },
      });

      return reply.code(201).send({
        submitted: true,
        correction: toView(row ?? {
          id,
          tenantId: claims.tenantId,
          learnerId,
          brainProfileId: anchor.brainProfileId,
          profileRevision: anchor.revision,
          approvalId: null,
          actorUserId: claims.sub,
          fieldPath,
          originalValue: originalValue || null,
          correctedValue,
          note: note || null,
          createdAt: now,
        }, claims.sub),
      });
    },
  );
}
