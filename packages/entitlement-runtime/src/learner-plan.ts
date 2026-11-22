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
 *
 * A TENANT row is read through the SHARED reader in @aivo/billing-entitlements
 * (`tenantRowGrant`, which applies `tenantSubscriptionStatusAt`), exactly as
 * billing-svc's `loadTenantSubscriptionPlan` reads it. The lesson and
 * tutor-session gates therefore agree with billing-svc's "is this child
 * covered?" (and with the Free-choice UI built on it) for every stored row
 * (h4 followup, P1):
 *   - a row past its `current_period_end` grants nothing paid at the time of
 *     the request, even while its stored status still says ACTIVE (pilot and
 *     coupon grants have no renewal webhook to flip them);
 *   - an ENDED sponsorship on a FAMILY tenant grants nothing, so the child is
 *     on Free ($0, no card) and keeps learning; on a school, district or
 *     sponsor-org tenant the ended contract keeps governing and access stays
 *     denied — it is never served as a live contract.
 * Before this, the runtime took the row's stored status as-is (no period-end
 * expiry, no trim) and the session gate hard-coded every sponsorship to an
 * ACTIVE contract, so an ended district pilot kept serving enterprise tutor
 * access that billing-svc reported as ended.
 */

import { and, desc, eq } from "drizzle-orm";
import {
  effectiveLearnerPlanAssignments as learnerPlanAssignments,
  learnerSubjectSelections,
  learners,
  subscriptions,
  tenants,
} from "@aivo/db";
import {
  isSubjectId,
  normalizeSubscriptionStatus,
  tenantRowGrant,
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
  /**
   * The resolved status: the assignment's own status, or — for a tenant row —
   * `tenantSubscriptionStatusAt` at the request time (`expired` once the
   * row's period has ended).
   */
  status: string;
  sponsorshipType: "free" | "consumer" | "enterprise";
  selectedSubjects: SubjectId[];
  source: "assignment" | "tenant" | "none";
  /** The seat assignment's contract id, when there is one (billing-svc carries the same). */
  enterpriseContractId: string | null;
  /**
   * Start of the current billing period of a per-learner assignment, and the
   * moment the assignment took effect. A monthly allowance (Homework Helper)
   * is anchored on these. Both `null` when the plan did not come from an
   * assignment.
   */
  currentPeriodStart: Date | null;
  effectiveAt: Date | null;
}

/**
 * A stored status in the resolver's vocabulary — the SHARED reading
 * (`normalizeSubscriptionStatus`: trimmed, case-folded; anything outside the
 * vocabulary — Stripe's `paused` included — is `inactive`, never live). Kept
 * as an export for existing callers; it no longer carries its own copy of the
 * vocabulary.
 */
export function toSubscriptionStatus(raw: string | null | undefined): SubscriptionStatus | "missing" {
  return normalizeSubscriptionStatus(raw);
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
 *
 * `now` is the instant access is decided for (the session's `requestedAt`):
 * a tenant row whose period ended before it grants nothing paid.
 */
export async function loadLearnerPlan(
  db: any,
  learnerId: string,
  tenantId: string | null,
  now: Date = new Date(),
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
      enterpriseContractId: assignment.enterpriseContractId ?? null,
      currentPeriodStart: assignment.currentPeriodStart ?? null,
      effectiveAt: assignment.effectiveAt ?? assignment.createdAt ?? null,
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
      .select({ id: learners.id, releasedAt: learners.districtReleasedAt })
      .from(learners)
      .where(eq(learners.tenantId, tenantId))
      .limit(2);
    // Round 2 / R: a learner released from the district is no longer
    // covered by the district's tenant subscription (mirrors billing-svc).
    const fallbackAllowed =
      tenantLearners.length === 0 ||
      (tenantLearners.length === 1 && tenantLearners[0].id === learnerId && !tenantLearners[0].releasedAt);
    const [sub] = fallbackAllowed
      ? await db
          .select()
          .from(subscriptions)
          .where(eq(subscriptions.tenantId, tenantId))
          .orderBy(desc(subscriptions.updatedAt))
          .limit(1)
      : [undefined];
    if (sub) {
      const [tenant] = await db
        .select({ type: tenants.type })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1);
      // The SHARED reading of a tenant row: read-time period-end expiry, and
      // an ended sponsorship on a FAMILY tenant grants nothing (the child
      // falls through to Free below).
      const grant = tenantRowGrant(sub, tenant?.type ?? null, now);
      if (grant) {
        return {
          planId: grant.planId,
          planVersion: PLAN_CATALOG[grant.planId].version,
          storedPlan: grant.storedPlan,
          status: grant.status,
          sponsorshipType: grant.sponsorshipType,
          selectedSubjects,
          source: "tenant",
          enterpriseContractId: null,
          currentPeriodStart: null,
          effectiveAt: null,
        };
      }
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
    enterpriseContractId: null,
    currentPeriodStart: null,
    effectiveAt: null,
  };
}
