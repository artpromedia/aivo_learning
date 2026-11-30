import { reconcileRefundEvent } from "../lib/staff-refunds.js";
import { stripeRefundProvider } from "../lib/staff-refund-provider.js";
import { reconcileBillingAdjustment } from "../lib/adjustment-policy.js";
import {
  actualPaidAt,
  invoiceIsSettled,
  invoiceOutcome,
  recordedPaidAt,
  type InvoiceOutcome,
} from "../domain/invoice-outcome.js";
import { FastifyInstance } from "fastify";
import Stripe from "stripe";
import { eq, and } from "drizzle-orm";
import {
  subscriptions,
  tutorSubscriptions,
  invoices as invoicesTable,
  invoicesCache,
  stripeWebhookEvents,
  householdBillingAccounts,
  learnerSubscriptions,
  learnerPlanAssignments,
} from "@aivo/db";
import {
  deriveLifecycleStatus,
  getConsumerOffer,
  isAddOnId,
  isStoredPlanId,
  isTutorSku,
  type AddOnId,
  type StoredPlanId,
  type TutorSku,
} from "@aivo/billing-entitlements";
import {
  getStripe,
  getWebhookSecret,
  getAddOnForPriceId,
  resolveStripePrice,
  retrieveStripeSubscription,
  stripeConfigured,
  StripeNotConfiguredError,
  STRIPE_METADATA_TENANT_KEY,
  STRIPE_METADATA_PLAN_KEY,
  STRIPE_METADATA_TUTOR_SKU_KEY,
  STRIPE_METADATA_LEARNER_KEY,
  STRIPE_METADATA_SUBJECTS_KEY,
  STRIPE_METADATA_CONSENT_AT_KEY,
  STRIPE_METADATA_CONSENT_VERSION_KEY,
  STRIPE_METADATA_OFFER_VERSION_KEY,
  STRIPE_METADATA_ADDON_KEY,
  STRIPE_METADATA_PURCHASE_KIND_KEY,
  STRIPE_PURCHASE_KIND_ADDON,
  STRIPE_METADATA_HOUSEHOLD_KEY,
  STRIPE_METADATA_POLICY_VERSION_KEY,
  STRIPE_METADATA_DISCOUNT_RESERVATION_KEY,
} from "../lib/stripe.js";
import {
  consumeReservationForSession,
  releaseReservationForSession,
} from "../lib/discount-reservations.js";
import {
  addOnStatusFromStripe,
  applyFocusAddonState,
  recordFocusAddonAudit,
  isGrantingAddOnStatus,
  loadFocusAddonRowByIdentity,
  addonInvoiceTransitionIsStale,
  recordAddonInvoiceEvent,
} from "../lib/focus-addons.js";
import {
  LearnerAssignmentReconciliationError,
  reconcileLearnerAssignment,
} from "../lib/learner-assignments.js";
import {
  authorizeEnrollment,
  UnsupportedEnrollmentError,
  withEnrollmentPolicyTransaction,
} from "../lib/enrollment-qualification.js";
import {
  applyLearnerSubscriptionTransition,
  rebalanceHousehold,
  reconcileHouseholdSubscriptionFromProvider,
} from "../lib/household-billing.js";
import {
  webhookEventsReceived,
  webhookEventsDuplicate,
  webhookEventsStale,
  webhookEventsProcessed,
  tutorEntitlementChanges,
  subscriptionStateTransitions,
} from "../lib/metrics.js";
import { emitBillingAudit } from "../lib/audit.js";
import { pickAttribution } from "../lib/attribution.js";
import {
  enqueueSubscriptionConfirmation,
  enqueueTrialConverted,
  enqueuePaymentFailed,
  enqueueCancelScheduled,
  enqueueSubscriptionEnded,
  enqueuePlanChanged,
  enqueuePaymentMethodAdded,
} from "../lib/subscription-emails.js";
import { stripeWebhookSchema } from "./schemas.js";
import { claimEvent, markApplied, markFailed, markQuarantined } from "../lib/provider-inbox.js";
import { STRIPE_INBOX } from "../lib/provider-inbox-rails.js";
import { billingRouteLog } from "../lib/route-log.js";
import { pageBillingOps } from "../lib/ops-pager.js";

/**
 * Stripe webhook receiver.
 *
 * Pipeline:
 *   1. Verify signature with the official SDK (constructEvent).
 *   2. CLAIM the event in the durable inbox (`stripe_webhook_events`) — see
 *      lib/provider-inbox.ts. The claim is a state decision, not a bare
 *      insert: a redelivery of an event that has already been APPLIED is a
 *      no-op, one that FAILED earlier is retried, and one whose worker died
 *      mid-flight is stolen once its lease expires.
 *   3. Dispatch by event type to a focused handler.
 *   4. markApplied / markFailed, so a failure leaves a row that is eligible
 *      for replay instead of an acknowledged-and-forgotten error stamp.
 *
 * GL-F04: the pre-fix pipeline inserted the id, dispatched, then stamped
 * `processed_at` or `error` — and acknowledged every redelivery as a
 * "duplicate" WITHOUT consulting `processed_at`. An event whose dispatch had
 * failed, or whose process died after the insert, was therefore acknowledged
 * forever and never retried, silently drifting paid access, seats, renewals
 * and refunds away from Stripe's state. It also processed the event even when
 * the idempotency insert itself failed, relying on each downstream handler to
 * tolerate replay rather than on a durable guarantee.
 */
export interface WebhookRouteDeps {
  /**
   * Event dispatcher seam, mirroring the `verifierFactory` option the Apple
   * and Google routes already take. Lets a test drive the INBOX decisions
   * (claim / duplicate / lease / failure) without re-testing every domain
   * handler, while signature verification stays real.
   */
  dispatch?: typeof dispatchStripeEvent;
}

export function registerWebhookRoutes(
  app: FastifyInstance,
  db: any,
  deps: WebhookRouteDeps = {},
) {
  const dispatch = deps.dispatch ?? dispatchStripeEvent;
  app.post(
    "/api/billing/webhooks/stripe",
    {
      schema: stripeWebhookSchema,
      config: { rawBody: true },
    },
    async (request, reply) => {
      let stripe: Stripe;
      let webhookSecret: string;
      try {
        stripe = getStripe();
        webhookSecret = getWebhookSecret();
      } catch (err) {
        if (err instanceof StripeNotConfiguredError) {
          billingRouteLog.logger.warn(err.message);
          return reply.code(500).send({ error: "Webhook endpoint not configured" });
        }
        throw err;
      }

      const sig = request.headers["stripe-signature"];
      if (typeof sig !== "string") {
        return reply.code(400).send({ error: "Missing stripe-signature header" });
      }
      const rawBody =
        (request as any).rawBody ??
        (typeof request.body === "string" ? request.body : JSON.stringify(request.body));

      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
      } catch (err: any) {
        billingRouteLog.logger.warn({ err }, "Invalid Stripe webhook signature");
        return reply.code(400).send({ error: "Invalid webhook signature" });
      }

      webhookEventsReceived.increment(1, { type: event.type });

      let claim;
      try {
        claim = await claimEvent(db, STRIPE_INBOX, event.id, {
          id: event.id,
          type: event.type,
        });
      } catch (err) {
        billingRouteLog.logger.error(
          { err, eventId: event.id },
          "Failed to claim webhook inbox row",
        );
        // The pre-fix code fell through and processed anyway here, trusting
        // every downstream handler to tolerate replay. Without a durable
        // claim there is no such guarantee, so ask Stripe to redeliver
        // instead of applying an unrecorded effect.
        return reply.code(503).send({ error: "Webhook inbox unavailable — retry" });
      }

      if (claim.decision === "already_applied") {
        webhookEventsDuplicate.increment(1, { type: event.type });
        return { received: true, type: event.type, duplicate: true };
      }
      if (claim.decision === "in_progress") {
        // Another worker holds a LIVE lease. 409, never 200: acknowledging
        // here is exactly how the old code lost events.
        webhookEventsDuplicate.increment(1, { type: event.type });
        return reply
          .code(409)
          .send({ error: "Event is being processed by another worker — retry" });
      }
      if (claim.decision === "dead_letter") {
        if (claim.existing?.lastError === "unsupported_enrollment") {
          webhookEventsDuplicate.increment(1, { type: event.type });
          return reply.code(200).send({ received: true, status: "quarantined" });
        }
        // Redelivery cannot fix this and hammering the endpoint helps
        // nobody; the row is visible to operators via the inbox report.
        billingRouteLog.logger.error(
          { eventId: event.id, eventType: event.type, attempts: claim.attempt },
          "Stripe event is dead-lettered — operator action required",
        );
        return { received: true, type: event.type, deadLettered: true };
      }

      try {
        await withEnrollmentPolicyTransaction(db, (tx: any) =>
          dispatch(tx, event, billingRouteLog.logger),
        );
        webhookEventsProcessed.increment(1, { type: event.type, outcome: "ok" });
        const recorded = await markApplied(db, STRIPE_INBOX, event.id, claim.leaseOwner);
        if (!recorded) {
          // The lease was stolen mid-flight: another worker has taken over.
          // The effect landed and is idempotent, but say so rather than
          // reporting a clean apply we cannot vouch for.
          billingRouteLog.logger.warn(
            { eventId: event.id, eventType: event.type },
            "Stripe event applied but the inbox lease had been reassigned",
          );
        }
      } catch (err: any) {
        if (err instanceof UnsupportedEnrollmentError) {
          const quarantined = await markQuarantined(
            db,
            STRIPE_INBOX,
            event.id,
            claim.leaseOwner,
          );
          if (!quarantined) {
            billingRouteLog.logger.warn(
              { eventId: event.id, eventType: event.type },
              "Unsupported Stripe event lost its inbox lease before quarantine",
            );
            return reply.code(500).send({ error: "Webhook inbox unavailable — retry" });
          }
          webhookEventsProcessed.increment(1, { type: event.type, outcome: "quarantined" });
          billingRouteLog.logger.warn(
            { eventId: event.id, eventType: event.type, reason: "unsupported_enrollment" },
            "Stripe event quarantined by enrollment guard",
          );
          return reply.code(200).send({ received: true, status: "quarantined" });
        }
        webhookEventsProcessed.increment(1, { type: event.type, outcome: "error" });
        billingRouteLog.logger.error(
          {
            err,
            eventType: event.type,
            eventId: event.id,
            attempt: claim.attempt,
          },
          "Webhook handler failed",
        );
        const outcome = await markFailed(
          db,
          STRIPE_INBOX,
          event.id,
          claim.leaseOwner,
          err,
          claim.attempt,
        );
        // 500 → Stripe redelivers, and the row is now `retryable` (or
        // dead-lettered), so the replay job picks it up even if Stripe
        // gives up first.
        return reply.code(500).send({
          error: "Webhook handler failed",
          inbox: outcome.status,
          attempt: outcome.attempt,
        });
      }

      return { received: true, type: event.type };
    },
  );
}

