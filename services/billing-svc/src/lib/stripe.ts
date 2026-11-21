import Stripe from "stripe";
import {
  ADDON_CATALOG,
  ADDON_CATALOG_VERSION,
  BASELINE_CONSUMER_OFFER_VERSION,
  CONSUMER_OFFER_VERSIONS,
  FAMILY_OFFER_2026_11_VERSION,
  PLAN_CATALOG,
  getConsumerOffer,
  listAmountCentsForOffer,
  planDefinitionForOffer,
  resolveAcquisitionOfferVersion,
  type AddOnId,
  type PlanId,
} from "@aivo/billing-entitlements";
import { STRIPE_PRICE_FOCUS_ENV } from "@aivo/mobile-store-contract";
import { createLogger } from "@aivo/observability";
import { resolveReturnUrl, type ReturnUrlKind } from "./return-urls.js";

/**
 * Lazy Stripe client. The service can boot without keys (for local dev
 * or for the OpenAPI dump), but any route that needs Stripe will throw
 * `StripeNotConfiguredError` and the handler will translate it to 503.
 */

export class StripeNotConfiguredError extends Error {
  constructor(missing: string) {
    super(`Stripe is not configured: missing ${missing}`);
    this.name = "StripeNotConfiguredError";
  }
}

let cached: Stripe | null = null;

export class StripeModeMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeModeMismatchError";
  }
}

/**
 * Key mode must match the environment: a LIVE key in staging charges real
 * customers from a test environment; a TEST key in production silently
 * processes no real payments. Both are configuration incidents — refuse.
 */
export function assertStripeKeyMode(
  key: string,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): void {
  const isLive = key.startsWith("sk_live_") || key.startsWith("rk_live_");
  const isTest = key.startsWith("sk_test_") || key.startsWith("rk_test_");
  if (!isLive && !isTest) return; // non-standard prefix: let Stripe reject it
  if (nodeEnv === "production" && isTest) {
    throw new StripeModeMismatchError(
      "STRIPE_SECRET_KEY is a TEST-mode key but NODE_ENV=production — refusing to run production billing against test mode"
    );
  }
  if (nodeEnv !== "production" && isLive) {
    throw new StripeModeMismatchError(
      `STRIPE_SECRET_KEY is a LIVE-mode key but NODE_ENV=${nodeEnv ?? "development"} — refusing to point a non-production environment at live billing`
    );
  }
}

// Test-only client injection (route suites can't reach live Stripe). Refused
// outright in production — the guard makes an accidental prod override loud.
let clientOverrideForTests: Stripe | null = null;
export function setStripeClientForTests(client: unknown): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error("setStripeClientForTests is test-only — refusing in production");
  }
  clientOverrideForTests = (client as Stripe) ?? null;
}

export function getStripe(): Stripe {
  if (clientOverrideForTests) return clientOverrideForTests;
  if (cached) return cached;
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new StripeNotConfiguredError("STRIPE_SECRET_KEY");
  assertStripeKeyMode(key);
  cached = new Stripe(key, {
    // Pin the API version so behavior is stable. Bump deliberately.
    apiVersion: "2025-01-27.acacia" as Stripe.LatestApiVersion,
    typescript: true,
    maxNetworkRetries: 2,
  });
  return cached;
}

/** Whether a Stripe client is reachable (configured key or a test override). */
export function stripeConfigured(): boolean {
  return Boolean(clientOverrideForTests || process.env.STRIPE_SECRET_KEY);
}

/** Stripe unix seconds → Date (null-safe). Same convention as webhooks.ts. */
export function stripeUnixToDate(secs: number | null | undefined): Date | null {
  if (!secs) return null;
  return new Date(secs * 1000);
}

/** Fetch the current authoritative subscription state from Stripe. */
export async function retrieveStripeSubscription(
  stripeSubscriptionId: string,
): Promise<Stripe.Subscription> {
  return getStripe().subscriptions.retrieve(stripeSubscriptionId);
}

export function getWebhookSecret(): string {
  const v = process.env.STRIPE_WEBHOOK_SECRET;
  if (!v) throw new StripeNotConfiguredError("STRIPE_WEBHOOK_SECRET");
  return v;
}

export function getReturnUrl(kind: "billing_success" | "billing_cancel" | "portal_return"): string {
  const env = {
    billing_success: process.env.APP_BILLING_SUCCESS_URL,
    billing_cancel: process.env.APP_BILLING_CANCEL_URL,
    portal_return: process.env.STRIPE_CUSTOMER_PORTAL_RETURN_URL,
  } as const;
  const v = env[kind];
  if (!v) throw new StripeNotConfiguredError(kind.toUpperCase());
  return v;
}

const returnUrlLog = createLogger("billing-svc.return-urls");
const offerLog = createLogger("billing-svc.offers");

/**
 * The return URL a Stripe session may redirect to: the caller's only when it
 * points at a trusted first-party origin (lib/return-urls.ts), else the
 * configured default. Every checkout and portal session goes through here,
 * so a caller-supplied URL can never turn a first-party checkout into an open
 * redirect. The refused ORIGIN is logged (never the URL — it can carry ids).
 */
export function callerReturnUrl(raw: string | undefined, kind: ReturnUrlKind): string {
  return resolveReturnUrl(raw, kind, () => getReturnUrl(kind), {
    onReject: ({ origin }) => returnUrlLog.warn("untrusted return url ignored; using configured default", { kind, origin }),
  });
}

/** Plans that have a self-serve Stripe recurring price. */
export type SelfServePlan = Extract<PlanId, "pro" | "premium">;

export type StripeBillingInterval = "monthly" | "annual";

/**
 * The offer version new purchases are made under
 * (`AIVO_CONSUMER_OFFER_VERSION`; the baseline offer when unset). Read per
 * call: it is one env lookup, and tests flip it.
 */
export function acquisitionOfferVersion(): string {
  return resolveAcquisitionOfferVersion(process.env);
}

/**
 * Env vars holding the Stripe Prices of each OFFER VERSION. Every offer has
 * its own Prices: an offer is sold by pointing checkout at its Prices, and a
 * subscription's offer is read back from the Price it is billed on. The
 * baseline offer keeps the env names it has always had, so no existing
 * deployment needs reconfiguring.
 *
 * A Price is never shared between offers. A missing Price fails loud
 * (`StripeNotConfiguredError`); checkout never falls back to another offer's
 * Price, because that would charge one amount while showing another.
 */
