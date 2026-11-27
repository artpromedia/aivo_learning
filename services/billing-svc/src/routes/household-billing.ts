/**
 * Household multi-learner billing API.
 *
 *   GET  /api/billing/households/mine/summary
 *   GET  /api/billing/households/:householdId/summary
 *   POST /api/billing/learners/:learnerId/price-preview      { planId, billingInterval }
 *   POST /api/billing/learners/:learnerId/checkout           { previewId, termsAccepted }
 *   POST /api/billing/learners/:learnerId/cancellation-preview
 *
 * Contract invariants:
 *   - checkout identifies exactly ONE learner and consumes exactly one
 *     signed, expiring, server-computed price preview;
 *   - the client can NEVER supply an amount, price, discount, learnerCount,
 *     or household position — those keys are rejected outright;
 *   - only the verified household billing owner (the learner's parent) or a
 *     platform admin may read or mutate household billing;
 *   - if the provider cannot safely represent the graduated discount, the
 *     request FAILS CLOSED and routes the account to the managed path — we
 *     never charge an incorrect amount.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { registerDeletionBilling } from "./deletion-billing.js";
import { adminScopeAllows } from "../lib/tenant-scope.js";
import { requireBillingSupportReason } from "../lib/support-read.js";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  resolveServiceIdentity,
  type ServiceIdentity,
} from "@aivo/security";
import { and, eq, desc } from "drizzle-orm";
import { learnerSubscriptions, learnerPlanAssignments, learners, subscriptions } from "@aivo/db";
import {
  isPlanId, normalizeStoredPlan,
  isSelfServePlan,
  isHouseholdBillingInterval,
  type SelfServePlanId,
} from "@aivo/billing-entitlements";
import { createLogger } from "@aivo/observability";
import { emitBillingAudit } from "../lib/audit.js";
import { loadLearnerRow } from "../lib/learner-assignments.js";
import {
  applyLearnerSubscriptionTransition,
  applyProviderTransition,
  buildCancellationPreview,
  buildHouseholdSummary,
  consumePreviewAndCreateSubscription,
  createPricePreview,
  ensureHouseholdBillingAccount,
  loadHouseholdAccount,
  verifyHouseholdAccount,
  HouseholdBillingError,
  LIVE_LEARNER_SUBSCRIPTION_STATUSES,
  verifyPricePreviewForCheckout,
} from "../lib/household-billing.js";
import {
  cancelStripeSubscriptionAtPeriodEnd,
  getStripe, callerReturnUrl, acquisitionOfferVersion, assertStripePriceMatchesOffer,
  getPriceIdForPlanInterval, STRIPE_METADATA_LEARNER_KEY, STRIPE_METADATA_HOUSEHOLD_KEY, STRIPE_METADATA_TENANT_KEY,
  createHouseholdLearnerCheckoutSession,
  HouseholdDiscountNotRepresentableError,
  StripeNotConfiguredError,
  stripeConfigured,
  stripeUnixToDate,
} from "../lib/stripe.js";

const log = createLogger("billing-svc.household-billing");
const PRIVILEGED = new Set(["PLATFORM_ADMIN", "DISTRICT_ADMIN"]);

/**
 * Services allowed to drive a provider transition on a household's behalf.
 * family-svc commits a guardian-authorised `payer_change` continuity
 * transition (F2) and calls this route as its external effect; the human
 * authorisation, two-sided decision and receipts live in family-svc, the
 * money write stays here. The caller must present the shared internal
 * service token with audience `billing-svc` AND the learner's tenant in
 * `x-tenant-id` — a service never moves a learner outside the tenant it
 * declares it is acting for.
 */
const PROVIDER_TRANSITION_SERVICE_CALLERS = new Set(["family-svc"]);

/**
 * Client-priced fields are forged input by definition. Any of these keys in
 * a household billing request body is rejected — pricing is derived ONLY
 * from the signed server snapshot.
 */
const FORBIDDEN_CLIENT_KEYS = [
  "amount",
  "amountCents",
  "price",
  "priceCents",
  "listAmountCents",
  "discount",
  "discountPercent",
  "discountAmountCents",
  "netAmountCents",
  "learnerCount",
  "quantity",
  "position",
  "paidLearnerPosition",
  "householdPosition",
  "householdTotal",
  "householdTotalCents",
  "policyVersion",
  "householdDiscount",
] as const;

function rejectForgedFields(body: Record<string, unknown>, reply: FastifyReply): boolean {
  for (const key of FORBIDDEN_CLIENT_KEYS) {
    if (key in body) {
      reply.status(400).send({
        error: `Field "${key}" is not accepted: prices, discounts, positions, and totals are computed server-side from the signed price preview.`,
        code: "CLIENT_PRICED_FIELD_REJECTED",
      });
      return true;
    }
  }
  return false;
}

async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<JWTPayload | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    reply.status(401).send({ error: "Missing authorization header", code: "missing_bearer_token" });
    return null;
  }
  let user: JWTPayload;
  try {
    user = await verifyJWT(auth.slice(7));
  } catch {
    reply.status(401).send({ error: "Invalid token", code: "invalid_token" });
    return null;
  }
  const activeRole = checkActiveRole(user.role, req.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: user.availableRoles,
  });
  if (!activeRole.ok) {
    reply.status(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
    return null;
  }
  return user;
}

interface BillingScope {
  user: JWTPayload;
  learner: { id: string; tenantId: string | null; parentId: string | null; name: string | null };
  household: { id: string; accountOwnerId: string; tenantId: string | null; status: string; currency: string; billingCustomerId: string | null };
  isAdmin: boolean;
}

