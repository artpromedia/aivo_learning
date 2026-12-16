import { audited } from "@aivo/audit-client";
import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { desc, eq } from "drizzle-orm";
import { adminScopeAllows } from "../lib/tenant-scope.js";
import { authorizeEnrollment, withEnrollmentTransaction, certificationRequestContext, UnsupportedEnrollmentError } from "../lib/enrollment-qualification.js";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
} from "@aivo/security";
import {
  subscriptions,
  tutorSubscriptions,
  invoices as invoicesTable,
  learners,
  tutorSessions,
} from "@aivo/db";
import {
  ALL_ADDON_IDS,
  ALL_PLAN_IDS,
  ALL_TUTOR_SKUS,
  computeEffectiveTutorSkus,
  deriveLifecycleStatus,
  getAddOnDisplayPrice,
  getIncludedTutorSkusForPlan,
  isAddOnId,
  isLifecycleStatus,
  isPlanId,
  isPurchaseOrigin,
  isSelfServePlan,
  isTutorAddonGranting,
  isTutorSku,
  normalizeStoredPlan,
  normalizeTutorSubscriptionStatus,
  offerTermsFor,
  planDefinitionForOffer,
  ADDON_CATALOG as CANONICAL_ADDONS,
  type PlanId,
  type PurchaseOrigin,
  type SubscriptionRecord,
  type SubscriptionStatus,
  type TutorSubscriptionRecord,
} from "@aivo/billing-entitlements";
import {
  createPlanCheckoutSession,
  createBillingPortalSession,
  cancelStripeSubscriptionAtPeriodEnd,
  changeSubscriptionPlan,
  ensureStripeCouponForDiscount,
  getPriceIdForPlan,
  retrieveStripeSubscription,
  stripeConfigured,
  annualPriceConfigured,
  acquisitionOfferVersion,
  assertStripePriceMatchesOffer,
  offerPriceConfigured,
  stripeUnixToDate,
  StripeNotConfiguredError,
  StripePriceMismatchError,
  type CheckoutDiscountArgs,
} from "../lib/stripe.js";
import { servedPlanCatalog } from "../lib/offer-catalog.js";
import { lookupCoupon, validateCouponRow } from "../lib/coupon-store.js";
import { priceCampaignGate } from "../lib/price-campaigns.js";
import {
  attachReservationToCheckout,
  findLiveBoundReservationForUserTenant,
  findLiveReservationForUserTenant,
  findLiveUnattachedReservation,
  reserveDiscount,
  DiscountReservationError,
} from "../lib/discount-reservations.js";
import { enqueueFreeActivated } from "../lib/subscription-emails.js";
import {
  decideLegacyFreeActivation,
  freeChoice,
  isUuid,
  LEARNER_REQUIRED_CODE,
  SPONSORSHIP_ENDED_CODE,
  SUBSCRIPTION_ACTIVE_CODE,
} from "../lib/free-activation.js";
import { loadLearnerEffectivePlan, loadLearnerRow } from "../lib/learner-assignments.js";
import {
  resolveEffectiveHouseholdPolicyForViewer,
  resolveHouseholdPolicy,
} from "../lib/household-billing.js";
import { checkoutSessionsCreated, portalSessionsCreated } from "../lib/metrics.js";
import { emitBillingAudit } from "../lib/audit.js";
import { createLogger } from "@aivo/observability";
import {
  listPlansSchema,
  getSubscriptionSchema,
  createSubscriptionSchema,
  cancelSubscriptionSchema,
  getUsageSchema,
  listInvoicesSchema,
  createCheckoutSessionSchema,
  assertUnappliedDiscountReason,
  type UnappliedDiscountReason,
  createPortalSessionSchema,
  resumeSubscriptionSchema,
  getEntitlementsSchema,
  selfServePlanChangeSchema,
  activateFreeSchema,
} from "./schemas.js";
import { billingRouteLog } from "../lib/route-log.js";
import { requireBillingSupportReason } from "../lib/support-read.js";

const auditLog = createLogger("billing-svc.plans");

async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header", code: "missing_bearer_token" });
  }
  let user: JWTPayload;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token", code: "invalid_token" });
  }
  // ADR 0020 — x-aivo-active-role is a hint, never a grant.
  const activeRole = checkActiveRole(user.role, req.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: user.availableRoles,
  });
  if (!activeRole.ok) {
    billingRouteLog.logger.warn(
      {
        event: ACTIVE_ROLE_SPOOFING_EVENT,
        userId: user.sub,
        tenantId: user.tenantId,
        requested: activeRole.requested,
        granted: activeRole.granted,
      },
      "rejected x-aivo-active-role header (token does not grant the requested role)",
    );
    return reply.status(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
  }
  (req as any).user = user;
}

function ensureTenantAccess(user: JWTPayload, tenantId: string, reply: FastifyReply): boolean {
  if (user.tenantId === tenantId || adminScopeAllows(user, tenantId)) return true;
  reply.status(403).send({ error: "Access denied" });
  return false;
}

/**
 * Roles allowed to read/manage a tenant's BILLING state (subscription,
 * card, invoices, cancellation, plan changes). Learners must never see
 * billing, and care-team members (teachers/caregivers/therapists) are not
 * granted the parent's payment details by tenant membership alone —
 * entitlement reads (which tutors are unlocked) stay open to the tenant.
 */
const BILLING_MANAGER_ROLES = new Set([
  "PARENT",
  "PLATFORM_ADMIN",
  "DISTRICT_ADMIN",
  "SCHOOL_ADMIN",
]);

function ensureBillingAccess(user: JWTPayload, tenantId: string, reply: FastifyReply): boolean {
  if (!ensureTenantAccess(user, tenantId, reply)) return false;
  if (!BILLING_MANAGER_ROLES.has(user.role)) {
    reply.status(403).send({ error: "Billing is only visible to the account owner" });
    return false;
  }
  return true;
}

function normalizeStatus(stripeStatus: string | null, legacy: string | null): SubscriptionStatus {
  const s = (stripeStatus || legacy || "").toLowerCase();
  switch (s) {
    case "trialing":
    case "active":
    case "past_due":
    case "unpaid":
    case "canceled":
    case "incomplete":
    case "incomplete_expired":
      return s;
    case "cancelled":
      return "canceled";
    default:
      return "inactive";
  }
}

async function loadSubscriptionRow(db: any, tenantId: string) {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);
  return rows[0] ?? null;
}

async function loadTutorSubsForTenant(db: any, tenantId: string) {
  return db.select().from(tutorSubscriptions).where(eq(tutorSubscriptions.tenantId, tenantId));
}