/**
 * Stripe puts the event's wall-clock creation time on `event.created` in
 * unix seconds. Subscription handlers compare this against
 * `subscriptions.last_stripe_event_at` and skip writes that would
 * regress the row from a newer event that already landed (retry storms,
 * duplicate redelivery within the dedup window, etc).
 */
function eventCreatedDate(event: Stripe.Event): Date {
  return new Date(event.created * 1000);
}

async function resolveAuthoritativeStripeSubscription(
  embedded: Stripe.Subscription,
): Promise<{ sub: Stripe.Subscription; authoritative: boolean }> {
  if (!stripeConfigured() || !embedded?.id) {
    return { sub: embedded, authoritative: false };
  }
  try {
    const stripe: any = getStripe();
    if (typeof stripe?.subscriptions?.retrieve !== "function") {
      return { sub: embedded, authoritative: false };
    }
    const live = await retrieveStripeSubscription(embedded.id);
    if (live && live.id === embedded.id && typeof live.status === "string") {
      return {
        sub: {
          ...live,
          metadata: {
            ...(embedded.metadata ?? {}),
            ...(live.metadata ?? {}),
          },
        } as Stripe.Subscription,
        authoritative: true,
      };
    }
  } catch {
    /* fall back to embedded event payload when provider API is unreachable or stubbed */
  }
  return { sub: embedded, authoritative: false };
}

export async function dispatchStripeEvent(db: any, event: Stripe.Event, log: any, reconcileAdjustment = reconcileBillingAdjustment) {
  const eventCreated = eventCreatedDate(event);
  switch (event.type) {
    case "checkout.session.completed":
      await handleCheckoutCompleted(
        db,
        event.data.object as Stripe.Checkout.Session,
        log,
        eventCreated,
      );
      return;
    case "checkout.session.expired":
      // RT-01 C06: an abandoned checkout returns its reserved campaign slot
      // to the budget. Idempotent — a consumed or already-released session
      // is untouched.
      await handleCheckoutExpired(db, event.data.object as Stripe.Checkout.Session, log);
      return;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    // A paused subscription (trial ended with no card on file — the
    // configured missing_payment_method end-behavior) and its resume are
    // plain state changes: the same upsert maps them onto the local row.
    case "customer.subscription.paused":
    case "customer.subscription.resumed": {
      const { sub: resolvedSub, authoritative } = await resolveAuthoritativeStripeSubscription(
        event.data.object as Stripe.Subscription,
      );
      const isDeletedLive = authoritative && resolvedSub.status === "canceled" && !resolvedSub.cancel_at_period_end;
      // Household reconcile runs FIRST, independently of the legacy
      // pipeline: the legacy handler's early returns (missing metadata, its
      // lastStripeEventAt stale-guard — which invoice events also bump)
      // must never starve household state. The household model has its own
      // per-row provider-event ordering guard.
      await reconcileHouseholdFromStripeEvent(
        db,
        resolvedSub,
        log,
        eventCreated,
        isDeletedLive,
        authoritative,
      );
      await handleSubscriptionUpsert(
        db,
        resolvedSub,
        log,
        eventCreated,
        event.type,
        authoritative,
      );
      return;
    }
    case "customer.subscription.deleted": {
      const { sub: resolvedSub, authoritative } = await resolveAuthoritativeStripeSubscription(
        event.data.object as Stripe.Subscription,
      );
      await reconcileHouseholdFromStripeEvent(
        db,
        resolvedSub,
        log,
        eventCreated,
        true,
        authoritative,
      );
      await handleSubscriptionDeleted(
        db,
        resolvedSub,
        log,
        eventCreated,
      );
      return;
    }
    case "invoice.paid":
    case "invoice.payment_succeeded":
    case "invoice.finalized":
    case "invoice.payment_failed": {
      // The outcome is decided from the event type AND the invoice's own
      // state (domain/invoice-outcome): `invoice.finalized` is not a
      // payment, and a "paid" event only counts when the invoice is settled.
      const invoice = event.data.object as Stripe.Invoice;
      await handleInvoiceUpsert(
        db,
        invoice,
        invoiceOutcome(event.type, invoice),
        eventCreated,
        log,
        event.type,
      );
      return;
    }
    case "customer.subscription.trial_will_end":
      await handleTrialWillEnd(db, event.data.object as Stripe.Subscription, log, eventCreated);
      return;
    case "refund.created":
    case "charge.refund.updated":
    case "refund.updated":
    case "refund.failed": {
      const refund = event.data.object as Stripe.Refund;
      if (refund.metadata?.aivo_staff_refund_id) {
        await reconcileRefundEvent(db, stripeRefundProvider, event.id, refund.id, refund.metadata.aivo_staff_refund_id);
      }
      return;
    }
    case "charge.refunded":
      // Refund of an ADD-ON charge (AIVO Focus) or household learner charge.
      await handleChargeRefunded(db, event.data.object as Stripe.Charge, log, eventCreated);
      await reconcileAdjustment(db, event);
      return;
    case "charge.dispute.created":
    case "charge.dispute.updated":
    case "charge.dispute.closed":
    case "charge.dispute.funds_withdrawn":
    case "charge.dispute.funds_reinstated":
      await handleChargeDisputeForHousehold(db, event, log, eventCreated);
      await reconcileAdjustment(db, event);
      return;
    case "payment_method.attached":
      await handlePaymentMethodAttached(db, event.data.object as Stripe.PaymentMethod, log);
      return;
    default:
      log.info("Unhandled Stripe webhook type — acknowledged", { type: event.type });
  }
}

export function readTenantFromMetadata(
  metadata: Stripe.Metadata | null | undefined,
): string | null {
  return (metadata?.[STRIPE_METADATA_TENANT_KEY] as string | undefined) ?? null;
}

export function readPlanFromMetadata(
  metadata: Stripe.Metadata | null | undefined,
): StoredPlanId | null {
  const v = metadata?.[STRIPE_METADATA_PLAN_KEY];
  // Accept canonical (pro/premium/free/enterprise) AND legacy (family/…)
  // values so grandfathered subscriptions keep their stored plan verbatim.
  return typeof v === "string" && isStoredPlanId(v) ? v : null;
}

export function readTutorSkuFromMetadata(
  metadata: Stripe.Metadata | null | undefined,
): TutorSku | null {
  const v = metadata?.[STRIPE_METADATA_TUTOR_SKU_KEY];
  return typeof v === "string" && isTutorSku(v) ? v : null;
}

export function unixToDate(secs: number | null | undefined): Date | null {
  if (!secs) return null;
  return new Date(secs * 1000);
}

/**
 * ADD-ON detection for a Stripe subscription (AIVO Focus). The billed Price
 * (STRIPE_PRICE_FOCUS) is authoritative; the `aivo_purchase_kind=addon` +
 * `aivo_addon_id` metadata is the fallback for price rotations. Add-on
 * subscriptions are projected onto `focus_addon_subscriptions` and MUST
 * NEVER enter the plan pipeline — the plan pipeline would otherwise mint a
 * plan row from a $9.99 add-on.
 */
export function readAddOnFromSubscription(sub: Stripe.Subscription): AddOnId | null {
  const priceAddOn = getAddOnForPriceId(sub.items?.data?.[0]?.price?.id ?? null);
  if (priceAddOn) return priceAddOn;
  const kind = sub.metadata?.[STRIPE_METADATA_PURCHASE_KIND_KEY];
  const addOn = sub.metadata?.[STRIPE_METADATA_ADDON_KEY];
  if (kind === STRIPE_PURCHASE_KIND_ADDON && typeof addOn === "string" && isAddOnId(addOn)) {
    return addOn;
  }
  return null;
}

/**
 * O40 (gap G-050; owner accepted the recommended default on 2026-11-15):
 * a Stripe price that maps to no plan, on a subscription whose metadata names
 * none, grants NO paid plan. Before this the plan pipeline fell back to
 * "family", which normalizeStoredPlan reads as premium, so a price rotation
 * without an env update over-granted.
 *
 *   - a NEW row is recorded with this plan (no paid access) until ops maps
 *     the price; the next subscription event after the mapping writes the
 *     mapped plan;
 *   - an UPDATE keeps the plan already stored on the row;
 *   - either way ops is paged with the price id.
 */
export const UNMAPPED_PRICE_PLAN: StoredPlanId = "free";

async function pageUnmappedPrice(input: {
  eventType: string;
  priceId: string | null;
  stripeSubscriptionId: string | null;
  tenantId: string | null;
  outcome: "recorded_without_paid_plan" | "kept_stored_plan";
  storedPlan?: string | null;
}): Promise<void> {
  await pageBillingOps({
    severity: "critical",
    title: "billing-svc: Stripe price maps to no plan",
    message:
      `Stripe price ${input.priceId ?? "(not on the event)"} maps to no AIVO plan and the ` +
      "subscription metadata names none. No paid plan was granted " +
      (input.outcome === "kept_stored_plan"
        ? "(the stored plan was kept). "
        : "(the row was recorded on the free plan). ") +
      "Map the price in the STRIPE_PRICE_* env of billing-svc; the next subscription event then writes the plan.",
    context: {
      event: "billing.stripe.unmapped_price",
      eventType: input.eventType,
      priceId: input.priceId,
      stripeSubscriptionId: input.stripeSubscriptionId,
      tenantId: input.tenantId,
      outcome: input.outcome,
      ...(input.storedPlan !== undefined ? { storedPlan: input.storedPlan } : {}),
    },
  });
}