/**
 * Authorize the caller as the learner's BILLING OWNER (the learner's parent,
 * who owns the household billing account) or a platform admin. Learners,
 * care-team members, and unrelated tenant users never reach household
 * billing. Unknown learner → 404; learner outside the caller's household →
 * 403.
 */
async function scopeHouseholdLearner(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
): Promise<BillingScope | null> {
  const user = await requireAuth(req, reply);
  if (!user) return null;
  const learner = await loadLearnerRow(db, learnerId);
  if (!learner) {
    reply.status(404).send({ error: "Learner not found", code: "UNKNOWN_LEARNER" });
    return null;
  }
  // Round 2 / R: once the district released the learner, the district's
  // admins no longer act on the family's billing for them — only the
  // billing owner (the parent) or a platform admin does.
  const releasedByDistrict = Boolean(learner.districtReleasedAt);
  const isAdmin =
    PRIVILEGED.has(user.role) &&
    adminScopeAllows(user, learner.tenantId) &&
    !(releasedByDistrict && user.role === "DISTRICT_ADMIN");
  const isBillingOwner = Boolean(user.sub && learner.parentId && user.sub === learner.parentId);
  if (!isAdmin && !isBillingOwner) {
    reply
      .status(403)
      .send({ error: "Only the learner's billing owner may manage household billing", code: "LEARNER_OUTSIDE_HOUSEHOLD" });
    return null;
  }
  const ownerId = isBillingOwner ? user.sub : learner.parentId;
  if (!ownerId) {
    reply.status(409).send({ error: "Learner has no billing owner", code: "NO_BILLING_OWNER" });
    return null;
  }
  const household = await ensureHouseholdBillingAccount(db, {
    accountOwnerId: ownerId,
    tenantId: learner.tenantId,
  });
  if (household.status === "suspended" || household.status === "closed") {
    reply
      .status(409)
      .send({ error: `Household billing account is ${household.status}`, code: "HOUSEHOLD_UNAVAILABLE" });
    return null;
  }
  return { user, learner, household, isAdmin };
}

/** Resolve older checkouts that predate household learner subscriptions. */
async function legacyDowngradeTarget(db: any, scope: BillingScope) {
  const { learner, household } = scope;
  if (!learner.tenantId) return null;
  const [assignment] = await db.select().from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, learner.id)).orderBy(desc(learnerPlanAssignments.createdAt)).limit(1);
  if (assignment) {
    if (assignment.tenantId !== learner.tenantId || assignment.accountOwnerId !== household.accountOwnerId ||
        assignment.planId !== "premium" || assignment.sponsorshipType !== "consumer" ||
        !["active", "trialing"].includes(assignment.status) || assignment.cancelAtPeriodEnd ||
        !assignment.subscriptionId) return null;
  } else {
    const roster = await db.select({ id: learners.id, districtReleasedAt: learners.districtReleasedAt })
      .from(learners).where(eq(learners.tenantId, learner.tenantId)).limit(2);
    if (roster.length !== 1 || roster[0].id !== learner.id || roster[0].districtReleasedAt) return null;
  }
  const owned = await db.select().from(subscriptions).where(and(
    eq(subscriptions.tenantId, learner.tenantId), eq(subscriptions.userId, household.accountOwnerId),
  ));
  const paid = owned.filter((row: typeof subscriptions.$inferSelect) =>
    (!assignment || row.id === assignment.subscriptionId) && row.provider === "stripe" &&
    ["premium", "family", "single"].includes(String(row.plan).toLowerCase()) &&
    ["active", "trialing"].includes(String(row.stripeStatus ?? row.status).toLowerCase()) &&
    !row.cancelAtPeriodEnd && row.stripeSubscriptionId);
  if (paid.length !== 1) return null;
  return {
    planId: normalizeStoredPlan(paid[0].plan).planId, fundingSource: "consumer", status: "active",
    provider: "stripe", providerSubscriptionId: paid[0].stripeSubscriptionId,
    providerSubscriptionItemId: assignment?.subscriptionItemId ?? null, customerId: paid[0].stripeCustomerId,
    cancelAtPeriodEnd: false, billingInterval: null,
  };
}

function sendHouseholdError(err: unknown, reply: FastifyReply): boolean {
  if (err instanceof HouseholdBillingError) {
    reply.status(err.httpStatus).send({ error: err.message, code: err.code });
    return true;
  }
  return false;
}