export const OFFER_PRICE_ENV: Record<
  string,
  Record<SelfServePlan, Record<StripeBillingInterval, string>>
> = {
  [BASELINE_CONSUMER_OFFER_VERSION]: {
    pro: { monthly: "STRIPE_PRICE_PRO", annual: "STRIPE_PRICE_PRO_ANNUAL" },
    premium: { monthly: "STRIPE_PRICE_PREMIUM", annual: "STRIPE_PRICE_PREMIUM_ANNUAL" },
  },
  [FAMILY_OFFER_2026_11_VERSION]: {
    pro: { monthly: "STRIPE_PRICE_PRO_2026_11", annual: "STRIPE_PRICE_PRO_ANNUAL_2026_11" },
    premium: {
      monthly: "STRIPE_PRICE_PREMIUM_2026_11",
      annual: "STRIPE_PRICE_PREMIUM_ANNUAL_2026_11",
    },
  },
};

const SELF_SERVE_PRICE_ENV: Record<SelfServePlan, string> = {
  pro: OFFER_PRICE_ENV[BASELINE_CONSUMER_OFFER_VERSION].pro.monthly,
  premium: OFFER_PRICE_ENV[BASELINE_CONSUMER_OFFER_VERSION].premium.monthly,
};

function isSelfServePlanId(plan: string): plan is SelfServePlan {
  return plan === "pro" || plan === "premium";
}

/** The env var naming the Stripe Price of (plan, interval) under an offer. */
export function priceEnvForOffer(
  plan: SelfServePlan,
  interval: StripeBillingInterval,
  offerVersion: string = acquisitionOfferVersion(),
): string {
  const byPlan = OFFER_PRICE_ENV[getConsumerOffer(offerVersion)?.version ?? ""];
  if (!byPlan) {
    throw new StripeNotConfiguredError(`Stripe prices for offer version "${offerVersion}"`);
  }
  return byPlan[plan][interval];
}

/** Whether the Stripe Price of (plan, interval) under an offer is configured. */
export function offerPriceConfigured(
  plan: SelfServePlan,
  interval: StripeBillingInterval,
  offerVersion: string = acquisitionOfferVersion(),
): boolean {
  const byPlan = OFFER_PRICE_ENV[getConsumerOffer(offerVersion)?.version ?? ""];
  if (!byPlan) return false;
  const v = process.env[byPlan[plan][interval]];
  return typeof v === "string" && v.trim().length > 0;
}

/**
 * Stripe Price ID for a self-serve consumer plan under an offer version (the
 * offer on sale by default), sourced from env (never a hardcoded amount).
 * The displayed price comes from the offer registry and must match the
 * configured Stripe Price; `assertStripePriceMatchesOffer` checks that before
 * a checkout is created. Free needs no subscription and Enterprise is a
 * contract sale, so neither has a self-serve price.
 *
 * Legacy `family` subscriptions keep their existing Stripe price
 * (`STRIPE_PRICE_FAMILY`) for grandfathered all-access; new checkouts use
 * the Pro/Premium prices of the offer on sale.
 */
export function getPriceIdForPlan(
  plan: PlanId,
  offerVersion: string = acquisitionOfferVersion(),
): string {
  if (!isSelfServePlanId(plan)) {
    throw new StripeNotConfiguredError(
      `no self-serve Stripe price for plan "${plan}" (only Pro and Premium are purchasable; Free needs no subscription and Enterprise is contact-sales)`,
    );
  }
  const envName = priceEnvForOffer(plan, "monthly", offerVersion);
  const v = process.env[envName]?.trim();
  if (!v) throw new StripeNotConfiguredError(envName);
  return v;
}

/** What a configured Stripe Price sells: the plan, the offer and the interval. */
export interface ResolvedStripePrice {
  plan: SelfServePlan;
  offerVersion: string;
  interval: StripeBillingInterval;
}

/**
 * Map a Stripe Price id back to the plan, OFFER VERSION and interval it
 * sells, via the configured STRIPE_PRICE_* env vars of every registered
 * offer. This is the purchase record: a subscription's rights follow the
 * offer of the Price it is billed on, whatever its metadata says.
 *
 * Offers are scanned oldest first, so a Price mistakenly configured for two
 * offers resolves to the OLDER one. `offerPriceConfigProblems` reports that
 * misconfiguration; it must never silently grant a newer offer's terms.
 */
export function resolveStripePrice(priceId: string | null | undefined): ResolvedStripePrice | null {
  const id = (priceId ?? "").trim();
  if (!id) return null;
  for (const offerVersion of CONSUMER_OFFER_VERSIONS) {
    const byPlan = OFFER_PRICE_ENV[offerVersion];
    if (!byPlan) continue;
    for (const interval of ["monthly", "annual"] as const) {
      for (const plan of ["pro", "premium"] as const) {
        const configured = process.env[byPlan[plan][interval]]?.trim();
        if (configured && configured === id) return { plan, offerVersion, interval };
      }
    }
  }
  return null;
}

/**
 * Configuration errors in the offer Price env vars: a Price id configured
 * under more than one (offer, plan, interval). Empty when the configuration
 * is sound. Reported at boot and by the offer readiness endpoint.
 */
export function offerPriceConfigProblems(): string[] {
  const seen = new Map<string, string>();
  const problems: string[] = [];
  for (const offerVersion of CONSUMER_OFFER_VERSIONS) {
    const byPlan = OFFER_PRICE_ENV[offerVersion];
    if (!byPlan) continue;
    for (const plan of ["pro", "premium"] as const) {
      for (const interval of ["monthly", "annual"] as const) {
        const envName = byPlan[plan][interval];
        const configured = process.env[envName]?.trim();
        if (!configured) continue;
        const earlier = seen.get(configured);
        if (earlier) problems.push(`${envName} reuses the Stripe Price configured in ${earlier}`);
        else seen.set(configured, envName);
      }
    }
  }
  return problems;
}

/** A configured Stripe Price does not charge what its offer displays. */
export class StripePriceMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripePriceMismatchError";
  }
}

const verifiedOfferPrices = new Set<string>();

/** Test hook: forget which Prices have been verified. */
export function resetVerifiedOfferPricesForTests(): void {
  verifiedOfferPrices.clear();
}