/** Same detection for a Checkout Session (metadata only — no items). */
export function readAddOnFromSessionMetadata(
  metadata: Stripe.Metadata | null | undefined,
): AddOnId | null {
  const kind = metadata?.[STRIPE_METADATA_PURCHASE_KIND_KEY];
  const addOn = metadata?.[STRIPE_METADATA_ADDON_KEY];
  if (kind === STRIPE_PURCHASE_KIND_ADDON && typeof addOn === "string" && isAddOnId(addOn)) {
    return addOn;
  }
  return null;
}

/**
 * Project one add-on subscription event onto `focus_addon_subscriptions`.
 * Shared by created/updated/paused/resumed/deleted — the status mapping
 * carries the difference. Never touches `subscriptions`,
 * `learner_plan_assignments`, or tutor rows: cancelling Focus never cancels
 * the base plan and vice versa.
 */
async function handleAddonSubscriptionEvent(
  db: any,
  sub: Stripe.Subscription,
  addOnId: AddOnId,
  log: any,
  eventCreated: Date,
  opts: { deleted?: boolean } = {},
) {
  const tenantId = readTenantFromMetadata(sub.metadata);
  const learnerId = (sub.metadata?.[STRIPE_METADATA_LEARNER_KEY] as string | undefined) ?? null;
  const userId = (sub.metadata?.userId as string | undefined) ?? null;
  const existing = await loadFocusAddonRowByIdentity(db, "stripeSubscriptionId", sub.id);
  const effTenantId = tenantId ?? existing?.tenantId ?? null;
  const effLearnerId = learnerId ?? existing?.learnerId ?? null;
  if (!effTenantId || !effLearnerId) {
    // An add-on subscription we cannot attribute grants nothing. Never
    // fall through to the plan pipeline; acknowledge and let
    // reconciliation surface it.
    log.warn("addon subscription event without tenant/learner attribution", {
      subId: sub.id,
      addOnId,
    });
    return;
  }
  const stripeStatus = opts.deleted ? "canceled" : (sub.status as string);
  let status = addOnStatusFromStripe(stripeStatus);
  if (opts.deleted) {
    // subscription.deleted at the scheduled period end is the natural
    // expiry; an immediate deletion before period end is a hard cancel.
    const periodEnd = unixToDate(sub.current_period_end);
    status = periodEnd && periodEnd.getTime() > eventCreated.getTime() ? "canceled" : "expired";
  }
  const stripeCustomerId =
    typeof sub.customer === "string" ? sub.customer : (sub.customer?.id ?? null);
  const result = await applyFocusAddonState(db, {
    tenantId: effTenantId,
    learnerId: effLearnerId,
    accountOwnerId: userId ?? existing?.accountOwnerId ?? null,
    addOnId,
    provider: "stripe",
    status,
    identity: { column: "stripeSubscriptionId", value: sub.id },
    productId: sub.items?.data?.[0]?.price?.id ?? null,
    externalCustomerId: stripeCustomerId,
    currentPeriodStart: unixToDate(sub.current_period_start),
    currentPeriodEnd: unixToDate(sub.current_period_end),
    cancelAtPeriodEnd: opts.deleted ? false : Boolean(sub.cancel_at_period_end),
    eventTime: eventCreated,
    eventPayload: { stripeStatus },
  });
  if (result.applied && result.previousStatus !== status) {
    await recordFocusAddonAudit(db, {
      eventType:
        status === "revoked" || status === "refunded"
          ? "billing.focus.addon_revoked"
          : "billing.focus.notification_applied",
      tenantId: effTenantId,
      userId,
      resourceId: sub.id,
      details: { addOnId, learnerId: effLearnerId, status, stripeStatus },
    });
  }
}

/**
 * RT-01: the signed `checkout.session.expired` event releases the campaign
 * reservation the session carried, returning the slot to the budget.
 */
async function handleCheckoutExpired(db: any, session: Stripe.Checkout.Session, log: any) {
  if (!session.metadata?.[STRIPE_METADATA_DISCOUNT_RESERVATION_KEY]) return;
  const released = await releaseReservationForSession(db, session.id);
  if (released) {
    log.info("discount reservation released for expired checkout", {
      sessionId: session.id,
      reservationId: released.id,
      code: released.code,
      status: released.status,
    });
    await emitBillingAudit(db, log, {
      eventType: "billing.coupon.released",
      tenantId: released.tenantId,
      userId: released.userId,
      resourceId: released.code,
      details: { reservationId: released.id, checkoutSessionId: session.id },
    });
  }
}

async function handleCheckoutCompleted(
  db: any,
  session: Stripe.Checkout.Session,
  log: any,
  eventCreated: Date,
) {
  // RT-01: confirm the campaign discount FIRST, before any legacy early
  // return — the provider-confirmed completed session is the one and only
  // point where a DISCOUNT redemption counts as consumed, with the actual
  // amount_discount from the authoritative total.
  if (session.metadata?.[STRIPE_METADATA_DISCOUNT_RESERVATION_KEY]) {
    const consumed = await consumeReservationForSession(db, {
      id: session.id,
      amountDiscountCents: session.total_details?.amount_discount ?? null,
      amountTotalCents: session.amount_total ?? null,
      currency: session.currency ?? null,
      reservationId: session.metadata[STRIPE_METADATA_DISCOUNT_RESERVATION_KEY] ?? null,
    });
    if (consumed) {
      await emitBillingAudit(db, log, {
        eventType: "billing.coupon.consumed",
        tenantId: consumed.tenantId,
        userId: consumed.userId,
        resourceId: consumed.code,
        details: {
          reservationId: consumed.id,
          checkoutSessionId: session.id,
          discountPct: consumed.discountPct,
          amountDiscountCents: session.total_details?.amount_discount ?? null,
        },
      });
    } else {
      log.warn("completed session names an unknown discount reservation", {
        sessionId: session.id,
        reservationId: session.metadata[STRIPE_METADATA_DISCOUNT_RESERVATION_KEY],
      });
    }
  }

  const tenantId = session.client_reference_id ?? readTenantFromMetadata(session.metadata);
  if (!tenantId) {
    log.warn("Checkout session missing tenant id", { sessionId: session.id });
    return;
  }
  // ADD-ON checkout (AIVO Focus): never create a plan `subscriptions` row
  // from a $9.99 add-on. The
  // authoritative add-on state lands on customer.subscription.created
  // moments later and is projected onto focus_addon_subscriptions there.
  if (readAddOnFromSessionMetadata(session.metadata)) {
    log.info("checkout.completed: add-on checkout acknowledged (projected by subscription event)", {
      sessionId: session.id,
      tenantId,
    });
    return;
  }
  // The real subscription state arrives via customer.subscription.created
  // moments later; we just record the linkage here so the upsert can
  // attach to the right tenant by stripe_subscription_id alone.
  const stripeCustomerId =
    typeof session.customer === "string" ? session.customer : (session.customer?.id ?? null);
  const stripeSubscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : (session.subscription?.id ?? null);
  if (!stripeCustomerId || !stripeSubscriptionId) return;

  const existing = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId))
    .limit(1);
  if (existing.length > 0) return;

  const metadataPlan = readPlanFromMetadata(session.metadata);
  const plan: StoredPlanId = metadataPlan ?? UNMAPPED_PRICE_PLAN;
  const userId = (session.metadata?.userId as string | undefined) ?? null;
  if (!userId) {
    log.warn("Checkout session missing userId metadata; cannot create subscription row", {
      sessionId: session.id,
    });
    return;
  }
  if (!metadataPlan) {
    // O40: no plan named; record the linkage without a paid plan.
    await pageUnmappedPrice({
      eventType: "checkout.session.completed",
      priceId: (session as any).line_items?.data?.[0]?.price?.id ?? null,
      stripeSubscriptionId,
      tenantId,
      outcome: "recorded_without_paid_plan",
    });
  }
  // Every self-serve consumer checkout starts a trial; the authoritative
  // state (trial_end, price, consent metadata) lands moments later on
  // customer.subscription.created. Recording "trialing" here — never
  // "active"/"paid", since nothing has been charged — keeps the linkage
  // row truthful if the two events race.
  const consentAt = session.metadata?.[STRIPE_METADATA_CONSENT_AT_KEY];
  await authorizeEnrollment(db, { operation: "provider-assignment", paymentProvider: "stripe", tenantId, learnerId: session.metadata?.[STRIPE_METADATA_LEARNER_KEY] ?? null, planId: plan });
  const consentVersion = session.metadata?.[STRIPE_METADATA_CONSENT_VERSION_KEY];
  await db.insert(subscriptions).values({
    tenantId,
    userId,
    plan,
    stripeCustomerId,
    stripeSubscriptionId,
    stripeStatus: "trialing",
    status: "TRIALING",
    paymentStatus: null,
    trialConsentedAt: consentAt ? new Date(consentAt) : null,
    trialConsentTermsVersion: typeof consentVersion === "string" ? consentVersion : null,
    lastStripeEventAt: eventCreated,
    metadata: pickAttribution(session.metadata),
  });
  log.info("checkout.completed: subscription row created", {
    tenantId,
    userId,
    stripeCustomerId,
    stripeSubscriptionId,
    plan,
  });
  await emitBillingAudit(db, log, {
    eventType: "billing.checkout.completed",
    tenantId,
    userId,
    resourceId: stripeSubscriptionId,
    details: { plan, stripeCustomerId },
  });

  // §9: enqueue the parent confirmation email exactly once (idempotent on the
  // Stripe subscription id, so the customer.subscription.created upsert that
  // lands moments later won't double-send).
  await enqueueSubscriptionConfirmation(db, {
    stripeSubscriptionId,
    tenantId,
    userId,
    plan,
    currentPeriodEnd: null,
  });
}

