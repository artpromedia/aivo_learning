/**
 * Subscription confirmation email enqueue (§9).
 *
 * When a self-serve (Stripe) subscription first becomes active — via either
 * `checkout.session.completed` or the `customer.subscription.created` upsert —
 * we enqueue exactly one parent-facing confirmation email through the durable
 * billing outbox. The drain worker hands it to comms-svc, which renders + sends
 * it via the durable email outbox (so a comms/Postmark outage never drops it).
 *
 * Idempotency is keyed on the Stripe subscription id, so the two webhook entry
 * points (and any redelivery) collapse to a single email. This is the fix for
 * the live bug where a paying parent never received a confirmation email.
 */
import { enqueueOutbox } from "./outbox.js";

/** Friendly plan label for the email subject/body. Defensive: unknown slugs
 *  fall back to a title-cased version rather than throwing. */
const PLAN_LABELS: Record<string, string> = {
  free: "Free",
  pro: "Pro",
  premium: "Premium",
  enterprise: "Enterprise",
  family: "Family",
  single: "Single",
  district: "District",
  school: "School",
};

export function planLabel(plan: string | null | undefined): string {
  const slug = (plan ?? "").trim().toLowerCase();
  if (!slug) return "AIVO";
  return PLAN_LABELS[slug] ?? slug.charAt(0).toUpperCase() + slug.slice(1);
}

export interface SubscriptionConfirmationInput {
  /** Stripe subscription id — the idempotency anchor. */
  stripeSubscriptionId: string;
  tenantId: string | null;
  /** The account owner (parent) user id; comms resolves the email from it. */
  userId: string | null;
  plan: string;
  currentPeriodEnd: Date | null;
  /** True when the subscription started in a free trial. */
  isTrial?: boolean;
  /** Trial end (= first charge date) for trial-terms copy. */
  trialEndsAt?: Date | null;
}

function baseLinks() {
  const base = process.env.APP_BASE_URL ?? "";
  return {
    deepLink: base ? `${base}/parent/learners` : null,
    manageBillingLink: base ? `${base}/parent/billing` : null,
    upgradeLink: base ? `${base}/parent/billing/upgrade` : null,
  };
}

/**
 * Enqueue the confirmation email. No-op-safe to call from multiple webhook
 * handlers: the outbox unique index on idempotency_key collapses duplicates.
 * A trialing subscription renders trial terms (the catalog trial length,
 * first-charge date, cancel-before copy) instead of the paid confirmation.
 */
export async function enqueueSubscriptionConfirmation(
  db: any,
  input: SubscriptionConfirmationInput,
): Promise<void> {
  if (!input.userId) return; // nothing to address; comms needs the owner.
  const links = baseLinks();
  await enqueueOutbox(db, {
    aggregateType: "subscription",
    aggregateId: input.stripeSubscriptionId,
    eventType: "parent.subscription_confirmation",
    idempotencyKey: `subscription_confirmation:${input.stripeSubscriptionId}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      plan: input.plan,
      planLabel: planLabel(input.plan),
      currentPeriodEnd: input.currentPeriodEnd ? input.currentPeriodEnd.toISOString() : null,
      isTrial: input.isTrial ?? false,
      trialEndsAt: input.trialEndsAt ? input.trialEndsAt.toISOString() : null,
      stripeSubscriptionId: input.stripeSubscriptionId,
      deepLink: links.deepLink,
      manageBillingLink: links.manageBillingLink,
    },
  });
}

/** Trial converted to paid: the first charge happened per recorded consent. */
export async function enqueueTrialConverted(
  db: any,
  input: {
    stripeSubscriptionId: string;
    tenantId: string | null;
    userId: string | null;
    plan: string;
    currentPeriodEnd: Date | null;
  },
): Promise<void> {
  if (!input.userId) return;
  await enqueueOutbox(db, {
    aggregateType: "subscription",
    aggregateId: input.stripeSubscriptionId,
    eventType: "parent.trial_converted",
    idempotencyKey: `trial_converted:${input.stripeSubscriptionId}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      plan: input.plan,
      planLabel: planLabel(input.plan),
      currentPeriodEnd: input.currentPeriodEnd ? input.currentPeriodEnd.toISOString() : null,
      stripeSubscriptionId: input.stripeSubscriptionId,
      ...baseLinks(),
    },
  });
}

