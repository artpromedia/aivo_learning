/**
 * Brain-Clone review gate (PROMPT 3 — clone review surfaces).
 *
 * The human-in-the-loop teach gate lives in `brain_states.approval_status`: only `approved|amended`
 * may drive instruction (enforced by the orchestrator's teach gate). These two actions are the ONLY
 * way the gate moves, and both are snapshotted, audited, and announced on the event spine:
 *
 *   • regenerateBrainClone — rebuilds from the latest assessment/IEP and RETURNS THE CLONE TO REVIEW
 *     (status → pending_parent_review). It never silently applies: a human must re-approve before the
 *     clone can teach again. This is the LearnerProfile "Regenerate" affordance.
 *   • approveBrainClone — the parental-consent gate: status → approved (teach-ready). This is the
 *     onboarding BrainReview "Approve & create Virtual Brain" step.
 *
 * Parent/caregiver are scoped to learners they guard (assertCanReadLearner); cross-guardian writes are
 * refused. Every read/write is audit-logged (FERPA).
 */
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { mirrorCommittedEvents, publish, runWithDeferredOutbox } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { syncBrainApprovalToFamilySvc } from "./approvalSync";
import { hasActiveConsent } from "../compliance/consent";
import {
  readParentBrainDecision,
  sameParentBrainDecision,
  type BrainReviewRevision,
  type ParentBrainDecision,
  type ParentBrainDecisionReceipt,
} from "@/lib/brain-clone/parent-decision";
import {
  brainCanonicalWritesEnabled,
  CanonicalBrainWriteError,
  canonicalParentBrainDecision,
  canonicalParentBrainReview,
  canonicalRequestRebuild,
} from "./canonicalWrites";
import {
  CanonicalProfileUnavailableError,
  canonicalProfileRequiredInEnv,
  cloneFieldsFromRevision,
  fetchApprovedProfileRevisionStrict,
} from "./profileRevision";

/** Only an approved/amended clone may teach — mirrors the orchestrator teach gate. */
const TEACH_READY = new Set(["approved", "amended"]);

export interface BrainCloneState {
  learnerId: string;
  approvalStatus: string;
  version: number;
  /** true when the clone is back in review and may NOT teach (gate closed). */
  inReview: boolean;
}

function toState(learnerId: string, row: s.BrainState): BrainCloneState {
  return { learnerId, approvalStatus: row.approvalStatus, version: row.version, inReview: !TEACH_READY.has(row.approvalStatus) };
}

async function loadClone(db: Db, actor: Actor, learnerId: string, lock = false): Promise<s.BrainState | undefined> {
  const rows = db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, actor.tenantId), eq(s.brainStates.learnerId, learnerId)))
    .orderBy(desc(s.brainStates.version), desc(s.brainStates.updatedAt), desc(s.brainStates.id))
    .limit(1);
  const [row] = lock ? await rows.for("update") : await rows;
  return row;
}

/** Read the current review state of a learner's Brain Clone (drives the real approval badge). */
export async function getBrainCloneState(db: Db, actor: Actor, learnerId: string, canonicalRead = false): Promise<BrainCloneState | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  if (canonicalRead && actor.role === "parent" && brainCanonicalWritesEnabled()) {
    try {
      const { row, revision } = await canonicalParentBrainReview(learnerId, actor.tenantId);
      const approvalStatus = row.approval_status;
      if (typeof approvalStatus !== "string") throw new CanonicalBrainWriteError("review", "invalid_response");
      return { learnerId, approvalStatus, version: revision.brainVersion, inReview: !TEACH_READY.has(approvalStatus) };
    } catch (error) {
      if (error instanceof CanonicalBrainWriteError && error.status === 404) return null;
      throw error;
    }
  }
  const row = await loadClone(db, actor, learnerId);
  if (!row) return null;
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "view_brain_clone", resource: `brain/${learnerId}`, subjectId: learnerId });
  return toState(learnerId, row);
}

/**
 * Regenerate the clone → returns it to review (teach gate CLOSES). Never
 * silently applies. ADR 0009 §6: regeneration RE-DERIVES the clone's profile
 * contents from the latest APPROVED learner-adaptive-profile revision (when
 * one exists) — accommodations, sensory/access supports, evidence-coverage
 * confidence, and the revision pin — so an approved revision change actually
 * flows into the brain instead of only flipping status/version.
 */
