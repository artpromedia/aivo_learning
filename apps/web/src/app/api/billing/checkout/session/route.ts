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
import { createHash } from "node:crypto";
import { z } from "zod";
import { NextResponse } from "next/server";
import {
  ADDON_CATALOG,
  ADDON_CATALOG_VERSION,
  BASELINE_CONSUMER_OFFER_VERSION,
  FAMILY_OFFER_2026_11_VERSION,
  displayPriceForOffer,
  isAddOnEligibleForBasePlan,
  isPlanId,
  isSelfServePlan,
  listAmountCentsForOffer,
  planDefinitionForOffer,
  resolveAcquisitionOfferVersion,
  type PlanId,
  type SelfServePlanId,
} from "@aivo/billing-entitlements";
import { STORE_ENV_VARS, FOCUS_ADDON_ID } from "@aivo/mobile-store-contract";
import { ADDON_GRANTING_STATUSES } from "@aivo/focus-contract";
import { and, eq } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { appendAudit } from "@/server/core/audit";
import { encodeFocusAddonPlan } from "@/server/services/billing/focusAddons";
import { scopeLocalLearner, loadLocalAssignment } from "@/server/services/billing/learnerPlanReads";
import { journeyReturnUrl } from "@/server/services/billing/checkoutReturn";
import { authorizeEnrollment, certificationRequestContext, UnsupportedEnrollmentError } from "@aivo/billing-entitlements/qualification";
import { isFocusGloballyKilled } from "@aivo/feature-flags";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
const STRIPE_METADATA_CONSENT_AT_KEY = "aivo_terms_accepted_at";
const STRIPE_METADATA_CONSENT_VERSION_KEY = "aivo_terms_version";
const STRIPE_METADATA_OFFER_VERSION_KEY = "aivo_offer_version";
// Add-on attribution keys (billing-svc + the BFF webhook read the same set).
const STRIPE_METADATA_ADDON_KEY = "aivo_addon_id";
const STRIPE_METADATA_PURCHASE_KIND_KEY = "aivo_purchase_kind";
const STRIPE_METADATA_CATALOG_VERSION_KEY = "aivo_catalog_version";

const OFFER_PRICE_ENV: Readonly<Record<string, Readonly<Record<SelfServePlanId, string>>>> = {
  [BASELINE_CONSUMER_OFFER_VERSION]: {
    pro: "STRIPE_PRICE_PRO",
    premium: "STRIPE_PRICE_PREMIUM",
  },
  [FAMILY_OFFER_2026_11_VERSION]: {
    pro: "STRIPE_PRICE_PRO_2026_11",
    premium: "STRIPE_PRICE_PREMIUM_2026_11",
  },
};

const verifiedOfferPrices = new Set<string>();

const Body = z.object({
  tenantId: z.string().min(1).optional(),
  /** "plan" (default, F-34 behavior) or "addon" (per-learner AIVO Focus). */
  purchaseKind: z.enum(["plan", "addon"]).default("plan"),
  planId: z.enum(["pro", "premium"]).optional(),
  addOnId: z.enum([FOCUS_ADDON_ID]).optional(),
  learnerId: z.string().min(1),
  selectedSubjects: z.array(z.string()).max(20).default([]),
  termsAccepted: z.boolean().optional(),
  /** Consumer offer version shown to the buyer; rejected with 409 offer.stale if outdated. */
  offerVersion: z.string().min(1).optional(),
  /**
   * Where Stripe returns the parent (plan purchase only). The signup journey
   * (onboarding PlanStep) passes the step AFTER plan selection so a new
   * parent resumes onboarding instead of landing on the billing page.
   * Honored only when same-origin and under the journey prefixes
   * (server/services/billing/checkoutReturn.ts); anything else falls back to
   * the billing defaults (never an open redirect).
   */
  successUrl: z.string().max(2048).optional(),
  cancelUrl: z.string().max(2048).optional(),
});