function toSubscriptionRecord(row: any): SubscriptionRecord | null {
  if (!row) return null;
  // Legacy rows (family/single/district) and any unrecognized plan
  // normalize to a canonical plan; grandfathered paid customers map to
  // premium-equivalent all-access so no existing subscriber loses access.
  const plan: PlanId = normalizeStoredPlan(row.plan).planId;
  return {
    plan,
    status: normalizeStatus(row.stripeStatus ?? null, row.status ?? null),
    cancelAtPeriodEnd: Boolean(row.cancelAtPeriodEnd),
    currentPeriodEnd: row.currentPeriodEnd ?? null,
  };
}

function toTutorSubRecords(rows: any[]): TutorSubscriptionRecord[] {
  const out: TutorSubscriptionRecord[] = [];
  for (const r of rows) {
    if (!isTutorSku(r.tutorSku)) continue;
    out.push({
      tutorSku: r.tutorSku,
      status: normalizeTutorSubscriptionStatus(r.status),
      // Read so a grace_period add-on stops counting at its end date even
      // before the daily `billing.addon-grace-expiry` job flips the row.
      graceEndsAt: r.graceEndsAt ?? null,
    });
  }
  return out;
}

// Four canonical, per-learner plans. Prices, inclusions, and the
// selectable-subject pool come from @aivo/billing-entitlements (the single
// source of truth) — never hardcode an amount here. The served list is built
// per OFFER VERSION in lib/offer-catalog.ts (`servedPlanCatalog`): this route
// serves the offer ON SALE, and each plan names the offer it was built from.

// Per-learner ADD-ONS (AIVO Focus). Sourced from the canonical add-on
// catalog in @aivo/billing-entitlements — never hardcode an amount here.
// Add-ons are NOT plans: they render separately from the plan tiers, never
// as a fourth pricing column, and purchasing one never changes the base
// plan, tutors, subjects, weekly minutes, or collaboration seats. The wire
// shape keeps the legacy `id/name/price/interval` fields (the `addons`
// array predates Focus) and adds structured catalog data.
const ADDON_CATALOG = ALL_ADDON_IDS.filter((id) => CANONICAL_ADDONS[id].active).map((id) => {
  const def = CANONICAL_ADDONS[id];
  return {
    id: def.id,
    name: def.displayName,
    version: def.version,
    price: def.amountCents / 100,
    amountCents: def.amountCents,
    currency: def.currency,
    interval: def.billingInterval,
    // WEB display only — mobile store UIs must render the store-localized
    // price from StoreKit / Play Billing, never this string.
    priceLabel: getAddOnDisplayPrice(def.id),
    pricingModel: def.pricingModel,
    perLearner: def.pricingModel === "per_learner",
    trialDays: def.trialDays,
    requiresPaymentMethodForTrial: def.requiresPaymentMethodForTrial,
    eligibleBasePlans: def.eligibleBasePlans,
    enterpriseContractEligible: def.enterpriseContractEligible,
    selfServeCheckout: def.selfServeCheckout,
    active: def.active,
    description:
      "Distraction-free AIVO learning on this learner's linked devices. Changes no plans, tutors, subjects, or minutes.",
  };
});

function handleStripeError(err: unknown, reply: FastifyReply) {
  if (err instanceof StripeNotConfiguredError) {
    return reply.code(503).send({ error: err.message });
  }
  if (err instanceof StripePriceMismatchError) {
    // The configured Stripe Price would charge an amount other than the one
    // the offer displays. Refuse the sale; an operator must fix the Price.
    auditLog.error({ err: err.message }, "offer price mismatch: checkout refused");
    return reply.code(503).send({
      error: "This plan cannot be purchased right now. Please try again later.",
      code: "offer.price_mismatch",
    });
  }
  throw err;
}

