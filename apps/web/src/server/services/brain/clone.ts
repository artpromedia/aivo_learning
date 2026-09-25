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
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { syncBrainApprovalToFamilySvc } from "./approvalSync";
import {
  brainCanonicalWritesEnabled,
  canonicalApproveBrain,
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

/**
 * THE governing Brain Clone for a learner: the newest TEACH-READY
 * (approved | amended — the teach gate's own set) row, ordered by version,
 * then updatedAt, then id, so the answer is deterministic however many rows
 * a learner has. A clone back in review (pending_parent_review) or declined
 * never governs and is never served as if it did. Null when no teach-ready
 * clone exists. Tenant-scoped.
 */
export async function governingBrainState(db: Db, tenantId: string, learnerId: string): Promise<s.BrainState | null> {
  const [row] = await db
    .select()
    .from(s.brainStates)
    .where(
      and(
        eq(s.brainStates.tenantId, tenantId),
        eq(s.brainStates.learnerId, learnerId),
        inArray(s.brainStates.approvalStatus, [...TEACH_READY]),
      ),
    )
    .orderBy(desc(s.brainStates.version), desc(s.brainStates.updatedAt), desc(s.brainStates.id))
    .limit(1);
  return row ?? null;
}

function toState(learnerId: string, row: s.BrainState): BrainCloneState {
  return { learnerId, approvalStatus: row.approvalStatus, version: row.version, inReview: !TEACH_READY.has(row.approvalStatus) };
}

async function loadClone(db: Db, actor: Actor, learnerId: string): Promise<s.BrainState | undefined> {
  const [row] = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, actor.tenantId), eq(s.brainStates.learnerId, learnerId)));
  return row;
}

/** Read the current review state of a learner's Brain Clone (drives the real approval badge). */
export async function getBrainCloneState(db: Db, actor: Actor, learnerId: string): Promise<BrainCloneState | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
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
    await canonicalRequestRebuild(learnerId);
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

/**
 * Approve the clone → teach-ready (the parental-consent gate).
 *
 * REFUSES when no clone has been built (P0 — AIVO-P0-04). This used to insert a
 * brand-new row with `approvalStatus: "approved"` and an empty profile, on the
 * reasoning that a new learner has no row yet and the profile is "filled in
 * later". That opened the teach gate with no proof any valid clone revision was
 * ever generated: no functioning level, no mastery, no accommodations, no
 * source baseline, no profile revision — an approved empty shell. Worse, it was
 * indistinguishable downstream from a real approved clone, and readiness then
 * reported every prerequisite satisfied purely because the row existed.
 *
 * A clone is built by cloneEvents.buildCloneIfReady (born pending_parent_review,
 * with provenance), triggered by baseline completion and by the consent grant —
 * and the brain-review flow grants consent immediately BEFORE calling approve,
 * so the row exists by then in the normal path. When it genuinely does not, the
 * honest answer is an explicit error the UI can act on, not a fabricated clone.
 */
export async function approveBrainClone(db: Db, actor: Actor, learnerId: string): Promise<BrainCloneState> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) throw new Error("forbidden");
  const row = await loadClone(db, actor, learnerId);
  if (!row) {
    await appendAudit(db, {
      tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
      action: "approve_brain_clone_refused", resource: `brain/${learnerId}`, subjectId: learnerId,
      details: { reason: "no_clone_built" },
    });
    throw new Error("brain_clone_not_built");
  }

  // Canonical-writes cutover (GL-A1-5, ADR 0012 step 3): the approval is
  // recorded in brain-svc FIRST and is authoritative — consent + RAI are
  // asserted on the canonical contract, brain-svc re-verifies parent access,
  // snapshots, and emits the hash-chained BRAIN_APPROVED audit event. A
  // canonical failure fails the web approval (fail-closed: the local row
  // never flips ahead of the canonical store, so the two cannot diverge).
  // The retired family-svc approval-sync is NOT called on this path — that
  // route answers 410 under the same flag (GL-A1-6's retirement lever).
  const canonical = brainCanonicalWritesEnabled();
  if (canonical) {
    await canonicalApproveBrain(learnerId);
  }

  // PIN THE EXACT PROFILE REVISION AT APPROVAL (WS6). The parent is
  // approving instruction governed by a specific canonical revision — the
  // approval row must say WHICH one, so a later revision closes the teach
  // gate until re-review instead of inheriting a stale approval. An
  // unavailable canonical store is a typed refusal in production (the gate
  // stays closed rather than approving against unknown state); dev keeps
  // the legacy no-revision path for the self-contained topology.
  const fetched = await fetchApprovedProfileRevisionStrict(learnerId);
  if (!fetched.ok && canonicalProfileRequiredInEnv()) {
    throw new CanonicalProfileUnavailableError(fetched.reason);
  }
  const approvedRevision = fetched.ok ? fetched.revision : null;
  const pin = approvedRevision
    ? {
        learningProfileRevisionId: approvedRevision.id,
        learningProfileVersion: approvedRevision.profileVersion,
        ...(approvedRevision.bundleSnapshotId ? { bundleSnapshotId: approvedRevision.bundleSnapshotId } : {}),
      }
    : {};

  await db
    .update(s.brainStates)
    .set({ approvalStatus: "approved", ...pin, updatedAt: new Date() })
    .where(eq(s.brainStates.id, row.id));
  await db.insert(s.brainStateSnapshots).values({
    tenantId: actor.tenantId, learnerId, trigger: "parent_approved",
    snapshot: { ...row, approvalStatus: "approved", ...pin },
  });
  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "approve_brain_clone",
    resource: `brain/${learnerId}`, subjectId: learnerId,
    details: {
      ...(canonical ? { canonicalWriter: "brain-svc" } : {}),
      ...(approvedRevision
        ? { learningProfileRevisionId: approvedRevision.id, learningProfileVersion: approvedRevision.profileVersion }
        : { canonicalRevision: fetched.ok ? "none" : `unavailable:${(fetched as { reason: string }).reason}` }),
    },
  });
  await publish(db, { type: EVENTS.CLONE_APPROVED, tenantId: actor.tenantId, subjectId: learnerId, source: "brain", payload: { learnerId, approvalStatus: "approved", version: row.version, ...(approvedRevision ? { learningProfileRevisionId: approvedRevision.id, learningProfileVersion: approvedRevision.profileVersion } : {}) } });
  if (!canonical) {
    await propagateApprovalToServices(learnerId, row);
  }

  return { learnerId, approvalStatus: "approved", version: row.version, inReview: false };
}