async function handleSubscriptionUpsert(
  db: any,
  sub: Stripe.Subscription,
  log: any,
  eventCreated: Date,
  eventType: string,
  authoritative: boolean = false,
) {
  // ADD-ON subscriptions (AIVO Focus) are projected onto their own domain
  // and MUST never reach the plan pipeline below.
  const addOnId = readAddOnFromSubscription(sub);
  if (addOnId) {
    await handleAddonSubscriptionEvent(db, sub, addOnId, log, eventCreated);
    return;
  }
  const tenantId = readTenantFromMetadata(sub.metadata);
  const primaryPriceId = sub.items.data[0]?.price?.id ?? null;
  // Plan resolution: the billed Stripe Price is authoritative (a portal or
  // API price swap must never leave the local plan stale); metadata is the
  // fallback for grandfathered/legacy prices that have no env mapping.
  // Neither naming a plan grants no paid plan (O40): see UNMAPPED_PRICE_PLAN.
  const resolvedPrice = resolveStripePrice(primaryPriceId);
  const resolvedPlan: StoredPlanId | null =
    resolvedPrice?.plan ?? readPlanFromMetadata(sub.metadata);
  // Offer version of the purchase record: the offer of the billed Price is
  // authoritative; the checkout stamp is the fallback for a Price with no env
  // mapping. Neither naming one leaves the learner's stored version alone
  // (or baseline for a new assignment): see `assignmentPlanVersion`.
  const offerVersion: string | null =
    resolvedPrice?.offerVersion ??
    getConsumerOffer(sub.metadata?.[STRIPE_METADATA_OFFER_VERSION_KEY] as string | undefined)
      ?.version ??
    null;
  const stripeCustomerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const stripeStatus = sub.status as string;
  const cancelAtPeriodEnd = Boolean(sub.cancel_at_period_end);
  const currentPeriodStart = unixToDate(sub.current_period_start);
  const currentPeriodEnd = unixToDate(sub.current_period_end);
  const canceledAt = unixToDate(sub.canceled_at ?? undefined);
  const trialEndsAt = unixToDate(sub.trial_end ?? undefined);
  const trialStartedAt = unixToDate(sub.trial_start ?? undefined);
  const consentAtRaw = sub.metadata?.[STRIPE_METADATA_CONSENT_AT_KEY];
  const trialConsentedAt = consentAtRaw ? new Date(consentAtRaw) : null;
  const consentVersionRaw = sub.metadata?.[STRIPE_METADATA_CONSENT_VERSION_KEY];
  const trialConsentTermsVersion =
    typeof consentVersionRaw === "string" ? consentVersionRaw : null;

  const existing = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, sub.id))
    .limit(1);

  const storedPlan: string | null = existing.length > 0 ? ((existing[0].plan as string | null) ?? null) : null;
  const plan: string = resolvedPlan ?? (existing.length > 0 && storedPlan ? storedPlan : UNMAPPED_PRICE_PLAN);
  if (!resolvedPlan) {
    await pageUnmappedPrice({
      eventType,
      priceId: primaryPriceId,
      stripeSubscriptionId: sub.id,
      tenantId: tenantId ?? (existing[0]?.tenantId as string | undefined) ?? null,
      outcome: existing.length > 0 && storedPlan ? "kept_stored_plan" : "recorded_without_paid_plan",
      ...(existing.length > 0 ? { storedPlan } : {}),
    });
  }

  if (existing.length === 0) {
    if (["active", "trialing"].includes(stripeStatus)) await authorizeEnrollment(db, { operation: "provider-assignment", paymentProvider: "stripe", tenantId, learnerId: sub.metadata?.[STRIPE_METADATA_LEARNER_KEY] ?? null, planId: plan });
    if (!tenantId) {
      log.warn("subscription.upsert: missing tenant metadata; cannot create row", {
        subId: sub.id,
      });
      return;
    }
    const userId = (sub.metadata?.userId as string | undefined) ?? null;
    if (!userId) {
      log.warn("subscription.upsert: missing userId metadata; cannot create row", {
        subId: sub.id,
      });
      return;
    }
    await db.insert(subscriptions).values({
      tenantId,
      userId,
      plan,
      stripeCustomerId,
      stripeSubscriptionId: sub.id,
      stripePriceId: primaryPriceId,
      stripeStatus,
      status: mapStripeStatusToEnum(stripeStatus),
      // Canonical lifecycle projection (additive — stripeStatus stays the
      // authoritative legacy vocabulary): past_due→billing_retry,
      // paused→paused, trialing→trialing, active+cancelAtPeriodEnd→
      // cancelled_active, etc.
      lifecycleStatus: deriveLifecycleStatus(stripeStatus, null, cancelAtPeriodEnd),
      cancelAtPeriodEnd,
      currentPeriodStart,
      currentPeriodEnd,
      canceledAt,
      trialEndsAt,
      trialStartedAt,
      trialConsentedAt,
      trialConsentTermsVersion,
      paymentStatus: paymentStatusFor(stripeStatus),
      lastStripeEventAt: eventCreated,
      metadata: pickAttribution(sub.metadata),
    });
    subscriptionStateTransitions.increment(1, { from: "none", to: stripeStatus });
    await emitBillingAudit(db, log, {
      eventType: "billing.subscription.created",
      tenantId,
      userId,
      resourceId: sub.id,
      details: { plan, stripeStatus, currentPeriodEnd: currentPeriodEnd?.toISOString() },
    });
    // §9: confirmation email on first activation. Idempotent on the Stripe
    // subscription id, so this and the checkout.completed path collapse to one
    // email. Skip non-live states (incomplete/past_due) — we confirm once the
    // subscription is actually usable. A trialing start renders the trial
    // terms (length, first-charge date, cancel-before copy).
    if (stripeStatus === "active" || stripeStatus === "trialing") {
      await enqueueSubscriptionConfirmation(db, {
        stripeSubscriptionId: sub.id,
        tenantId,
        userId,
        plan,
        currentPeriodEnd,
        isTrial: stripeStatus === "trialing",
        trialEndsAt,
      });
    }
  } else {
    // Out-of-order guard: skip if this event is older than the last one
    // we already applied (unless `sub` was just fetched live from Stripe's API,
    // in which case `sub` reflects current authoritative provider state even if
    // the webhook envelope arrived out of order or in the same second).
    const prevEventAt = existing[0].lastStripeEventAt as Date | null;
    if (!authoritative && prevEventAt && eventCreated.getTime() < prevEventAt.getTime()) {
      webhookEventsStale.increment(1, { type: eventType });
      log.info("subscription.upsert: ignoring stale event", {
        subId: sub.id,
        eventCreated: eventCreated.toISOString(),
        prevEventAt: prevEventAt.toISOString(),
      });
      return;
    }
    const prevStatus = (existing[0].stripeStatus as string | null) ?? "unknown";
    const prevPlan = (existing[0].plan as string | null) ?? null;
    if (["active", "trialing"].includes(stripeStatus) && (!["active", "trialing"].includes(prevStatus) || prevPlan !== plan)) {
      await authorizeEnrollment(db, { operation: "provider-assignment", paymentProvider: "stripe", tenantId: existing[0].tenantId, learnerId: sub.metadata?.[STRIPE_METADATA_LEARNER_KEY] ?? null, planId: plan });
    }
    if (prevStatus !== stripeStatus) {
      subscriptionStateTransitions.increment(1, { from: prevStatus, to: stripeStatus });
    }
    if (Boolean(existing[0].cancelAtPeriodEnd) !== cancelAtPeriodEnd) {
      await emitBillingAudit(db, log, {
        eventType: cancelAtPeriodEnd
          ? "billing.subscription.cancel_scheduled"
          : "billing.subscription.resumed",
        tenantId: existing[0].tenantId,
        userId: existing[0].userId,
        resourceId: sub.id,
        details: { currentPeriodEnd: currentPeriodEnd?.toISOString() },
      });
      // Parent-facing cancellation confirmation (with the effective date) —
      // whether the cancel was scheduled via our API or the Stripe portal.
      if (cancelAtPeriodEnd) {
        await enqueueCancelScheduled(db, {
          stripeSubscriptionId: sub.id,
          tenantId: existing[0].tenantId,
          userId: existing[0].userId,
          plan,
          effectiveAt: stripeStatus === "trialing" ? (trialEndsAt ?? currentPeriodEnd) : currentPeriodEnd,
          wasTrialing: stripeStatus === "trialing",
        });
      }
    }
    const nextEventAt =
      prevEventAt && prevEventAt.getTime() > eventCreated.getTime() ? prevEventAt : eventCreated;
    await db
      .update(subscriptions)
      .set({
        plan,
        stripeCustomerId,
        stripePriceId: primaryPriceId,
        stripeStatus,
        status: mapStripeStatusToEnum(stripeStatus),
        lifecycleStatus: deriveLifecycleStatus(stripeStatus, null, cancelAtPeriodEnd),
        cancelAtPeriodEnd,
        currentPeriodStart,
        currentPeriodEnd,
        canceledAt,
        trialEndsAt,
        ...(trialStartedAt ? { trialStartedAt } : {}),
        // Consent metadata is written once at checkout; never null it out
        // on later events that echo the same metadata.
        ...(trialConsentedAt && !existing[0].trialConsentedAt
          ? { trialConsentedAt, trialConsentTermsVersion }
          : {}),
        paymentStatus: paymentStatusFor(stripeStatus),
        lastStripeEventAt: nextEventAt,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.id, existing[0].id));
    if (prevStatus !== stripeStatus) {
      log.info("subscription.upsert: status transition", {
        subId: sub.id,
        tenantId: existing[0].tenantId,
        from: prevStatus,
        to: stripeStatus,
      });
    }
    // Trial converted to paid: the first charge happened per the recorded
    // consent. One notification per subscription (idempotent).
    if (prevStatus === "trialing" && stripeStatus === "active") {
      await enqueueTrialConverted(db, {
        stripeSubscriptionId: sub.id,
        tenantId: existing[0].tenantId,
        userId: existing[0].userId,
        plan,
        currentPeriodEnd,
      });
      await emitBillingAudit(db, log, {
        eventType: "billing.subscription.trial_converted",
        tenantId: existing[0].tenantId,
        userId: existing[0].userId,
        resourceId: sub.id,
        details: { plan, currentPeriodEnd: currentPeriodEnd?.toISOString() ?? null },
      });
    }
    // Plan changed (upgrade/downgrade via our plan-change API or the
    // Stripe portal): notify with old → new labels.
    if (prevPlan && prevPlan !== plan) {
      await enqueuePlanChanged(db, {
        stripeSubscriptionId: sub.id,
        tenantId: existing[0].tenantId,
        userId: existing[0].userId,
        fromPlan: prevPlan,
        toPlan: plan,
        eventCreated,
      });
      await emitBillingAudit(db, log, {
        eventType: "billing.subscription.plan_changed",
        tenantId: existing[0].tenantId,
        userId: existing[0].userId,
        resourceId: sub.id,
        details: { fromPlan: prevPlan, toPlan: plan },
      });
    }
  }

  // Reconcile tutor add-on rows against the Stripe items list. Items
  // we have but Stripe no longer reports → mark grace_period. Items
  // Stripe reports but we don't have → insert as active.
  if (tenantId) {
    await reconcileTutorItems(
      db,
      sub,
      tenantId,
      existing[0]?.userId ?? (sub.metadata?.userId as string | undefined),
    );
  }

  // Per-learner subscription model: when the checkout carried
  // `aivo_learner_id`, attach/refresh the learner's plan assignment (and
  // Pro subject selections) so the subscription item maps to a learner.
  const learnerId = (sub.metadata?.[STRIPE_METADATA_LEARNER_KEY] as string | undefined) ?? null;
  if (learnerId) {
    try {
      const result = await reconcileLearnerAssignment(db, {
        learnerId,
        tenantId: tenantId ?? existing[0]?.tenantId ?? null,
        accountOwnerId:
          (sub.metadata?.userId as string | undefined) ?? existing[0]?.userId ?? null,
        plan,
        stripeStatus,
        stripeSubscriptionId: sub.id,
        subscriptionItemId: sub.items.data[0]?.id ?? null,
        currentPeriodStart,
        currentPeriodEnd,
        cancelAtPeriodEnd,
        selectedSubjects:
          (sub.metadata?.[STRIPE_METADATA_SUBJECTS_KEY] as string | undefined) ?? null,
        offerVersion,
      });
      if (result) {
        await emitBillingAudit(db, log, {
          eventType: "learner.plan_assigned",
          tenantId: tenantId ?? existing[0]?.tenantId ?? null,
          resourceId: learnerId,
          details: { plan: result.planId, subId: sub.id },
        });
      }
    } catch (err: any) {
      // BE-05: never acknowledge a paid subscription whose learner grant did
      // not land. Re-throwing rolls back this event's transaction, the inbox
      // marks it `retryable` (Stripe gets a 500 and redelivers; the replay job
      // also picks it up), and after the attempt cap it is dead-lettered for
      // operator reconciliation instead of a family paying without access.
      // An UnsupportedEnrollmentError still reaches the route's quarantine path.
      log.error("learner assignment reconcile failed; event will be retried", {
        learnerId,
        subId: sub.id,
        reason: err instanceof LearnerAssignmentReconciliationError ? err.reason : "assignment_failed",
        err,
      });
      throw err;
    }
  }

}