/**
 * Verify that a configured Stripe Price charges exactly what its offer
 * displays: the offer's list amount (annual = monthly list x 10), in USD, on
 * the expected recurring interval. Called before a checkout session is
 * created, so a Price id pasted into the wrong env var can never charge a
 * family an amount other than the one it was shown.
 *
 * A mismatch on any offer other than the baseline THROWS and no checkout is
 * created. The baseline offer's Prices have been charging since before this
 * check existed, so a mismatch there is logged for an operator and does not
 * interrupt checkout. A verified Price is remembered for the process.
 */
export async function assertStripePriceMatchesOffer(args: {
  priceId: string;
  plan: SelfServePlan;
  interval: StripeBillingInterval;
  offerVersion: string;
}): Promise<void> {
  const key = `${args.offerVersion}|${args.plan}|${args.interval}|${args.priceId}`;
  if (verifiedOfferPrices.has(key)) return;
  const stripe = getStripe() as Stripe & {
    prices?: { retrieve?: (id: string) => Promise<Stripe.Price> };
  };
  // A stand-in client without the Prices API (unit-test fakes) cannot be
  // verified against; the real SDK always has it.
  if (typeof stripe.prices?.retrieve !== "function") return;
  const price = await stripe.prices.retrieve(args.priceId);
  const monthly = listAmountCentsForOffer(args.plan, args.offerVersion);
  const expectedAmount = args.interval === "annual" ? monthly * 10 : monthly;
  const expectedInterval = args.interval === "annual" ? "year" : "month";
  const problems: string[] = [];
  if (price.unit_amount !== expectedAmount) {
    problems.push(`unit_amount ${price.unit_amount} != ${expectedAmount}`);
  }
  if ((price.currency ?? "").toLowerCase() !== "usd") {
    problems.push(`currency ${price.currency} != usd`);
  }
  if (price.recurring?.interval !== expectedInterval) {
    problems.push(`interval ${price.recurring?.interval ?? "none"} != ${expectedInterval}`);
  }
  if (price.active === false) problems.push("price is archived");
  if (problems.length === 0) {
    verifiedOfferPrices.add(key);
    return;
  }
  const message =
    `Stripe Price ${args.priceId} does not match ${args.plan} (${args.interval}) of offer ` +
    `${args.offerVersion}: ${problems.join("; ")}`;
  if (args.offerVersion === BASELINE_CONSUMER_OFFER_VERSION) {
    offerLog.error("baseline Stripe price differs from the baseline offer; checkout not blocked", {
      priceId: args.priceId,
      plan: args.plan,
      interval: args.interval,
      problems,
    });
    return;
  }
  throw new StripePriceMismatchError(message);
}

/**
 * Length of the free trial offered on consumer plans, sourced from the
 * canonical plan catalog (Pro and Premium share one trialDays value; whether
 * a card is collected up front is `requiresPaymentMethodForTrial`, read at
 * checkout-session creation). Never hardcode a trial length elsewhere.
 */
export const CONSUMER_TRIAL_PERIOD_DAYS = PLAN_CATALOG.pro.trialDays;
/** @deprecated alias retained for compatibility. */
export const FAMILY_TRIAL_PERIOD_DAYS = CONSUMER_TRIAL_PERIOD_DAYS;

/**
 * Best-effort tenant identifier for Stripe API objects so we can map
 * webhook events back to our DB rows without scanning.
 */
export const STRIPE_METADATA_TENANT_KEY = "aivo_tenant_id";
export const STRIPE_METADATA_PLAN_KEY = "aivo_plan_id";
/** Learner the subscription item is for (per-learner subscription model). */
export const STRIPE_METADATA_LEARNER_KEY = "aivo_learner_id";
/** Comma-separated Pro additional-subject selections captured at checkout. */
export const STRIPE_METADATA_SUBJECTS_KEY = "aivo_selected_subjects";
/**
 * Retained for reconciliation/webhook sync of pre-existing tutor add-on
 * line items. Add-ons are no longer sold (both tiers are all-access), but
 * legacy Stripe items may still carry this metadata key.
 */
export const STRIPE_METADATA_TUTOR_SKU_KEY = "aivo_tutor_sku";
/**
 * When the parent accepted the trial auto-conversion terms (ISO-8601) and
 * the catalog version those terms described. Stamped onto the subscription
 * metadata at Checkout creation and persisted onto the local row by the
 * subscription webhook, so conversion consent is durable, queryable state
 * — not just a request flag.
 */
export const STRIPE_METADATA_CONSENT_AT_KEY = "aivo_terms_accepted_at";
export const STRIPE_METADATA_CONSENT_VERSION_KEY = "aivo_terms_version";
/**
 * The consumer OFFER VERSION the subscription was bought under. Stamped at
 * Checkout creation on the session and the subscription. The webhook prefers
 * the offer of the billed Price (`resolveStripePrice`) and falls back to this
 * stamp when the Price is not one it can map.
 */
export const STRIPE_METADATA_OFFER_VERSION_KEY = "aivo_offer_version";
/**
 * Per-learner ADD-ON purchases (AIVO Focus). `aivo_purchase_kind=addon` +
 * `aivo_addon_id` mark a subscription as an add-on so the webhook projector
 * routes it to `focus_addon_subscriptions` and NEVER into the plan pipeline
 * (an add-on must never become a plan row or touch learner_plan_assignments).
 * `aivo_catalog_version` stamps the ADDON_CATALOG_VERSION the purchase was
 * made under.
 */
export const STRIPE_METADATA_ADDON_KEY = "aivo_addon_id";
export const STRIPE_METADATA_PURCHASE_KIND_KEY = "aivo_purchase_kind";
export const STRIPE_METADATA_CATALOG_VERSION_KEY = "aivo_catalog_version";
export const STRIPE_PURCHASE_KIND_ADDON = "addon";
/**
 * Household multi-learner billing attribution. A household checkout stamps
 * the household billing account, the signed price snapshot it was consented
 * from, and the discount policy version, so the webhook reconciles the
 * verified provider event to EXACTLY that learner subscription and the
 * historical economics stay auditable.
 */
export const STRIPE_METADATA_HOUSEHOLD_KEY = "aivo_household_id";
export const STRIPE_METADATA_SNAPSHOT_KEY = "aivo_price_snapshot_id";
export const STRIPE_METADATA_POLICY_VERSION_KEY = "aivo_discount_policy_version";
export const STRIPE_METADATA_LEARNER_SUBSCRIPTION_KEY = "aivo_learner_subscription_id";

