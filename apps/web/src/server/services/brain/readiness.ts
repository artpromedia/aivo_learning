/**
 * Brain Clone readiness (server) — derives the authoritative ReadinessReport for a learner.
 *
 * The durable brain-state row is the source of truth once a build has happened: its existence proves
 * the required evidence was present, and its approval_status maps onto the Brain Clone state machine.
 * Before a build exists we report `awaiting_required_inputs` with plain-language blockers rather than
 * guessing — richer pre-build signals (assessment-svc / consent / optional contributors) are wired in
 * docs/brain-clone-state-machine.md §"Pre-build readiness".
 *
 * Mirrors the access + audit pattern of services/brain/clone.ts (FERPA: every read is scoped + logged).
 */

import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { evaluateReadiness, type CloneStatus, type ReadinessReport } from "@/lib/brain-clone";

/** Map the brain_states.approval_status onto the durable Brain Clone state machine. */
function mapApprovalStatus(approvalStatus: string): CloneStatus {
  switch (approvalStatus) {
    case "approved":
      return "approved";
    case "amended":
      return "amended";
    case "declined":
      return "review_required";
    case "pending_parent_review":
    default:
      return "review_required";
  }
}

/**
 * Read the readiness for a learner's Brain Clone. Returns null when the actor may not read the
 * learner (the route surfaces this as an error without leaking existence).
 */
export async function getBrainCloneReadiness(
  db: Db,
  actor: Actor,
  learnerId: string,
): Promise<ReadinessReport | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;

  const [row] = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, actor.tenantId), eq(s.brainStates.learnerId, learnerId)));

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "view_brain_clone_readiness",
    resource: `brain/${learnerId}`,
    subjectId: learnerId,
  });

  if (!row) {
    // No durable profile yet — we cannot assert the required evidence is complete.
    return evaluateReadiness({
      learnerId,
      parentAssessmentSubmitted: false,
      learnerBaselineComplete: false,
      consentPresent: false,
    });
  }

  // A built profile exists → required evidence was necessarily present to produce it.
  return evaluateReadiness({
    learnerId,
    parentAssessmentSubmitted: true,
    learnerBaselineComplete: true,
    consentPresent: true,
    jobStatus: mapApprovalStatus(row.approvalStatus),
  });
}
