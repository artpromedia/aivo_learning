/**
 * Brain Clone readiness (server) — derives the authoritative ReadinessReport for a learner.
 *
 * READS THE EVIDENCE STORES (P0 — AIVO-P0-04). This used to infer every
 * prerequisite from whether a brain_states row existed:
 *
 *   no row  → parentAssessment=false, baseline=false, consent=false  (all blocked)
 *   any row → parentAssessment=true,  baseline=true,  consent=true   (all satisfied)
 *
 * Row existence proved none of that. A clone built through a fallback path, or
 * (before the sibling fix in clone.ts) conjured by approving a learner with no
 * clone at all, reported "parent assessment complete, baseline complete,
 * consent on file" to the parent-facing readiness surface without a single one
 * of those records existing. In the other direction, a learner who HAD
 * completed everything but whose build had not run yet was told all three were
 * missing. The report was a restatement of one boolean.
 *
 * Each prerequisite is now a real query against the store that owns it:
 *   parent assessment → learner_assessments (submitted)
 *   learner baseline  → learner_baselines
 *   consent           → consents (active)
 * All three are tenant-scoped. The brain_states row still supplies the job
 * status once a build exists, which is the one thing it does attest to.
 *
 * Mirrors the access + audit pattern of services/brain/clone.ts (FERPA: every read is scoped + logged).
 */

import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import {
  CLONE_STATUSES,
  IN_FLIGHT_STATUSES,
  evaluateReadiness,
  type CloneStatus,
  type ReadinessReport,
} from "@/lib/brain-clone";
import { fetchLatestCloneJobStatus } from "./canonicalWrites";
import { fetchApprovedProfileRevision, fetchLatestRevisionReviewStatus } from "./profileRevision";
import { fetchCareTeamReadiness } from "./careTeam";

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
 * J4: combine the live brain-svc job status with the brain's approval state.
 * A running or failed (re)build is shown as it is — a failed build no longer
 * reads as "ready to build" — while an approved brain stays approved unless a
 * rebuild is actually running.
 */
export function cloneStatusFor(
  approvalStatus: string | null | undefined,
  jobStatus: string | null | undefined,
): CloneStatus | undefined {
  const job = (CLONE_STATUSES as readonly string[]).includes(jobStatus ?? "")
    ? (jobStatus as CloneStatus)
    : null;
  const teachReady = approvalStatus === "approved" || approvalStatus === "amended";
  if (job && IN_FLIGHT_STATUSES.includes(job)) return job;
  if (job === "failed" && !teachReady) return job;
  if (approvalStatus) return mapApprovalStatus(approvalStatus);
  if (job === "awaiting_required_inputs") return job;
  return undefined;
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
  if (!(await assertCanReadLearner(db, actor, learnerId))) {
    // A local-roster miss is NOT proof of no relationship: production
    // learners can exist only in family-svc (the roster route adapts its
    // canonical list for exactly this case). For guardian roles, verify
    // guardianship canonically and proceed — every read below is keyed by
    // learnerId+tenantId and simply answers "not yet" from empty local
    // stores, while the baseline truth comes from assessment-svc's canonical
    // revision. Anything else stays a fail-closed null.
    const guardianRole = actor.role === "parent" || actor.role === "caregiver";
    if (!guardianRole) return null;
    const { verifyFamilyGuardianship } = await import(
      "../family/family-guardianship"
    );
    if (!(await verifyFamilyGuardianship(actor, learnerId))) return null;
  }

  const tenantId = actor.tenantId;

  // Each prerequisite from the store that owns it — never inferred from the
  // existence of the clone row. All tenant-scoped.
  const [row] = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, learnerId)));

  // The PARENT-assessment prerequisite is satisfied only by a parent-attributed
  // submission (DEF-15): a caregiver / teacher / therapist row must never flip
  // it. `respondentRole = 'parent'` is also the verifiedEducationDecisionAuthority
  // semantics — caregivers do NOT hold education decision authority here.
  const [parentAssessment] = await db
    .select({ id: s.learnerAssessments.id })
    .from(s.learnerAssessments)
    .where(
      and(
        eq(s.learnerAssessments.tenantId, tenantId),
        eq(s.learnerAssessments.learnerId, learnerId),
        eq(s.learnerAssessments.respondentRole, "parent"),
        eq(s.learnerAssessments.submitted, true),
      ),
    )
    .limit(1);

  // Baseline completeness has TWO legitimate sources, one per topology:
  // the web-local learner_baselines row (self-contained topology), and the
  // canonical adaptive-profile revision in assessment-svc (microservices
  // topology — the adaptive finalize writes ONLY the canonical stores, so
  // without this check an adaptive-baseline learner was reported
  // baseline-incomplete forever). fetchApprovedProfileRevision never throws
  // and returns null when assessment-svc is unconfigured.
  const [baseline] = await db
    .select({ id: s.learnerBaselines.id })
    .from(s.learnerBaselines)
    .where(
      and(eq(s.learnerBaselines.tenantId, tenantId), eq(s.learnerBaselines.learnerId, learnerId)),
    )
    .limit(1);
  const canonicalRevision = baseline ? null : await fetchApprovedProfileRevision(learnerId);
  // No local row and no APPROVED revision: the baseline may still be
  // FINALIZED with its synthesized revision awaiting human review
  // (pending_review). That is "done, review pending" — reporting it as
  // not-taken sends parents back into the runner for a duplicate session.
  const latestReviewStatus =
    baseline || canonicalRevision ? null : await fetchLatestRevisionReviewStatus(learnerId);

  // Care-team contributions come from the CANONICAL assessment-svc readiness
  // projection (ADR 0014) — contributor rows + which contribution types the
  // active requirement policy makes REQUIRED. When the service is configured
  // but unreachable this FAILS CLOSED (requiredContributionsUnavailable blocks
  // the build) rather than silently dropping requirements (DEF-14).
  const careTeam = await fetchCareTeamReadiness(learnerId);

  const [consent] = await db
    .select({ id: s.consents.id })
    .from(s.consents)
    .where(
      and(
        eq(s.consents.tenantId, tenantId),
        eq(s.consents.learnerId, learnerId),
        eq(s.consents.status, "active"),
      ),
    )
    .limit(1);

  const jobStatus = cloneStatusFor(row?.approvalStatus ?? null, await fetchLatestCloneJobStatus(learnerId));

  await appendAudit(db, {
    tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "view_brain_clone_readiness",
    resource: `brain/${learnerId}`,
    subjectId: learnerId,
  });

  return evaluateReadiness({
    learnerId,
    parentAssessmentSubmitted: Boolean(parentAssessment),
    learnerBaselineComplete: Boolean(baseline) || canonicalRevision !== null,
    learnerBaselineAwaitingReview: latestReviewStatus === "pending_review",
    consentPresent: Boolean(consent),
    contributors: careTeam.contributors,
    requiredContributions: careTeam.requiredContributions,
    requiredContributionsUnavailable: careTeam.status === "unavailable",
    // Only a real build (a brain row or a brain-svc job) carries a job status;
    // otherwise the report stays in its pre-build state driven by the
    // prerequisites above.
    ...(jobStatus ? { jobStatus } : {}),
  });
}
