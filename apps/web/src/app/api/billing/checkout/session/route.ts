/**
 * BFF Stripe Checkout Session (self-contained topology fallback) — F-34.
 *
 * The parent web app normally POSTs per-learner checkout to billing-svc via the
 * BFF proxy (`/api/bff/billing/api/billing/checkout/session`). In the
 * self-contained topology BILLING_SVC_URL is unset, so that proxy 503s and the
 * parent could never subscribe. This route is the REAL fallback: it creates a
 * live Stripe Checkout Session directly from the BFF using STRIPE_SECRET_KEY and
 * the plan's Stripe Price, persists a payment_intent for later webhook
 * reconciliation, audits the action, and returns the hosted Checkout URL the
 * parent redirects to.
 *
 * Fail-loud contract: if NEITHER billing-svc NOR STRIPE_SECRET_KEY is
 * configured, we return a clear, actionable error (not a silent 503 / empty
 * success). A missing/unknown price for the requested plan is likewise a loud,
 * actionable error.
 */
import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Self-serve consumer plan economics. Mirrors the canonical catalog in
 * @aivo/billing-entitlements (`PLAN_CATALOG`). Kept local because apps/web does
 * not depend on that Node package; the amounts here are only used to stamp the
 * persisted payment_intent — the amount actually charged is Stripe's Price.
 */
type SelfServePlanId = "pro" | "premium";
const SELF_SERVE_PLANS: Record<SelfServePlanId, { amountCents: number; currency: string }> = {
  pro: { amountCents: 3999, currency: "USD" },
  premium: { amountCents: 5999, currency: "USD" },
};
function isSelfServePlan(planId: string): planId is SelfServePlanId {
  return planId === "pro" || planId === "premium";
}

/**
 * Length of the card-required free trial on consumer plans. MUST mirror
 * `CONSUMER_TRIAL_PERIOD_DAYS` in services/billing-svc/src/lib/stripe.ts — the
 * catalog advertises "30-day free trial (card required, not charged until the
 * trial ends)" for Pro/Premium, so the fallback checkout must honor it too
 * instead of charging immediately.
 */
const CONSUMER_TRIAL_PERIOD_DAYS = 30;

/**
 * Stripe metadata keys billing-svc's webhook reads to attribute a payment
 * (services/billing-svc/src/lib/stripe.ts). The fallback session stamps these
 * canonical keys — so when BILLING_SVC_URL is later configured, its webhook can
 * reconcile sessions this route created — PLUS the legacy web-fallback keys the
 * web's own webhook/audit trail historically used.
 */
const STRIPE_METADATA_TENANT_KEY = "aivo_tenant_id";
const STRIPE_METADATA_PLAN_KEY = "aivo_plan_id";
const STRIPE_METADATA_LEARNER_KEY = "aivo_learner_id";
const STRIPE_METADATA_SUBJECTS_KEY = "aivo_selected_subjects";

const Body = z.object({
  tenantId: z.string().min(1).optional(),
  planId: z.enum(["pro", "premium"]),
  learnerId: z.string().min(1),
  selectedSubjects: z.array(z.string()).max(20).default([]),
  termsAccepted: z.boolean().optional(),
});

/**
 * Resolve the Stripe Price id for a self-serve plan from env. Precedence:
 * plan-specific (STRIPE_PRICE_PRO / STRIPE_PRICE_PREMIUM) then the shared
 * family price (STRIPE_PRICE_FAMILY) as a last-resort mapping for the
 * two-tier deployments that still bill both consumer plans from one price.
 */
function priceIdForPlan(planId: SelfServePlanId): string | null {
  const perPlan = planId === "pro" ? process.env.STRIPE_PRICE_PRO : process.env.STRIPE_PRICE_PREMIUM;
  const price = (perPlan || process.env.STRIPE_PRICE_FAMILY || "").trim();
  return price || null;
}

/** Absolute base URL for Stripe success/cancel redirects. */
function appBaseUrl(req: Request): string {
  const env = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim();
  if (env) return env.replace(/\/+$/, "");
  return new URL(req.url).origin;
}

/**
 * Create a Stripe Checkout Session via the Stripe REST API (no SDK dependency
 * required — the self-contained image ships without the `stripe` package). Uses
 * an idempotency key so a double-submit reuses the same session.
 */