/**
 * Discount metadata stamped on a checkout session so the webhook can
 * reconcile the provider-confirmed payment back to the exact internal
 * reservation it consumes (RT-01).
 */
export const STRIPE_METADATA_DISCOUNT_CODE_KEY = "aivo_discount_code";
export const STRIPE_METADATA_DISCOUNT_RESERVATION_KEY = "aivo_discount_reservation_id";

/**
 * Durable, reconcilable provider mapping for an internal DISCOUNT coupon:
 * a REAL Stripe Coupon with a deterministic id derived from the code and
 * percentage, created on first use and reused forever after. `duration:
 * "once"` is the explicit campaign policy — a seasonal price discount
 * applies to the first charge, never silently to every renewal (C08).
 * A metadata-only code is not a discount; this object is what makes the
 * percentage visible in the session total and on the invoice.
 */
export async function ensureStripeCouponForDiscount(
  code: string,
  percentOff: number,
): Promise<string> {
  if (!Number.isFinite(percentOff) || percentOff <= 0 || percentOff > 100) {
    throw new Error(`invalid discount percentage ${percentOff} for code ${code}`);
  }
  const stripe = getStripe();
  const couponId = `AIVO-DISC-${code.toUpperCase().replace(/[^A-Z0-9_-]/g, "")}-${percentOff}`;
  try {
    const existing = await stripe.coupons.retrieve(couponId);
    if (existing && !(existing as any).deleted) return existing.id;
  } catch (err: any) {
    if (err?.statusCode !== 404 && err?.code !== "resource_missing") throw err;
  }
  try {
    const created = await stripe.coupons.create(
      {
        id: couponId,
        percent_off: percentOff,
        duration: "once",
        name: `AIVO ${code.toUpperCase()} (${percentOff}% off)`,
        metadata: { [STRIPE_METADATA_DISCOUNT_CODE_KEY]: code.toUpperCase() },
      },
      { idempotencyKey: `coupon:discount:${couponId}` },
    );
    return created.id;
  } catch (err: any) {
    // A concurrent caller created it between our retrieve and create.
    if (err?.code === "resource_already_exists") return couponId;
    throw err;
  }
}

export interface CheckoutDiscountArgs {
  /** The Stripe Coupon id from {@link ensureStripeCouponForDiscount}. */
  stripeCouponId: string;
  /** The internal coupon code (uppercased). */
  code: string;
  /** The internal reservation this session consumes on completion. */
  reservationId: string;
}

export interface CheckoutForPlanArgs {
  tenantId: string;
  userId: string;
  customerId?: string | null;
  customerEmail?: string | null;
  /** Pro and Premium are self-serve; Free needs none, Enterprise is contact-sales. */
  plan: SelfServePlan;
  /**
   * The offer version being bought. Defaults to the offer on sale; callers
   * that showed the buyer a quote pass the version that quote was built from.
   */
  offerVersion?: string;
  /** Learner this subscription is for (per-learner subscription model). */
  learnerId?: string | null;
  /** Pro additional-subject selections captured at checkout. */
  selectedSubjects?: readonly string[];
  successUrl?: string;
  cancelUrl?: string;
  /**
   * When the parent accepted the auto-conversion terms. Required by the
   * route before a trialing checkout is created; carried on subscription
   * metadata for durable consent.
   */
  termsAcceptedAt?: Date | null;
  /**
   * Suppress the free trial (repeat purchase — one 30-day trial per
   * tenant; cancel-then-recheckout must not mint another).
   */
  skipTrial?: boolean;
  /** Campaign attribution from the ?coupon=&utm_… signup link. */
  couponCode?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  /**
   * A server-validated, reserved DISCOUNT campaign to apply as a REAL
   * provider discount on this session (RT-01). When present the session's
   * authoritative total carries the percentage and Stripe-native promotion
   * entry is disabled — one price offer per checkout (non-stacking policy).
   */
  discount?: CheckoutDiscountArgs | null;
}

/** Drop null/undefined attribution so Stripe metadata stays a clean string map. */
function attributionMetadata(args: CheckoutForPlanArgs): Record<string, string> {
  const out: Record<string, string> = {};
  if (args.couponCode) out.couponCode = args.couponCode;
  if (args.utmSource) out.utmSource = args.utmSource;
  if (args.utmMedium) out.utmMedium = args.utmMedium;
  if (args.utmCampaign) out.utmCampaign = args.utmCampaign;
  return out;
}

/** Canonical metadata applied to both the session and the subscription. */
function checkoutMetadata(args: CheckoutForPlanArgs, offerVersion: string): Record<string, string> {
  const out: Record<string, string> = {
    [STRIPE_METADATA_TENANT_KEY]: args.tenantId,
    [STRIPE_METADATA_PLAN_KEY]: args.plan,
    [STRIPE_METADATA_OFFER_VERSION_KEY]: offerVersion,
    userId: args.userId,
    ...attributionMetadata(args),
  };
  if (args.learnerId) out[STRIPE_METADATA_LEARNER_KEY] = args.learnerId;
  if (args.selectedSubjects && args.selectedSubjects.length > 0) {
    out[STRIPE_METADATA_SUBJECTS_KEY] = args.selectedSubjects.join(",");
  }
  if (args.termsAcceptedAt) {
    out[STRIPE_METADATA_CONSENT_AT_KEY] = args.termsAcceptedAt.toISOString();
    // The terms the parent accepted are the terms of the offer being bought.
    out[STRIPE_METADATA_CONSENT_VERSION_KEY] = offerVersion;
  }
  if (args.discount) {
    out[STRIPE_METADATA_DISCOUNT_CODE_KEY] = args.discount.code;
    out[STRIPE_METADATA_DISCOUNT_RESERVATION_KEY] = args.discount.reservationId;
  }
  return out;
}