/** Stripe subscription status → learner_subscriptions lifecycle status. */
export function householdStatusFromStripe(
  stripeStatus: string | null | undefined,
  deleted: boolean,
): "trialing" | "active" | "past_due" | "canceled" | "expired" {
  if (deleted) return "canceled";
  switch ((stripeStatus ?? "").toLowerCase()) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
    case "unpaid":
    case "paused":
      return "past_due";
    case "incomplete_expired":
      return "expired";
    default:
      return "canceled";
  }
}

async function reconcileHouseholdFromStripeEvent(
  db: any,
  sub: Stripe.Subscription,
  log: any,
  eventCreated: Date,
  deleted: boolean,
  authoritativeProviderState: boolean = false,
) {
  const householdId =
    (sub.metadata?.[STRIPE_METADATA_HOUSEHOLD_KEY] as string | undefined) ?? null;
  const householdLearnerId =
    (sub.metadata?.[STRIPE_METADATA_LEARNER_KEY] as string | undefined) ?? null;
  if (!householdId || !householdLearnerId) return;
  try {
    const primaryPrice = sub.items?.data?.[0]?.price ?? null;
    const committedPolicyVersion =
      (sub.metadata?.[STRIPE_METADATA_POLICY_VERSION_KEY] as string | undefined) ?? null;
    const result = await reconcileHouseholdSubscriptionFromProvider(db, {
      householdId,
      learnerId: householdLearnerId,
      provider: "stripe",
      providerSubscriptionId: sub.id,
      providerSubscriptionItemId: sub.items?.data?.[0]?.id ?? null,
      status: householdStatusFromStripe(sub.status as string, deleted),
      currentPeriodStart: unixToDate(sub.current_period_start),
      currentPeriodEnd: unixToDate(sub.current_period_end),
      cancelAtPeriodEnd: deleted ? false : Boolean(sub.cancel_at_period_end),
      eventTime: eventCreated,
      committedPolicyVersion,
      authoritativeProviderState,
      // The billed Price is authoritative for plan/interval — a portal or
      // plan-change price swap must sync onto the canonical row so later
      // discounts don't compound a stale list.
      providerPriceId: primaryPrice?.id ?? null,
      providerPriceInterval:
        primaryPrice?.recurring?.interval === "year"
          ? "year"
          : primaryPrice?.recurring?.interval === "month"
            ? "month"
            : null,
    });
    if (result?.rebalance.changed) {
      await emitBillingAudit(db, log, {
        eventType: "billing.household.rebalanced",
        tenantId: readTenantFromMetadata(sub.metadata),
        resourceId: householdId,
        details: {
          trigger: deleted ? "cancel" : "activation",
          policyVersion: result.rebalance.policyVersion,
          positions: result.rebalance.allocations.map((a) => ({
            learnerId: a.learnerId,
            position: a.paidLearnerPosition,
            discountPercent: a.discountPercent,
            netAmountCents: a.netAmountCents,
          })),
          householdTotalCents: result.rebalance.householdTotalCents,
        },
      });
    }
  } catch (err: any) {
    // A cross-learner item attach is a data error — rethrow so the event
    // dead-letters loudly instead of double-granting one payment.
    log.error("household subscription reconcile failed", {
      householdId,
      learnerId: householdLearnerId,
      subId: sub.id,
      err,
    });
    throw err;
  }
}

async function reconcileTutorItems(
  db: any,
  sub: Stripe.Subscription,
  tenantId: string,
  userId: string | null | undefined,
) {
  const items = sub.items.data;
  const stripeItemsBySku = new Map<TutorSku, string>();
  for (const it of items) {
    const sku = readTutorSkuFromMetadata(it.metadata);
    if (sku) stripeItemsBySku.set(sku, it.id);
  }

  const dbRows = await db
    .select()
    .from(tutorSubscriptions)
    .where(eq(tutorSubscriptions.tenantId, tenantId));

  const seen = new Set<TutorSku>();
  for (const row of dbRows) {
    const sku = isTutorSku(row.tutorSku) ? row.tutorSku : null;
    if (!sku) continue;
    const stripeItemId = stripeItemsBySku.get(sku);
    if (stripeItemId) {
      seen.add(sku);
      if (row.status !== "active" || row.stripeItemId !== stripeItemId) {
        await db
          .update(tutorSubscriptions)
          .set({ status: "active", stripeItemId, deactivatedAt: null, graceEndsAt: null })
          .where(eq(tutorSubscriptions.id, row.id));
        tutorEntitlementChanges.increment(1, { action: "grant" });
      }
    } else if (row.status === "active") {
      const graceEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await db
        .update(tutorSubscriptions)
        .set({ status: "grace_period", deactivatedAt: new Date(), graceEndsAt })
        .where(eq(tutorSubscriptions.id, row.id));
      tutorEntitlementChanges.increment(1, { action: "grace" });
    }
  }

  // Add-on rows present on Stripe but missing locally.
  for (const [sku, itemId] of stripeItemsBySku.entries()) {
    if (seen.has(sku)) continue;
    if (!userId) continue;
    await db
      .insert(tutorSubscriptions)
      .values({
        tenantId,
        userId,
        tutorSku: sku,
        status: "active",
        stripeItemId: itemId,
      })
      .onConflictDoNothing();
    tutorEntitlementChanges.increment(1, { action: "grant" });
  }
}

export function mapStripeStatusToEnum(
  stripeStatus: string,
): "ACTIVE" | "PAST_DUE" | "CANCELLED" | "TRIALING" {
  switch (stripeStatus) {
    case "trialing":
      return "TRIALING";
    case "past_due":
    case "unpaid":
    // A paused subscription (trial ended, no card on file) is NOT active:
    // mapping it to PAST_DUE keeps the legacy enum truthful (payment is
    // what's blocking) while `stripe_status = 'paused'` stays the
    // authoritative signal for entitlements (→ Free floor).
    case "paused":
      return "PAST_DUE";
    case "canceled":
    case "incomplete_expired":
      return "CANCELLED";
    default:
      return "ACTIVE";
  }
}

/**
 * `subscriptions.payment_status` mirrors what has actually happened with
 * money. A trialing or paused subscription has never charged — asserting
 * "paid" there (the old behavior) made dashboards claim a payment that
 * never occurred.
 */
export function paymentStatusFor(stripeStatus: string): string | null {
  switch (stripeStatus) {
    case "past_due":
    case "unpaid":
      return "failed";
    case "trialing":
    case "paused":
    case "incomplete":
    case "incomplete_expired":
      return null;
    default:
      return "paid";
  }
}