/** A recurring/first charge failed — dunning notice with update-card CTA. */
export async function enqueuePaymentFailed(
  db: any,
  input: {
    invoiceId: string;
    stripeSubscriptionId: string | null;
    tenantId: string | null;
    userId: string | null;
    plan: string | null;
    amountDueCents: number;
    currency: string;
    hostedInvoiceUrl: string | null;
  },
): Promise<void> {
  if (!input.userId) return;
  await enqueueOutbox(db, {
    aggregateType: "invoice",
    aggregateId: input.invoiceId,
    eventType: "parent.payment_failed",
    idempotencyKey: `payment_failed:${input.invoiceId}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      plan: input.plan,
      planLabel: planLabel(input.plan),
      invoiceId: input.invoiceId,
      stripeSubscriptionId: input.stripeSubscriptionId,
      amountDueCents: input.amountDueCents,
      currency: input.currency,
      hostedInvoiceUrl: input.hostedInvoiceUrl,
      ...baseLinks(),
    },
  });
}

/** Cancellation scheduled (cancel_at_period_end): access until effectiveAt. */
export async function enqueueCancelScheduled(
  db: any,
  input: {
    stripeSubscriptionId: string;
    tenantId: string | null;
    userId: string | null;
    plan: string;
    effectiveAt: Date | null;
    wasTrialing: boolean;
  },
): Promise<void> {
  if (!input.userId) return;
  await enqueueOutbox(db, {
    aggregateType: "subscription",
    aggregateId: input.stripeSubscriptionId,
    eventType: "parent.cancel_scheduled",
    idempotencyKey: `cancel_scheduled:${input.stripeSubscriptionId}:${input.effectiveAt?.toISOString() ?? "none"}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      plan: input.plan,
      planLabel: planLabel(input.plan),
      effectiveAt: input.effectiveAt ? input.effectiveAt.toISOString() : null,
      wasTrialing: input.wasTrialing,
      stripeSubscriptionId: input.stripeSubscriptionId,
      ...baseLinks(),
    },
  });
}

/** The subscription actually ended (deleted); trial-cancel or final lapse. */
export async function enqueueSubscriptionEnded(
  db: any,
  input: {
    stripeSubscriptionId: string;
    tenantId: string | null;
    userId: string | null;
    plan: string;
    wasTrialing: boolean;
  },
): Promise<void> {
  if (!input.userId) return;
  await enqueueOutbox(db, {
    aggregateType: "subscription",
    aggregateId: input.stripeSubscriptionId,
    eventType: "parent.subscription_ended",
    idempotencyKey: `subscription_ended:${input.stripeSubscriptionId}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      plan: input.plan,
      planLabel: planLabel(input.plan),
      wasTrialing: input.wasTrialing,
      stripeSubscriptionId: input.stripeSubscriptionId,
      ...baseLinks(),
    },
  });
}

/** The effective plan changed (upgrade/downgrade), via API or Stripe portal. */
export async function enqueuePlanChanged(
  db: any,
  input: {
    stripeSubscriptionId: string;
    tenantId: string | null;
    userId: string | null;
    fromPlan: string | null;
    toPlan: string;
    eventCreated: Date;
  },
): Promise<void> {
  if (!input.userId) return;
  await enqueueOutbox(db, {
    aggregateType: "subscription",
    aggregateId: input.stripeSubscriptionId,
    eventType: "parent.plan_changed",
    idempotencyKey: `plan_changed:${input.stripeSubscriptionId}:${input.toPlan}:${input.eventCreated.toISOString()}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      fromPlan: input.fromPlan,
      fromPlanLabel: planLabel(input.fromPlan),
      toPlan: input.toPlan,
      toPlanLabel: planLabel(input.toPlan),
      stripeSubscriptionId: input.stripeSubscriptionId,
      ...baseLinks(),
    },
  });
}

/** A card was saved. During a trial: "you won't be charged until {date}". */
export async function enqueuePaymentMethodAdded(
  db: any,
  input: {
    paymentMethodId: string;
    tenantId: string | null;
    userId: string | null;
    brand: string | null;
    last4: string | null;
    isTrialing: boolean;
    trialEndsAt: Date | null;
  },
): Promise<void> {
  if (!input.userId) return;
  await enqueueOutbox(db, {
    aggregateType: "payment_method",
    aggregateId: input.paymentMethodId,
    eventType: "parent.payment_method_added",
    idempotencyKey: `pm_added:${input.paymentMethodId}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      brand: input.brand,
      last4: input.last4,
      isTrialing: input.isTrialing,
      trialEndsAt: input.trialEndsAt ? input.trialEndsAt.toISOString() : null,
      ...baseLinks(),
    },
  });
}

/** Free plan activated: states exactly what Free grants. */
export async function enqueueFreeActivated(
  db: any,
  input: {
    tenantId: string;
    userId: string;
    includedTutors: readonly string[];
    weeklyMinutes: number;
  },
): Promise<void> {
  await enqueueOutbox(db, {
    aggregateType: "free_plan",
    aggregateId: input.tenantId,
    eventType: "parent.free_activated",
    idempotencyKey: `free_activated:${input.tenantId}:${input.userId}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      includedTutors: [...input.includedTutors],
      weeklyMinutes: input.weeklyMinutes,
      weekResetDay: "Monday",
      ...baseLinks(),
    },
  });
}

/** A learner hit the Free weekly 60-minute cap (one notice per week). */
export async function enqueueQuotaReached(
  db: any,
  input: {
    tenantId: string | null;
    userId: string | null;
    learnerId: string;
    usageWeek: string;
    weeklyLimitSeconds: number;
    resetsAt: string | null;
  },
): Promise<void> {
  if (!input.userId) return;
  await enqueueOutbox(db, {
    aggregateType: "learner_usage",
    aggregateId: input.learnerId,
    eventType: "parent.quota_reached",
    idempotencyKey: `quota_reached:${input.learnerId}:${input.usageWeek}`,
    payload: {
      userId: input.userId,
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      usageWeek: input.usageWeek,
      weeklyLimitSeconds: input.weeklyLimitSeconds,
      weeklyLimitMinutes: Math.round(input.weeklyLimitSeconds / 60),
      resetsAt: input.resetsAt,
      ...baseLinks(),
    },
  });
}