export async function createPlanCheckoutSession(
  args: CheckoutForPlanArgs,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe();
  const offerVersion =
    getConsumerOffer(args.offerVersion)?.version ?? acquisitionOfferVersion();
  const catalog = planDefinitionForOffer(args.plan, offerVersion);
  const trialDays = args.skipTrial ? 0 : catalog.trialDays;
  const priceId = getPriceIdForPlan(args.plan, offerVersion);
  await assertStripePriceMatchesOffer({
    priceId,
    plan: args.plan,
    interval: "monthly",
    offerVersion,
  });
  const metadata = checkoutMetadata(args, offerVersion);
  return stripe.checkout.sessions.create(
    {
      mode: "subscription",
      success_url: callerReturnUrl(args.successUrl, "billing_success"),
      cancel_url: callerReturnUrl(args.cancelUrl, "billing_cancel"),
      customer: args.customerId ?? undefined,
      customer_email: args.customerId ? undefined : (args.customerEmail ?? undefined),
      line_items: [
        {
          price: priceId,
          // ALWAYS 1. Subscriptions are strictly per learner: one checkout
          // covers exactly the learner in `aivo_learner_id`. Quantity must
          // never represent several learners — a quantity of N would charge
          // for N learners while the entitlement reconciles to only one
          // (learner_plan_assignments maps one item to one learner).
          quantity: 1,
        },
      ],
      client_reference_id: args.tenantId,
      metadata,
      // Card policy comes from the catalog. Today no trial-bearing plan
      // requires a card up front (`requiresPaymentMethodForTrial: false`),
      // so a trial checkout collects a payment method only if required; if
      // no card is on file at trial end the subscription is paused rather
      // than charging or silently lapsing.
      payment_method_collection:
        trialDays > 0 && !catalog.requiresPaymentMethodForTrial ? "if_required" : "always",
      subscription_data: {
        ...(trialDays > 0
          ? {
              trial_period_days: trialDays,
              trial_settings: {
                end_behavior: { missing_payment_method: "pause" as const },
              },
            }
          : {}),
        metadata,
      },
      // Non-stacking policy (RT-01/RT-02): a campaign discount travels as a
      // verified Stripe Coupon on the session — visible in the authoritative
      // total — and disables ad-hoc promotion-code entry for that session.
      // Stripe rejects `discounts` + `allow_promotion_codes` together.
      ...(args.discount
        ? { discounts: [{ coupon: args.discount.stripeCouponId }] }
        : { allow_promotion_codes: true }),
    },
    {
      // Keyed per learner: a parent starting checkout for a second learner
      // within Stripe's idempotency window must get a fresh session, not
      // learner A's cached session (which carries learner A's metadata).
      // The reservation id joins the key so a changed campaign/quote can
      // never resurrect a stale-priced session (C07).
      // A non-baseline offer joins the key too: a session minted before the
      // offer on sale changed must not be replayed at the earlier price.
      idempotencyKey: `checkout:plan:${args.tenantId}:${args.plan}:${args.userId}:${args.learnerId ?? "tenant"}${args.discount ? `:disc:${args.discount.reservationId}` : ""}${offerVersion === BASELINE_CONSUMER_OFFER_VERSION ? "" : `:offer:${offerVersion}`}`,
    },
  );
}

// ── household multi-learner checkout ─────────────────────────────────────────

/**
 * Stripe Price id for a (plan, interval). Monthly reuses the canonical
 * per-plan prices; annual (list × 10, two months free) requires its own
 * configured Price — a missing annual price fails loud, never bills the
 * monthly price for an annual consent.
 */
/** Env var holding each self-serve plan's BASELINE-offer annual Stripe Price. */
export const ANNUAL_PRICE_ENV: Record<SelfServePlan, string> = {
  pro: OFFER_PRICE_ENV[BASELINE_CONSUMER_OFFER_VERSION].pro.annual,
  premium: OFFER_PRICE_ENV[BASELINE_CONSUMER_OFFER_VERSION].premium.annual,
};

/**
 * P12 (owner accepted the recommended default on 2026-11-15): whether an
 * annual checkout can be priced for this plan, i.e. the annual Price of the
 * offer on sale is configured. GET /api/billing/plans serves it so the web
 * add-learner journey offers the annual option only when checkout can honour
 * it; setting the Price re-enables the option with no code change.
 */
export function annualPriceConfigured(
  plan: SelfServePlan,
  offerVersion: string = acquisitionOfferVersion(),
): boolean {
  return offerPriceConfigured(plan, "annual", offerVersion);
}

export function getPriceIdForPlanInterval(
  plan: SelfServePlan,
  interval: "monthly" | "annual",
  offerVersion: string = acquisitionOfferVersion(),
): string {
  if (interval === "monthly") return getPriceIdForPlan(plan, offerVersion);
  const envName = priceEnvForOffer(plan, "annual", offerVersion);
  const v = process.env[envName]?.trim();
  if (!v) throw new StripeNotConfiguredError(envName);
  return v;
}

/**
 * Stripe Coupon id representing a household positional discount percentage
 * (e.g. STRIPE_COUPON_HOUSEHOLD_15 → a 15%-forever coupon). Returns null
 * when the percentage cannot be represented for this deployment — callers
 * must then FAIL CLOSED (no checkout at an incorrect amount) and route the
 * account to the approved managed path. 0% needs no coupon.
 */
export function getHouseholdCouponIdForPercent(percent: number): string | null {
  if (percent === 0) return "";
  const v = process.env[`STRIPE_COUPON_HOUSEHOLD_${percent}`];
  return v && v.trim() ? v.trim() : null;
}

export interface HouseholdCheckoutArgs {
  tenantId: string | null;
  userId: string;
  customerId?: string | null;
  customerEmail?: string | null;
  plan: SelfServePlan;
  interval: "monthly" | "annual";
  /** Exactly ONE learner — household checkout never sells learner quantity. */
  learnerId: string;
  /**
   * The offer version the consented quote was built from (the version the
   * new learner subscription row is stamped with). Defaults to the offer on
   * sale.
   */
  offerVersion?: string;
  householdId: string;
  /** The consumed signed price snapshot this consent was given on. */
  priceSnapshotId: string;
  learnerSubscriptionId: string;
  discountPolicyVersion: string;
  /** Positional percentage from the snapshot (server-computed only). */
  discountPercent: number;
  selectedSubjects?: readonly string[];
  successUrl?: string;
  cancelUrl?: string;
  termsAcceptedAt: Date;
  skipTrial?: boolean;
  /**
   * RT-02: the campaign selected in the SIGNED household quote (non-stacking
   * — only ever present when the positional discount is 0%). Applied as a
   * real first-charge Stripe coupon; the reservation is consumed by the
   * completed-session webhook.
   */
  campaignDiscount?: CheckoutDiscountArgs | null;
}