export function registerHouseholdBillingRoutes(app: FastifyInstance, db: any): void {
  registerDeletionBilling(app, db);
  // ── household summary ─────────────────────────────────────────────────────
  // Two registrations, one contract. The literal `/mine/summary` route
  // resolves (and lazily creates) the authenticated parent's OWN household —
  // the parent app never needs to know the account id up front — while the
  // `:householdId` route serves the owner or a tenant-scoped admin by id.
  // Fastify always prefers the static path over the param path, so `mine`
  // can never be shadowed by (or read as) an account id.
  app.get("/api/billing/households/mine/summary", async (req, reply) => {
    const user = await requireAuth(req, reply);
    if (!user) return;
    // Billing managers only: a learner, caregiver, or teacher token must
    // never see (or lazily mint) a household billing account. Same
    // posture as the tenant billing routes' BILLING_MANAGER_ROLES.
    if (user.role !== "PARENT" && !PRIVILEGED.has(user.role)) {
      return reply
        .status(403)
        .send({ error: "Household billing is only visible to the billing owner" });
    }
    if (!user.sub) return reply.status(403).send({ error: "No billing owner identity" });
    const own = await ensureHouseholdBillingAccount(db, {
      accountOwnerId: user.sub,
      tenantId: user.tenantId ?? null,
    });
    return buildHouseholdSummary(db, own.id);
  });

  app.get<{ Params: { householdId: string } }>(
    "/api/billing/households/:householdId/summary",
    async (req, reply) => {
      const user = await requireAuth(req, reply);
      if (!user) return;
      const householdId = req.params.householdId;
      const account = await loadHouseholdAccount(db, householdId);
      if (!account) return reply.status(404).send({ error: "Household not found" });
      const isOwner = user.sub === account.accountOwnerId;
      const isScopedAdmin = PRIVILEGED.has(user.role) && adminScopeAllows(user, account.tenantId);
      if (!isOwner && !isScopedAdmin) {
        return reply
          .status(403)
          .send({ error: "Household billing is only visible to the billing owner" });
      }
      // X27: a PLATFORM_ADMIN read of another tenant's household billing states an audited reason.
      if (
        !isOwner &&
        !(await requireBillingSupportReason(db, req, reply, user, {
          tenantId: account.tenantId,
          resource: "household_summary",
          householdId,
        }))
      )
        return;
      return buildHouseholdSummary(db, householdId);
    },
  );

  // ── price preview ─────────────────────────────────────────────────────────
  app.post<{ Params: { learnerId: string }; Body: Record<string, unknown> }>(
    "/api/billing/learners/:learnerId/price-preview",
    async (req, reply) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (rejectForgedFields(body, reply)) return;
      const scope = await scopeHouseholdLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      // X27: the quote reads the household's current totals; a PLATFORM_ADMIN
      // read of another tenant's household billing states an audited reason.
      if (
        !(await requireBillingSupportReason(db, req, reply, scope.user, {
          tenantId: scope.learner.tenantId,
          resource: "household_price_preview",
          learnerId: scope.learner.id,
          householdId: scope.household.id,
        }))
      )
        return;

      const planId = body.planId;
      if (typeof planId !== "string" || !isPlanId(planId) || !isSelfServePlan(planId)) {
        return reply
          .status(400)
          .send({ error: "planId must be a self-serve plan (pro or premium)" });
      }
      const billingInterval = body.billingInterval;
      if (typeof billingInterval !== "string" || !isHouseholdBillingInterval(billingInterval)) {
        return reply
          .status(400)
          .send({ error: "billingInterval must be 'monthly' or 'annual'" });
      }

      // Display-only estimates (order summaries browsing plans) get the same
      // server-computed numbers with nothing persisted or signed.
      const estimateOnly = body.estimateOnly === true;
      // RT-02: campaign evaluation happens INSIDE the signed quote — the
      // client supplies only the code, never amounts or eligibility.
      const campaignCode =
        typeof body.campaignCode === "string" && body.campaignCode.trim()
          ? body.campaignCode.trim().slice(0, 64)
          : null;
      try {
        const preview = await createPricePreview(db, {
          householdId: scope.household.id,
          learnerId: scope.learner.id,
          planId: planId as SelfServePlanId,
          billingInterval,
          estimateOnly,
          campaignCode,
          userEmail: scope.user.email ?? null,
        });
        if (!estimateOnly) {
          await emitBillingAudit(db, log, {
            eventType: "billing.household.preview_issued",
            tenantId: scope.learner.tenantId,
            userId: scope.user.sub,
            resourceId: scope.learner.id,
            details: {
              householdId: scope.household.id,
              planId,
              billingInterval,
              paidLearnerPosition: preview.paidLearnerPosition,
              discountPercent: preview.discountPercent,
              policyVersion: preview.policyVersion,
            },
          });
        }
        return {
          previewId: preview.previewId,
          checkoutAttemptId: preview.checkoutAttemptId,
          learnerId: preview.learnerId,
          planId: preview.planId,
          billingInterval: preview.billingInterval,
          currency: preview.currency,
          listAmountCents: preview.listAmountCents,
          paidLearnerPosition: preview.paidLearnerPosition,
          discountPercent: preview.discountPercent,
          discountAmountCents: preview.discountAmountCents,
          netAmountCents: preview.netAmountCents,
          currentHouseholdTotalCents: preview.currentHouseholdTotalCents,
          currentHouseholdAnnualTotalCents: preview.currentHouseholdAnnualTotalCents,
          projectedHouseholdTotalCents: preview.projectedHouseholdTotalCents,
          projectedHouseholdAnnualTotalCents: preview.projectedHouseholdAnnualTotalCents,
          policyVersion: preview.policyVersion,
          expiresAt: preview.expiresAt,
          discountState: preview.discountState,
          heldDiscountPercent: preview.heldDiscountPercent,
          heldDiscountAmountCents: preview.heldDiscountAmountCents,
          campaignEvaluation: preview.campaignEvaluation,
        };
      } catch (err) {
        if (sendHouseholdError(err, reply)) return;
        throw err;
      }
    },
  );

  // ── checkout ──────────────────────────────────────────────────────────────
  app.post<{ Params: { learnerId: string }; Body: Record<string, unknown> }>(
    "/api/billing/learners/:learnerId/checkout",
    async (req, reply) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      // Forged pricing input is rejected BEFORE auth work: these fields are
      // never acceptable from any caller.
      if (rejectForgedFields(body, reply)) return;
      const scope = await scopeHouseholdLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;

      const previewId = body.previewId;
      if (typeof previewId !== "string" || previewId.length === 0) {
        return reply.status(400).send({ error: "previewId is required" });
      }
      // Explicit consent to the exact list price, discount, net learner
      // price, and new household total shown on the signed preview.
      if (body.termsAccepted !== true) {
        return reply.status(400).send({
          error:
            "Checkout requires termsAccepted: true — explicit consent to the previewed list price, discount, net price, and household total.",
        });
      }

      let snapshot: any;
      try {
        snapshot = await verifyPricePreviewForCheckout(db, {
          previewId,
          learnerId: scope.learner.id,
          householdId: scope.household.id,
        });
      } catch (err) {
        if (sendHouseholdError(err, reply)) return;
        throw err;
      }

      // Duplicate live subscription → 409 (also enforced transactionally by
      // the partial-unique index inside the consume step). The LEGACY
      // pipeline's assignments count too: a learner already paying through
      // the onboarding rail must never be purchased a second time.
      const existing = await db
        .select()
        .from(learnerSubscriptions)
        .where(eq(learnerSubscriptions.learnerId, scope.learner.id));
      if (existing.some((r: any) => LIVE_LEARNER_SUBSCRIPTION_STATUSES.includes(r.status))) {
        return reply
          .status(409)
          .send({ error: "This learner already has a live subscription", code: "DUPLICATE_SUBSCRIPTION" });
      }
      const legacyRows = await db
        .select()
        .from(learnerPlanAssignments)
        .where(eq(learnerPlanAssignments.learnerId, scope.learner.id));
      const legacyLive = legacyRows.find((a: any) =>
        ["active", "trialing", "grace", "past_due"].includes(a.status),
      );
      if (legacyLive && (legacyLive.planId === "pro" || legacyLive.planId === "premium" || legacyLive.sponsorshipType === "enterprise")) {
        return reply.status(409).send(
          legacyLive.sponsorshipType === "enterprise"
            ? { error: "This learner's access is sponsored — they don't need a household subscription", code: "LEARNER_SPONSORED" }
            : { error: "This learner already has a live subscription", code: "DUPLICATE_SUBSCRIPTION" },
        );
      }

      // Provider fail-closed check BEFORE consuming the single-use preview:
      // if Stripe (the only consumer household rail) is absent or cannot
      // represent this discount percentage, nothing is consumed or charged.
      if (!stripeConfigured()) {
        return reply.status(503).send({
          error: "Checkout is unavailable: no payment provider is configured.",
          code: "PROVIDER_UNCONFIGURED",
        });
      }

      let subscription: any;
      try {
        subscription = await consumePreviewAndCreateSubscription(db, {
          snapshot,
          provider: "stripe",
        });
      } catch (err) {
        if (sendHouseholdError(err, reply)) return;
        throw err;
      }

      try {
        // Stripe customer continuity: reuse the tenant's existing customer
        // where one exists so the household's subscriptions consolidate.
        let customerId: string | null = scope.household.billingCustomerId ?? null;
        let tenantHadStripeSubscription = false;
        if (scope.learner.tenantId) {
          const [subRow] = await db
            .select()
            .from(subscriptions)
            .where(eq(subscriptions.tenantId, scope.learner.tenantId))
            .orderBy(desc(subscriptions.updatedAt))
            .limit(1);
          customerId = customerId ?? subRow?.stripeCustomerId ?? null;
          tenantHadStripeSubscription = Boolean(subRow?.stripeSubscriptionId);
        }
        // ONE free trial per household — the same invariant the legacy
        // checkout enforces per tenant. Any provider-attached subscription in
        // this household's history (any status: canceled, expired, refunded)
        // or on the legacy tenant row disqualifies; cancel-then-re-add must
        // never mint another no-card trial.
        const householdRows = await db
          .select()
          .from(learnerSubscriptions)
          .where(eq(learnerSubscriptions.householdBillingAccountId, scope.household.id));
        const hadPriorSubscription =
          tenantHadStripeSubscription ||
          householdRows.some((r: any) => r.providerSubscriptionId != null);
        // RT-02: the campaign the parent consented to travels on the SIGNED
        // snapshot (never the request body). Reserve its slot and map it to
        // a real provider coupon; the completed-session webhook consumes the
        // reservation, and expiry/abandonment releases it.
        let campaignDiscount: import("../lib/stripe.js").CheckoutDiscountArgs | null = null;
        if (snapshot.campaignCode) {
          // Thrown DiscountReservationError is handled by the catch below,
          // which first releases the pending subscription slot: the campaign
          // selling out between quote and checkout fails CLOSED with a
          // fresh-quote recovery, never a silently different price.
          const { reserveDiscount } = await import("../lib/discount-reservations.js");
          const { ensureStripeCouponForDiscount } = await import("../lib/stripe.js");
          const { reservation } = await db.transaction((tx: any) =>
            reserveDiscount(tx, {
              code: snapshot.campaignCode,
              discountPct: snapshot.campaignDiscountPct ?? 0,
              userId: scope.user.sub,
              tenantId: scope.learner.tenantId ?? scope.household.id,
              learnerId: scope.learner.id,
            }),
          );
          const stripeCouponId = await ensureStripeCouponForDiscount(
            snapshot.campaignCode,
            snapshot.campaignDiscountPct ?? 0,
          );
          campaignDiscount = {
            stripeCouponId,
            code: snapshot.campaignCode,
            reservationId: reservation.id,
          };
        }
        const session = await createHouseholdLearnerCheckoutSession({
          skipTrial: hadPriorSubscription,
          tenantId: scope.learner.tenantId,
          userId: scope.user.sub,
          customerId,
          customerEmail: scope.user.email ?? null,
          plan: snapshot.planId,
          interval: snapshot.billingInterval,
          // The offer the consumed quote was priced under, as stamped on the
          // learner subscription row it created.
          offerVersion: subscription.planVersion,
          learnerId: scope.learner.id,
          householdId: scope.household.id,
          priceSnapshotId: snapshot.id,
          learnerSubscriptionId: subscription.id,
          discountPolicyVersion: snapshot.policyVersion,
          discountPercent: snapshot.discountPercent,
          campaignDiscount,
          successUrl: typeof body.successUrl === "string" ? body.successUrl : undefined,
          cancelUrl: typeof body.cancelUrl === "string" ? body.cancelUrl : undefined,
          termsAcceptedAt: new Date(),
        });
        if (!session.url) {
          return reply.status(503).send({ error: "Stripe did not return a checkout URL" });
        }
        if (campaignDiscount) {
          const { attachReservationToCheckout } = await import(
            "../lib/discount-reservations.js"
          );
          await attachReservationToCheckout(db, campaignDiscount.reservationId, {
            checkoutSessionId: session.id,
            stripeCouponId: campaignDiscount.stripeCouponId,
          });
        }
        await emitBillingAudit(db, log, {
          eventType: "billing.household.checkout_created",
          tenantId: scope.learner.tenantId,
          userId: scope.user.sub,
          resourceId: subscription.id,
          details: {
            householdId: scope.household.id,
            learnerId: scope.learner.id,
            planId: snapshot.planId,
            billingInterval: snapshot.billingInterval,
            paidLearnerPosition: snapshot.paidLearnerPosition,
            discountPercent: snapshot.discountPercent,
            netAmountCents: snapshot.netAmountCents,
            policyVersion: snapshot.policyVersion,
            sessionId: session.id,
          },
        });
        return {
          checkoutUrl: session.url,
          sessionId: session.id,
          learnerSubscriptionId: subscription.id,
          checkoutAttemptId: snapshot.checkoutAttemptId,
        };
      } catch (err) {
        // The provider step failed after the internal record was created:
        // release the slot so a retry can succeed, keeping the audit trail.
        await db
          .update(learnerSubscriptions)
          .set({ status: "canceled", updatedAt: new Date() })
          .where(eq(learnerSubscriptions.id, subscription.id));
        const { DiscountReservationError } = await import("../lib/discount-reservations.js");
        if (err instanceof DiscountReservationError) {
          // RT-02: the quoted campaign sold out between quote and checkout.
          // Nothing was charged; the parent requests a fresh quote.
          return reply.status(409).send({
            error:
              "The campaign on this quote is no longer available — request a fresh price preview.",
            code: `campaign.${err.reason}`,
          });
        }
        if (err instanceof HouseholdDiscountNotRepresentableError) {
          // FAIL CLOSED: never charge an incorrect amount. Route the account
          // to the approved, policy-compliant management path instead.
          await emitBillingAudit(db, log, {
            eventType: "billing.household.checkout_failed_closed",
            tenantId: scope.learner.tenantId,
            userId: scope.user.sub,
            resourceId: scope.learner.id,
            details: { householdId: scope.household.id, discountPercent: err.percent },
          });
          return reply.status(409).send({
            error:
              "The payment provider cannot represent this household discount. Your account has been routed to managed billing — no incorrect amount was charged.",
            code: "PROVIDER_CANNOT_REPRESENT_DISCOUNT",
            managementPath: "/support/billing/household-discount",
          });
        }
        if (err instanceof StripeNotConfiguredError) {
          return reply.status(503).send({ error: err.message, code: "PROVIDER_UNCONFIGURED" });
        }
        throw err;
      }
    },
  );

  // ── cancellation preview ──────────────────────────────────────────────────
  app.post<{ Params: { learnerId: string }; Body: Record<string, unknown> }>(
    "/api/billing/learners/:learnerId/cancellation-preview",
    async (req, reply) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (rejectForgedFields(body, reply)) return;
      const scope = await scopeHouseholdLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      // X27: the preview reads the learner's live subscription and amounts; a
      // PLATFORM_ADMIN read of another tenant's household billing states an
      // audited reason.
      if (
        !(await requireBillingSupportReason(db, req, reply, scope.user, {
          tenantId: scope.learner.tenantId,
          resource: "household_cancellation_preview",
          learnerId: scope.learner.id,
          householdId: scope.household.id,
        }))
      )
        return;
      const rows = await db
        .select()
        .from(learnerSubscriptions)
        .where(eq(learnerSubscriptions.learnerId, scope.learner.id));
      const live = rows.find(
        (r: any) =>
          r.householdBillingAccountId === scope.household.id &&
          LIVE_LEARNER_SUBSCRIPTION_STATUSES.includes(r.status),
      );
      if (!live) {
        return reply
          .status(404)
          .send({ error: "This learner has no live subscription to cancel" });
      }
      try {
        const preview = await buildCancellationPreview(db, {
          householdId: scope.household.id,
          learnerSubscriptionId: live.id,
        });
        return {
          learnerId: preview.learnerId,
          learnerSubscriptionId: preview.learnerSubscriptionId,
          currentLearnerAmountCents: preview.currentNetAmountCents,
          currentHouseholdTotalCents: preview.currentHouseholdTotalCents,
          projectedHouseholdTotalCents: preview.projectedHouseholdTotalCents,
          effectiveAt: preview.effectiveAt,
          policyVersion: preview.policyVersion,
          projectedRemainingLearners: preview.remaining.map((r) => ({
            learnerId: r.learnerId,
            fromPosition: r.fromPosition,
            toPosition: r.toPosition,
            fromNetAmountCents: r.fromNetAmountCents,
            toNetAmountCents: r.toNetAmountCents,
            deltaCents: r.deltaCents,
          })),
        };
      } catch (err) {
        if (sendHouseholdError(err, reply)) return;
        throw err;
      }
    },
  );

  // ── cancel at period end / restore ────────────────────────────────────────
  // The learner keeps full access until the period ends; the ACTUAL position
  // release + household rebalance happens when the provider confirms the end
  // (webhook), or immediately for a pending row that never reached the
  // provider. Restore undoes a scheduled cancel while the period is live.
  const findLiveSubscription = async (learnerId: string, householdId: string) => {
    const rows = await db
      .select()
      .from(learnerSubscriptions)
      .where(eq(learnerSubscriptions.learnerId, learnerId));
    return (
      rows.find(
        (r: any) =>
          r.householdBillingAccountId === householdId &&
          LIVE_LEARNER_SUBSCRIPTION_STATUSES.includes(r.status),
      ) ?? null
    );
  };

  // Stripe shows the exact prorated amount and obtains confirmation on the selected
  // subscription item. The existing subscription.updated webhook reconciles access.
  app.post<{ Params: { learnerId: string } }>(
    "/api/billing/learners/:learnerId/downgrade",
    async (req, reply) => {
      const scope = await scopeHouseholdLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      if (scope.user.role !== "PARENT" || scope.user.sub !== scope.household.accountOwnerId) {
        return reply.code(403).send({ code: "BILLING_OWNER_REQUIRED" });
      }
      const household = await findLiveSubscription(scope.learner.id, scope.household.id);
      const live = household ?? await legacyDowngradeTarget(db, scope);
      if (!live || live.planId !== "premium" || live.fundingSource !== "consumer" ||
          live.cancelAtPeriodEnd || !["active", "trialing"].includes(live.status)) {
        return reply.code(409).send({ code: "PLAN_CHANGE_UNAVAILABLE" });
      }
      if (live.provider !== "stripe" || !live.providerSubscriptionId || (household && !live.providerSubscriptionItemId)) {
        return reply.code(409).send({ code: "PROVIDER_MANAGED" });
      }
      try {
        const stripe = getStripe();
        const sub = await stripe.subscriptions.retrieve(live.providerSubscriptionId);
        // The provider and the older webhook projector both expect a single plan
        // item. A multi-item or quantity-based contract requires billing review.
        const [item] = sub.items.data;
        const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
        const owner = sub.metadata?.userId;
        const tenant = sub.metadata?.[STRIPE_METADATA_TENANT_KEY];
        const child = sub.metadata?.[STRIPE_METADATA_LEARNER_KEY];
        const householdId = sub.metadata?.[STRIPE_METADATA_HOUSEHOLD_KEY];
        const recurring = item?.price?.recurring;
        const interval = household ? live.billingInterval
          : recurring?.interval_count === 1 && recurring.interval === "month" ? "monthly"
          : recurring?.interval_count === 1 && recurring.interval === "year" ? "annual" : null;
        if ((owner && owner !== scope.household.accountOwnerId) || (tenant && tenant !== scope.learner.tenantId) ||
            (child && child !== scope.learner.id) || (householdId && householdId !== scope.household.id) ||
            (household && (!child || !householdId)) || (!household && live.customerId && customer !== live.customerId) ||
            sub.items.has_more || sub.items.data.length !== 1 || !item || item.quantity !== 1 ||
            (live.providerSubscriptionItemId && item.id !== live.providerSubscriptionItemId) ||
            sub.cancel_at_period_end || !["active", "trialing"].includes(sub.status) || !isHouseholdBillingInterval(interval)) {
          return reply.code(409).send({ code: "PROVIDER_STATE_CHANGED" });
        }
        const offerVersion = acquisitionOfferVersion();
        const price = getPriceIdForPlanInterval("pro", interval, offerVersion);
        await assertStripePriceMatchesOffer({ priceId: price, plan: "pro", interval, offerVersion });
        const returnUrl = callerReturnUrl(undefined, "portal_return");
        const session = await stripe.billingPortal.sessions.create({
          customer, return_url: returnUrl,
          flow_data: {
            type: "subscription_update_confirm",
            subscription_update_confirm: { subscription: sub.id, items: [{ id: item.id, price, quantity: 1 }] },
            after_completion: { type: "redirect", redirect: { return_url: returnUrl } },
          },
        });
        await emitBillingAudit(db, log, {
          eventType: "billing.portal.created",
          tenantId: scope.learner.tenantId,
          userId: scope.user.sub,
          resourceId: scope.learner.id,
          details: {
            flow: "downgrade_premium_to_pro",
            interval,
            subscriptionId: sub.id,
          },
        });
        return { portalUrl: session.url };
      } catch {
        return reply.code(503).send({ code: "BILLING_PROVIDER_UNAVAILABLE" });
      }
    },
  );

  app.post<{ Params: { learnerId: string }; Body: Record<string, unknown> }>(
    "/api/billing/learners/:learnerId/cancel",
    async (req, reply) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (rejectForgedFields(body, reply)) return;
      const scope = await scopeHouseholdLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      const live = await findLiveSubscription(scope.learner.id, scope.household.id);
      if (!live) {
        return reply.status(404).send({ error: "This learner has no live subscription to cancel" });
      }

      // Never reached the provider: end it now and release the slot.
      if (!live.providerSubscriptionId) {
        const rebalance = await applyLearnerSubscriptionTransition(db, {
          learnerSubscriptionId: live.id,
          status: "canceled",
          reason: "cancel",
        });
        await emitBillingAudit(db, log, {
          eventType: "billing.household.cancel_scheduled",
          tenantId: scope.learner.tenantId,
          userId: scope.user.sub,
          resourceId: live.id,
          details: { learnerId: scope.learner.id, immediate: true },
        });
        return {
          status: "canceled",
          learnerSubscriptionId: live.id,
          cancelAtPeriodEnd: false,
          effectiveAt: new Date().toISOString(),
          projectedHouseholdTotalCents: rebalance.householdTotalCents,
        };
      }

      // Provider-managed: schedule the end at the provider FIRST (fail closed
      // if the rail is unreachable — a local flag alone would not stop the
      // charge), then mirror locally. The learner keeps access + position
      // until the provider confirms the actual end.
      let effectiveAt: Date | null = live.currentPeriodEnd ?? null;
      if (live.provider === "stripe") {
        if (!stripeConfigured()) {
          return reply
            .status(503)
            .send({ error: "Billing provider is unavailable; try again shortly", code: "PROVIDER_UNCONFIGURED" });
        }
        try {
          const sub = await cancelStripeSubscriptionAtPeriodEnd(live.providerSubscriptionId, true);
          effectiveAt = stripeUnixToDate(sub.current_period_end) ?? effectiveAt;
        } catch (err) {
          if (err instanceof StripeNotConfiguredError) {
            return reply.status(503).send({ error: err.message, code: "PROVIDER_UNCONFIGURED" });
          }
          throw err;
        }
      } else {
        // Apple/Google-owned subscriptions are canceled in the store that
        // owns them — never silently from here.
        return reply.status(409).send({
          error: `This subscription is managed by ${live.provider}; cancel it there.`,
          code: "PROVIDER_MANAGED",
        });
      }
      await db
        .update(learnerSubscriptions)
        .set({ cancelAtPeriodEnd: true, updatedAt: new Date() })
        .where(eq(learnerSubscriptions.id, live.id));
      await emitBillingAudit(db, log, {
        eventType: "billing.household.cancel_scheduled",
        tenantId: scope.learner.tenantId,
        userId: scope.user.sub,
        resourceId: live.id,
        details: {
          learnerId: scope.learner.id,
          effectiveAt: effectiveAt?.toISOString() ?? null,
        },
      });
      return {
        status: "cancel_scheduled",
        learnerSubscriptionId: live.id,
        cancelAtPeriodEnd: true,
        effectiveAt: effectiveAt?.toISOString() ?? null,
      };
    },
  );

  app.post<{ Params: { learnerId: string }; Body: Record<string, unknown> }>(
    "/api/billing/learners/:learnerId/restore",
    async (req, reply) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (rejectForgedFields(body, reply)) return;
      const scope = await scopeHouseholdLearner(db, req, reply, req.params.learnerId);
      if (!scope) return;
      const live = await findLiveSubscription(scope.learner.id, scope.household.id);
      if (!live) {
        return reply.status(404).send({ error: "This learner has no live subscription to restore" });
      }
      if (!live.cancelAtPeriodEnd) {
        return { status: "active", learnerSubscriptionId: live.id, cancelAtPeriodEnd: false };
      }
      // Mirror the cancel route's rail guard: a store-owned subscription is
      // restored in the store that owns it — flipping only our flag would
      // claim a restore Apple/Google never performed.
      if (live.providerSubscriptionId && live.provider !== "stripe") {
        return reply.status(409).send({
          error: `This subscription is managed by ${live.provider}; restore it there.`,
          code: "PROVIDER_MANAGED",
        });
      }
      if (live.providerSubscriptionId && live.provider === "stripe") {
        if (!stripeConfigured()) {
          return reply
            .status(503)
            .send({ error: "Billing provider is unavailable; try again shortly", code: "PROVIDER_UNCONFIGURED" });
        }
        try {
          await cancelStripeSubscriptionAtPeriodEnd(live.providerSubscriptionId, false);
        } catch (err) {
          if (err instanceof StripeNotConfiguredError) {
            return reply.status(503).send({ error: err.message, code: "PROVIDER_UNCONFIGURED" });
          }
          throw err;
        }
      }
      await db
        .update(learnerSubscriptions)
        .set({ cancelAtPeriodEnd: false, updatedAt: new Date() })
        .where(eq(learnerSubscriptions.id, live.id));
      await emitBillingAudit(db, log, {
        eventType: "billing.household.cancel_restored",
        tenantId: scope.learner.tenantId,
        userId: scope.user.sub,
        resourceId: live.id,
        details: { learnerId: scope.learner.id },
      });
      return { status: "restored", learnerSubscriptionId: live.id, cancelAtPeriodEnd: false };
    },
  );

  // ── sponsored-access transition (design 07) ───────────────────────────────
  // ADMIN-ONLY: sponsorship is granted/revoked by the sponsoring
  // organization's provisioning (district/school/pilot admins), never
  // self-served by a parent. The learner leaves (or re-enters) the paid
  // ladder and the response carries the before/after positions and totals so
  // the transition renders honestly. Tutors, Brain Clone, progress, and
  // entitlements are untouched — this changes who pays, nothing else.
  app.post<{ Params: { learnerId: string }; Body: Record<string, unknown> }>(
    "/api/billing/learners/:learnerId/provider-transition",
    async (req, reply) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (rejectForgedFields(body, reply)) return;
      // Service callers (family-svc continuity commits) are resolved first;
      // a presented-but-invalid service token is refused outright and never
      // falls through to the weaker human path.
      const serviceResult = resolveServiceIdentity(req.headers as Record<string, unknown>, {
        audience: "billing-svc",
      });
      if (serviceResult.kind === "invalid") {
        return reply.status(401).send({ error: "Invalid service token", code: "SERVICE_TOKEN_INVALID" });
      }
      let service: ServiceIdentity | null = null;
      let user: JWTPayload | null = null;
      if (serviceResult.kind === "service") {
        if (!PROVIDER_TRANSITION_SERVICE_CALLERS.has(serviceResult.identity.serviceName)) {
          return reply.status(403).send({
            error: "This service may not drive provider transitions",
            code: "SERVICE_NOT_ALLOWED",
          });
        }
        if (!serviceResult.identity.tenantId) {
          return reply.status(400).send({ error: "x-tenant-id is required for service callers", code: "TENANT_REQUIRED" });
        }
        service = serviceResult.identity;
      } else {
        user = await requireAuth(req, reply);
        if (!user) return;
        if (!PRIVILEGED.has(user.role)) {
          return reply.status(403).send({
            error: "Provider transitions are managed by the sponsoring organization",
            code: "ADMIN_ONLY",
          });
        }
      }
      const to = body.to;
      if (typeof to !== "string" || to.length === 0) {
        return reply.status(400).send({ error: 'to is required (e.g. "sponsor:district" or "aivo:household")' });
      }
      const learner = await loadLearnerRow(db, req.params.learnerId);
      if (!learner) {
        return reply.status(404).send({ error: "Learner not found", code: "UNKNOWN_LEARNER" });
      }
      // A district admin may only sponsor/unsponsor learners in their own
      // tenant — never move an unrelated family's billing. A service caller
      // is held to the tenant it declared.
      const scopeAllowed = service
        ? service.tenantId === learner.tenantId
        : adminScopeAllows(user as JWTPayload, learner.tenantId);
      if (!service && learner.districtReleasedAt && (user as JWTPayload).role === "DISTRICT_ADMIN") {
        // Round 2 / R: a released learner is no longer the district's to
        // sponsor or unsponsor.
        return reply.status(403).send({
          error: "This learner was released from the district",
          code: "learner_released",
        });
      }
      if (!scopeAllowed) {
        return reply.status(403).send({
          error: "Provider transitions are limited to your own organization's learners",
          code: "ADMIN_TENANT_MISMATCH",
        });
      }
      if (!learner.parentId) {
        return reply.status(409).send({ error: "Learner has no billing owner", code: "NO_BILLING_OWNER" });
      }
      const household = await ensureHouseholdBillingAccount(db, {
        accountOwnerId: learner.parentId,
        tenantId: learner.tenantId,
      });
      try {
        const result = await applyProviderTransition(db, {
          householdId: household.id,
          learnerId: learner.id,
          to,
        });
        await emitBillingAudit(db, log, {
          eventType: "billing.household.provider_transition",
          tenantId: learner.tenantId,
          // audit_events.user_id is a uuid: a service actor is recorded in
          // details (actor + the caller's idempotency key), never as a user.
          userId: user ? user.sub : null,
          resourceId: result.learnerSubscriptionId,
          details: {
            actor: service ? service.actorId : user?.sub,
            ...(service
              ? {
                  callerService: service.serviceName,
                  idempotencyKey: service.idempotencyKey ?? null,
                  correlationId: service.correlationId ?? null,
                }
              : {}),
            learnerId: learner.id,
            householdId: household.id,
            from: result.fromProviderOwnership,
            to: result.toProviderOwnership,
            householdTotalBeforeCents: result.householdTotalBeforeCents,
            householdTotalAfterCents: result.householdTotalAfterCents,
            policyVersion: result.policyVersion,
          },
        });
        return result;
      } catch (err) {
        if (sendHouseholdError(err, reply)) return;
        throw err;
      }
    },
  );

  // ── household verification (E3) ───────────────────────────────────────────
  // ADMIN-ONLY: flips pending_verification → active and applies the
  // graduated ladder. Hold-period allocations remain in the ledger under the
  // hold policy version, so the retroactive credit is auditable.
  app.post<{ Params: { householdId: string }; Body: Record<string, unknown> }>(
    "/api/billing/households/:householdId/verify",
    async (req, reply) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (rejectForgedFields(body, reply)) return;
      const user = await requireAuth(req, reply);
      if (!user) return;
      if (!PRIVILEGED.has(user.role)) {
        return reply
          .status(403)
          .send({ error: "Household verification is an administrative action", code: "ADMIN_ONLY" });
      }
      // Same cross-tenant guard: verifying a household grants real money
      // (the retroactive discount) — district admins act only on their own
      // tenant's households.
      const account = await loadHouseholdAccount(db, req.params.householdId);
      if (!account) return reply.status(404).send({ error: "Household not found" });
      if (!adminScopeAllows(user, account.tenantId)) {
        return reply.status(403).send({
          error: "Household verification is limited to your own organization",
          code: "ADMIN_TENANT_MISMATCH",
        });
      }
      try {
        const result = await verifyHouseholdAccount(db, { householdId: req.params.householdId });
        await emitBillingAudit(db, log, {
          eventType: "billing.household.verified",
          userId: user.sub,
          resourceId: req.params.householdId,
          details: {
            appliedMonthlySavingsCents: result.appliedMonthlySavingsCents,
            policyVersion: result.rebalance.policyVersion,
          },
        });
        return {
          householdId: result.householdId,
          status: "active",
          appliedMonthlySavingsCents: result.appliedMonthlySavingsCents,
          policyVersion: result.rebalance.policyVersion,
        };
      } catch (err) {
        if (sendHouseholdError(err, reply)) return;
        throw err;
      }
    },
  );
}
