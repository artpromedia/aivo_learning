/**
 * Web-local Stripe subscription resolution (self-contained topology).
 *
 * billing-svc owns subscription state when configured; without it, the only durable
 * link between a tenant and its Stripe subscription is the Checkout Session the BFF
 * checkout fallback persisted (payment_intents.gateway_ref = cs_…). This mirrors the
 * portal-session route's customer resolution and additionally surfaces the
 * subscription id, so the web-local cancel/resume routes can perform the REAL
 * `cancel_at_period_end` update via the Stripe REST API (no SDK dependency).
 */
import { and, desc, eq, inArray, like } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";

async function stripeGet(secretKey: string, path: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(`https://api.stripe.com${path}`, {
    headers: { authorization: `Bearer ${secretKey}` },
  });
  return (await res.json().catch(() => null)) as Record<string, unknown> | null;
}

function asId(value: unknown): string | null {
  if (typeof value === "string" && value) return value;
  if (value && typeof value === "object" && typeof (value as { id?: unknown }).id === "string") {
    return (value as { id: string }).id;
  }
  return null;
}

export interface StripeSubscriptionRef {
  customerId: string | null;
  subscriptionId: string | null;
}

/**
 * Resolve the tenant's Stripe customer + subscription from the most recent
 * settled/pending Checkout Sessions the BFF fallback persisted. Returns nulls when
 * no prior checkout exists — callers answer with a loud, actionable error.
 */
export async function resolveStripeSubscription(
  db: Db,
  tenantId: string,
  secretKey: string,
): Promise<StripeSubscriptionRef> {
  const intents = await db
    .select()
    .from(s.paymentIntents)
    .where(
      and(
        eq(s.paymentIntents.tenantId, tenantId),
        eq(s.paymentIntents.gateway, "stripe"),
        inArray(s.paymentIntents.status, ["succeeded", "pending"]),
        like(s.paymentIntents.gatewayRef, "cs_%"),
      ),
    )
    .orderBy(desc(s.paymentIntents.updatedAt))
    .limit(10);
  const ordered = [...intents.filter((i) => i.status === "succeeded"), ...intents.filter((i) => i.status !== "succeeded")];

  for (const intent of ordered) {
    const session = await stripeGet(secretKey, `/v1/checkout/sessions/${encodeURIComponent(intent.gatewayRef)}`);
    const subscriptionId = asId(session?.subscription);
    const customerId = asId(session?.customer);
    if (subscriptionId || customerId) return { customerId, subscriptionId };
  }
  return { customerId: null, subscriptionId: null };
}

/**
 * Set `cancel_at_period_end` on a Stripe subscription via the REST API.
 * Cancelling during a trial guarantees the parent is NEVER charged; resuming
 * clears the pending cancellation. Throws with Stripe's message on failure.
 */
export async function setStripeCancelAtPeriodEnd(
  secretKey: string,
  subscriptionId: string,
  cancelAtPeriodEnd: boolean,
): Promise<{ cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null; status: string | null }> {
  const form = new URLSearchParams();
  form.set("cancel_at_period_end", cancelAtPeriodEnd ? "true" : "false");
  const res = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${secretKey}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  const payload = (await res.json().catch(() => null)) as
    | { cancel_at_period_end?: boolean; current_period_end?: number; status?: string; error?: { message?: string } }
    | null;
  if (!res.ok || !payload || payload.error) {
    const detail = payload?.error?.message || `Stripe returned HTTP ${res.status}`;
    throw new Error(detail);
  }
  return {
    cancelAtPeriodEnd: Boolean(payload.cancel_at_period_end),
    currentPeriodEnd: payload.current_period_end ? new Date(payload.current_period_end * 1000).toISOString() : null,
    status: payload.status ?? null,
  };
}