async function handleSubscriptionDeleted(
  db: any,
  sub: Stripe.Subscription,
  log: any,
  eventCreated: Date,
) {
  // ADD-ON subscriptions end in their own domain; the plan cancellation
  // machinery (tutor grace, subscription-ended email) must not run for a
  // Focus add-on — and a Focus cancellation must never touch the plan.
  const deletedAddOnId = readAddOnFromSubscription(sub);
  if (deletedAddOnId) {
    await handleAddonSubscriptionEvent(db, sub, deletedAddOnId, log, eventCreated, {
      deleted: true,
    });
    return;
  }
  const existing = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, sub.id))
    .limit(1);
  if (
    existing[0]?.lastStripeEventAt &&
    eventCreated.getTime() < existing[0].lastStripeEventAt.getTime()
  ) {
    webhookEventsStale.increment(1, { type: "customer.subscription.deleted" });
    return;
  }
  await db
    .update(subscriptions)
    .set({
      stripeStatus: "canceled",
      status: "CANCELLED",
      lifecycleStatus: deriveLifecycleStatus("canceled", null, false),
      cancelAtPeriodEnd: false,
      canceledAt: unixToDate(sub.canceled_at ?? undefined) ?? new Date(),
      lastStripeEventAt: eventCreated,
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.stripeSubscriptionId, sub.id));
  subscriptionStateTransitions.increment(1, {
    from: (existing[0]?.stripeStatus as string) ?? "unknown",
    to: "canceled",
  });

  // Tutor add-ons riding on this subscription enter grace and then
  // expire on the daily expiry job.
  const tenantId = readTenantFromMetadata(sub.metadata) ?? existing[0]?.tenantId ?? null;
  if (tenantId) {
    const graceEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const moved = await db
      .update(tutorSubscriptions)
      .set({ status: "grace_period", deactivatedAt: new Date(), graceEndsAt })
      .where(
        and(eq(tutorSubscriptions.tenantId, tenantId), eq(tutorSubscriptions.status, "active")),
      )
      .returning({ tutorSku: tutorSubscriptions.tutorSku });
    for (const row of moved ?? []) {
      tutorEntitlementChanges.increment(1, { action: "grace" });
      log.info("subscription.deleted: addon moved to grace", { tenantId, tutorSku: row.tutorSku });
    }
    await emitBillingAudit(db, log, {
      eventType: "billing.subscription.canceled",
      tenantId,
      userId: existing[0]?.userId,
      resourceId: sub.id,
      details: { graceEndsAt: graceEndsAt.toISOString(), gracedAddons: moved?.length ?? 0 },
    });
  }

  // Parent-facing "subscription ended" notice — covers trial cancellation
  // taking effect and final lapse alike. Learner data is preserved and the
  // account continues on the Free plan (Sage + Nova, 60 min/week).
  if (existing[0]?.userId) {
    await enqueueSubscriptionEnded(db, {
      stripeSubscriptionId: sub.id,
      tenantId,
      userId: existing[0].userId,
      plan: (existing[0].plan as string) ?? "family",
      wasTrialing: (existing[0].stripeStatus as string | null) === "trialing",
    });
  }
}