export function registerPlanRoutes(app: FastifyInstance, db: any) {
  // The catalog is static configuration, not customer-specific, so we
  // return the JSON shape without auth. Plan IDs, prices, and features
  // are defined here in code; the Stripe Price IDs they map to live in
  // env vars (see lib/stripe.ts).
  app.get("/api/billing/plans", { schema: listPlansSchema }, async (request) => {
    // The household additional-learner discount ladder ships as SERVED
    // configuration so no frontend, email, or mobile client ever embeds the
    // percentages. Preview-only for clients: real positions/prices are
    // always computed server-side (price-preview + household summary).
    // Resolved through the SAME rollout/cohort/tenant policy actual pricing
    // honors — the pricing page must never advertise a ladder checkout won't grant.
    let householdPolicy = resolveHouseholdPolicy();
    const auth = request.headers.authorization;
    if (auth?.startsWith("Bearer ")) {
      try {
        const viewer = await verifyJWT(auth.slice(7));
        householdPolicy = await resolveEffectiveHouseholdPolicyForViewer(db, {
          tenantId: viewer.tenantId ?? null,
          accountOwnerId: viewer.sub ?? null,
        });
      } catch {
        /* public endpoint: invalid/expired bearer falls back to fleet policy */
      }
    }
    const offerVersion = acquisitionOfferVersion();
    return {
      // The consumer offer on sale. Every plan below was built from it.
      offerVersion,
      // P12: annualCheckoutAvailable is read per request from the env, so
      // setting the offer's annual Stripe Price turns the annual option on
      // with no code change (getPriceIdForPlanInterval fails closed without
      // it). checkoutAvailable is the same statement for the monthly Price:
      // false means the offer is displayed but cannot be bought here yet.
      plans: servedPlanCatalog(offerVersion).map((p) => ({
        ...p,
        annualCheckoutAvailable:
          p.id === "pro" || p.id === "premium" ? annualPriceConfigured(p.id, offerVersion) : false,
        checkoutAvailable:
          p.id === "pro" || p.id === "premium"
            ? stripeConfigured() && offerPriceConfigured(p.id, "monthly", offerVersion)
            : false,
      })),
      addons: ADDON_CATALOG,
      householdDiscountPolicy: {
        version: householdPolicy.version,
        tiers: householdPolicy.tiers.map((t) => ({
          paidLearnerPositionFrom: t.paidLearnerPositionFrom,
          paidLearnerPositionTo: t.paidLearnerPositionTo,
          percentageOff: t.percentageOff,
        })),
      },
    };
  });

  app.get(
    "/api/billing/subscription/:tenantId",
    { schema: getSubscriptionSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureBillingAccess(user, tenantId, reply)) return;
      // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
      if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "subscription" }))) return;

      let row = await loadSubscriptionRow(db, tenantId);
      // Self-heal an implausible period end on STRIPE-MANAGED rows. Every
      // self-serve paid plan bills monthly (billing-entitlements catalog), so
      // a current_period_end more than ~70 days out (30-day trial + one month
      // + slack) cannot come from Stripe — it is stale local data (a manual
      // grant the checkout row inherited, or a missed webhook). Refresh once
      // from Stripe and persist; after the heal the condition is false, so
      // this never becomes a per-read Stripe call. Manual grants (no
      // stripe_subscription_id) keep their own dates — those are honest.
      const MAX_PLAUSIBLE_MONTHLY_PERIOD_MS = 70 * 24 * 60 * 60 * 1000;
      if (
        row?.stripeSubscriptionId &&
        row.currentPeriodEnd instanceof Date &&
        row.currentPeriodEnd.getTime() > Date.now() + MAX_PLAUSIBLE_MONTHLY_PERIOD_MS &&
        stripeConfigured()
      ) {
        try {
          const sub = await retrieveStripeSubscription(row.stripeSubscriptionId);
          await db
            .update(subscriptions)
            .set({
              stripeStatus: sub.status,
              currentPeriodEnd: stripeUnixToDate(sub.current_period_end),
              trialEndsAt: stripeUnixToDate(sub.trial_end),
              cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
              updatedAt: new Date(),
            })
            .where(eq(subscriptions.id, row.id));
          row = await loadSubscriptionRow(db, tenantId);
          billingRouteLog.logger.warn(
            { tenantId, subscriptionId: row?.stripeSubscriptionId },
            "billing: healed implausible current_period_end from Stripe",
          );
        } catch (err) {
          // Reads never fail on a heal attempt — serve the stored row.
          billingRouteLog.logger.warn(
            { tenantId, err },
            "billing: period-end self-heal failed; serving stored row",
          );
        }
      }
      if (!row) {
        // No row in DB → the tenant is on the Free plan. Absence of a
        // subscription record IS the Free tier (Sage + Nova, 60 pooled
        // minutes/week) — never "no access". Paid plans create rows via
        // Stripe Checkout + webhooks.
        return {
          tenantId,
          plan: "free",
          status: "active",
          paymentStatus: null,
          currentPeriodStart: null,
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          hasStripeCustomer: false,
          stripeManaged: false,
          trialEndsAt: null,
          paymentMethod: null,
        };
      }
      // Purchase origin = the rail that owns the subscription (the ONLY rail
      // that may change or manage it — F7 manage hand-off). Absent for Free
      // (no row); rows default to stripe (legacy rows predate `provider`).
      const origin: PurchaseOrigin = isPurchaseOrigin(row.provider) ? row.provider : "stripe";
      // Canonical lifecycle: stored value when a rail wrote it, otherwise
      // derived from the legacy columns so old rows project correctly.
      const lifecycleStatus = isLifecycleStatus(row.lifecycleStatus)
        ? row.lifecycleStatus
        : deriveLifecycleStatus(
            row.stripeStatus ?? null,
            row.status ?? null,
            Boolean(row.cancelAtPeriodEnd),
          );
      const lifecycleContext = (row.lifecycleContext ?? {}) as Record<string, unknown>;
      return {
        tenantId,
        plan: row.plan,
        status: normalizeStatus(row.stripeStatus ?? null, row.status ?? null),
        origin,
        lifecycleStatus,
        graceExpiresAt:
          typeof lifecycleContext.graceExpiresAt === "string"
            ? lifecycleContext.graceExpiresAt
            : null,
        pendingPurchase: row.pendingPurchase ?? null,
        paymentStatus: row.paymentStatus ?? null,
        currentPeriodStart: row.currentPeriodStart?.toISOString?.() ?? null,
        currentPeriodEnd: row.currentPeriodEnd?.toISOString?.() ?? null,
        cancelAtPeriodEnd: Boolean(row.cancelAtPeriodEnd),
        hasStripeCustomer: Boolean(row.stripeCustomerId),
        // A subscription without a Stripe subscription id is a legacy/manual
        // grant — self-serve plan-change/cancel/resume can't act on it (they
        // 404 by design). The client must route those to checkout instead.
        stripeManaged: Boolean(row.stripeSubscriptionId),
        trialEndsAt: row.trialEndsAt?.toISOString?.() ?? null,
        trialStartedAt: row.trialStartedAt?.toISOString?.() ?? null,
        trialConsentedAt: row.trialConsentedAt?.toISOString?.() ?? null,
        paymentMethod: row.defaultPaymentMethodId
          ? {
              brand: row.defaultPaymentMethodBrand ?? null,
              last4: row.defaultPaymentMethodLast4 ?? null,
            }
          : null,
      };
    },
  );

  /**
   * Legacy `POST /api/billing/subscription` path. The new flow is
   * `POST /api/billing/checkout/session` which returns a Stripe Checkout
   * URL; this endpoint redirects callers there so the old web UI keeps
   * working until it's updated, and rejects fake card payloads.
   */
  app.post(
    "/api/billing/subscription",
    {
      schema: createSubscriptionSchema,
      preHandler: requireAuth,
      ...audited("billing.subscription.changed", {
        entityType: "subscription",
        detailsAllowlist: ["plan", "tenantId"],
      }),
    },
    async (request, reply) => {
      const body = (request.body ?? {}) as any;
      if (body.paymentMethodId) {
        return reply.code(400).send({
          error:
            "Direct payment-method submission is no longer supported. Use POST /api/billing/checkout/session.",
        });
      }
      const { tenantId, planId } = body;
      const user = (request as any).user as JWTPayload;
      if (!tenantId || !planId)
        return reply.code(400).send({ error: "tenantId and planId required" });
      if (!ensureBillingAccess(user, tenantId, reply)) return;

      // Enterprise is a contract sale, never self-serve. To stop billing,
      // callers use POST /subscription/:tenantId/cancel (there is no free
      // tier to downgrade to).
      if (planId === "enterprise") {
        return reply.code(400).send({ error: "Enterprise plan requires sales contact" });
      }

      if (!isPlanId(planId)) return reply.code(400).send({ error: "Invalid planId" });

      // Family is purchased via Stripe Checkout; we never create the
      // subscription here. Return 303 + Location for HTTP clients, JSON
      // for API clients, but always point at Checkout.
      return (reply as any).code(303).header("Location", "/api/billing/checkout/session").send({
        status: "redirect",
        next: "/api/billing/checkout/session",
        message:
          "Use POST /api/billing/checkout/session with { tenantId, planId } to start a Stripe Checkout.",
      });
    },
  );

  app.post(
    "/api/billing/checkout/session",
    { schema: createCheckoutSessionSchema, preHandler: requireAuth },
    async (request, reply) => {
      const user = (request as any).user as JWTPayload;
      const body = request.body as {
        tenantId: string;
        planId: PlanId;
        learnerId?: string;
        selectedSubjects?: string[];
        successUrl?: string;
        cancelUrl?: string;
        learnerCount?: number;
        termsAccepted?: boolean;
        couponCode?: string;
        utmSource?: string;
        utmMedium?: string;
        utmCampaign?: string;
        offerVersion?: string;
      };
      if (!ensureBillingAccess(user, body.tenantId, reply)) return;
      // Stale offer: the client names the offer version it showed the buyer.
      // If that is no longer the offer on sale, no session is created; the
      // client receives the current terms and must show them before the
      // buyer consents again. A client that sends no version (an older
      // build) is sold the offer on sale, whose price Stripe Checkout shows.
      const offerOnSale = acquisitionOfferVersion();
      if (typeof body.offerVersion === "string" && body.offerVersion.trim() !== offerOnSale) {
        const current =
          isPlanId(body.planId) ? servedPlanCatalog(offerOnSale).find((p) => p.id === body.planId) : null;
        return reply.code(409).send({
          error: "This plan's terms have changed. Review the current terms before continuing.",
          code: "offer.stale",
          requestedOfferVersion: body.offerVersion.trim(),
          offerVersion: offerOnSale,
          plan: current ?? null,
        });
      }
      // Validate the id BEFORE indexing the catalog: an unknown value (or an
      // add-on id like "focus" — add-ons are never plans and have their own
      // checkout) must be a clean 400, not a crash.
      if (!isPlanId(body.planId) || !isSelfServePlan(body.planId)) {
        return reply.code(400).send({
          error:
            "Only Pro and Premium are self-serve; Free needs no subscription and Enterprise is contact-sales",
        });
      }
      const selfServePlan = body.planId;
      // P0 guard — one checkout, one learner. Subscriptions are strictly per
      // learner: a quantity greater than one would charge for several
      // learners while the resulting entitlement reconciles to only the one
      // learner in `learnerId`. The legacy `learnerCount` field is accepted
      // solely as the literal 1 (older clients send it); anything else is
      // rejected, and it is NEVER forwarded to the provider as a quantity.
      if (body.learnerCount !== undefined && body.learnerCount !== 1) {
        return reply.code(400).send({
          error:
            "learnerCount is not supported: subscriptions are per learner. " +
            "Start one checkout per learner (each additional learner gets the household discount).",
        });
      }
      // Per-learner subscription terms must be explicitly accepted before we
      // start a paid (trialing) subscription — the parent agrees to the
      // per-learner monthly price once the 30-day trial ends.
      if (body.termsAccepted !== true) {
        return reply
          .code(400)
          .send({ error: "Subscription terms must be accepted (termsAccepted: true)" });
      }
      const existing = await loadSubscriptionRow(db, body.tenantId);
      // One 30-day trial per tenant: a parent who trialed (or subscribed)
      // before and comes back does not mint a fresh trial by cancelling and
      // re-checking-out. Any prior Stripe subscription row disqualifies.
      const hadPriorSubscription = Boolean(existing?.stripeSubscriptionId);
      await authorizeEnrollment(db, { operation: "checkout", tenantId: body.tenantId, learnerId: body.learnerId ?? null, planId: selfServePlan, subjects: body.selectedSubjects, ...certificationRequestContext(user, request.headers, "billing-checkout") });

      // RT-01: a DISCOUNT campaign code becomes a REAL provider discount on
      // the session (reserved → checkout_created → consumed-by-webhook), so
      // "discount applied" is true in the authoritative total and invoice.
      // Non-DISCOUNT codes (subscription/provisioning grants) keep riding as
      // attribution metadata only — they are entitlement grants, not prices.
      let discount: CheckoutDiscountArgs | null = null;
      let expectedCheckoutSessionId: string | null = null;
      let unappliedDiscount: { code: string; reason: UnappliedDiscountReason } | null = null;
      const explicitCouponCode = body.couponCode?.trim() || null;
      const implicitReservation = !explicitCouponCode
        ? await findLiveReservationForUserTenant(db, user.sub, body.tenantId)
        : null;
      let effectiveCouponCode: string | null =
        explicitCouponCode || implicitReservation?.code || null;

      if (!effectiveCouponCode) {
        // S5: if the caller omitted couponCode after returning from an uncompleted
        // Stripe Checkout session, surface that their discount is already bound to
        // an open checkout session rather than silently charging full price.
        const boundReservation = await findLiveBoundReservationForUserTenant(db, user.sub, body.tenantId);
        if (boundReservation) {
          unappliedDiscount = {
            code: boundReservation.code,
            reason: "checkout_already_in_progress",
          };
        }
      }

      if (effectiveCouponCode) {
        const isImplicit = !explicitCouponCode;
        const rejectOrSkip = (reason: string) => {
          if (isImplicit) {
            // S4 / D22 O5: a checkout that sent no code is never blocked by an
            // incompatible implicit reservation; proceed at full price and tell
            // the caller which code did not apply.
            unappliedDiscount = {
              code: effectiveCouponCode!,
              reason: assertUnappliedDiscountReason(reason),
            };
            effectiveCouponCode = null;
            discount = null;
            return null;
          }
          return reply.code(422).send({
            error: "Campaign code cannot be applied",
            code: `campaign.${reason}`,
            reason,
          });
        };

        const couponRow = await lookupCoupon(db, effectiveCouponCode);
        if (couponRow && (couponRow.coupon_type ?? "DISCOUNT") === "DISCOUNT") {
          // E5 / S3: skip the route's aggregate max_redemptions pre-check here;
          // reserveDiscount() atomically releases expired holds FIRST and then
          // enforces max_redemptions via claimRedemptionSlot(), so a single-use
          // code whose hold expired (or is held by this buyer) never reads as
          // exhausted before expired holds are returned to the budget.
          const check = validateCouponRow({ ...couponRow, max_redemptions: null });
          if (!check.valid) {
            const refused = rejectOrSkip(check.reason);
            if (refused) return refused;
          } else if (
            couponRow.assigned_email &&
            String(couponRow.assigned_email).toLowerCase() !== (user.email ?? "").toLowerCase()
          ) {
            const refused = rejectOrSkip("customer_restricted");
            if (refused) return refused;
          } else {
            // Round-2 S2: a console price campaign may be limited to some
            // plans and checkout channels; this is the web checkout channel.
            const gate = await priceCampaignGate(db, couponRow.code, {
              planId: selfServePlan,
              channel: "web_checkout",
            });
            if (gate) {
              const refused = rejectOrSkip(gate);
              if (refused) return refused;
            } else {
              try {
                const { reservation, reusingBoundHold } = await db.transaction((tx: any) =>
                  reserveDiscount(tx, {
                    code: couponRow.code,
                    discountPct: couponRow.discount_pct ?? 0,
                    userId: user.sub,
                    tenantId: body.tenantId,
                    learnerId: body.learnerId ?? null,
                    maxRedemptionsPerUser: couponRow.max_redemptions_per_user ?? null,
                  }),
                );
                const stripeCouponId = await ensureStripeCouponForDiscount(
                  couponRow.code,
                  couponRow.discount_pct ?? 0,
                );
                discount = {
                  stripeCouponId,
                  code: couponRow.code,
                  reservationId: reservation.id,
                };
                expectedCheckoutSessionId = reusingBoundHold
                  ? reservation.checkoutSessionId
                  : null;
              } catch (err) {
                if (err instanceof DiscountReservationError) {
                  const refused = rejectOrSkip(err.reason);
                  if (refused) return refused;
                } else {
                  return handleStripeError(err, reply);
                }
              }
            }
          }
        }
      }

      try {
        let session = await createPlanCheckoutSession({
          tenantId: body.tenantId,
          userId: user.sub,
          customerId: existing?.stripeCustomerId ?? null,
          customerEmail: user.email ?? null,
          plan: selfServePlan,
          offerVersion: offerOnSale,
          learnerId: body.learnerId ?? null,
          selectedSubjects: body.selectedSubjects ?? [],
          successUrl: body.successUrl,
          cancelUrl: body.cancelUrl,
          // Durable auto-conversion consent: the accepted terms travel on
          // the subscription metadata and the webhook persists them.
          termsAcceptedAt: new Date(),
          skipTrial: hadPriorSubscription,
          // Campaign attribution from the ?plan=…&coupon=…&utm_… signup link,
          // carried onto the subscription metadata for pilot conversion reporting.
          couponCode: effectiveCouponCode,
          utmSource: body.utmSource ?? null,
          utmMedium: body.utmMedium ?? null,
          utmCampaign: body.utmCampaign ?? null,
          discount,
        });
        if (!session.url) {
          return reply.code(503).send({ error: "Stripe did not return a checkout URL" });
        }
        if (discount) {
          // E5: lock and check that the attach actually updated 1 row. If a
          // concurrent checkout won the race for this hold, never hand out a
          // second discounted session — create a full-price session and tell
          // the caller why via `unappliedDiscount`.
          const attached = await attachReservationToCheckout(db, discount.reservationId, {
            checkoutSessionId: session.id,
            stripeCouponId: discount.stripeCouponId,
            learnerId: body.learnerId ?? null,
            expectedCheckoutSessionId,
          });
          if (!attached) {
            const lostCode = discount.code;
            discount = null;
            effectiveCouponCode = null;
            unappliedDiscount = {
              code: lostCode,
              reason: "checkout_already_in_progress",
            };
            session = await createPlanCheckoutSession({
              tenantId: body.tenantId,
              userId: user.sub,
              customerId: existing?.stripeCustomerId ?? null,
              customerEmail: user.email ?? null,
              plan: selfServePlan,
              offerVersion: offerOnSale,
              learnerId: body.learnerId ?? null,
              selectedSubjects: body.selectedSubjects ?? [],
              successUrl: body.successUrl,
              cancelUrl: body.cancelUrl,
              termsAcceptedAt: new Date(),
              skipTrial: hadPriorSubscription,
              couponCode: null,
              utmSource: body.utmSource ?? null,
              utmMedium: body.utmMedium ?? null,
              utmCampaign: body.utmCampaign ?? null,
              discount: null,
            });
            if (!session.url) {
              return reply.code(503).send({ error: "Stripe did not return a checkout URL" });
            }
          }
        }
        checkoutSessionsCreated.increment(1, { plan: body.planId });
        await emitBillingAudit(db, auditLog, {
          eventType: "billing.checkout.created",
          tenantId: body.tenantId,
          userId: user.sub,
          resourceId: session.id,
          details: {
            plan: body.planId,
            offerVersion: offerOnSale,
            learnerId: body.learnerId ?? null,
            termsAccepted: true,
            couponCode: effectiveCouponCode,
            discountReservationId: discount?.reservationId ?? null,
          },
        });
        // The terms this session was created from, so the confirmation the
        // client shows and the receipt agree with what Checkout charges.
        const soldPlan = planDefinitionForOffer(selfServePlan, offerOnSale);
        const appliedTrialDays = hadPriorSubscription ? 0 : soldPlan.trialDays;
        return {
          checkoutUrl: session.url,
          sessionId: session.id,
          offerVersion: offerOnSale,
          plan: selfServePlan,
          learnerId: body.learnerId ?? null,
          amountCents: soldPlan.amountCents,
          currency: soldPlan.currency,
          interval: "month",
          trialDays: appliedTrialDays,
          // First charge: today, or the day the applied trial ends.
          firstChargeAt: new Date(Date.now() + appliedTrialDays * 86_400_000).toISOString(),
          discount: discount
            ? { code: discount.code, reservationId: discount.reservationId, status: "checkout_created" }
            : null,
          unappliedDiscount,
        };
      } catch (err) {
        return handleStripeError(err, reply);
      }
    },
  );

  app.post(
    "/api/billing/portal/session",
    { schema: createPortalSessionSchema, preHandler: requireAuth },
    async (request, reply) => {
      const user = (request as any).user as JWTPayload;
      const body = request.body as { tenantId: string; returnUrl?: string };
      if (!ensureBillingAccess(user, body.tenantId, reply)) return;
      const row = await loadSubscriptionRow(db, body.tenantId);
      if (!row?.stripeCustomerId) {
        return reply
          .code(404)
          .send({ error: "No Stripe customer for this tenant. Subscribe to a paid plan first." });
      }
      try {
        const portal = await createBillingPortalSession({
          customerId: row.stripeCustomerId,
          returnUrl: body.returnUrl,
        });
        portalSessionsCreated.increment(1);
        await emitBillingAudit(db, auditLog, {
          eventType: "billing.portal.created",
          tenantId: body.tenantId,
          userId: user.sub,
          resourceId: row.stripeCustomerId,
        });
        return { portalUrl: portal.url };
      } catch (err) {
        return handleStripeError(err, reply);
      }
    },
  );

  app.post(
    "/api/billing/subscription/:tenantId/cancel",
    { schema: cancelSubscriptionSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureBillingAccess(user, tenantId, reply)) return;
      const row = await loadSubscriptionRow(db, tenantId);
      if (!row) return (reply as any).code(404).send({ error: "No active subscription" });
      // Persist the AUTHORITATIVE state Stripe returns from the very update we
      // just made — never only flip the local flag. The old behavior left a
      // stale current_period_end on the row (e.g. a 365-day manual grant date,
      // or a missed webhook), and the "keeps access until {date}" banner then
      // showed a far-future date for a monthly subscription.
      let refreshed: Record<string, unknown> = {};
      if (row.stripeSubscriptionId) {
        try {
          const sub = await cancelStripeSubscriptionAtPeriodEnd(row.stripeSubscriptionId, true);
          refreshed = {
            stripeStatus: sub.status,
            currentPeriodEnd: stripeUnixToDate(sub.current_period_end),
            trialEndsAt: stripeUnixToDate(sub.trial_end),
            cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
          };
        } catch (err) {
          return handleStripeError(err, reply);
        }
      }
      await db
        .update(subscriptions)
        .set({ cancelAtPeriodEnd: true, canceledAt: new Date(), updatedAt: new Date(), ...refreshed })
        .where(eq(subscriptions.id, row.id));
      const effectivePeriodEnd =
        (refreshed.currentPeriodEnd as Date | null | undefined) ?? row.currentPeriodEnd ?? null;
      await emitBillingAudit(db, auditLog, {
        eventType: "billing.subscription.cancel_scheduled",
        tenantId,
        userId: user.sub,
        resourceId: row.stripeSubscriptionId ?? row.id,
        details: { currentPeriodEnd: effectivePeriodEnd?.toISOString?.() ?? null },
      });
      return {
        status: "cancelled",
        tenantId,
        cancelAtPeriodEnd: true,
        currentPeriodEnd: effectivePeriodEnd?.toISOString?.() ?? null,
      };
    },
  );

  app.post(
    "/api/billing/subscription/:tenantId/resume",
    { schema: resumeSubscriptionSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureBillingAccess(user, tenantId, reply)) return;
      const row = await loadSubscriptionRow(db, tenantId);
      if (!row?.stripeSubscriptionId)
        return reply.code(404).send({ error: "No active subscription" });
      if (!row.cancelAtPeriodEnd) return { status: "active", tenantId, cancelAtPeriodEnd: false };
      let refreshed: Record<string, unknown> = {};
      try {
        const sub = await cancelStripeSubscriptionAtPeriodEnd(row.stripeSubscriptionId, false);
        // Same authoritative-state refresh as the cancel route.
        refreshed = {
          stripeStatus: sub.status,
          currentPeriodEnd: stripeUnixToDate(sub.current_period_end),
          trialEndsAt: stripeUnixToDate(sub.trial_end),
        };
      } catch (err) {
        return handleStripeError(err, reply);
      }
      await db
        .update(subscriptions)
        .set({ cancelAtPeriodEnd: false, canceledAt: null, updatedAt: new Date(), ...refreshed })
        .where(eq(subscriptions.id, row.id));
      await emitBillingAudit(db, auditLog, {
        eventType: "billing.subscription.resumed",
        tenantId,
        userId: user.sub,
        resourceId: row.stripeSubscriptionId,
      });
      return { status: "resumed", tenantId, cancelAtPeriodEnd: false };
    },
  );

  /**
   * Self-serve plan change on an EXISTING subscription (Pro ⇄ Premium),
   * production path. During a trial the trial clock is preserved and no
   * proration is charged until conversion; on an active subscription
   * Stripe prorates per its default behavior. The subscription.updated
   * webhook updates the local row and sends the plan-changed notification.
   */
  app.post(
    "/api/billing/subscription/:tenantId/plan-change",
    { schema: selfServePlanChangeSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureBillingAccess(user, tenantId, reply)) return;
      const body = (request.body ?? {}) as { planId?: string; termsAccepted?: boolean };
      const planId = body.planId;
      if (!planId || !isPlanId(planId) || !isSelfServePlan(planId)) {
        return reply
          .code(400)
          .send({ error: "planId must be a self-serve plan (pro or premium)" });
      }
      // Changing the price you'll be charged requires the same explicit
      // consent as starting the subscription did.
      if (body.termsAccepted !== true) {
        return reply
          .code(400)
          .send({ error: "Plan-change terms must be accepted (termsAccepted: true)" });
      }
      const row = await loadSubscriptionRow(db, tenantId);
      if (!row?.stripeSubscriptionId) {
        return reply.code(404).send({
          error: "No active subscription to change. Use POST /api/billing/checkout/session.",
        });
      }
      const previousPlan = normalizeStoredPlan(row.plan).planId;
      if (previousPlan === planId) {
        return reply.code(400).send({ error: `Subscription is already on the ${planId} plan` });
      }
      try {
        await authorizeEnrollment(db, { operation: "checkout", tenantId, learnerId: null, planId });
        // An explicit plan switch is a new sale: the subscription moves to
        // the price of the offer ON SALE, and its rights follow that offer.
        const switchOfferVersion = acquisitionOfferVersion();
        const newPriceId = getPriceIdForPlan(planId, switchOfferVersion);
        await assertStripePriceMatchesOffer({
          priceId: newPriceId,
          plan: planId,
          interval: "monthly",
          offerVersion: switchOfferVersion,
        });
        const updated = await changeSubscriptionPlan({
          stripeSubscriptionId: row.stripeSubscriptionId,
          newPriceId,
          newPlan: planId,
          newOfferVersion: switchOfferVersion,
        });
        // Mirror locally right away (the webhook confirms moments later).
        await db
          .update(subscriptions)
          .set({ plan: planId, updatedAt: new Date() })
          .where(eq(subscriptions.id, row.id));
        await emitBillingAudit(db, auditLog, {
          eventType: "billing.subscription.plan_change_requested",
          tenantId,
          userId: user.sub,
          resourceId: row.stripeSubscriptionId,
          details: {
            previousPlan,
            plan: planId,
            offerVersion: switchOfferVersion,
            stripeStatus: updated.status,
          },
        });
        return {
          status: "changed",
          tenantId,
          plan: planId,
          offerVersion: switchOfferVersion,
          amountCents: planDefinitionForOffer(planId, switchOfferVersion).amountCents,
          previousPlan,
          stripeStatus: updated.status,
          trialEndsAt: updated.trial_end ? new Date(updated.trial_end * 1000).toISOString() : null,
        };
      } catch (err) {
        return handleStripeError(err, reply);
      }
    },
  );

  /**
   * Explicit Free-plan activation. Free needs no subscription row (absence
   * IS the Free tier), so this endpoint records the parent's selection as
   * an auditable event, sends the "here's what Free includes" email, and
   * returns the Free entitlement snapshot the signup flow renders.
   *
   * With `learnerId` (the onboarding plan station always has one) coverage
   * is decided PER LEARNER from the canonical effective plan — see
   * lib/free-activation.ts for why the tenant row alone was wrong. Without
   * it, the same per-learner rule decides across the tenant's learners, and
   * a tenant whose learners resolve differently is asked to name the learner
   * (decideLegacyFreeActivation).
   */
  app.post(
    "/api/billing/free/activate",
    { schema: activateFreeSchema, preHandler: requireAuth },
    async (request, reply) => {
      const body = (request.body ?? {}) as { tenantId?: string; learnerId?: unknown };
      const tenantId = body.tenantId;
      const user = (request as any).user as JWTPayload;
      if (!tenantId) return reply.code(400).send({ error: "tenantId required" });
      if (!ensureBillingAccess(user, tenantId, reply)) return;

      let learnerId: string | null = null;
      if (body.learnerId !== undefined && body.learnerId !== null && body.learnerId !== "") {
        if (!isUuid(body.learnerId)) {
          return reply.code(400).send({ error: "learnerId must be a UUID" });
        }
        const learner = await loadLearnerRow(db, body.learnerId);
        // A learner outside the addressed tenant is answered exactly like an
        // unknown one — the route never confirms another family's child.
        if (!learner || learner.tenantId !== tenantId) {
          return reply.code(404).send({ error: "learner_not_found" });
        }
        // The explicit plan choice for a child belongs to that child's
        // account-owner parent (the management authority of the per-learner
        // billing routes); platform support is the only global exception. A
        // same-tenant adult or a district/school admin does not choose a
        // family's plan — this new learner path grants no one more than that.
        if (user.role !== "PLATFORM_ADMIN" && learner.parentId !== user.sub) {
          return reply.code(403).send({ error: "Access denied" });
        }
        learnerId = learner.id;

        const choice = freeChoice(await loadLearnerEffectivePlan(db, learner.id, tenantId));
        if (choice.kind === "covered") {
          const { coverage } = choice;
          // Already covered by a live paid/sponsored plan: a STATE answer, not
          // a failure. Nothing is written — a paid plan is never silently
          // downgraded by a Free click — and the typed body names the plan so
          // the client can render the server-confirmed continuation.
          return reply.code(409).send({
            error: "Learner is already covered by an active paid plan",
            code: SUBSCRIPTION_ACTIVE_CODE,
            plan: coverage.plan,
            status: coverage.status,
            source: coverage.source,
            sponsorshipType: coverage.sponsorshipType,
            learnerId,
          });
        }
        if (choice.kind === "sponsorship_ended") {
          // An organization's ended sponsorship still governs this learner and
          // the resolver denies every lesson, Free included: "Free activated"
          // would be false (h4). Nothing is written and no email is sent.
          const { ended } = choice;
          return reply.code(409).send({
            error: "This learner's sponsored access has ended; the sponsoring organization manages their plan",
            code: SPONSORSHIP_ENDED_CODE,
            plan: ended.plan,
            status: ended.status,
            source: ended.source,
            sponsorshipType: ended.sponsorshipType,
            learnerId,
          });
        }
      } else {
        // No learner named (builds that predate P05; the web plan step
        // reached without a learner). Decided with the SAME per-learner rule,
        // never from the tenant row alone — see decideLegacyFreeActivation
        // (h4): a tenant row covers nobody once the tenant has 2+ learners.
        // A covered answer is a typed 409 naming the plan (a live paid plan
        // is cancelled, not "downgraded" by a Free click); an organization's
        // ended sponsorship is a typed 409 SPONSORSHIP_ENDED; an ambiguous
        // tenant is a typed 422 asking for the learner; nothing is written
        // on any of them.
        const decision = await decideLegacyFreeActivation(db, tenantId);
        if (decision.kind === "covered") {
          const { coverage } = decision;
          return reply.code(409).send({
            error:
              decision.basis === "tenant_row"
                ? "Tenant has an active subscription; cancel it to downgrade to Free"
                : "The tenant's only learner is already covered by an active paid plan",
            code: SUBSCRIPTION_ACTIVE_CODE,
            plan: coverage.plan,
            status: coverage.status,
            source: coverage.source,
            sponsorshipType: coverage.sponsorshipType,
          });
        }
        if (decision.kind === "sponsorship_ended") {
          const { ended } = decision;
          return reply.code(409).send({
            error:
              decision.basis === "tenant_row"
                ? "The tenant's sponsored access has ended; the sponsoring organization manages its plan"
                : "The tenant's only learner's sponsored access has ended; the sponsoring organization manages their plan",
            code: SPONSORSHIP_ENDED_CODE,
            plan: ended.plan,
            status: ended.status,
            source: ended.source,
            sponsorshipType: ended.sponsorshipType,
          });
        }
        if (decision.kind === "ambiguous") {
          return reply.code(422).send({
            error: "Name the learner this Free choice is for: this family's learners are not all on the same plan",
            code: LEARNER_REQUIRED_CODE,
          });
        }
      }

      // Free is not a purchase: its terms are those of the offer on sale.
      const freeOfferVersion = acquisitionOfferVersion();
      const free = planDefinitionForOffer("free", freeOfferVersion);
      const freeTerms = offerTermsFor("free", freeOfferVersion);
      try {
      await withEnrollmentTransaction(db, { operation: "free", tenantId, learnerId, planId: "free", ...certificationRequestContext(user, request.headers, "free-enrollment") }, async (tx) => {
      await emitBillingAudit(tx, auditLog, {
        strict: true,
        eventType: "billing.free.activated",
        tenantId,
        userId: user.sub,
        resourceId: learnerId ?? tenantId,
        details: {
          ...(learnerId ? { learnerId } : {}),
          includedTutors: free.includedTutors,
          weeklyInstructionMinutes: free.weeklyInstructionMinutes,
        },
      });
      await enqueueFreeActivated(tx, {
        tenantId,
        userId: user.sub,
        includedTutors: free.includedTutors,
        weeklyMinutes: free.weeklyInstructionMinutes ?? 60,
      });
      });
      } catch (error) {
        if (error instanceof UnsupportedEnrollmentError) return reply.code(409).send({ error: error.message, code: error.code, plan: "free", status: "denied", source: "release" });
        throw error;
      }
      return {
        status: "activated",
        tenantId,
        ...(learnerId ? { learnerId } : {}),
        plan: "free",
        // Free is $0 with no card — stated from the catalog by the server,
        // never inferred by a client.
        amountCents: free.amountCents ?? 0,
        requiresPaymentMethod: false,
        includedTutors: free.includedTutors,
        weeklyInstructionMinutes: free.weeklyInstructionMinutes,
        learnerLimit: free.learnerLimit,
        offerVersion: freeOfferVersion,
        collaborationLimits: free.collaborationLimits,
        homeworkHelper: freeTerms.homeworkHelper,
        parentIepReport: freeTerms.parentIepReport,
      };
    },
  );

  // Demo-mode plan change (M4/Phase-2): updates the subscription plan directly. The production flow
  // is a Stripe Checkout session (POST /api/billing/checkout/session); this lets the demo switch
  // plans without Stripe configured. Same auth + tenant guard as the Stripe-backed mutations.
  app.post(
    "/api/billing/subscription/:tenantId/plan",
    { preHandler: requireAuth },
    async (request, reply) => {
      // Demo-only: blocked in production, where a plan change must go through
      // Stripe Checkout (POST /api/billing/checkout/session). Without this, an
      // authenticated parent could self-upgrade their plan without paying.
      if (process.env.NODE_ENV === "production") {
        return reply.code(404).send({ error: "Not found" });
      }
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureBillingAccess(user, tenantId, reply)) return;
      const body = (request.body ?? {}) as { planId?: string; plan?: string };
      const planId = body.planId ?? body.plan;
      if (!planId) return reply.code(400).send({ error: "planId required" });
      const row = await loadSubscriptionRow(db, tenantId);
      if (!row) return reply.code(404).send({ error: "No active subscription" });
      const previousPlan = row.plan ?? null;
      await db
        .update(subscriptions)
        .set({ plan: planId, updatedAt: new Date() })
        .where(eq(subscriptions.id, row.id));
      await emitBillingAudit(db, auditLog, {
        eventType: "billing.subscription.plan_changed_demo",
        tenantId,
        userId: user.sub,
        resourceId: row.stripeSubscriptionId ?? row.id,
        details: { previousPlan, plan: planId },
      });
      return { status: "changed", tenantId, plan: planId };
    },
  );

  // Demo-mode payment method (M4/Phase-2): stores the card brand/last4 directly. Production sets
  // these from Stripe via the SetupIntent + webhook; this lets the demo update them without Stripe.
  app.post(
    "/api/billing/subscription/:tenantId/payment-method",
    { preHandler: requireAuth },
    async (request, reply) => {
      // Demo-only: blocked in production, where the card brand/last4 are set
      // from Stripe via the SetupIntent webhook, never by the client.
      if (process.env.NODE_ENV === "production") {
        return reply.code(404).send({ error: "Not found" });
      }
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureBillingAccess(user, tenantId, reply)) return;
      const body = (request.body ?? {}) as { brand?: string; last4?: string };
      const row = await loadSubscriptionRow(db, tenantId);
      if (!row) return reply.code(404).send({ error: "No active subscription" });
      const brand = body.brand ?? "visa";
      const last4 = body.last4 ?? "4242";
      await db
        .update(subscriptions)
        .set({ defaultPaymentMethodBrand: brand, defaultPaymentMethodLast4: last4, updatedAt: new Date() })
        .where(eq(subscriptions.id, row.id));
      await emitBillingAudit(db, auditLog, {
        eventType: "billing.subscription.payment_method_updated_demo",
        tenantId,
        userId: user.sub,
        resourceId: row.stripeSubscriptionId ?? row.id,
        details: { brand, last4 },
      });
      return { status: "updated", tenantId };
    },
  );

  app.get(
    "/api/billing/usage/:tenantId",
    { schema: getUsageSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureBillingAccess(user, tenantId, reply)) return;
      // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
      if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "usage" }))) return;
      const subRow = await loadSubscriptionRow(db, tenantId);
      const periodStart =
        subRow?.currentPeriodStart ?? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const periodEnd = subRow?.currentPeriodEnd ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const [learnerRows, tutorRows] = await Promise.all([
        db.select({ id: learners.id }).from(learners).where(eq(learners.tenantId, tenantId)),
        // Coarse counter — precise per-period usage lives in analytics-svc.
        db
          .select({ id: tutorSessions.id })
          .from(tutorSessions)
          .where(eq(tutorSessions.tenantId, tenantId)),
      ]);
      return {
        tenantId,
        period: {
          start: periodStart.toISOString?.() ?? new Date(periodStart).toISOString(),
          end: periodEnd.toISOString?.() ?? new Date(periodEnd).toISOString(),
        },
        usage: {
          learners: learnerRows.length,
          tutorSessions: tutorRows.length,
          aiTokens: 0,
          storageBytes: 0,
        },
      };
    },
  );

  app.get(
    "/api/billing/invoices/:tenantId",
    { schema: listInvoicesSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureBillingAccess(user, tenantId, reply)) return;
      // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
      if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "invoices" }))) return;
      const rows = await db
        .select()
        .from(invoicesTable)
        .where(eq(invoicesTable.tenantId, tenantId))
        .orderBy(desc(invoicesTable.createdAt))
        .limit(50);
      return {
        tenantId,
        invoices: rows.map((r: any) => ({
          id: r.id,
          number: r.number,
          status: r.status,
          amount: (r.amountDue ?? 0) / 100,
          amountPaid: (r.amountPaid ?? 0) / 100,
          currency: r.currency,
          date: r.createdAt?.toISOString?.() ?? null,
          paidAt: r.paidAt?.toISOString?.() ?? null,
          url: r.hostedInvoiceUrl,
          pdf: r.invoicePdf,
        })),
      };
    },
  );

  app.get(
    "/api/billing/entitlements/:tenantId",
    { schema: getEntitlementsSchema, preHandler: requireAuth },
    async (request, reply) => {
      const { tenantId } = request.params as { tenantId: string };
      const user = (request as any).user as JWTPayload;
      if (!ensureTenantAccess(user, tenantId, reply)) return;
      // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant states an audited reason.
      if (!(await requireBillingSupportReason(db, request, reply, user, { tenantId, resource: "entitlements" }))) return;
      const [subRow, tutorRows] = await Promise.all([
        loadSubscriptionRow(db, tenantId),
        loadTutorSubsForTenant(db, tenantId),
      ]);
      const subscription = toSubscriptionRecord(subRow);
      const tutorSubs = toTutorSubRecords(tutorRows);
      // No subscription row → the Free plan: Sage + Nova (the weekly
      // 60-minute quota is enforced per-learner by the usage ledger, not
      // at this tenant-level projection).
      const plan: PlanId = subscription?.plan ?? "free";
      const status = subscription?.status ?? "active";
      const included = getIncludedTutorSkusForPlan(plan);
      const now = new Date();
      const purchased = tutorSubs
        .filter((t) => isTutorAddonGranting(t, now))
        .map((t) => t.tutorSku);
      const effective = computeEffectiveTutorSkus({
        subscription,
        tutorSubscriptions: tutorSubs,
        now,
      });
      return {
        tenantId,
        plan,
        status,
        cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
        currentPeriodEnd: (subRow?.currentPeriodEnd?.toISOString?.() ?? null) as string | null,
        paymentStatus: subRow?.paymentStatus ?? null,
        includedTutorSkus: included,
        purchasedTutorSkus: purchased,
        effectiveTutorSkus: effective,
      };
    },
  );

  // Validate exported catalog stays consistent with the entitlements
  // package on boot. Throwing here makes a misconfigured deploy fail
  // fast rather than silently mis-grant access.
  for (const sku of ALL_TUTOR_SKUS) {
    if (!isTutorSku(sku)) throw new Error(`bad TUTOR_SKU in entitlements: ${sku}`);
  }
  for (const plan of ALL_PLAN_IDS) {
    if (!isPlanId(plan)) throw new Error(`bad PLAN_ID in entitlements: ${plan}`);
  }
  // Add-ons are a separate product class: an AddOnId must never collide
  // with a PlanId (Focus is not a fifth plan), and every served add-on must
  // carry a real positive catalog amount — a zero/negative price would make
  // checkout mis-charge.
  for (const addon of ALL_ADDON_IDS) {
    if (!isAddOnId(addon)) throw new Error(`bad ADDON_ID in entitlements: ${addon}`);
    if (isPlanId(addon)) {
      throw new Error(`ADDON_ID "${addon}" collides with a PlanId — add-ons are not plans`);
    }
    const def = CANONICAL_ADDONS[addon];
    if (!Number.isInteger(def.amountCents) || def.amountCents <= 0) {
      throw new Error(`ADDON "${addon}" has a non-positive amountCents: ${def.amountCents}`);
    }
    if (def.doesNotModifyContentEntitlements !== true) {
      throw new Error(`ADDON "${addon}" must declare doesNotModifyContentEntitlements: true`);
    }
  }
}