function householdCheckoutMetadata(
  args: HouseholdCheckoutArgs,
  offerVersion: string,
): Record<string, string> {
  const out: Record<string, string> = {
    [STRIPE_METADATA_PLAN_KEY]: args.plan,
    [STRIPE_METADATA_OFFER_VERSION_KEY]: offerVersion,
    [STRIPE_METADATA_LEARNER_KEY]: args.learnerId,
    [STRIPE_METADATA_HOUSEHOLD_KEY]: args.householdId,
    [STRIPE_METADATA_SNAPSHOT_KEY]: args.priceSnapshotId,
    [STRIPE_METADATA_LEARNER_SUBSCRIPTION_KEY]: args.learnerSubscriptionId,
    [STRIPE_METADATA_POLICY_VERSION_KEY]: args.discountPolicyVersion,
    [STRIPE_METADATA_CONSENT_AT_KEY]: args.termsAcceptedAt.toISOString(),
    [STRIPE_METADATA_CONSENT_VERSION_KEY]: offerVersion,
    userId: args.userId,
  };
  if (args.tenantId) out[STRIPE_METADATA_TENANT_KEY] = args.tenantId;
  if (args.selectedSubjects && args.selectedSubjects.length > 0) {
    out[STRIPE_METADATA_SUBJECTS_KEY] = args.selectedSubjects.join(",");
  }
  if (args.campaignDiscount) {
    out[STRIPE_METADATA_DISCOUNT_CODE_KEY] = args.campaignDiscount.code;
    out[STRIPE_METADATA_DISCOUNT_RESERVATION_KEY] = args.campaignDiscount.reservationId;
  }
  return out;
}

/**
 * Checkout session for ONE household learner subscription. Quantity is the
 * literal 1 by construction (one billing record ↔ one learner); the
 * positional discount is applied as a verified Stripe Coupon resolved
 * server-side from the signed price snapshot — never from anything the
 * client sent. Throws StripeNotConfiguredError when the plan/interval price
 * is unconfigured and HouseholdDiscountNotRepresentableError when the
 * required coupon is missing (callers fail closed).
 */
export class HouseholdDiscountNotRepresentableError extends Error {
  constructor(public readonly percent: number) {
    super(
      `Stripe cannot represent the ${percent}% household discount (STRIPE_COUPON_HOUSEHOLD_${percent} is not configured) — failing closed instead of charging an incorrect amount`,
    );
    this.name = "HouseholdDiscountNotRepresentableError";
  }
}

export async function createHouseholdLearnerCheckoutSession(
  args: HouseholdCheckoutArgs,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe();
  const offerVersion =
    getConsumerOffer(args.offerVersion)?.version ?? acquisitionOfferVersion();
  const catalog = planDefinitionForOffer(args.plan, offerVersion);
  const trialDays = args.skipTrial ? 0 : catalog.trialDays;
  // RT-02 non-stacking invariant: the provider accepts one discount per
  // session, and the signed quote only ever selects a campaign when the
  // positional household discount is 0%. A snapshot that violates this is a
  // policy bug — refuse rather than pick silently.
  if (args.campaignDiscount && args.discountPercent !== 0) {
    throw new Error(
      `household checkout cannot carry both a ${args.discountPercent}% household discount and campaign ${args.campaignDiscount.code} — one discount per session`,
    );
  }
  const couponId = args.campaignDiscount
    ? args.campaignDiscount.stripeCouponId
    : getHouseholdCouponIdForPercent(args.discountPercent);
  if (couponId === null) throw new HouseholdDiscountNotRepresentableError(args.discountPercent);
  const priceId = getPriceIdForPlanInterval(args.plan, args.interval, offerVersion);
  await assertStripePriceMatchesOffer({
    priceId,
    plan: args.plan,
    interval: args.interval,
    offerVersion,
  });
  const metadata = householdCheckoutMetadata(args, offerVersion);
  return stripe.checkout.sessions.create(
    {
      mode: "subscription",
      success_url: callerReturnUrl(args.successUrl, "billing_success"),
      cancel_url: callerReturnUrl(args.cancelUrl, "billing_cancel"),
      customer: args.customerId ?? undefined,
      customer_email: args.customerId ? undefined : (args.customerEmail ?? undefined),
      // ONE item, quantity 1: this checkout is attributable to exactly one
      // learner. Never a quantity — several learners means several
      // subscriptions, each with its own position and price.
      line_items: [{ price: priceId, quantity: 1 }],
      ...(couponId ? { discounts: [{ coupon: couponId }] } : { allow_promotion_codes: false }),
      client_reference_id: args.tenantId ?? args.householdId,
      metadata,
      payment_method_collection:
        trialDays > 0 && !catalog.requiresPaymentMethodForTrial ? "if_required" : "always",
      subscription_data: {
        ...(trialDays > 0
          ? {
              trial_period_days: trialDays,
              trial_settings: {
                end_behavior: { missing_payment_method: "pause" as const },
              },
            }
          : {}),
        metadata,
      },
    },
    {
      // Keyed per snapshot: a double-submit of the same consented preview
      // reuses one session; a fresh preview mints a fresh session.
      idempotencyKey: `checkout:household:${args.householdId}:${args.priceSnapshotId}`,
    },
  );
}

/**
 * Sync the recurring positional household discount coupon and policy metadata
 * onto an existing Stripe household subscription when a household rebalance
 * shifts a learner's position (e.g., sibling cancellation/refund or
 * verification-hold release). No-ops cleanly when Stripe or subscription
 * update support is unavailable in unit-test stubs.
 */
export async function syncHouseholdSubscriptionDiscountOnStripe(args: {
  stripeSubscriptionId: string;
  discountPercent: number;
  policyVersion: string;
  householdId: string;
  learnerId: string;
}): Promise<boolean> {
  if (!stripeConfigured()) return false;
  let stripe: any;
  try {
    stripe = getStripe();
  } catch {
    return false;
  }
  if (typeof stripe?.subscriptions?.update !== "function") return false;
  const couponId = getHouseholdCouponIdForPercent(args.discountPercent);
  if (couponId === null) {
    throw new HouseholdDiscountNotRepresentableError(args.discountPercent);
  }
  await stripe.subscriptions.update(
    args.stripeSubscriptionId,
    {
      discounts: couponId ? [{ coupon: couponId }] : [],
      metadata: {
        [STRIPE_METADATA_HOUSEHOLD_KEY]: args.householdId,
        [STRIPE_METADATA_LEARNER_KEY]: args.learnerId,
        [STRIPE_METADATA_POLICY_VERSION_KEY]: args.policyVersion,
      },
    } as Stripe.SubscriptionUpdateParams,
    {
      idempotencyKey: `rebalance:household:${args.householdId}:${args.stripeSubscriptionId}:${args.policyVersion}:pct${args.discountPercent}`,
    },
  );
  return true;
}