export async function regenerateBrainClone(db: Db, actor: Actor, learnerId: string, note?: string): Promise<BrainCloneState> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const row = await loadClone(db, actor, learnerId);
  if (!row) throw new Error("brain_clone_not_found");

  // Canonical-writes cutover (GL-A1-5, ADR 0012 step 3): the rebuild request
  // goes to brain-svc FIRST and is authoritative — it walks the real
  // consent/readiness gates and the rebuilt brain is born
  // pending_parent_review. A canonical failure fails the action (fail-closed:
  // the local row is never advanced ahead of the canonical store). The local
  // update below then only MIRRORS review state for the UI.
  if (brainCanonicalWritesEnabled()) {
    await canonicalRequestRebuild(learnerId, (note ?? "").trim().slice(0, 2000) || undefined);
  }

  const parentNote = (note ?? "").trim().slice(0, 2000) || undefined;
  const version = row.version + 1;

  // Consume the approved revision's contents. An UNAVAILABLE canonical store
  // is a typed refusal in production — never a silent rebuild from legacy
  // local inputs; in dev/self-contained topologies the rebuild proceeds on
  // the existing fields (revision genuinely absent behaves the same in every
  // environment: nothing to refresh from, keep existing fields).
  const fetched = await fetchApprovedProfileRevisionStrict(learnerId);
  if (!fetched.ok && canonicalProfileRequiredInEnv()) {
    throw new CanonicalProfileUnavailableError(fetched.reason);
  }
  const revision = fetched.ok ? fetched.revision : null;
  const revisionFields = revision ? cloneFieldsFromRevision(revision) : null;
  const refreshed = revisionFields
    ? {
        accommodations: revisionFields.accommodations,
        sensoryProfile: revisionFields.sensoryProfile,
        confidence: revisionFields.confidence,
        learningProfileRevisionId: revisionFields.learningProfileRevisionId,
        learningProfileVersion: revisionFields.learningProfileVersion,
        bundleSnapshotId: revisionFields.bundleSnapshotId,
      }
    : {};

  await db
    .update(s.brainStates)
    .set({ approvalStatus: "pending_parent_review", version, ...refreshed, updatedAt: new Date() })
    .where(eq(s.brainStates.id, row.id));
  // append-only version history so the prior generation is recoverable / auditable.
  // A parent adjustment note is persisted here (durable, not discarded) so the
  // regenerating review can act on the parent's input.
  await db.insert(s.brainStateSnapshots).values({
    tenantId: actor.tenantId, learnerId, trigger: parentNote ? "parent_adjustment" : "rebaseline",
    snapshot: { ...row, version, approvalStatus: "pending_parent_review", ...refreshed, ...(parentNote ? { parentNote } : {}) },
  });
  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "regenerate_brain_clone",
    resource: `brain/${learnerId}`, subjectId: learnerId,
    details: {
      ...(parentNote ? { hasParentNote: true } : {}),
      ...(revisionFields ? { learningProfileRevisionId: revisionFields.learningProfileRevisionId, learningProfileVersion: revisionFields.learningProfileVersion } : {}),
    },
  });
  await publish(db, { type: EVENTS.CLONE_REGENERATED, tenantId: actor.tenantId, subjectId: learnerId, source: "brain", payload: { learnerId, approvalStatus: "pending_parent_review", version } });

  return { learnerId, approvalStatus: "pending_parent_review", version, inReview: true };
}

/**
 * Propagate the parent approval that JUST happened here to the SHARED services
 * DB (family-svc upsert) so learning-svc's teach gates open in the
 * microservices topology. Best-effort + topology-aware: a no-op when
 * FAMILY_SVC_URL is unset (self-contained topology) and never fails the
 * web-local approval — the parent's decision is already durably recorded.
 */
async function propagateApprovalToServices(learnerId: string, row: s.BrainState): Promise<void> {
  try {
    const result = await syncBrainApprovalToFamilySvc({
      learnerId,
      approvalStatus: "approved",
      functioningLevel: row.functioningLevel,
      masteryLevels: (row.masteryLevels ?? {}) as Record<string, unknown>,
    });
    if (!result.synced && result.reason !== "service_unconfigured") {
      console.warn(`[brain] shared-DB approval sync skipped/failed for ${learnerId}: ${result.reason}`);
    }
  } catch (err) {
    console.warn(`[brain] shared-DB approval sync errored for ${learnerId}:`, err);
  }
}

export function brainReviewRevision(row: s.BrainState): BrainReviewRevision {
  return {
    brainId: row.id,
    brainVersion: row.version,
    profileRevisionId: row.learningProfileRevisionId,
    profileVersion: row.learningProfileVersion,
  };
}

export class BrainDecisionConflict extends Error {}

