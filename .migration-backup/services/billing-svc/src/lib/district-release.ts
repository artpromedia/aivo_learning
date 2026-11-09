/**
 * Round 2 / workstream R — end the district's coverage of a released learner.
 *
 * identity-svc releases a learner (left the district / graduated) in one
 * transaction and enqueues this step on its transactional outbox; the drain
 * worker calls POST /api/billing/internal/learners/:learnerId/district-release.
 * Here, in ONE billing transaction:
 *
 *   - the learner's ACTIVE enterprise seats (enterprise_seat_assignments)
 *     are released — the seat goes back to the district's contract;
 *   - the learner's live ENTERPRISE plan assignment (the district's
 *     sponsorship in learner_plan_assignments) is canceled;
 *   - the learner's live district/school/enterprise-SPONSORED household row
 *     (learner_subscriptions, funding_source ≠ consumer) is canceled when no
 *     provider subscription is attached. A sponsored row that still carries a
 *     live provider subscription is NOT touched: it is reported for manual
 *     review, because ending or re-funding it could move money.
 *
 * Nothing here creates a charge, reactivates billing or touches consumer
 * rows. With those rows ended, the household price preview stops answering
 * LEARNER_SPONSORED and offers the parent a plan for the learner.
 *
 * Idempotent: a redelivery finds nothing live and answers zeros.
 */
import { and, eq, inArray, ne } from "drizzle-orm";
import { enterpriseSeatAssignments, learnerPlanAssignments, learnerSubscriptions } from "@aivo/db";
import { LIVE_LEARNER_SUBSCRIPTION_STATUSES } from "./household-billing.js";

/** Funding sources that ARE the district's coverage. Pilot, scholarship and
 *  NGO sponsors are third parties a district release does not end. */
export const DISTRICT_FUNDING_SOURCES = ["district", "school", "enterprise"] as const;
const LIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];

export interface DistrictCoverageEndResult {
  learnerId: string;
  seatsReleased: number;
  sponsoredAssignmentsEnded: number;
  sponsoredSubscriptionsEnded: number;
  /** learner_subscriptions ids left untouched because a provider
   *  subscription is still attached (needs an operator). */
  manualReview: string[];
}

export async function endDistrictCoverage(
  db: any,
  input: { learnerId: string; now?: Date },
): Promise<DistrictCoverageEndResult> {
  const now = input.now ?? new Date();
  return db.transaction(async (tx: any) => {
    const seats = await tx
      .update(enterpriseSeatAssignments)
      .set({ status: "released", revokedAt: now, updatedAt: now })
      .where(and(eq(enterpriseSeatAssignments.learnerId, input.learnerId), eq(enterpriseSeatAssignments.status, "active")))
      .returning({ id: enterpriseSeatAssignments.id });

    const assignments = await tx
      .update(learnerPlanAssignments)
      .set({ status: "canceled", cancelAtPeriodEnd: false, updatedAt: now })
      .where(
        and(
          eq(learnerPlanAssignments.learnerId, input.learnerId),
          eq(learnerPlanAssignments.sponsorshipType, "enterprise"),
          inArray(learnerPlanAssignments.status, LIVE_ASSIGNMENT_STATUSES),
        ),
      )
      .returning({ id: learnerPlanAssignments.id });

    const sponsored: Array<{ id: string; providerSubscriptionId: string | null }> = await tx
      .select({ id: learnerSubscriptions.id, providerSubscriptionId: learnerSubscriptions.providerSubscriptionId })
      .from(learnerSubscriptions)
      .where(
        and(
          eq(learnerSubscriptions.learnerId, input.learnerId),
          inArray(learnerSubscriptions.status, [...LIVE_LEARNER_SUBSCRIPTION_STATUSES]),
          ne(learnerSubscriptions.fundingSource, "consumer"),
          inArray(learnerSubscriptions.fundingSource, [...DISTRICT_FUNDING_SOURCES]),
        ),
      )
      .for("update");
    const closable = sponsored.filter((r) => !r.providerSubscriptionId).map((r) => r.id);
    const manualReview = sponsored.filter((r) => r.providerSubscriptionId).map((r) => r.id);
    if (closable.length > 0) {
      await tx
        .update(learnerSubscriptions)
        .set({ status: "canceled", cancelAtPeriodEnd: false, updatedAt: now })
        .where(inArray(learnerSubscriptions.id, closable));
    }

    return {
      learnerId: input.learnerId,
      seatsReleased: seats.length,
      sponsoredAssignmentsEnded: assignments.length,
      sponsoredSubscriptionsEnded: closable.length,
      manualReview,
    };
  });
}
