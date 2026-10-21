/**
 * POST /api/billing/portal/session — BFF Stripe Billing Portal fallback.
 *
 * billing-svc's `POST /api/billing/portal/session` is the canonical path for "update payment
 * method / manage subscription"; in the self-contained topology (BILLING_SVC_URL unset) that proxy
 * 503s, which previously left the parent with a dead CTA. This route creates a REAL Stripe Billing
 * Portal session directly from the BFF: it resolves the tenant's Stripe customer from the Checkout
 * Session the BFF checkout fallback persisted (payment_intents.gateway_ref = cs_…), then creates a
 * portal session via the Stripe REST API.
 *
 * Fail-loud contract: no Stripe key → 503 PORTAL_UNCONFIGURED; no prior subscription/customer →
 * 404 NO_BILLING_ACCOUNT with an actionable message. Never a fake success.
 */
import { and, desc, eq, inArray, like } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { journeyReturnUrl } from "@/server/services/billing/checkoutReturn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function appBaseUrl(req: Request): string {
  const env = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim();
  if (env) return env.replace(/\/+$/, "");
  return new URL(req.url).origin;
}

async function stripeGet(secretKey: string, path: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(`https://api.stripe.com${path}`, {
    headers: { authorization: `Bearer ${secretKey}` },
  });
  return (await res.json().catch(() => null)) as Record<string, unknown> | null;
}

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const actor = auth.actor;

    const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
    if (!secretKey) {
      return fail(
        "PORTAL_UNCONFIGURED",
        "Payment management is unavailable: no payment provider is configured. Set STRIPE_SECRET_KEY or configure BILLING_SVC_URL.",
        503,
      );
    }

    // A caller return URL is honored only when it is same-origin and under a
    // parent/onboarding path — it used to accept ANY http(s) URL, which made
    // the portal's "Return" button an open redirect.
    const body = (await req.json().catch(() => null)) as { returnUrl?: string } | null;
    const baseUrl = appBaseUrl(req);
    const returnUrl =
      journeyReturnUrl(typeof body?.returnUrl === "string" ? body.returnUrl : undefined, baseUrl) ??
      `${baseUrl}/parent/settings?tab=billing`;

    // Resolve the tenant's Stripe customer from the most recent settled/pending
    // Checkout Session the BFF fallback persisted.
    const db = await getDb();
    const intents = await db
      .select()
      .from(s.paymentIntents)
      .where(
        and(
          eq(s.paymentIntents.tenantId, actor.tenantId),
          eq(s.paymentIntents.gateway, "stripe"),
          inArray(s.paymentIntents.status, ["succeeded", "pending"]),
          like(s.paymentIntents.gatewayRef, "cs_%"),
        ),
      )
      .orderBy(desc(s.paymentIntents.updatedAt))
      .limit(10);
    const ordered = [...intents.filter((i) => i.status === "succeeded"), ...intents.filter((i) => i.status !== "succeeded")];

    let customerId: string | null = null;
    for (const intent of ordered) {
      const session = await stripeGet(secretKey, `/v1/checkout/sessions/${encodeURIComponent(intent.gatewayRef)}`);
      const customer = session?.customer;
      if (typeof customer === "string" && customer) {
        customerId = customer;
        break;
      }
      if (customer && typeof customer === "object" && typeof (customer as { id?: unknown }).id === "string") {
        customerId = (customer as { id: string }).id;
        break;
      }
    }
    if (!customerId) {
      return fail(
        "NO_BILLING_ACCOUNT",
        "No subscription found for this account yet. Subscribe to a paid plan first — payment methods are managed through the billing portal after checkout.",
        404,
      );
    }

    // Same idempotency shape as billing-svc: minute-bucketed per customer so a
    // double-click reuses the session while a deliberate retry gets a fresh one.
    const minuteBucket = String(Math.floor(Date.now() / 60_000));
    const form = new URLSearchParams();
    form.set("customer", customerId);
    form.set("return_url", returnUrl);
    const res = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${secretKey}`,
        "content-type": "application/x-www-form-urlencoded",
        "idempotency-key": `portal:${customerId}:${minuteBucket}`,
      },
      body: form.toString(),
    });
    const payload = (await res.json().catch(() => null)) as
      | { url?: string; error?: { message?: string } }
      | null;
    if (!res.ok || !payload?.url) {
      const detail = payload?.error?.message || `Stripe returned HTTP ${res.status}`;
      return fail("PORTAL_FAILED", `Could not open the billing portal: ${detail}`, 502);
    }

    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "open_billing_portal",
      resource: "billing/portal",
      details: { customerId },
    });

    return ok({ portalUrl: payload.url });
  });
}