export interface PortalSessionArgs {
  customerId: string;
  returnUrl?: string;
  /**
   * Distinguishes successive portal sessions for the same customer in
   * the same minute. The default uses a minute-grained timestamp so
   * accidental double-clicks within the minute reuse the same session,
   * but a deliberate retry on a new minute creates a fresh one.
   */
  idempotencyDiscriminator?: string;
}

export async function createBillingPortalSession(
  args: PortalSessionArgs,
): Promise<Stripe.BillingPortal.Session> {
  const stripe = getStripe();
  const minuteBucket = args.idempotencyDiscriminator ?? String(Math.floor(Date.now() / 60_000));
  return stripe.billingPortal.sessions.create(
    {
      customer: args.customerId,
      return_url: callerReturnUrl(args.returnUrl, "portal_return"),
    },
    {
      idempotencyKey: `portal:${args.customerId}:${minuteBucket}`,
    },
  );
}

/**
 * End a Stripe subscription NOW (sponsored-access transition: the household
 * must stop being charged the moment a sponsor takes over — leaving the
 * subscription billing while the UI shows "$0, covered by the sponsor" would
 * silently double-charge). Idempotent per subscription; Stripe treats
 * cancelling an already-cancelled subscription as an error, so callers guard
 * on their own state first.
 */
export async function cancelStripeSubscriptionNow(
  stripeSubscriptionId: string,
): Promise<Stripe.Subscription> {
  const stripe = getStripe();
  return stripe.subscriptions.cancel(
    stripeSubscriptionId,
    // Unused time is credited back to the customer balance rather than
    // silently kept — the design's "ends today with a prorated credit".
    { prorate: true } as Stripe.SubscriptionCancelParams,
    { idempotencyKey: `sub:cancelNow:${stripeSubscriptionId}` },
  );
}

export async function cancelStripeSubscriptionAtPeriodEnd(
  stripeSubscriptionId: string,
  cancel: boolean,
): Promise<Stripe.Subscription> {
  const stripe = getStripe();
  // Cancel and resume are toggles on the same field, so the key
  // includes the intended state. Replaying the same desired state is
  // a no-op; replaying the opposite state creates a new operation.
  return stripe.subscriptions.update(
    stripeSubscriptionId,
    { cancel_at_period_end: cancel },
    { idempotencyKey: `sub:cancelAtPeriodEnd:${stripeSubscriptionId}:${cancel ? "1" : "0"}` },
  );
}

/** Change the plan on an existing subscription (used by the plan-change route). */
export async function changeSubscriptionPlan(args: {
  stripeSubscriptionId: string;
  newPriceId: string;
  /** Canonical plan the new price belongs to; stamped onto metadata. */
  newPlan?: PlanId;
  /** Offer version the new price belongs to; stamped onto metadata. */
  newOfferVersion?: string;
  /** Stripe spreads or charges the proration immediately by default. */
  prorationBehavior?: Stripe.SubscriptionUpdateParams.ProrationBehavior;
}): Promise<Stripe.Subscription> {
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(args.stripeSubscriptionId);
  const firstItem = sub.items.data[0];
  if (!firstItem) throw new Error("subscription has no items to change");
  // A plan change during the trial keeps the trial clock (Stripe preserves
  // trial_end on item price swaps); no proration is charged until the
  // trial converts. Metadata is updated in the same call so webhook plan
  // resolution stays consistent with the billed price.
  return stripe.subscriptions.update(
    args.stripeSubscriptionId,
    {
      items: [{ id: firstItem.id, price: args.newPriceId }],
      proration_behavior: args.prorationBehavior ?? "create_prorations",
      ...(args.newPlan
        ? {
            metadata: {
              ...sub.metadata,
              [STRIPE_METADATA_PLAN_KEY]: args.newPlan,
              ...(args.newOfferVersion
                ? { [STRIPE_METADATA_OFFER_VERSION_KEY]: args.newOfferVersion }
                : {}),
            },
          }
        : {}),
    },
    { idempotencyKey: `sub:planChange:${args.stripeSubscriptionId}:${args.newPriceId}` },
  );
}

/**
 * Map a Stripe Price id back to its canonical plan via the configured
 * STRIPE_PRICE_* env vars. The authoritative answer for "what plan is this
 * subscription on" — metadata is the fallback, since a price swap without
 * a metadata update must not leave the local plan stale.
 */
export function getPlanForPriceId(priceId: string | null | undefined): SelfServePlan | null {
  // Monthly AND annual prices of EVERY registered offer name a plan. Callers
  // that also need the offer version or the interval use `resolveStripePrice`.
  return resolveStripePrice(priceId)?.plan ?? null;
}

// ── Per-learner add-on checkout (AIVO Focus) ─────────────────────────────────

/** Env var per self-serve add-on Stripe Price (name from the store contract). */
const ADDON_PRICE_ENV: Record<AddOnId, string> = {
  focus: STRIPE_PRICE_FOCUS_ENV,
};

/**
 * Stripe Price ID for a self-serve add-on, sourced from env (never a
 * hardcoded amount). Focus is $9.99 per learner per month — the displayed
 * price comes from the canonical ADD-ON catalog and must match the
 * configured Stripe Price. Throws StripeNotConfiguredError (→ 503) when
 * unset: the rail is OFF, never guessed.
 */
export function getPriceIdForAddOn(addOn: AddOnId): string {
  const envName = ADDON_PRICE_ENV[addOn];
  const v = process.env[envName];
  if (!v) throw new StripeNotConfiguredError(envName);
  return v;
}

/**
 * Map a Stripe Price id back to its canonical add-on via the configured
 * STRIPE_PRICE_FOCUS env var — the webhook-side authority for "is this
 * subscription an add-on", alongside the aivo_purchase_kind metadata.
 */
export function getAddOnForPriceId(priceId: string | null | undefined): AddOnId | null {
  if (!priceId) return null;
  for (const [addOn, envName] of Object.entries(ADDON_PRICE_ENV)) {
    if (process.env[envName] && process.env[envName] === priceId) {
      return addOn as AddOnId;
    }
  }
  return null;
}