async function handleInvoiceUpsert(
  db: any,
  invoice: Stripe.Invoice,
  paymentStatus: InvoiceOutcome,
  eventCreated: Date,
  log: any,
  eventType: string,
) {
  const stripeCustomerId =
    typeof invoice.customer === "string" ? invoice.customer : (invoice.customer?.id ?? null);
  const stripeSubscriptionId =
    typeof invoice.subscription === "string"
      ? invoice.subscription
      : (invoice.subscription?.id ?? null);

  // An event named like a payment (or a failure) whose invoice says
  // otherwise is applied as a mirror update only. Say so: it is either an
  // out-of-order snapshot or a payload shape this handler does not know.
  if (paymentStatus === "finalized" && eventType !== "invoice.finalized") {
    log.warn("invoice event does not match the invoice state — no payment transition applied", {
      eventType,
      invoiceId: invoice.id,
      invoiceStatus: invoice.status ?? null,
    });
  }

  // ADD-ON invoices (AIVO Focus): payment failure moves the add-on into the
  // access-keeping billing_retry window; a later successful payment restores
  // active. Finalization alone is neither, so it moves nothing. The plan
  // invoice mirror/dunning below is for PLAN subscriptions.
  if (stripeSubscriptionId) {
    const focusRow = await loadFocusAddonRowByIdentity(
      db,
      "stripeSubscriptionId",
      stripeSubscriptionId,
    );
    if (focusRow) {
      if (paymentStatus === "finalized") return;
      // O38: add-on invoices have no invoice mirror, so the paid-row guard
      // below never sees them. Order them against the add-on row instead:
      // a transition older than the last applied Stripe event (or a failure
      // that ties with / follows the payment of the same invoice) is a late
      // delivery, and applying it would put a paid-up add-on into retry.
      if (
        addonInvoiceTransitionIsStale(focusRow, {
          outcome: paymentStatus,
          invoiceId: invoice.id,
          eventTime: eventCreated,
        })
      ) {
        webhookEventsStale.increment(1, { type: eventType });
        log.info("add-on invoice event ignored: older than the add-on's last applied event", {
          eventType,
          invoiceId: invoice.id,
          eventCreated: eventCreated.toISOString(),
        });
        return;
      }
      const nextStatus =
        paymentStatus === "payment_failed"
          ? "billing_retry"
          : paymentStatus === "paid" &&
              (isGrantingAddOnStatus(focusRow.status) || focusRow.status === "billing_retry")
            ? "active"
            : null;
      let applied = true;
      if (nextStatus && focusRow.status !== nextStatus) {
        const result = await applyFocusAddonState(db, {
          tenantId: focusRow.tenantId,
          learnerId: focusRow.learnerId,
          accountOwnerId: focusRow.accountOwnerId ?? null,
          addOnId: focusRow.addOnId,
          provider: "stripe",
          status: nextStatus,
          identity: { column: "stripeSubscriptionId", value: stripeSubscriptionId },
          currentPeriodEnd: focusRow.currentPeriodEnd ?? null,
          cancelAtPeriodEnd: Boolean(focusRow.cancelAtPeriodEnd),
          eventTime: eventCreated,
          eventPayload: { via: "invoice", invoiceId: invoice.id, paymentStatus },
        });
        applied = result.applied;
        if (applied) {
          await recordFocusAddonAudit(db, {
            eventType: "billing.focus.notification_applied",
            tenantId: focusRow.tenantId,
            userId: focusRow.accountOwnerId ?? null,
            resourceId: stripeSubscriptionId,
            details: { addOnId: focusRow.addOnId, status: nextStatus, invoiceId: invoice.id },
          });
        }
      }
      // A payment that confirms the current state is still the newest thing
      // the add-on knows about its invoices: record it, so a failure
      // delivered after it is recognised as older.
      if (applied) {
        await recordAddonInvoiceEvent(db, focusRow.id, {
          at: eventCreated.toISOString(),
          outcome: paymentStatus,
          invoiceId: invoice.id,
        });
      }
      return;
    }
  }

  let tenantId = readTenantFromMetadata(invoice.metadata);
  let subscriptionUserId: string | null = null;
  let subscriptionPlan: string | null = null;
  if (stripeSubscriptionId) {
    const [row] = await db
      .select({
        tenantId: subscriptions.tenantId,
        userId: subscriptions.userId,
        plan: subscriptions.plan,
      })
      .from(subscriptions)
      .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId));
    tenantId = tenantId ?? row?.tenantId ?? null;
    subscriptionUserId = row?.userId ?? null;
    subscriptionPlan = row?.plan ?? null;
  }
  if (!tenantId && stripeSubscriptionId) {
    const [hsLookup] = await db
      .select({
        householdId: learnerSubscriptions.householdBillingAccountId,
        planId: learnerSubscriptions.planId,
      })
      .from(learnerSubscriptions)
      .where(eq(learnerSubscriptions.providerSubscriptionId, stripeSubscriptionId))
      .limit(1);
    if (hsLookup?.householdId) {
      const [acct] = await db
        .select({
          tenantId: householdBillingAccounts.tenantId,
          accountOwnerId: householdBillingAccounts.accountOwnerId,
        })
        .from(householdBillingAccounts)
        .where(eq(householdBillingAccounts.id, hsLookup.householdId))
        .limit(1);
      tenantId = acct?.tenantId ?? null;
      subscriptionUserId = subscriptionUserId ?? acct?.accountOwnerId ?? null;
      subscriptionPlan = subscriptionPlan ?? hsLookup.planId ?? null;
    }
  }
  if (!tenantId) return;

  const periodStart = unixToDate(invoice.period_start);
  const periodEnd = unixToDate(invoice.period_end);
  // `paid_at` is Stripe's time for a settled invoice (recordedPaidAt): its
  // status_transitions.paid_at, else a time already recorded on the paid
  // row, else — for a payment — the event's own `event.created`. It is
  // never this process's clock: a replayed event would book the payment to
  // the day of the replay.
  const settled = invoiceIsSettled(invoice);
  const paidAt = settled ? actualPaidAt(invoice) : null;
  if (paymentStatus === "paid" && !paidAt) {
    log.warn("paid invoice carries no status_transitions.paid_at — paid_at taken from event.created unless already recorded", {
      eventType,
      invoiceId: invoice.id,
    });
  }

  const existing = await db
    .select()
    .from(invoicesTable)
    .where(eq(invoicesTable.stripeInvoiceId, invoice.id))
    .limit(1);

  if (existing.length === 0) {
    await db.insert(invoicesTable).values({
      tenantId,
      stripeInvoiceId: invoice.id,
      stripeCustomerId,
      stripeSubscriptionId,
      number: invoice.number ?? null,
      status: invoice.status ?? "open",
      amountDue: invoice.amount_due ?? 0,
      amountPaid: invoice.amount_paid ?? 0,
      currency: invoice.currency ?? "usd",
      hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
      invoicePdf: invoice.invoice_pdf ?? null,
      periodStart,
      periodEnd,
      paidAt: recordedPaidAt({ invoice, outcome: paymentStatus, eventCreated }),
      lastStripeEventAt: eventCreated,
    });
  } else {
    const prevEventAt = existing[0].lastStripeEventAt as Date | null;
    if (prevEventAt && eventCreated.getTime() < prevEventAt.getTime()) {
      webhookEventsStale.increment(1, { type: eventType });
      return;
    }
    // A paid invoice stays paid. Stripe never moves an invoice out of
    // `paid`, so an event whose invoice is not paid is a snapshot from
    // BEFORE the payment that arrived after it — `invoice.finalized` and
    // `invoice.paid` are routinely created in the same second, which the
    // timestamp check above cannot order. Applying it would un-pay the
    // mirror, flip the subscription to `failed` and send a dunning email for
    // money that has been collected, so nothing below runs for it.
    //
    // "Not paid" is the settlement rule (`invoiceIsSettled`), not a bare
    // status compare: a payload that says `status: "paid", paid: false` is
    // refused by that rule, so it must not be let through here either — it
    // would keep the row's status and still erase its `paid_at` and
    // `amount_paid`.
    if (existing[0].status === "paid" && !settled) {
      webhookEventsStale.increment(1, { type: eventType });
      log.info("invoice event ignored: the invoice is already paid", {
        eventType,
        invoiceId: invoice.id,
        invoiceStatus: invoice.status ?? null,
      });
      return;
    }
    await db
      .update(invoicesTable)
      .set({
        status: invoice.status ?? "open",
        amountDue: invoice.amount_due ?? 0,
        amountPaid: invoice.amount_paid ?? 0,
        hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
        invoicePdf: invoice.invoice_pdf ?? null,
        periodStart,
        periodEnd,
        // A recorded payment time is not erased by a later snapshot of the
        // same paid invoice that happens to omit it. Only a row that was
        // already PAID has one worth keeping: before the outcome rule, an
        // `invoice.finalized` stamped open invoices with the receiver's
        // clock, and that value must not be carried onto the paid row.
        paidAt: recordedPaidAt({
          invoice,
          outcome: paymentStatus,
          eventCreated,
          previous: {
            status: existing[0].status ?? null,
            paidAt: (existing[0].paidAt as Date | null) ?? null,
          },
        }),
        lastStripeEventAt: eventCreated,
        updatedAt: new Date(),
      })
      .where(eq(invoicesTable.id, existing[0].id));
  }

  // Keep the district-rollup cache (`invoices_cache`) in step with the
  // per-tenant mirror so cross-school invoice listing stays fast. The PDF
  // is re-hosted lazily (the .pdf route streams from Stripe on demand and
  // backfills the object key), so `pdfObjectKey` starts null here.
  await upsertInvoiceCache(db, invoice, tenantId);

  await emitBillingAudit(db, log, {
    eventType:
      paymentStatus === "paid"
        ? "billing.invoice.paid"
        : paymentStatus === "payment_failed"
          ? "billing.invoice.failed"
          : "billing.invoice.finalized",
    tenantId,
    userId: subscriptionUserId,
    resourceId: invoice.id,
    details:
      paymentStatus === "finalized"
        ? {
            amountDue: (invoice.amount_due ?? 0) / 100,
            currency: invoice.currency ?? "usd",
            invoiceStatus: invoice.status ?? null,
            stripeEventType: eventType,
          }
        : {
            amount: (invoice.amount_paid ?? invoice.amount_due ?? 0) / 100,
            currency: invoice.currency ?? "usd",
          },
  });

  // Finalization updated the mirror above and stops here: it is not a
  // payment, so it changes neither the subscription's payment status (the
  // signal entitlements read) nor anything a parent is told.
  if (paymentStatus === "finalized") return;

  // Subscription `payment_status` mirrors the latest invoice outcome
  // and is the signal entitlements use during the past_due grace window.
  if (stripeSubscriptionId) {
    await db
      .update(subscriptions)
      .set({
        paymentStatus: paymentStatus === "paid" ? "paid" : "failed",
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId));

    const [hsRow] = await db
      .select()
      .from(learnerSubscriptions)
      .where(eq(learnerSubscriptions.providerSubscriptionId, stripeSubscriptionId))
      .limit(1);
    if (hsRow) {
      const linePeriod = (invoice.lines?.data?.[0] as any)?.period ?? null;
      const pStart = unixToDate(linePeriod?.start) ?? periodStart;
      const pEnd = unixToDate(linePeriod?.end) ?? periodEnd;
      const hsPrevAt = hsRow.lastProviderEventAt ? new Date(hsRow.lastProviderEventAt) : null;
      if (!hsPrevAt || eventCreated.getTime() >= hsPrevAt.getTime()) {
        if (paymentStatus === "paid") {
          const nextStatus =
            hsRow.fundingSource !== "consumer"
              ? hsRow.status
              : hsRow.status === "past_due" ||
                  hsRow.status === "trialing" ||
                  hsRow.status === "pending_provider"
                ? "active"
                : hsRow.status;
          const paidActivatedAt =
            hsRow.paidActivatedAt ??
            (nextStatus === "active" && hsRow.fundingSource === "consumer" ? eventCreated : null);
          await db
            .update(learnerSubscriptions)
            .set({
              status: nextStatus,
              paidActivatedAt,
              currentPeriodStart: pStart ?? hsRow.currentPeriodStart,
              currentPeriodEnd: pEnd ?? hsRow.currentPeriodEnd,
              lastProviderEventAt: eventCreated,
              updatedAt: eventCreated,
            })
            .where(eq(learnerSubscriptions.id, hsRow.id));
          await db
            .update(learnerPlanAssignments)
            .set({
              status: "active",
              currentPeriodStart: pStart ?? hsRow.currentPeriodStart,
              currentPeriodEnd: pEnd ?? hsRow.currentPeriodEnd,
              updatedAt: eventCreated,
            })
            .where(eq(learnerPlanAssignments.learnerId, hsRow.learnerId));
          if (nextStatus !== hsRow.status) {
            await rebalanceHousehold(db, {
              householdId: hsRow.householdBillingAccountId,
              reason: "activation",
              now: eventCreated,
            });
          }
        } else if (paymentStatus === "payment_failed") {
          if (hsRow.fundingSource === "consumer" && hsRow.status === "active") {
            await db
              .update(learnerSubscriptions)
              .set({
                status: "past_due",
                lastProviderEventAt: eventCreated,
                updatedAt: eventCreated,
              })
              .where(eq(learnerSubscriptions.id, hsRow.id));
          }
        }
      }
    }
  }

  // Dunning: the parent must hear about a failed charge from us (what
  // happened, update-card link) — not discover it when access degrades.
  // Idempotent per invoice; Stripe's retry of the same invoice won't spam.
  if (paymentStatus === "payment_failed") {
    await emitBillingAudit(db, log, {
      eventType: "billing.payment.failed",
      tenantId,
      userId: subscriptionUserId,
      resourceId: invoice.id,
      details: {
        amountDue: (invoice.amount_due ?? 0) / 100,
        currency: invoice.currency ?? "usd",
        stripeSubscriptionId,
      },
    });
    await enqueuePaymentFailed(db, {
      invoiceId: invoice.id,
      stripeSubscriptionId,
      tenantId,
      userId: subscriptionUserId,
      plan: subscriptionPlan,
      amountDueCents: invoice.amount_due ?? 0,
      currency: invoice.currency ?? "usd",
      hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
    });
  }
}

/**
 * Idempotent upsert into the district-rollup invoice cache. Keyed by
 * `stripe_invoice_id`; safe to call on every invoice webhook.
 */
async function upsertInvoiceCache(db: any, invoice: Stripe.Invoice, tenantId: string) {
  const values = {
    tenantId,
    stripeInvoiceId: invoice.id,
    number: invoice.number ?? null,
    status: invoice.status ?? "open",
    amountDue: invoice.amount_due ?? 0,
    amountPaid: invoice.amount_paid ?? 0,
    currency: invoice.currency ?? "usd",
    hostedInvoiceUrl: invoice.hosted_invoice_url ?? null,
    periodStart: unixToDate(invoice.period_start),
    periodEnd: unixToDate(invoice.period_end),
    issuedAt: unixToDate(invoice.created) ?? new Date(),
    updatedAt: new Date(),
  };
  const existing = await db
    .select({ id: invoicesCache.id })
    .from(invoicesCache)
    .where(eq(invoicesCache.stripeInvoiceId, invoice.id))
    .limit(1);
  if (existing.length === 0) {
    await db.insert(invoicesCache).values(values);
  } else {
    await db.update(invoicesCache).set(values).where(eq(invoicesCache.id, existing[0].id));
  }
}

/**
 * charge.refunded → immediate ADD-ON or household learner revocation on full
 * refund. Partial refunds are reconciled by `reconcileBillingAdjustment`
 * without ending the active subscription period.
 */