/**
 * Resolve the Stripe Price id for a self-serve plan under a specific offer
 * version. Prices are strictly offer-scoped and per-plan — never fall back
 * across offers or to a shared legacy price.
 */
function priceEnvForOfferPlan(planId: SelfServePlanId, offerVersion: string): string | null {
  return OFFER_PRICE_ENV[offerVersion]?.[planId] ?? null;
}

function priceIdForPlan(planId: SelfServePlanId, offerVersion: string): { envName: string; priceId: string | null } {
  const envName = priceEnvForOfferPlan(planId, offerVersion) ?? `STRIPE_PRICE_${planId.toUpperCase()}`;
  const price = (process.env[envName] || "").trim();
  return { envName, priceId: price || null };
}

/**
 * Verify that the configured Stripe Price for a non-baseline offer charges
 * exactly the offer's list amount in USD on a monthly recurring interval.
 * Mirrors billing-svc `assertStripePriceMatchesOffer`.
 */
async function verifyStripePriceMatchesOffer(args: {
  secretKey: string;
  priceId: string;
  planId: SelfServePlanId;
  offerVersion: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  if (args.offerVersion === BASELINE_CONSUMER_OFFER_VERSION) return { ok: true };
  const cacheKey = `${args.offerVersion}|${args.planId}|monthly|${args.priceId}`;
  if (verifiedOfferPrices.has(cacheKey)) return { ok: true };

  let res: Response;
  try {
    res = await fetch(`https://api.stripe.com/v1/prices/${encodeURIComponent(args.priceId)}`, {
      method: "GET",
      headers: { authorization: `Bearer ${args.secretKey}` },
    });
  } catch (err) {
    return {
      ok: false,
      message: `Unable to verify Stripe Price ${args.priceId}: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  const price = (await res.json().catch(() => null)) as
    | {
        unit_amount?: number | null;
        currency?: string | null;
        active?: boolean;
        recurring?: { interval?: string | null } | null;
        error?: { message?: string };
      }
    | null;
  if (!res.ok || !price) {
    return {
      ok: false,
      message: `Stripe Price lookup failed for ${args.priceId}: ${price?.error?.message ?? `HTTP ${res.status}`}`,
    };
  }

  const expectedAmount = listAmountCentsForOffer(args.planId, args.offerVersion);
  const problems: string[] = [];
  if (price.unit_amount !== expectedAmount) {
    problems.push(`unit_amount ${price.unit_amount} != ${expectedAmount}`);
  }
  if ((price.currency ?? "").toLowerCase() !== "usd") {
    problems.push(`currency ${price.currency} != usd`);
  }
  if (price.recurring?.interval !== "month") {
    problems.push(`interval ${price.recurring?.interval ?? "none"} != month`);
  }
  if (price.active === false) {
    problems.push("price is archived");
  }
  if (problems.length > 0) {
    return {
      ok: false,
      message: `Stripe Price ${args.priceId} does not match ${args.planId} (monthly) of offer ${args.offerVersion}: ${problems.join("; ")}`,
    };
  }
  verifiedOfferPrices.add(cacheKey);
  return { ok: true };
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
  /** Catalog trial policy (@aivo/billing-entitlements). */
  trialDays: number;
  requiresPaymentMethodForTrial: boolean;
}): Promise<{ id: string; url: string }> {
  const form = new URLSearchParams();
  form.set("mode", "subscription");
  form.set("line_items[0][price]", args.priceId);
  form.set("line_items[0][quantity]", "1");
  form.set("success_url", args.successUrl);
  form.set("cancel_url", args.cancelUrl);
  form.set("client_reference_id", args.clientReferenceId);
  // Trial policy comes from the canonical offer registry. Stripe's subscription-mode
  // default is "always", so a no-card trial must set "if_required" explicitly; if a
  // card is ever required again the catalog flag flips this back. Pause rather than
  // silently lapse when no payment method exists at trial end.
  // Mirrors billing-svc's createPlanCheckoutSession.
  form.set(
    "payment_method_collection",
    args.trialDays > 0 && !args.requiresPaymentMethodForTrial ? "if_required" : "always",
  );
  if (args.trialDays > 0) {
    form.set("subscription_data[trial_period_days]", String(args.trialDays));
    form.set("subscription_data[trial_settings][end_behavior][missing_payment_method]", "pause");
  }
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

    // Explicit trial/price consent is REQUIRED — a checkout that authorizes a
    // future charge must never start from an implicit or hardcoded "agreed".
    if (parsed.data.termsAccepted !== true) {
      return fail(
        "TERMS_NOT_ACCEPTED",
        "Checkout requires termsAccepted: true — the parent must explicitly accept the trial and billing terms.",
        400,
      );
    }

    // ── ADD-ON purchase (AIVO Focus, learner-scoped) ──────────────────────
    if (parsed.data.purchaseKind === "addon") {
      return addonCheckout(req, auth.actor, { learnerId, addOnId: parsed.data.addOnId });
    }

    if (!planId || !isPlanId(planId) || !isSelfServePlan(planId)) {
      return fail("PLAN_NOT_SELF_SERVE", `Plan "${planId ?? ""}" cannot be purchased self-serve`, 400);
    }

    let offerOnSale: string;
    try {
      offerOnSale = resolveAcquisitionOfferVersion(process.env);
    } catch (err) {
      return fail(
        "OFFER_UNCONFIGURED",
        err instanceof Error ? err.message : "Invalid consumer offer configuration.",
        503,
      );
    }

    // Stale offer guard: mirrors billing-svc POST /api/billing/checkout/session.
    // If the buyer consented to an older offer version, refuse with 409 offer.stale
    // and return the current offer's terms so the client can re-prompt consent.
    if (typeof parsed.data.offerVersion === "string" && parsed.data.offerVersion.trim() !== offerOnSale) {
      const currentDef = planDefinitionForOffer(planId, offerOnSale);
      return NextResponse.json(
        {
          status: "error",
          error: {
            code: "offer.stale",
            message: "This plan's terms have changed. Review the current terms before continuing.",
          },
          code: "offer.stale",
          requestedOfferVersion: parsed.data.offerVersion.trim(),
          offerVersion: offerOnSale,
          plan: {
            id: currentDef.id,
            name: currentDef.displayName,
            offerVersion: offerOnSale,
            amountCents: currentDef.amountCents,
            currency: currentDef.currency,
            priceLabel: displayPriceForOffer(planId, offerOnSale),
            trialDays: currentDef.trialDays,
            requiresPaymentMethodForTrial: currentDef.requiresPaymentMethodForTrial,
          },
        },
        { status: 409 },
      );
    }

    const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
    const billingSvcConfigured = !!(process.env.BILLING_SVC_URL || "").trim();

    // Fail LOUD: this fallback exists precisely because billing-svc is absent.
    // If Stripe is ALSO unconfigured there is no way to take a real payment, so
    // we surface an actionable error instead of a silent 503 / fake success.
    if (!secretKey) {
      const { envName } = priceIdForPlan(planId, offerOnSale);
      const hint = billingSvcConfigured
        ? `billing-svc is configured — route checkout through it, or set STRIPE_SECRET_KEY (+ ${envName}) to enable the in-app checkout fallback.`
        : `Set STRIPE_SECRET_KEY (+ ${envName}) to enable checkout, or configure BILLING_SVC_URL.`;
      return fail(
        "CHECKOUT_UNCONFIGURED",
        `Checkout is unavailable: no payment provider is configured. ${hint}`,
        503,
      );
    }

    // Offer-scoped per-plan price ONLY — never fall back across offers or to a
    // shared legacy price.
    const { envName, priceId } = priceIdForPlan(planId, offerOnSale);
    if (!priceId) {
      return fail(
        "STRIPE_PRICE_UNCONFIGURED",
        `No Stripe Price configured for the "${planId}" plan under offer "${offerOnSale}". Set ${envName}.`,
        503,
      );
    }

    const db = await getDb();
    const actor = auth.actor;
    const scoped = await scopeLocalLearner(db, actor as never, learnerId);
    if (!scoped) return fail("NOT_FOUND", "Learner not found", 404);
    try {
      await authorizeEnrollment(db, { operation: "checkout", tenantId: actor.tenantId, learnerId, planId, subjects: selectedSubjects, ...certificationRequestContext(actor, req.headers, "web-checkout") });
    } catch (error) {
      if (error instanceof UnsupportedEnrollmentError) return fail(error.code, error.message, error.statusCode);
      throw error;
    }

    // Verify that Stripe's configured Price matches the offer being sold before
    // opening a session (blocks non-baseline offers on amount/currency/interval drift).
    const verified = await verifyStripePriceMatchesOffer({
      secretKey,
      priceId,
      planId,
      offerVersion: offerOnSale,
    });
    if (!verified.ok) {
      return fail("offer.price_mismatch", verified.message, 503);
    }

    // Canonical plan economics for the offer on sale — persisted payment_intent
    // and Stripe session metadata both carry the same offer version.
    const plan = planDefinitionForOffer(planId, offerOnSale);
    const currency = plan.currency ?? "USD";
    const amountCents = plan.amountCents ?? 0;

    // Idempotent per (tenant, actor, learner, plan, offer, day) so a double-click on the
    // upgrade CTA reuses the same Checkout Session instead of opening two.
    const day = new Date().toISOString().slice(0, 10);
    const baseUrl = appBaseUrl(req);
    // The signup journey's own return URLs win when they validate (UX pack
    // 2026-10-19, M-2: plan selection must hand back into onboarding, not
    // strand a new parent on the billing page); otherwise the billing defaults.
    const journeySuccess = journeyReturnUrl(parsed.data.successUrl, baseUrl);
    const journeyCancel = journeyReturnUrl(parsed.data.cancelUrl, baseUrl);
    const successUrl =
      journeySuccess ??
      `${baseUrl}/parent/billing/success?learnerId=${encodeURIComponent(learnerId)}&plan=${encodeURIComponent(planId)}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl =
      journeyCancel ??
      `${baseUrl}/parent/billing/upgrade?learnerId=${encodeURIComponent(learnerId)}&plan=${encodeURIComponent(planId)}&canceled=1`;
    // Stripe rejects an idempotency key reused with different parameters, so
    // journey-specific return URLs and non-baseline offers get their own key suffix;
    // the default baseline flow keeps its historical key unchanged.
    const returnSuffix =
      journeySuccess || journeyCancel
        ? `:${createHash("sha256").update(`${successUrl}|${cancelUrl}`).digest("hex").slice(0, 12)}`
        : "";
    const offerSuffix = offerOnSale === BASELINE_CONSUMER_OFFER_VERSION ? "" : `:${offerOnSale}`;
    const idempotencyKey = `bff-checkout:${actor.tenantId}:${actor.id}:${learnerId}:${planId}:${day}${offerSuffix}${returnSuffix}`;
    const termsAcceptedAt = new Date().toISOString();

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
        trialDays: plan.trialDays,
        requiresPaymentMethodForTrial: plan.requiresPaymentMethodForTrial,
        metadata: {
          // Canonical keys billing-svc's webhook attributes payments by.
          [STRIPE_METADATA_TENANT_KEY]: actor.tenantId,
          [STRIPE_METADATA_PLAN_KEY]: planId,
          [STRIPE_METADATA_LEARNER_KEY]: learnerId,
          [STRIPE_METADATA_OFFER_VERSION_KEY]: offerOnSale,
          [STRIPE_METADATA_CONSENT_AT_KEY]: termsAcceptedAt,
          [STRIPE_METADATA_CONSENT_VERSION_KEY]: offerOnSale,
          ...(selectedSubjects.length > 0
            ? { [STRIPE_METADATA_SUBJECTS_KEY]: selectedSubjects.join(",") }
            : {}),
          userId: actor.id,
          // Legacy web-fallback keys (kept for the web webhook + audit trail).
          tenantId: actor.tenantId,
          learnerId,
          planId,
          offerVersion: offerOnSale,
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
      details: {
        planId,
        offerVersion: offerOnSale,
        amountCents,
        sessionId: session.id,
        selectedSubjects,
        source: "bff-checkout-fallback",
      },
    });

    return ok({
      checkoutUrl: session.url,
      sessionId: session.id,
      offerVersion: offerOnSale,
      plan: planId,
      amountCents,
      currency,
      trialDays: plan.trialDays,
    });
  });
}