export interface CheckoutForAddOnArgs {
  tenantId: string;
  userId: string;
  customerId?: string | null;
  customerEmail?: string | null;
  /** Canonical add-on ("focus"). */
  addOnId: AddOnId;
  /** REQUIRED: the learner this per-learner add-on subscription is for. */
  learnerId: string;
  successUrl?: string;
  cancelUrl?: string;
  /** When the parent accepted the subscription terms (required by the route). */
  termsAcceptedAt?: Date | null;
}

/** Canonical add-on metadata applied to both the session and the subscription. */
function addOnCheckoutMetadata(args: CheckoutForAddOnArgs): Record<string, string> {
  const out: Record<string, string> = {
    [STRIPE_METADATA_TENANT_KEY]: args.tenantId,
    [STRIPE_METADATA_LEARNER_KEY]: args.learnerId,
    [STRIPE_METADATA_ADDON_KEY]: args.addOnId,
    [STRIPE_METADATA_PURCHASE_KIND_KEY]: STRIPE_PURCHASE_KIND_ADDON,
    [STRIPE_METADATA_CATALOG_VERSION_KEY]: ADDON_CATALOG_VERSION,
    userId: args.userId,
  };
  if (args.termsAcceptedAt) {
    out[STRIPE_METADATA_CONSENT_AT_KEY] = args.termsAcceptedAt.toISOString();
    out[STRIPE_METADATA_CONSENT_VERSION_KEY] = ADDON_CATALOG_VERSION;
  }
  return out;
}

/**
 * Checkout session for a per-learner ADD-ON subscription. Independent of the
 * base plan: a separate Stripe subscription, no trial (the add-on catalog
 * carries trialDays 0 — "trial not applicable"), quantity always 1 (one
 * learner). NEVER touches the plan checkout path.
 */
export async function createAddOnCheckoutSession(
  args: CheckoutForAddOnArgs,
): Promise<Stripe.Checkout.Session> {
  const stripe = getStripe();
  const catalog = ADDON_CATALOG[args.addOnId];
  if (catalog.trialDays !== 0) {
    // The Focus add-on has no trial by contract; a catalog change here must
    // be a deliberate code change, not silently honored.
    throw new Error(`add-on ${args.addOnId} declares trialDays ${catalog.trialDays}; expected 0`);
  }
  return stripe.checkout.sessions.create(
    {
      mode: "subscription",
      success_url: callerReturnUrl(args.successUrl, "billing_success"),
      cancel_url: callerReturnUrl(args.cancelUrl, "billing_cancel"),
      customer: args.customerId ?? undefined,
      customer_email: args.customerId ? undefined : (args.customerEmail ?? undefined),
      line_items: [{ price: getPriceIdForAddOn(args.addOnId), quantity: 1 }],
      client_reference_id: args.tenantId,
      metadata: addOnCheckoutMetadata(args),
      payment_method_collection: "always",
      subscription_data: { metadata: addOnCheckoutMetadata(args) },
      allow_promotion_codes: true,
    },
    {
      // Keyed per learner, mirroring the plan-checkout convention: starting
      // checkout for a second learner within Stripe's idempotency window
      // must get a fresh session, never learner A's cached one.
      idempotencyKey: `checkout:addon:${args.tenantId}:${args.addOnId}:${args.userId}:${args.learnerId}`,
    },
  );
}

// ── Invoice retrieval ────────────────────────────────────────────────────────

/** Retrieve a single Stripe invoice (for cache refresh / PDF backfill). */
export async function retrieveInvoice(stripeInvoiceId: string): Promise<Stripe.Invoice> {
  return getStripe().invoices.retrieve(stripeInvoiceId);
}

export interface ListInvoicesArgs {
  customerId: string;
  /** Unix-seconds bounds, inclusive. */
  createdGte?: number;
  createdLte?: number;
  limit?: number;
}

/** List a customer's invoices within an optional created-date window. */
export async function listStripeInvoices(args: ListInvoicesArgs): Promise<Stripe.Invoice[]> {
  const stripe = getStripe();
  const created: { gte?: number; lte?: number } | undefined =
    args.createdGte || args.createdLte
      ? {
          ...(args.createdGte ? { gte: args.createdGte } : {}),
          ...(args.createdLte ? { lte: args.createdLte } : {}),
        }
      : undefined;
  const page = await stripe.invoices.list({
    customer: args.customerId,
    limit: Math.min(100, Math.max(1, args.limit ?? 50)),
    ...(created ? { created } : {}),
  });
  return page.data;
}

/**
 * Fetch the raw PDF bytes for an invoice so they can be re-hosted in our
 * own object storage and served via short-lived signed URLs (we never
 * hand customers Stripe's hosted URL directly — see ADR 0033). Stripe's
 * `invoice_pdf` is an authenticated URL; the secret key authorizes it.
 */
export async function downloadInvoicePdf(stripeInvoiceId: string): Promise<Buffer> {
  const stripe = getStripe();
  const invoice = await stripe.invoices.retrieve(stripeInvoiceId);
  if (!invoice.invoice_pdf) {
    throw new Error(`invoice ${stripeInvoiceId} has no PDF available yet`);
  }
  const res = await fetch(invoice.invoice_pdf, {
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY ?? ""}` },
  });
  if (!res.ok) throw new Error(`failed to fetch invoice PDF: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// ── Metered usage reporting ──────────────────────────────────────────────────

/**
 * Report metered seat usage to Stripe for a subscription item. Used by
 * the nightly utilization job for usage-based district contracts. The
 * idempotency key is bucketed by the usage timestamp's day so a re-run
 * of the same night does not double-report.
 */
export async function reportMeteredUsage(args: {
  subscriptionItemId: string;
  quantity: number;
  timestamp?: number; // unix seconds; defaults to now
  action?: "increment" | "set";
}): Promise<Stripe.UsageRecord> {
  const stripe = getStripe();
  const ts = args.timestamp ?? Math.floor(Date.now() / 1000);
  const dayBucket = Math.floor(ts / 86_400);
  return (stripe as any).subscriptionItems.createUsageRecord(
    args.subscriptionItemId,
    { quantity: args.quantity, timestamp: ts, action: args.action ?? "set" },
    { idempotencyKey: `usage:${args.subscriptionItemId}:${dayBucket}:${args.action ?? "set"}` },
  );
}
