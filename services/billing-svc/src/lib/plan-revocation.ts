/**
 * Plan revocation outside the provider's own lifecycle (B15, G-033).
 *
 * A full refund, a lost chargeback, or an operator revoke ends a PLAN
 * subscription NOW: the Stripe subscription is cancelled immediately
 * (`prorate: false`), the local row becomes `canceled` with a
 * `canceled_reason`, live learner plan assignments riding on it drop off so
 * the learner resolves to the Free floor, and tutor add-ons on the tenant end
 * without grace (a refunded period is never kept).
 *
 * Idempotency: `claimPlanRevocation` is a conditional UPDATE on
 * `canceled_reason IS NULL`. Run inside the caller's transaction it is also
 * the row lock: a concurrent refund webhook (fired by the admin route's own
 * Stripe refund) blocks on it and then finds the latch already set. Every
 * later effect runs only for the caller that won the claim, so a replayed
 * refund, a dispute closing after a refund, or a second operator click never
 * applies twice.
 */
import type Stripe from "stripe";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { learnerPlanAssignments, subscriptions, tutorSubscriptions } from "@aivo/db";
import { emitBillingAudit, type BillingAuditEventType } from "./audit.js";
import { enqueueSubscriptionEnded } from "./subscription-emails.js";
import { planRevocations, subscriptionStateTransitions, tutorEntitlementChanges } from "./metrics.js";

export type PlanRevocationReason = "refunded" | "dispute_lost" | "fraud" | "support";

const LIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];

const AUDIT_EVENT_BY_REASON: Record<PlanRevocationReason, BillingAuditEventType> = {
  refunded: "billing.plan.refund_revoked",
  dispute_lost: "billing.plan.dispute_revoked",
  fraud: "billing.plan.admin_revoked",
  support: "billing.plan.admin_revoked",
};

/** The `subscriptions` row columns revocation reads. */
export interface RevocableSubscriptionRow {
  id: string;
  tenantId: string;
  userId: string;
  plan: string | null;
  provider?: string | null;
  stripeSubscriptionId: string | null;
  stripeStatus: string | null;
  canceledReason?: string | null;
}

/**
 * Atomically latch the revocation. Returns false when the row was already
 * revoked (by an earlier delivery, another rail's event, or an operator).
 */