async function createStripeCheckoutSession(args: {
  secretKey: string;
  priceId: string;
  successUrl: string;
  cancelUrl: string;
  clientReferenceId: string;
  idempotencyKey: string;
  metadata: Record<string, string>;
}): Promise<{ id: string; url: string }> {
  const form = new URLSearchParams();
  form.set("mode", "subscription");
  form.set("line_items[0][price]", args.priceId);
  form.set("line_items[0][quantity]", "1");
  form.set("success_url", args.successUrl);
  form.set("cancel_url", args.cancelUrl);
  form.set("client_reference_id", args.clientReferenceId);
  // Require a card up front, then start the advertised 30-day free trial. Stripe
  // collects the payment method during Checkout but does not charge until the
  // trial ends; if no card is on file at trial end the subscription is paused
  // rather than silently lapsing. Mirrors billing-svc's createPlanCheckoutSession.
  form.set("payment_method_collection", "always");
  form.set("subscription_data[trial_period_days]", String(CONSUMER_TRIAL_PERIOD_DAYS));
  form.set("subscription_data[trial_settings][end_behavior][missing_payment_method]", "pause");
  for (const [k, v] of Object.entries(args.metadata)) {
    form.set(`metadata[${k}]`, v);
    form.set(`subscription_data[metadata][${k}]`, v);
  }

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${args.secretKey}`,
      "content-type": "application/x-www-form-urlencoded",
      "idempotency-key": args.idempotencyKey,
    },
    body: form.toString(),
  });

  const payload = (await res.json().catch(() => null)) as
    | { id?: string; url?: string; error?: { message?: string; code?: string } }
    | null;

  if (!res.ok || !payload?.url || !payload?.id) {
    const detail = payload?.error?.message || `Stripe returned HTTP ${res.status}`;
    throw new Error(`Stripe Checkout Session creation failed: ${detail}`);
  }
  return { id: payload.id, url: payload.url };
}

/**
 * POST /api/billing/checkout/session — create a per-learner Stripe Checkout
 * Session in the BFF when billing-svc is not configured.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("billing:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const { planId, learnerId } = parsed.data;
    const selectedSubjects = parsed.data.selectedSubjects ?? [];

    if (!isSelfServePlan(planId)) {
      return fail("PLAN_NOT_SELF_SERVE", `Plan "${planId}" cannot be purchased self-serve`, 400);
    }

    const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
    const billingSvcConfigured = !!(process.env.BILLING_SVC_URL || "").trim();

    // Fail LOUD: this fallback exists precisely because billing-svc is absent.
    // If Stripe is ALSO unconfigured there is no way to take a real payment, so
    // we surface an actionable error instead of a silent 503 / fake success.
    if (!secretKey) {
      const hint = billingSvcConfigured
        ? "billing-svc is configured — route checkout through it, or set STRIPE_SECRET_KEY (+ STRIPE_PRICE_PRO/STRIPE_PRICE_PREMIUM or STRIPE_PRICE_FAMILY) to enable the in-app checkout fallback."
        : "Set STRIPE_SECRET_KEY (+ STRIPE_PRICE_PRO/STRIPE_PRICE_PREMIUM or STRIPE_PRICE_FAMILY) to enable checkout, or configure BILLING_SVC_URL.";
      return fail(
        "CHECKOUT_UNCONFIGURED",
        `Checkout is unavailable: no payment provider is configured. ${hint}`,
        503,
      );
    }

    const priceId = priceIdForPlan(planId);
    if (!priceId) {
      return fail(
        "STRIPE_PRICE_UNCONFIGURED",
        `No Stripe Price configured for the "${planId}" plan. Set STRIPE_PRICE_${planId.toUpperCase()} (or STRIPE_PRICE_FAMILY).`,
        503,
      );
    }

    const db = await getDb();
    const actor = auth.actor;
    const plan = SELF_SERVE_PLANS[planId];
    const currency = plan.currency;
    const amountCents = plan.amountCents;

    // Idempotent per (tenant, actor, learner, plan, day) so a double-click on the
    // upgrade CTA reuses the same Checkout Session instead of opening two.
    const day = new Date().toISOString().slice(0, 10);
    const idempotencyKey = `bff-checkout:${actor.tenantId}:${actor.id}:${learnerId}:${planId}:${day}`;

    const successUrl = `${appBaseUrl(req)}/parent/billing/success?learnerId=${encodeURIComponent(learnerId)}&plan=${encodeURIComponent(planId)}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${appBaseUrl(req)}/parent/billing/upgrade?learnerId=${encodeURIComponent(learnerId)}&plan=${encodeURIComponent(planId)}&canceled=1`;

    let session: { id: string; url: string };
    try {
      session = await createStripeCheckoutSession({
        secretKey,
        priceId,
        successUrl,
        cancelUrl,
        // billing-svc's checkout.session.completed handler reads the TENANT from
        // client_reference_id — the learner lives in aivo_learner_id metadata.
        clientReferenceId: actor.tenantId,
        idempotencyKey,
        metadata: {
          // Canonical keys billing-svc's webhook attributes payments by.
          [STRIPE_METADATA_TENANT_KEY]: actor.tenantId,
          [STRIPE_METADATA_PLAN_KEY]: planId,
          [STRIPE_METADATA_LEARNER_KEY]: learnerId,
          ...(selectedSubjects.length > 0
            ? { [STRIPE_METADATA_SUBJECTS_KEY]: selectedSubjects.join(",") }
            : {}),
          userId: actor.id,
          // Legacy web-fallback keys (kept for the web webhook + audit trail).
          tenantId: actor.tenantId,
          learnerId,
          planId,
          selectedSubjects: selectedSubjects.join(","),
          source: "bff-checkout-fallback",
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Stripe Checkout failed";
      // Loud, actionable failure — never a fake success. Record the failed
      // attempt so the missing/broken provider is visible in billing history.
      await db
        .insert(s.paymentIntents)
        .values({
          tenantId: actor.tenantId,
          actorId: actor.id,
          country: "us",
          gateway: "stripe",
          plan: planId,
          amountCents,
          currency,
          status: "failed",
          gatewayRef: "",
          idempotencyKey,
        })
        .onConflictDoNothing();
      return fail("STRIPE_CHECKOUT_FAILED", message, 502);
    }

    // Persist the intent so the existing Stripe webhook reconciliation can move
    // it to a terminal status once the parent completes payment.
    await db
      .insert(s.paymentIntents)
      .values({
        tenantId: actor.tenantId,
        actorId: actor.id,
        country: "us",
        gateway: "stripe",
        plan: planId,
        amountCents,
        currency,
        status: "pending",
        gatewayRef: session.id,
        idempotencyKey,
      })
      .onConflictDoNothing();

    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "start_learner_checkout",
      resource: "billing/stripe",
      subjectId: learnerId,
      details: { planId, sessionId: session.id, selectedSubjects, source: "bff-checkout-fallback" },
    });

    return ok({ checkoutUrl: session.url, sessionId: session.id });
  });
}
