/**
 * Resolve a learner's effective plan from the database.
 *
 * One implementation, shared by learning-svc, tutor-svc, and billing-svc so
 * every service answers "what plan is this learner on?" identically:
 *   per-learner assignment → tenant subscription (single-learner tenants
 *   only) → Free.
 *
 * Subscriptions are strictly PER LEARNER: one subscription covers exactly
 * one learner, never two, and a parent may hold any number of per-learner
 * subscriptions. A learner with NO assignment and NO applicable tenant
 * subscription row is on the Free plan (Sage + Nova, 60 pooled
 * minutes/week) — absence of billing records is the Free tier, never
 * "no access".
 */

import { and, desc, eq } from "drizzle-orm";
import {
  learnerPlanAssignments,
  learnerSubjectSelections,
  learners,
  subscriptions,
} from "@aivo/db";
import {
  normalizeStoredPlan,
  isSubjectId,
  PLAN_CATALOG,
  type PlanId,
  type SubjectId,
  type SubscriptionStatus,
} from "@aivo/billing-entitlements";

const ACTIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];

export interface EffectivePlan {
  planId: PlanId;
  planVersion: string;
  storedPlan: string | null;
  status: string;
  sponsorshipType: "free" | "consumer" | "enterprise";
  selectedSubjects: SubjectId[];
  source: "assignment" | "tenant" | "none";
}

const VALID_STATUSES = new Set([
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "canceled",
  "incomplete",
  "incomplete_expired",
  "paused",
  "inactive",
]);

export function toSubscriptionStatus(raw: string): SubscriptionStatus | "missing" {
  const s = (raw ?? "").toLowerCase();
  if (s === "cancelled") return "canceled";
  // Stripe's paused state (trial ended without a card) is not an active
  // subscription — the resolver treats it as inactive → Free floor.
  if (s === "paused") return "inactive";
  return (VALID_STATUSES.has(s) ? s : "inactive") as SubscriptionStatus;
}

async function loadActiveSelections(db: any, learnerId: string): Promise<SubjectId[]> {
  const rows = await db
    .select({ subjectId: learnerSubjectSelections.subjectId })
    .from(learnerSubjectSelections)
    .where(
      and(
        eq(learnerSubjectSelections.learnerId, learnerId),
        eq(learnerSubjectSelections.status, "active"),
      ),
    );
  const out: SubjectId[] = [];
  for (const r of rows) if (isSubjectId(r.subjectId)) out.push(r.subjectId);
  return out;
}

/**
 * The learner's effective plan: per-learner assignment, else the tenant
 * subscription (grandfathered all-access), else Free.
 */
export async function loadLearnerPlan(
  db: any,
  learnerId: string,
  tenantId: string | null,
): Promise<EffectivePlan> {
  const selectedSubjects = await loadActiveSelections(db, learnerId);

  const [assignment] = await db
    .select()
    .from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, learnerId))
    .orderBy(desc(learnerPlanAssignments.createdAt))
    .limit(1);
  if (assignment && ACTIVE_ASSIGNMENT_STATUSES.includes(assignment.status)) {
    return {
      planId: assignment.planId as PlanId,
      planVersion: assignment.planVersion,
      storedPlan: assignment.planId,
      status: assignment.status,
      sponsorshipType: (assignment.sponsorshipType ?? "consumer") as EffectivePlan["sponsorshipType"],
      selectedSubjects,
      source: "assignment",
    };
  }

  // Tenant fallback (legacy/grandfathered) — but never in a way that lets
  // ONE subscription cover TWO learners. Subscriptions are strictly per
  // learner, so the fallback only applies while sharing is structurally
  // impossible: 0 learner rows for the tenant (district/pilot rosters that
  // live elsewhere), or exactly 1 and it is this learner. With 2+ learners,
  // unassigned learners resolve to Free instead of sharing one payment.
  // Mirrors billing-svc's loadLearnerEffectivePlan — keep the two in sync.
  if (tenantId) {
    const tenantLearners = await db
      .select({ id: learners.id })
      .from(learners)
      .where(eq(learners.tenantId, tenantId))
      .limit(2);
    const fallbackAllowed =
      tenantLearners.length === 0 ||
      (tenantLearners.length === 1 && tenantLearners[0].id === learnerId);
    const [sub] = fallbackAllowed
      ? await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.tenantId, tenantId))
          .orderBy(desc(subscriptions.updatedAt))
          .limit(1)
      : [undefined];
    if (sub) {
      const norm = normalizeStoredPlan(sub.plan);
      return {
        planId: norm.planId,
        planVersion: PLAN_CATALOG[norm.planId].version,
        storedPlan: sub.plan ?? null,
        status: (sub.stripeStatus ?? sub.status ?? "inactive").toString().toLowerCase(),
        sponsorshipType: norm.sponsorshipType,
        selectedSubjects,
        source: "tenant",
      };
    }
  }

  return {
    planId: "free",
    planVersion: PLAN_CATALOG.free.version,
    storedPlan: null,
    status: "active",
    sponsorshipType: "free",
    selectedSubjects,
    source: "none",
  };
}