/** Record one versioned decision and return its durable receipt. */
export async function approveBrainClone(
  db: Db, actor: Actor, learnerId: string, input?: ParentBrainDecision,
): Promise<ParentBrainDecisionReceipt> {
  if (actor.role !== "parent" || !(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const decision = readParentBrainDecision(input);
  if (!decision) throw new BrainDecisionConflict("invalid_brain_decision");

  if (brainCanonicalWritesEnabled()) {
    // The canonical receipt is the write result and the only confirmation.
    const receipt = await canonicalParentBrainDecision(learnerId, decision);
    try {
      // Only reconcile an equivalent, still-pending mirror. A rebuild may
      // already have changed the local row while the canonical request ran.
      const newest = db.select({ id: s.brainStates.id }).from(s.brainStates)
        .where(and(eq(s.brainStates.tenantId, actor.tenantId), eq(s.brainStates.learnerId, learnerId)))
        .orderBy(desc(s.brainStates.version), desc(s.brainStates.updatedAt), desc(s.brainStates.id)).limit(1);
      await db.update(s.brainStates)
        .set({ approvalStatus: receipt.decision, version: receipt.version, updatedAt: new Date() })
        .where(and(
          sql`${s.brainStates.id} = (${newest})`,
          eq(s.brainStates.approvalStatus, "pending_parent_review"),
          eq(s.brainStates.version, receipt.revision.brainVersion),
          sql`${s.brainStates.learningProfileRevisionId} IS NOT DISTINCT FROM ${receipt.revision.profileRevisionId}`,
          sql`${s.brainStates.learningProfileVersion} IS NOT DISTINCT FROM ${receipt.revision.profileVersion}`,
        ));
    } catch {
      console.warn("[brain] Canonical decision committed before local reconciliation");
    }
    return receipt;
  }

  const { result, committed } = await runWithDeferredOutbox(() => db.transaction(async (transaction) => {
    const tx = transaction as unknown as Db;
    const row = await loadClone(tx, actor, learnerId, true);
    if (!row) {
      await appendAudit(tx, {
        tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
        action: "approve_brain_clone_refused", resource: `brain/${learnerId}`, subjectId: learnerId,
        details: { reason: "no_clone_built" },
      });
      return null;
    }
    const [prior] = await tx.select({ snapshot: s.brainStateSnapshots.snapshot })
      .from(s.brainStateSnapshots)
      .where(and(
        eq(s.brainStateSnapshots.tenantId, actor.tenantId),
        eq(s.brainStateSnapshots.learnerId, learnerId),
        sql`${s.brainStateSnapshots.snapshot} ->> 'decisionActorId' = ${actor.id}`,
        sql`${s.brainStateSnapshots.snapshot} -> 'decisionReceipt' -> 'revision' ->> 'brainId' = ${decision.revision.brainId}`,
        sql`${s.brainStateSnapshots.snapshot} -> 'decisionReceipt' -> 'revision' ->> 'brainVersion' = ${String(decision.revision.brainVersion)}`,
      )).limit(1);
    const saved = (prior?.snapshot as { decisionReceipt?: ParentBrainDecisionReceipt } | undefined)?.decisionReceipt;
    if (saved && sameParentBrainDecision(saved, decision)) {
      return { receipt: saved, row, sync: row.approvalStatus === "approved" && row.version === saved.version };
    }

    const reviewed = decision.revision;
    if (row.approvalStatus !== "pending_parent_review" ||
        row.id !== reviewed.brainId || row.version !== reviewed.brainVersion ||
        row.learningProfileRevisionId !== reviewed.profileRevisionId ||
        row.learningProfileVersion !== reviewed.profileVersion) {
      throw new BrainDecisionConflict("stale_brain_review");
    }
    const fetched = await fetchApprovedProfileRevisionStrict(learnerId);
    if (!fetched.ok && canonicalProfileRequiredInEnv()) throw new CanonicalProfileUnavailableError(fetched.reason);
    if (fetched.ok && ((fetched.revision?.id ?? null) !== reviewed.profileRevisionId ||
        (fetched.revision?.profileVersion ?? null) !== reviewed.profileVersion)) {
      throw new BrainDecisionConflict("stale_profile_revision");
    }
    if (decision.decision === "approved" && !(await hasActiveConsent(tx, actor.tenantId, learnerId))) {
      throw new BrainDecisionConflict("active_guardian_consent_required");
    }

    const receipt: ParentBrainDecisionReceipt = {
      ...decision, id: crypto.randomUUID(), learnerId, version: row.version + 1,
    };
    const approvalStatus = decision.decision;
    await tx.update(s.brainStates)
      .set({ approvalStatus, version: receipt.version, updatedAt: new Date() })
      .where(eq(s.brainStates.id, row.id));
    await tx.insert(s.brainStateSnapshots).values({
      tenantId: actor.tenantId, learnerId, trigger: approvalStatus === "approved" ? "parent_approved" : "parent_declined",
      snapshot: { ...row, approvalStatus, version: receipt.version, decisionReceipt: receipt, decisionActorId: actor.id },
    });
    await appendAudit(tx, {
      tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
      action: approvalStatus === "approved" ? "approve_brain_clone" : "decline_brain_clone",
      resource: `brain/${learnerId}`, subjectId: learnerId, details: { decisionReceipt: receipt },
    });
    if (approvalStatus === "approved") {
      await publish(tx, {
        type: EVENTS.CLONE_APPROVED, tenantId: actor.tenantId, subjectId: learnerId, source: "brain",
        payload: { learnerId, approvalStatus, version: receipt.version,
          learningProfileRevisionId: reviewed.profileRevisionId, learningProfileVersion: reviewed.profileVersion },
      });
    }
    return { receipt, row, sync: approvalStatus === "approved" };
  }));

  if (!result) throw new Error("brain_clone_not_built");
  // The web-only topology retains its existing shared-service compatibility sync.
  await mirrorCommittedEvents(db, committed);
  if (result.sync) {
    await propagateApprovalToServices(learnerId, result.row);
  }
  return result.receipt;
}