const GRANTING_ADDON_STATUSES = new Set<string>(ADDON_GRANTING_STATUSES);

/**
 * Per-learner ADD-ON checkout (AIVO Focus). Same fail-loud Stripe fallback
 * as the plan path, with the add-on invariants enforced up front:
 *  - guardian-scoped: a non-admin caller must guard the learner (404 miss);
 *  - price ONLY from the canonical add-on catalog + STRIPE_PRICE_FOCUS env;
 *  - base-plan eligibility from the catalog (enterprise = contract-resolved,
 *    never self-serve) — buying Focus NEVER changes the base plan;
 *  - ONE active paid rail per learner: a live entitlement from any rail
 *    blocks a second purchase with "managed on <origin>";
 *  - activation happens ONLY via the Stripe webhook → focus.addon.activated
 *    → durable consumer; this route never fabricates an entitlement.
 */
async function addonCheckout(
  req: Request,
  actor: { id: string; role: string; tenantId: string },
  args: { learnerId: string; addOnId?: string },
) {
  const { learnerId } = args;
  const addOnId = args.addOnId ?? FOCUS_ADDON_ID;
  if (addOnId !== FOCUS_ADDON_ID) return fail("ADDON_UNKNOWN", `Unknown add-on "${addOnId}"`, 400);
  const addOn = ADDON_CATALOG[addOnId];
  if (!addOn.selfServeCheckout || !addOn.active) {
    return fail("ADDON_NOT_SELF_SERVE", `Add-on "${addOnId}" cannot be purchased self-serve`, 400);
  }

  const db = await getDb();
  // Guardian scoping FIRST (parents lack device:manage; billing:manage got us
  // here, and a non-guardian must never learn whether the learner or feature exists).
  const scoped = await scopeLocalLearner(db, actor as never, learnerId);
  if (!scoped) return fail("NOT_FOUND", "Learner not found", 404);

  // Gate Focus add-on checkout on tenant-resolved `focusSessions` flag +
  // live Focus global kill helper so parents are never charged for a feature
  // disabled on their tenant.
  const focusEnabled =
    !isFocusGloballyKilled(process.env as Record<string, string | undefined>) &&
    (await isWebTenantFlagEnabled(actor.tenantId, "focusSessions"));
  if (!focusEnabled) {
    return fail(
      "FOCUS_UNAVAILABLE",
      "AIVO Focus is currently unavailable for this account.",
      403,
    );
  }

  // Base-plan eligibility from the canonical catalog. Enterprise learners get
  // Focus via contract provisioning, never a consumer checkout.
  const assignment = await loadLocalAssignment(db, actor.tenantId, learnerId);
  const basePlan: PlanId =
    assignment && assignment.status === "active" && isPlanId(assignment.planId) ? assignment.planId : "free";
  if (!isAddOnEligibleForBasePlan(addOnId, basePlan)) {
    return fail(
      "ADDON_NOT_ELIGIBLE",
      `AIVO Focus is not self-serve on the "${basePlan}" plan — enterprise inclusion is contract-managed.`,
      409,
    );
  }

  // Cross-rail duplicate guard: one active paid entitlement per learner
  // across web/Apple/Google/contract. Blocked with "managed on <origin>".
  const [live] = await db
    .select()
    .from(s.focusAddonEntitlements)
    .where(
      and(
        eq(s.focusAddonEntitlements.tenantId, actor.tenantId),
        eq(s.focusAddonEntitlements.learnerId, learnerId),
        eq(s.focusAddonEntitlements.addOnId, addOnId),
      ),
    );
  if (live && GRANTING_ADDON_STATUSES.has(live.status)) {
    return fail(
      "ADDON_ALREADY_ACTIVE",
      `AIVO Focus for this learner is already managed on ${live.origin}. Manage or cancel it there first.`,
      409,
    );
  }

  const secretKey = (process.env.STRIPE_SECRET_KEY || "").trim();
  if (!secretKey) {
    return fail(
      "CHECKOUT_UNCONFIGURED",
      `Checkout is unavailable: no payment provider is configured. Set STRIPE_SECRET_KEY (+ ${STORE_ENV_VARS.stripePriceFocus}) to enable the in-app checkout fallback, or configure BILLING_SVC_URL.`,
      503,
    );
  }
  const priceId = (process.env[STORE_ENV_VARS.stripePriceFocus] || "").trim();
  if (!priceId) {
    return fail(
      "STRIPE_PRICE_UNCONFIGURED",
      `AIVO Focus checkout is currently unavailable: no Stripe Price is configured (${STORE_ENV_VARS.stripePriceFocus} is empty).`,
      503,
    );
  }

  const day = new Date().toISOString().slice(0, 10);
  const idempotencyKey = `bff-checkout:${actor.tenantId}:${actor.id}:${learnerId}:addon-${addOnId}:${day}`;
  const planDescriptor = encodeFocusAddonPlan(learnerId);
  // Focus-specific return paths: the parent Focus center re-reads the SERVER
  // entitlement — the success redirect itself never claims activation.
  const successUrl = `${appBaseUrl(req)}/parent/focus?learner=${encodeURIComponent(learnerId)}&purchase=success&session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${appBaseUrl(req)}/parent/focus?learner=${encodeURIComponent(learnerId)}&purchase=canceled`;

  let session: { id: string; url: string };
  try {
    session = await createStripeCheckoutSession({
      secretKey,
      priceId,
      successUrl,
      cancelUrl,
      clientReferenceId: actor.tenantId,
      idempotencyKey,
      trialDays: addOn.trialDays, // 0 — Focus has NO trial by catalog
      requiresPaymentMethodForTrial: addOn.requiresPaymentMethodForTrial,
      metadata: {
        [STRIPE_METADATA_TENANT_KEY]: actor.tenantId,
        [STRIPE_METADATA_LEARNER_KEY]: learnerId,
        [STRIPE_METADATA_ADDON_KEY]: addOnId,
        [STRIPE_METADATA_PURCHASE_KIND_KEY]: "addon",
        [STRIPE_METADATA_CATALOG_VERSION_KEY]: ADDON_CATALOG_VERSION,
        userId: actor.id,
        source: "bff-checkout-fallback",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Stripe Checkout failed";
    await db
      .insert(s.paymentIntents)
      .values({
        tenantId: actor.tenantId,
        actorId: actor.id,
        country: "us",
        gateway: "stripe",
        plan: planDescriptor,
        amountCents: addOn.amountCents,
        currency: addOn.currency,
        status: "failed",
        gatewayRef: "",
        idempotencyKey,
      })
      .onConflictDoNothing();
    return fail("STRIPE_CHECKOUT_FAILED", message, 502);
  }

  await db
    .insert(s.paymentIntents)
    .values({
      tenantId: actor.tenantId,
      actorId: actor.id,
      country: "us",
      gateway: "stripe",
      plan: planDescriptor,
      amountCents: addOn.amountCents,
      currency: addOn.currency,
      status: "pending",
      gatewayRef: session.id,
      idempotencyKey,
    })
    .onConflictDoNothing();

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "start_focus_addon_checkout",
    resource: "billing/stripe",
    subjectId: learnerId,
    details: { addOnId, sessionId: session.id, catalogVersion: ADDON_CATALOG_VERSION, source: "bff-checkout-fallback" },
  });

  return ok({ checkoutUrl: session.url, sessionId: session.id });
}
