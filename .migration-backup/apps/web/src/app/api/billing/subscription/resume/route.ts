/**
 * POST /api/billing/subscription/resume — web-local resume fallback.
 *
 * Counterpart of the web-local cancel route: clears a pending `cancel_at_period_end`
 * on the tenant's Stripe subscription (resolved from the persisted BFF checkout) via
 * the Stripe REST API, so "Reactivate" in settings works in the self-contained
 * topology. Fail-loud: no Stripe key → 503; no subscription → 404. Never a
 * fabricated {reactivated:true}.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import {
  resolveStripeSubscription,
  setStripeCancelAtPeriodEnd,
} from "@/server/services/billing/stripeSubscriptionLookup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request) {
  return guard(async () => {
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const actor = auth.actor;

    const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
    if (!secretKey) {
      return fail(
        "BILLING_UNCONFIGURED",
        "Subscription management is unavailable: no payment provider is configured. Set STRIPE_SECRET_KEY or configure BILLING_SVC_URL.",
        503,
      );
    }

    const db = await getDb();
    const { subscriptionId } = await resolveStripeSubscription(db, actor.tenantId, secretKey);
    if (!subscriptionId) {
      return fail(
        "NO_SUBSCRIPTION",
        "No subscription found for this account yet — there is nothing to reactivate.",
        404,
      );
    }

    let updated: { cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null; status: string | null };
    try {
      updated = await setStripeCancelAtPeriodEnd(secretKey, subscriptionId, false);
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Stripe subscription update failed";
      return fail("RESUME_FAILED", `Could not reactivate the subscription: ${detail}`, 502);
    }

    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "resume_subscription",
      resource: "billing/subscription",
      subjectId: subscriptionId,
      details: { cancelAtPeriodEnd: false, currentPeriodEnd: updated.currentPeriodEnd },
    });

    return ok({
      reactivated: true as const,
      status: "resumed",
      cancelAtPeriodEnd: updated.cancelAtPeriodEnd,
      currentPeriodEnd: updated.currentPeriodEnd,
    });
  });
}
