/**
 * Web-local learner plan/subject reads (self-contained topology).
 *
 * billing-svc is the canonical source for per-learner plan state; when it is not configured the
 * local BFF serves the SAME shapes from `learner_plan_assignments` — the durable entitlement the
 * `billing.plan.activated` chain (services/billing/learnerPlans.ts) maintains from real, webhook-
 * confirmed payments. No fabricated state: a learner without an active assignment is truthfully on
 * the Free plan.
 */
import { and, arrayContains, eq } from "drizzle-orm";
import {
  BASELINE_CONSUMER_OFFER_VERSION,
  displayPriceForOffer,
  isConsumerPlanId as isBillingConsumerPlanId,
  offerTermsFor,
  planDefinitionForOffer,
  resolveAcquisitionOfferVersion,
  resolveOfferVersion,
} from "@aivo/billing-entitlements";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { isAdmin } from "../../core/rbac";
import type { LearnerPlanInfo, LearnerSubjectsInfo } from "@/lib/contracts/types";
import {
  LOCAL_PLAN_CATALOG,
  PRO_SELECTABLE_SUBJECTS,
  isConsumerPlanId,
  subjectNameFor,
  type ConsumerPlanId,
} from "./localPlanCatalog";

function safeAcquisitionOfferVersion(): string {
  try {
    return resolveAcquisitionOfferVersion(process.env);
  } catch {
    return BASELINE_CONSUMER_OFFER_VERSION;
  }
}

/**
 * Resolve + authorize the caller against a learner in the local roster. Admin roles see any
 * learner in their tenant; everyone else must be a listed guardian. Returns null when out of scope
 * (callers answer 404 — existence is not revealed).
 */
export async function scopeLocalLearner(db: Db, actor: Actor, learnerId: string): Promise<{ id: string } | null> {
  const conditions = [eq(s.learners.id, learnerId), eq(s.learners.tenantId, actor.tenantId)];
  if (actor.role === "learner") {
    // F-15 learner-self branch: a learner reads only their own record.
    if (actor.id !== learnerId) return null;
  } else if (!isAdmin(actor.role)) {
    conditions.push(arrayContains(s.learners.guardianIds, [actor.id]));
  }
  const [row] = await db
    .select({ id: s.learners.id })
    .from(s.learners)
    .where(and(...conditions))
    .limit(1);
  return row ?? null;
}

export async function loadLocalAssignment(
  db: Db,
  tenantId: string,
  learnerId: string,
): Promise<s.LearnerPlanAssignmentRow | null> {
  const [row] = await db
    .select()
    .from(s.learnerPlanAssignments)
    .where(and(eq(s.learnerPlanAssignments.tenantId, tenantId), eq(s.learnerPlanAssignments.learnerId, learnerId)))
    .limit(1);
  return row ?? null;
}

function effectivePlanId(assignment: s.LearnerPlanAssignmentRow | null): ConsumerPlanId {
  if (assignment && assignment.status === "active" && isConsumerPlanId(assignment.planId)) {
    return assignment.planId;
  }
  return "free";
}

function sponsorshipFor(planId: ConsumerPlanId): "free" | "consumer" | "enterprise" {
  if (planId === "free") return "free";
  if (planId === "enterprise") return "enterprise";
  return "consumer";
}

/** Compose the canonical LearnerPlanInfo from the local assignment (Free when none). */
export function toLearnerPlanInfo(
  learnerId: string,
  assignment: (s.LearnerPlanAssignmentRow & { planVersion?: string | null }) | null,
): LearnerPlanInfo {
  const planId = effectivePlanId(assignment);
  const fromAssignment = assignment != null && planId !== "free";
  const resolved = resolveOfferVersion({
    planId,
    storedVersion: fromAssignment ? (assignment.planVersion ?? null) : null,
    acquisitionVersion: safeAcquisitionOfferVersion(),
  });
  const def = planDefinitionForOffer(planId, resolved.version);
  const terms = isBillingConsumerPlanId(planId) ? offerTermsFor(planId, resolved.version) : null;
  return {
    learnerId,
    planId,
    planVersion: resolved.version,
    offerVersion: resolved.version,
    offerVersionBasis: resolved.basis,
    needsReconciliation: resolved.needsReconciliation,
    displayName: def.displayName,
    priceLabel: displayPriceForOffer(planId, resolved.version),
    amountCents: def.amountCents,
    sponsorshipType: sponsorshipFor(planId),
    // Read the STORED status when the assignment drives the plan; only the
    // Free fallback (no entitling row) defaults to "active". A canceled paid
    // assignment collapses to Free above, so it reports Free/active — truth.
    status: fromAssignment ? assignment!.status : "active",
    source: fromAssignment ? "assignment" : "none",
    // The local assignment row has no pending-cancellation or period-end
    // columns (billing-svc owns those); absent values stay honest defaults.
    cancelAtPeriodEnd: false,
    currentPeriodEnd: null,
    selectedSubjects: fromAssignment && planId === "pro" ? assignment!.selectedSubjects : [],
    selectableSubjectLimit: def.selectableSubjectLimit,
    collaborationLimits: { ...def.collaborationLimits },
    homeworkHelper: terms ? { ...terms.homeworkHelper } : null,
    parentIepReport: terms ? { ...terms.parentIepReport } : null,
  };
}

/** Compose the canonical LearnerSubjectsInfo from the local assignment. */
export function toLearnerSubjectsInfo(
  learnerId: string,
  assignment: s.LearnerPlanAssignmentRow | null,
): LearnerSubjectsInfo {
  const planId = effectivePlanId(assignment);
  const limit = LOCAL_PLAN_CATALOG[planId].selectableSubjectLimit;
  const selected = planId === "pro" && assignment ? assignment.selectedSubjects : [];
  return {
    learnerId,
    planId,
    selectableSubjectLimit: limit,
    selectedSubjects: selected.map((id) => ({ id, name: subjectNameFor(id) })),
    remainingSelections: Math.max(0, limit - selected.length),
    eligibleSubjects: PRO_SELECTABLE_SUBJECTS.map((sub) => ({ id: sub.id, name: sub.name })),
  };
}
