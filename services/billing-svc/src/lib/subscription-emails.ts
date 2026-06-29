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
}

/**
 * Enqueue the confirmation email. No-op-safe to call from multiple webhook
 * handlers: the outbox unique index on idempotency_key collapses duplicates.
 */
export async function enqueueSubscriptionConfirmation(
  db: any,
  input: SubscriptionConfirmationInput,
): Promise<void> {
  if (!input.userId) return; // nothing to address; comms needs the owner.
  const base = process.env.APP_BASE_URL ?? "";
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
      stripeSubscriptionId: input.stripeSubscriptionId,
      deepLink: base ? `${base}/parent/learners` : null,
      manageBillingLink: base ? `${base}/parent/billing` : null,
    },
  });
}