export async function claimPlanRevocation(
  db: any,
  row: RevocableSubscriptionRow,
  reason: PlanRevocationReason,
  eventTime: Date,
): Promise<boolean> {
  const eventAt = eventTime.toISOString();
  const claimed = await db
    .update(subscriptions)
    .set({
      canceledReason: reason,
      stripeStatus: "canceled",
      status: "CANCELLED",
      lifecycleStatus: reason === "refunded" ? "refunded" : "revoked",
      cancelAtPeriodEnd: false,
      canceledAt: new Date(),
      ...(reason === "refunded" ? { paymentStatus: "refunded" } : {}),
      // Older provider events (a stale `subscription.updated` still carrying
      // `active`) must not re-activate a revoked row; the row's own
      // stale-event guard compares against this.
      lastStripeEventAt: sql`greatest(coalesce(${subscriptions.lastStripeEventAt}, ${eventAt}::timestamp), ${eventAt}::timestamp)`,
      ...(reason === "dispute_lost" ? { disputeOpen: false } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(subscriptions.id, row.id), isNull(subscriptions.canceledReason)))
    .returning({ id: subscriptions.id });
  return Array.isArray(claimed) && claimed.length > 0;
}

/**
 * Cancel a Stripe subscription immediately with no proration credit. A
 * subscription Stripe already reports as cancelled (an earlier attempt that
 * committed provider-side but not locally) is success, not an error.
 */
export async function cancelStripeSubscriptionNow(
  stripe: Stripe,
  stripeSubscriptionId: string,
  reason: PlanRevocationReason,
): Promise<Stripe.Subscription> {
  try {
    return await stripe.subscriptions.cancel(stripeSubscriptionId, {
      prorate: false,
      invoice_now: false,
      cancellation_details: { comment: `aivo_revocation:${reason}` },
    });
  } catch (err) {
    const current = await stripe.subscriptions.retrieve(stripeSubscriptionId).catch(() => null);
    if (current && (current.status === "canceled" || current.status === "incomplete_expired")) {
      return current;
    }
    throw err;
  }
}

/**
 * Move the plan's local entitlements off paid access. Returns how many
 * learner plan assignments and tutor add-on rows were ended.
 */
export async function revokeLocalPlanEntitlements(
  db: any,
  row: RevocableSubscriptionRow,
  providerSubscription: Stripe.Subscription | null,
): Promise<{ assignments: number; tutorAddons: number; learnerIds: string[] }> {
  const itemIds = (providerSubscription?.items?.data ?? [])
    .map((item) => item?.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
  const match = itemIds.length
    ? or(
        eq(learnerPlanAssignments.subscriptionId, row.id),
        inArray(learnerPlanAssignments.subscriptionItemId, itemIds),
      )
    : eq(learnerPlanAssignments.subscriptionId, row.id);
  const assignments = await db
    .update(learnerPlanAssignments)
    .set({ status: "canceled", cancelAtPeriodEnd: false, updatedAt: new Date() })
    .where(and(match, inArray(learnerPlanAssignments.status, LIVE_ASSIGNMENT_STATUSES)))
    .returning({ id: learnerPlanAssignments.id, learnerId: learnerPlanAssignments.learnerId });

  // Tutor add-ons are items on the same Stripe subscription; only those end.
  const tutorRows = itemIds.length
    ? await db
        .update(tutorSubscriptions)
        .set({ status: "canceled", deactivatedAt: new Date(), graceEndsAt: null })
        .where(
          and(
            eq(tutorSubscriptions.tenantId, row.tenantId),
            inArray(tutorSubscriptions.stripeItemId, itemIds),
            inArray(tutorSubscriptions.status, ["active", "grace_period"]),
          ),
        )
        .returning({ id: tutorSubscriptions.id })
    : [];
  for (const _ of tutorRows ?? []) tutorEntitlementChanges.increment(1, { action: "revoke" });

  return {
    assignments: assignments?.length ?? 0,
    tutorAddons: tutorRows?.length ?? 0,
    learnerIds: (assignments ?? []).map((a: any) => a.learnerId as string),
  };
}

export interface PlanRevocationResult {
  revoked: boolean;
  /** Learner plan assignments + tutor add-on rows moved off paid access. */
  entitlementsRevoked: number;
  providerCanceled: boolean;
}

/**
 * The whole revocation for a Stripe-rail plan row. Call inside a
 * transaction: the claim, the Stripe cancel and the local writes commit or
 * roll back together, so a Stripe failure leaves the row retryable.
 */
export async function revokePlanSubscription(
  db: any,
  log: any,
  args: {
    row: RevocableSubscriptionRow;
    reason: PlanRevocationReason;
    source: "webhook" | "admin";
    eventTime: Date;
    stripe: Stripe | null;
    actorUserId?: string | null;
    /** Extra audit details; a function is read after `beforeCancel` ran. */
    details?: Record<string, unknown> | (() => Record<string, unknown>);
    /** Runs after the claim and before the Stripe cancel (admin refunds). */
    beforeCancel?: () => Promise<void>;
  },
): Promise<PlanRevocationResult> {
  const { row, reason } = args;
  const claimed = await claimPlanRevocation(db, row, reason, args.eventTime);
  if (!claimed) return { revoked: false, entitlementsRevoked: 0, providerCanceled: false };

  if (args.beforeCancel) await args.beforeCancel();

  let providerSubscription: Stripe.Subscription | null = null;
  if (args.stripe && row.stripeSubscriptionId) {
    providerSubscription = await cancelStripeSubscriptionNow(
      args.stripe,
      row.stripeSubscriptionId,
      reason,
    );
  }
  const local = await revokeLocalPlanEntitlements(db, row, providerSubscription);
  const entitlementsRevoked = local.assignments + local.tutorAddons;

  subscriptionStateTransitions.increment(1, { from: row.stripeStatus ?? "unknown", to: "canceled" });
  planRevocations.increment(1, { reason, source: args.source });

  await emitBillingAudit(db, log, {
    eventType: AUDIT_EVENT_BY_REASON[reason],
    tenantId: row.tenantId,
    userId: args.actorUserId ?? row.userId,
    resourceId: row.stripeSubscriptionId ?? row.id,
    details: {
      reason,
      source: args.source,
      subscriptionId: row.id,
      plan: row.plan,
      previousStripeStatus: row.stripeStatus,
      providerCanceled: providerSubscription != null,
      learnerAssignmentsRevoked: local.assignments,
      learnerIds: local.learnerIds,
      tutorAddonsRevoked: local.tutorAddons,
      ...(typeof args.details === "function" ? args.details() : (args.details ?? {})),
    },
  });

  if (row.stripeSubscriptionId) {
    // Same idempotency key as the subscription.deleted path, so the
    // provider's own deleted event that follows our cancel never re-sends.
    await enqueueSubscriptionEnded(db, {
      stripeSubscriptionId: row.stripeSubscriptionId,
      tenantId: row.tenantId,
      userId: row.userId,
      plan: row.plan ?? "free",
      wasTrialing: row.stripeStatus === "trialing",
    });
  }

  return { revoked: true, entitlementsRevoked, providerCanceled: providerSubscription != null };
}
