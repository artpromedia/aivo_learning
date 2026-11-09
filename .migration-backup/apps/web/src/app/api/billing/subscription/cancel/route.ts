/**
 * POST /api/billing/subscription/cancel — web-local cancel fallback.
 *
 * billing-svc's `POST /api/billing/subscription/:tenantId/cancel` is canonical; in the
 * self-contained topology (BILLING_SVC_URL unset) that proxy 503s, which previously left the
 * settings cancel flow dead. Mirroring the portal-session fallback, this route resolves the
 * tenant's Stripe subscription from the persisted BFF checkout and performs the REAL
 * `cancel_at_period_end = true` update via the Stripe REST API. Cancelling during a trial means
 * the parent is NEVER charged.
 *
 * Fail-loud contract: no Stripe key → 503 BILLING_UNCONFIGURED; no subscription →
 * 404 NO_SUBSCRIPTION. Never a fabricated {cancelled:true}.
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

export async function POST(req: Request) {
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

    const body = (await req.json().catch(() => null)) as { reason?: string } | null;
    const reason = typeof body?.reason === "string" ? body.reason.slice(0, 500) : "";

    const db = await getDb();
    const { subscriptionId } = await resolveStripeSubscription(db, actor.tenantId, secretKey);
    if (!subscriptionId) {
      return fail(
        "NO_SUBSCRIPTION",
        "No subscription found for this account yet — there is nothing to cancel.",
        404,
      );
    }

    let updated: { cancelAtPeriodEnd: boolean; currentPeriodEnd: string | null; status: string | null };
    try {
      updated = await setStripeCancelAtPeriodEnd(secretKey, subscriptionId, true);
    } catch (err) {
      const detail = err instanceof Error ? err.message : "Stripe subscription update failed";
      return fail("CANCEL_FAILED", `Could not cancel the subscription: ${detail}`, 502);
    }

    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "cancel_subscription",
      resource: "billing/subscription",
      subjectId: subscriptionId,
      details: { reason, cancelAtPeriodEnd: true, currentPeriodEnd: updated.currentPeriodEnd },
    });

    return ok({
      cancelled: true as const,
      status: "cancelled",
      cancelAtPeriodEnd: updated.cancelAtPeriodEnd,
      currentPeriodEnd: updated.currentPeriodEnd,
    });
  });
}