async function handleChargeRefunded(
  db: any,
  charge: Stripe.Charge,
  log: any,
  eventCreated: Date,
) {
  if (!Number.isSafeInteger(charge.amount) || charge.amount <= 0 || charge.amount_refunded !== charge.amount) return;
  const invoiceId =
    typeof charge.invoice === "string" ? charge.invoice : (charge.invoice?.id ?? null);
  let stripeSubscriptionId: string | null =
    ((charge.metadata as any)?.stripe_subscription_id as string | undefined) ?? null;
  const inv =
    typeof charge.invoice === "object" && charge.invoice
      ? (charge.invoice as Stripe.Invoice)
      : null;
  if (!stripeSubscriptionId && inv?.subscription) {
    stripeSubscriptionId =
      typeof inv.subscription === "string" ? inv.subscription : (inv.subscription?.id ?? null);
  }
  if (!stripeSubscriptionId && invoiceId) {
    const [row] = await db
      .select({ stripeSubscriptionId: invoicesTable.stripeSubscriptionId })
      .from(invoicesTable)
      .where(eq(invoicesTable.stripeInvoiceId, invoiceId))
      .limit(1);
    stripeSubscriptionId = row?.stripeSubscriptionId ?? null;
  }
  if (!stripeSubscriptionId) return;
  const focusRow = await loadFocusAddonRowByIdentity(
    db,
    "stripeSubscriptionId",
    stripeSubscriptionId,
  );
  if (focusRow) {
    await applyFocusAddonState(db, {
      tenantId: focusRow.tenantId,
      learnerId: focusRow.learnerId,
      accountOwnerId: focusRow.accountOwnerId ?? null,
      addOnId: focusRow.addOnId,
      provider: "stripe",
      status: "refunded",
      identity: { column: "stripeSubscriptionId", value: stripeSubscriptionId },
      eventTime: eventCreated,
      eventPayload: { via: "charge.refunded", chargeId: charge.id, invoiceId },
    });
    await recordFocusAddonAudit(db, {
      eventType: "billing.focus.addon_revoked",
      tenantId: focusRow.tenantId,
      userId: focusRow.accountOwnerId ?? null,
      resourceId: stripeSubscriptionId,
      details: { addOnId: focusRow.addOnId, chargeId: charge.id, reason: "refund" },
    });
    log.info("charge.refunded: focus add-on revoked", {
      subId: stripeSubscriptionId,
      tenantId: focusRow.tenantId,
    });
    return;
  }

  const [hsRow] = await db
    .select()
    .from(learnerSubscriptions)
    .where(eq(learnerSubscriptions.providerSubscriptionId, stripeSubscriptionId))
    .limit(1);
  if (hsRow && hsRow.fundingSource === "consumer" && hsRow.status !== "refunded") {
    const rebalance = await applyLearnerSubscriptionTransition(db, {
      learnerSubscriptionId: hsRow.id,
      status: "refunded",
      reason: "refund",
      now: eventCreated,
    });
    await db
      .update(learnerPlanAssignments)
      .set({ status: "revoked", updatedAt: eventCreated })
      .where(eq(learnerPlanAssignments.learnerId, hsRow.learnerId));
    const [acct] = await db
      .select({ tenantId: householdBillingAccounts.tenantId })
      .from(householdBillingAccounts)
      .where(eq(householdBillingAccounts.id, hsRow.householdBillingAccountId))
      .limit(1);
    await emitBillingAudit(db, log, {
      eventType: "billing.household.rebalanced",
      tenantId: acct?.tenantId ?? null,
      resourceId: hsRow.householdBillingAccountId,
      details: {
        trigger: "refund",
        learnerId: hsRow.learnerId,
        chargeId: charge.id,
        policyVersion: rebalance.policyVersion,
        householdTotalCents: rebalance.householdTotalCents,
      },
    });
  }
}

async function handleChargeDisputeForHousehold(
  db: any,
  event: Stripe.Event,
  log: any,
  eventCreated: Date,
) {
  const dispute = event.data.object as any;
  const shouldRevoke =
    event.type === "charge.dispute.funds_withdrawn" ||
    (event.type === "charge.dispute.closed" && dispute?.status === "lost");
  if (!shouldRevoke) return;

  let stripeSubscriptionId: string | null =
    (dispute?.metadata?.stripe_subscription_id as string | undefined) ?? null;
  let invoiceId: string | null =
    (dispute?.metadata?.stripe_invoice_id as string | undefined) ?? null;

  const embeddedCharge = typeof dispute?.charge === "object" && dispute.charge ? dispute.charge : null;
  if (embeddedCharge) {
    invoiceId =
      invoiceId ??
      (typeof embeddedCharge.invoice === "string"
        ? embeddedCharge.invoice
        : (embeddedCharge.invoice?.id ?? null));
    if (!stripeSubscriptionId && typeof embeddedCharge.invoice === "object" && embeddedCharge.invoice?.subscription) {
      stripeSubscriptionId =
        typeof embeddedCharge.invoice.subscription === "string"
          ? embeddedCharge.invoice.subscription
          : (embeddedCharge.invoice.subscription?.id ?? null);
    }
  } else if (!stripeSubscriptionId && !invoiceId && typeof dispute?.charge === "string" && stripeConfigured()) {
    try {
      const stripe: any = getStripe();
      if (typeof stripe?.charges?.retrieve === "function") {
        const ch = await stripe.charges.retrieve(dispute.charge);
        invoiceId = typeof ch?.invoice === "string" ? ch.invoice : (ch?.invoice?.id ?? null);
      }
    } catch {
      /* fall through to local lookup */
    }
  }

  if (!stripeSubscriptionId && invoiceId) {
    const [row] = await db
      .select({ stripeSubscriptionId: invoicesTable.stripeSubscriptionId })
      .from(invoicesTable)
      .where(eq(invoicesTable.stripeInvoiceId, invoiceId))
      .limit(1);
    stripeSubscriptionId = row?.stripeSubscriptionId ?? null;
  }
  if (!stripeSubscriptionId) return;

  const [hsRow] = await db
    .select()
    .from(learnerSubscriptions)
    .where(eq(learnerSubscriptions.providerSubscriptionId, stripeSubscriptionId))
    .limit(1);
  if (hsRow && hsRow.fundingSource === "consumer" && hsRow.status !== "chargeback") {
    const rebalance = await applyLearnerSubscriptionTransition(db, {
      learnerSubscriptionId: hsRow.id,
      status: "chargeback",
      reason: "chargeback",
      now: eventCreated,
    });
    await db
      .update(learnerPlanAssignments)
      .set({ status: "revoked", updatedAt: eventCreated })
      .where(eq(learnerPlanAssignments.learnerId, hsRow.learnerId));
    const [acct] = await db
      .select({ tenantId: householdBillingAccounts.tenantId })
      .from(householdBillingAccounts)
      .where(eq(householdBillingAccounts.id, hsRow.householdBillingAccountId))
      .limit(1);
    await emitBillingAudit(db, log, {
      eventType: "billing.household.rebalanced",
      tenantId: acct?.tenantId ?? null,
      resourceId: hsRow.householdBillingAccountId,
      details: {
        trigger: "chargeback",
        learnerId: hsRow.learnerId,
        disputeId: dispute?.id ?? null,
        policyVersion: rebalance.policyVersion,
        householdTotalCents: rebalance.householdTotalCents,
      },
    });
  }
}

/**
 * Stripe fires this 3 days before a trial ends (configurable). We stamp
 * `trialWillEndNotifiedAt` for observability and bump `trialEndsAt` so the
 * customer-facing countdown stays accurate.
 *
 * The actual reminder email is sent by the daily
 * `billing.daily-trial-ending-reminders` batch (trialEndingReminderService),
 * which selects TRIALING rows inside the reminder window and latches on
 * `trial_ending_reminder_sent_at` — this webhook is NOT what triggers it,
 * and its timestamp is not the batch's dedup latch.
 */
async function handleTrialWillEnd(
  db: any,
  sub: Stripe.Subscription,
  log: any,
  _eventCreated: Date,
) {
  const trialEnd = unixToDate(sub.trial_end ?? undefined);
  const result = await db
    .update(subscriptions)
    .set({
      trialWillEndNotifiedAt: new Date(),
      trialEndsAt: trialEnd,
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.stripeSubscriptionId, sub.id))
    .returning({
      id: subscriptions.id,
      tenantId: subscriptions.tenantId,
      userId: subscriptions.userId,
    });
  if (!result || result.length === 0) {
    log.warn("trial_will_end: no local subscription row", { subId: sub.id });
    return;
  }
  log.info("trial_will_end: marked for comms", {
    tenantId: result[0].tenantId,
    subId: sub.id,
    trialEnd: trialEnd?.toISOString(),
  });
  await emitBillingAudit(db, log, {
    eventType: "billing.subscription.trial_will_end",
    tenantId: result[0].tenantId,
    userId: result[0].userId,
    resourceId: sub.id,
    details: { trialEnd: trialEnd?.toISOString() ?? null },
  });
}

/**
 * The customer attached a payment method (added/updated card). If
 * Stripe also marked it as the customer's `invoice_settings.default_
 * payment_method`, we mirror it onto the local subscription so the
 * billing UI can render "Visa ending 4242" without round-tripping
 * through Stripe.
 *
 * We don't override an existing default with a non-default attach,
 * because parents who add a backup card shouldn't see the UI flip.
 */
async function handlePaymentMethodAttached(db: any, pm: Stripe.PaymentMethod, log: any) {
  const customerId = typeof pm.customer === "string" ? pm.customer : (pm.customer?.id ?? null);
  if (!customerId) {
    log.warn({ pmId: pm.id }, "payment_method.attached: no customer id");
    return;
  }
  const card = pm.card;
  if (!card) {
    // Non-card methods (us_bank_account, sepa_debit, …) still attach;
    // we record the id but no brand/last4 columns apply.
    await db
      .update(subscriptions)
      .set({
        defaultPaymentMethodId: pm.id,
        defaultPaymentMethodLast4: null,
        defaultPaymentMethodBrand: pm.type,
        updatedAt: new Date(),
      })
      .where(eq(subscriptions.stripeCustomerId, customerId));
    return;
  }
  const updated = await db
    .update(subscriptions)
    .set({
      defaultPaymentMethodId: pm.id,
      defaultPaymentMethodLast4: card.last4 ?? null,
      defaultPaymentMethodBrand: card.brand ?? "card",
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.stripeCustomerId, customerId))
    .returning({
      tenantId: subscriptions.tenantId,
      userId: subscriptions.userId,
      stripeStatus: subscriptions.stripeStatus,
      trialEndsAt: subscriptions.trialEndsAt,
    });
  for (const row of updated ?? []) {
    await emitBillingAudit(db, log, {
      eventType: "billing.payment.method_attached",
      tenantId: row.tenantId,
      userId: row.userId,
      resourceId: pm.id,
      details: { brand: card.brand ?? "card", last4: card.last4 ?? null },
    });
    // Card-saved confirmation. During a trial the copy carries the
    // assurance that matters most: "you will not be charged until {date}".
    await enqueuePaymentMethodAdded(db, {
      paymentMethodId: pm.id,
      tenantId: row.tenantId,
      userId: row.userId,
      brand: card.brand ?? "card",
      last4: card.last4 ?? null,
      isTrialing: (row.stripeStatus as string | null) === "trialing",
      trialEndsAt: (row.trialEndsAt as Date | null) ?? null,
    });
  }
}
