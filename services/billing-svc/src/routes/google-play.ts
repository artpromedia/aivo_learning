/**
 * Google Play Billing routes (Workstream 4, Android store release) — the
 * Play purchase rail, converging onto the SAME canonical subscription /
 * entitlement rows the Stripe machinery and the Apple rail maintain.
 *
 *   POST /api/billing/google/verify   authenticated purchase verification
 *   POST /api/billing/google/restore  authenticated restore
 *   POST /api/billing/google/rtdn     Real-Time Developer Notifications
 *                                     (Pub/Sub push)
 *
 * Every purchase token is verified SERVER-SIDE against the Play Developer
 * API (purchases.subscriptionsv2.get) before anything is trusted — the
 * client's word is never the grant, and the RTDN push body is only a
 * POINTER (verify-then-write: we re-fetch canonical state for every
 * notification). Success is returned ONLY after verification + a durable
 * ledger row + the entitlement write.
 *
 * Idempotency / replay protection:
 *   - `google_play_transactions` is unique on purchase_token (Play tokens
 *     are stable across renewals): a replayed verify from the SAME tenant
 *     converges idempotently and reports duplicate:true; a token already
 *     bound to a DIFFERENT tenant is refused with 409 cross_tenant_replay —
 *     one purchase can never attach to a second tenant/learner/user.
 *   - `google_play_notification_events` dedupes RTDN on the Pub/Sub
 *     messageId: a redelivery acknowledges 200 without re-processing.
 *   - `subscriptions.last_google_event_time` is the out-of-order guard
 *     (analog of last_stripe_event_at / last_apple_signed_date).
 *
 * Acknowledgement: Google revokes purchases unacked after 3 days. The
 * entitlement write happens FIRST; the acknowledge follows, and an ack
 * failure never fails the request — the ledger row stays ack_state
 * 'pending' and the billing.google-ack-retry job retries durably.
 *
 * The verifier is injected via `opts.verifierFactory` so unit tests
 * exercise the full route pipeline with a stub while production uses
 * createGoogleVerifier() (service-account JWT → OAuth, fail-closed 503).
 */
import { timingSafeEqual } from "node:crypto";
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { desc, eq } from "drizzle-orm";
import type { JWTPayload } from "@aivo/security";
import {
  subscriptions,
  googlePlayTransactions,
  googlePlayNotificationEvents,
} from "@aivo/db";
import {
  isPlanId,
  isSelfServePlan,
  normalizeStoredPlan,
  lifecycleToStripeStatus,
  type PlanId,
  type SubscriptionLifecycleStatus,
} from "@aivo/billing-entitlements";
import { createLogger } from "@aivo/observability";
import {
  GoogleNotConfiguredError,
  GooglePurchaseInvalidError,
  GOOGLE_ACK_STATE_ACKNOWLEDGED,
  GOOGLE_ACK_STATE_PENDING,
  createGoogleVerifier,
  getPlanForGoogleProductId,
  googleCancelAtPeriodEnd,
  googleExpiryTime,
  googleTimeToDate,
  mapGoogleStateToLifecycle,
  sanitizeGooglePurchase,
  type GoogleSubscriptionPurchaseV2,
  type GoogleVerifier,
  type GoogleVerifierFactory,
} from "../lib/google.js";
import { requireAuth, ensureBillingAccess } from "./apple-iap.js";
import { mapStripeStatusToEnum, paymentStatusFor } from "./webhooks.js";
import { reconcileLearnerAssignment } from "../lib/learner-assignments.js";
import { emitBillingAudit } from "../lib/audit.js";
import {
  googleVerifications,
  googleRtdnReceived,
  googleAcknowledgements,
  subscriptionStateTransitions,
  lifecycleTransitions,
} from "../lib/metrics.js";

const log = createLogger("billing-svc.google-play");

/** Never echo a full purchase token back to any client or log line. */
export function maskPurchaseToken(token: string): string {
  return `…${token.slice(-8)}`;
}

/** RTDN subscriptionNotification type codes → stable metric/audit names. */
const RTDN_TYPE_NAMES: Readonly<Record<number, string>> = {
  1: "SUBSCRIPTION_RECOVERED",
  2: "SUBSCRIPTION_RENEWED",
  3: "SUBSCRIPTION_CANCELED",
  4: "SUBSCRIPTION_PURCHASED",
  5: "SUBSCRIPTION_ON_HOLD",
  6: "SUBSCRIPTION_IN_GRACE_PERIOD",
  7: "SUBSCRIPTION_RESTARTED",
  9: "SUBSCRIPTION_DEFERRED",
  10: "SUBSCRIPTION_PAUSED",
  11: "SUBSCRIPTION_PAUSE_SCHEDULE_CHANGED",
  12: "SUBSCRIPTION_REVOKED",
  13: "SUBSCRIPTION_EXPIRED",
  20: "SUBSCRIPTION_VOIDED",
};

function rtdnTypeName(code: number): string {
  return RTDN_TYPE_NAMES[code] ?? `TYPE_${code}`;
}

/** Latest canonical subscription row for the tenant (any rail). */
async function loadTenantSubscription(db: any, tenantId: string) {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Cross-rail guard shared by verify and restore: a tenant with a live
 * subscription on ANOTHER rail (Stripe checkout or Apple StoreKit) must not
 * double-subscribe through Google Play — states would diverge and the
 * parent would pay twice. Mirrors the Apple guard incl. the provider check.
 */
function crossRailConflict(tenantSub: any): { provider: string; plan: PlanId } | null {
  if (!tenantSub) return null;
  if (tenantSub.provider === "google") return null;
  const hasForeignRail = Boolean(
    tenantSub.stripeSubscriptionId || tenantSub.appleOriginalTransactionId,
  );
  if (!hasForeignRail) return null;
  const s = String(tenantSub.stripeStatus ?? "").toLowerCase();
  if (s === "active" || s === "trialing" || s === "past_due") {
    return {
      provider: String(tenantSub.provider ?? "stripe"),
      plan: normalizeStoredPlan(String(tenantSub.plan ?? "")).planId,
    };
  }
  return null;
}

async function loadLedgerByToken(db: any, purchaseToken: string) {
  const rows = await db
    .select()
    .from(googlePlayTransactions)
    .where(eq(googlePlayTransactions.purchaseToken, purchaseToken))
    .limit(1);
  return rows[0] ?? null;
}

interface GoogleLedgerInsert {
  tenantId: string;
  userId: string | null;
  learnerId: string | null;
  purchaseToken: string;
  plan: PlanId;
  productId: string;
  purchase: GoogleSubscriptionPurchaseV2;
  source: "verify" | "restore" | "rtdn";
}

/**
 * Append the ledger row binding this purchase token to its tenant. Returns
 * false when the token is already recorded (replay signal; the caller has
 * already checked WHICH tenant holds it).
 */
async function insertGoogleLedgerRow(db: any, args: GoogleLedgerInsert): Promise<boolean> {
  const p = args.purchase;
  const ackState =
    p.acknowledgementState === GOOGLE_ACK_STATE_ACKNOWLEDGED
      ? "acknowledged"
      : p.acknowledgementState === GOOGLE_ACK_STATE_PENDING
        ? "pending"
        : "not_required";
  const line = (p.lineItems ?? []).find((li) => li.productId === args.productId);
  const inserted = await db
    .insert(googlePlayTransactions)
    .values({
      tenantId: args.tenantId,
      userId: args.userId,
      learnerId: args.learnerId,
      purchaseToken: args.purchaseToken,
      orderId: p.latestOrderId ?? null,
      productId: args.productId,
      basePlanId: line?.offerDetails?.basePlanId ?? null,
      linkedPurchaseToken: p.linkedPurchaseToken ?? null,
      plan: args.plan,
      source: args.source,
      kind: p.kind ?? null,
      subscriptionState: p.subscriptionState ?? null,
      expiresAt: googleExpiryTime(p),
      ackState,
      acknowledgedAt: ackState === "acknowledged" ? new Date() : null,
      rawPayload: sanitizeGooglePurchase(p),
    })
    .onConflictDoNothing({ target: googlePlayTransactions.purchaseToken })
    .returning({ id: googlePlayTransactions.id });
  return inserted.length > 0;
}

/** Refresh the mutable state columns of an existing ledger row. */
async function refreshLedgerState(db: any, purchaseToken: string, p: GoogleSubscriptionPurchaseV2) {
  const set: Record<string, unknown> = {
    subscriptionState: p.subscriptionState ?? null,
    expiresAt: googleExpiryTime(p),
    orderId: p.latestOrderId ?? null,
  };
  if (p.acknowledgementState === GOOGLE_ACK_STATE_ACKNOWLEDGED) {
    set.ackState = "acknowledged";
    set.acknowledgedAt = new Date();
  }
  await db
    .update(googlePlayTransactions)
    .set(set)
    .where(eq(googlePlayTransactions.purchaseToken, purchaseToken));
}

/**
 * Upgrade/downgrade handling: `linkedPurchaseToken` names the token this
 * purchase REPLACED. The old ledger row is marked superseded (its pending
 * ack becomes not_required — Google voids the old purchase itself) and its
 * attribution (learner/user) is returned so it carries forward.
 */
async function supersedeLinkedToken(
  db: any,
  linkedPurchaseToken: string,
  newPurchaseToken: string,
): Promise<{ learnerId: string | null; userId: string | null; tenantId: string | null } | null> {
  const prior = await loadLedgerByToken(db, linkedPurchaseToken);
  if (!prior) return null;
  await db
    .update(googlePlayTransactions)
    .set({
      supersededAt: new Date(),
      supersededByPurchaseToken: newPurchaseToken,
      ...(prior.ackState === "pending" ? { ackState: "not_required" } : {}),
    })
    .where(eq(googlePlayTransactions.purchaseToken, linkedPurchaseToken));
  return {
    learnerId: (prior.learnerId as string | null) ?? null,
    userId: (prior.userId as string | null) ?? null,
    tenantId: (prior.tenantId as string | null) ?? null,
  };
}

interface GoogleSubscriptionUpsert {
  tenantId: string | null;
  userId: string | null;
  plan: PlanId;
  purchaseToken: string;
  purchase: GoogleSubscriptionPurchaseV2;
  lifecycle: SubscriptionLifecycleStatus;
  /** Ordering input for the out-of-order guard (RTDN eventTimeMillis / now). */
  eventTime: Date;
}

/**
 * Converge the Google subscription onto the canonical `subscriptions` row
 * (provider='google', keyed by purchase token; an upgrade rebinds the row
 * from the linked token to the new one). Idempotent and out-of-order safe:
 * an older Play event never regresses newer state. Returns whether a write
 * was applied.
 */
async function upsertGoogleSubscription(db: any, args: GoogleSubscriptionUpsert): Promise<boolean> {
  const p = args.purchase;
  const stripeStatus = lifecycleToStripeStatus(args.lifecycle);
  const cancelAtPeriodEnd =
    args.lifecycle === "cancelled_active" ? true : googleCancelAtPeriodEnd(p);

  const lifecycleContext: Record<string, unknown> = {};
  const periodEnd = googleExpiryTime(p);
  if (args.lifecycle === "grace_period" && periodEnd) {
    lifecycleContext.graceExpiresAt = periodEnd.toISOString();
  }
  if (args.lifecycle === "on_hold") lifecycleContext.holdStartedAt = args.eventTime.toISOString();
  if (args.lifecycle === "paused" && p.pausedStateContext?.autoResumeTime) {
    lifecycleContext.pauseResumesAt = p.pausedStateContext.autoResumeTime;
  }
  if (args.lifecycle === "revoked") lifecycleContext.revokedAt = args.eventTime.toISOString();
  if (args.lifecycle === "refunded") lifecycleContext.refundedAt = args.eventTime.toISOString();

  // Board 1g: an unsettled purchase is a server-tracked pending record the
  // client's pending card reads via getBilling. Cleared on settlement.
  const pendingPurchase =
    args.lifecycle === "pending_purchase"
      ? {
          rail: "google",
          orderRef: p.latestOrderId ?? maskPurchaseToken(args.purchaseToken),
          productId: (p.lineItems ?? [])[0]?.productId ?? null,
          createdAt: new Date().toISOString(),
        }
      : null;

  const values = {
    plan: args.plan,
    // `stripe_status` is the provider-agnostic authoritative status the
    // entitlement readers consult — same lowercase vocabulary as the
    // Stripe/Apple rails, so all three converge on one read path.
    stripeStatus,
    status: mapStripeStatusToEnum(stripeStatus),
    lifecycleStatus: args.lifecycle,
    lifecycleContext,
    pendingPurchase,
    paymentStatus: paymentStatusFor(stripeStatus),
    cancelAtPeriodEnd,
    currentPeriodStart: googleTimeToDate(p.startTime),
    currentPeriodEnd: periodEnd,
    lastGoogleEventTime: args.eventTime,
    updatedAt: new Date(),
  };

  let existing = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.googlePurchaseToken, args.purchaseToken))
    .limit(1);
  let rebindFromLinked = false;
  if (existing.length === 0 && p.linkedPurchaseToken) {
    // Upgrade/downgrade: the row still carries the replaced token — rebind
    // it so attribution, trial history and audit continuity are preserved.
    existing = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.googlePurchaseToken, p.linkedPurchaseToken))
      .limit(1);
    rebindFromLinked = existing.length > 0;
  }

  if (existing.length > 0) {
    const prevEventAt = existing[0].lastGoogleEventTime as Date | null;
    if (prevEventAt && args.eventTime.getTime() < prevEventAt.getTime()) {
      log.info("google subscription upsert: ignoring stale event", {
        purchaseTokenSuffix: args.purchaseToken.slice(-8),
        eventTime: args.eventTime.toISOString(),
        prevEventAt: prevEventAt.toISOString(),
      });
      return false;
    }
    const prevStatus = (existing[0].stripeStatus as string | null) ?? "unknown";
    if (prevStatus !== stripeStatus) {
      subscriptionStateTransitions.increment(1, { from: prevStatus, to: stripeStatus });
    }
    const prevLifecycle = (existing[0].lifecycleStatus as string | null) ?? "none";
    if (prevLifecycle !== args.lifecycle) {
      lifecycleTransitions.increment(1, { from: prevLifecycle, to: args.lifecycle });
    }
    await db
      .update(subscriptions)
      .set({
        ...values,
        ...(rebindFromLinked ? { googlePurchaseToken: args.purchaseToken } : {}),
        ...(args.lifecycle === "revoked" || args.lifecycle === "refunded"
          ? { canceledAt: args.eventTime }
          : {}),
      })
      .where(eq(subscriptions.id, existing[0].id));
    return true;
  }

  if (!args.tenantId || !args.userId) {
    log.warn("google subscription upsert: no attribution for new row", {
      purchaseTokenSuffix: args.purchaseToken.slice(-8),
    });
    return false;
  }
  await db.insert(subscriptions).values({
    tenantId: args.tenantId,
    userId: args.userId,
    provider: "google",
    googlePurchaseToken: args.purchaseToken,
    ...values,
  });
  subscriptionStateTransitions.increment(1, { from: "none", to: stripeStatus });
  lifecycleTransitions.increment(1, { from: "none", to: args.lifecycle });
  return true;
}

async function reconcileLearner(
  db: any,
  args: {
    learnerId: string | null;
    tenantId: string | null;
    userId: string | null;
    plan: PlanId;
    lifecycle: SubscriptionLifecycleStatus;
    purchaseToken: string;
    purchase: GoogleSubscriptionPurchaseV2;
  },
) {
  if (!args.learnerId) return;
  try {
    await reconcileLearnerAssignment(db, {
      learnerId: args.learnerId,
      tenantId: args.tenantId,
      accountOwnerId: args.userId,
      plan: args.plan,
      // assignmentStatusFromStripe understands this vocabulary verbatim —
      // the Google rail feeds the SAME per-learner assignment pipeline.
      stripeStatus: lifecycleToStripeStatus(args.lifecycle),
      subscriptionItemId: args.purchaseToken,
      currentPeriodStart: googleTimeToDate(args.purchase.startTime),
      currentPeriodEnd: googleExpiryTime(args.purchase),
      cancelAtPeriodEnd:
        args.lifecycle === "cancelled_active" || googleCancelAtPeriodEnd(args.purchase),
      selectedSubjects: null,
    });
  } catch (err: any) {
    log.warn("google learner assignment reconcile failed", {
      learnerId: args.learnerId,
      err: err?.message ?? String(err),
    });
  }
}

/**
 * Acknowledge after the entitlement write when Play reports the purchase
 * unacknowledged. An ack failure NEVER fails the request — the ledger row
 * stays ack_state 'pending' and billing.google-ack-retry retries durably
 * (Google's revocation cliff is 3 days). Returns whether the purchase is
 * acknowledged NOW.
 */
async function acknowledgeAfterEntitlement(
  db: any,
  verifier: GoogleVerifier,
  args: {
    purchase: GoogleSubscriptionPurchaseV2;
    productId: string;
    purchaseToken: string;
    tenantId: string;
    userId: string | null;
  },
): Promise<boolean> {
  if (args.purchase.acknowledgementState === GOOGLE_ACK_STATE_ACKNOWLEDGED) return true;
  if (args.purchase.acknowledgementState !== GOOGLE_ACK_STATE_PENDING) return false;
  try {
    await verifier.acknowledge(args.productId, args.purchaseToken);
    await db
      .update(googlePlayTransactions)
      .set({
        ackState: "acknowledged",
        acknowledgedAt: new Date(),
        lastAckAttemptAt: new Date(),
      })
      .where(eq(googlePlayTransactions.purchaseToken, args.purchaseToken));
    googleAcknowledgements.increment(1, { outcome: "acked" });
    await emitBillingAudit(db, log, {
      eventType: "billing.google.acknowledged",
      tenantId: args.tenantId,
      userId: args.userId,
      resourceId: maskPurchaseToken(args.purchaseToken),
      details: { productId: args.productId },
    });
    return true;
  } catch (err: any) {
    googleAcknowledgements.increment(1, { outcome: "error" });
    log.warn("google acknowledge failed after entitlement write (retry job will pick it up)", {
      purchaseTokenSuffix: args.purchaseToken.slice(-8),
      productId: args.productId,
      err: err?.message ?? String(err),
    });
    await db
      .update(googlePlayTransactions)
      .set({ lastAckAttemptAt: new Date() })
      .where(eq(googlePlayTransactions.purchaseToken, args.purchaseToken));
    return false;
  }
}

/** Constant-time check of the optional RTDN shared-secret query param. */
function rtdnPushTokenOk(request: FastifyRequest): boolean {
  const expected = process.env.RTDN_PUSH_TOKEN;
  if (!expected) return true;
  const got = (request.query as Record<string, unknown> | undefined)?.token;
  if (typeof got !== "string" || got.length === 0) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface GooglePlayRouteOptions {
  /** Injectable verifier factory (tests); defaults to the real Play client. */
  verifierFactory?: GoogleVerifierFactory;
}

export function registerGooglePlayRoutes(
  app: FastifyInstance,
  db: any,
  opts: GooglePlayRouteOptions = {},
) {
  const verifierFactory: GoogleVerifierFactory = opts.verifierFactory ?? createGoogleVerifier;

  async function resolveVerifier(reply: FastifyReply): Promise<GoogleVerifier | null> {
    try {
      return await verifierFactory();
    } catch (err) {
      if (err instanceof GoogleNotConfiguredError) {
        // Fail closed exactly like the Apple rail: the rail is OFF, never
        // "verify-less".
        reply.code(503).send({ error: err.message });
        return null;
      }
      throw err;
    }
  }

  /**
   * Authenticated purchase verification. The Android client sends the
   * purchase token Google Play Billing returned; we verify it against the
   * Play Developer API, map the product onto the canonical plan, append the
   * ledger row, apply the entitlement, and only THEN acknowledge — in that
   * order. Any verification failure means NO write of any kind.
   */
  app.post("/api/billing/google/verify", { preHandler: requireAuth }, async (request, reply) => {
    const user = (request as any).user as JWTPayload;
    const body = (request.body ?? {}) as {
      tenantId?: string;
      planId?: string;
      learnerId?: string;
      purchaseToken?: string;
      productId?: string;
      termsAccepted?: boolean;
    };
    if (!body.tenantId || !body.planId || !body.purchaseToken || !body.productId) {
      return reply
        .code(400)
        .send({ error: "tenantId, planId, purchaseToken and productId are required" });
    }
    if (!isPlanId(body.planId) || !isSelfServePlan(body.planId)) {
      return reply
        .code(400)
        .send({ error: "planId must be a self-serve plan (pro or premium)" });
    }
    if (!ensureBillingAccess(user, body.tenantId, reply)) return;

    const verifier = await resolveVerifier(reply);
    if (!verifier) return;

    let purchase: GoogleSubscriptionPurchaseV2;
    try {
      purchase = await verifier.getSubscription(body.purchaseToken);
    } catch (err: any) {
      if (err instanceof GooglePurchaseInvalidError) {
        googleVerifications.increment(1, { outcome: "rejected" });
        log.warn("google verify: Play API rejected purchase token", {
          tenantId: body.tenantId,
          err: err.message,
        });
        // Fail closed with NO ledger/entitlement write of any kind.
        return reply
          .code(401)
          .send({ error: "Google Play purchase failed verification" });
      }
      // Transport/5xx from Play: an infrastructure failure is NEVER
      // converted into a rejection or a success — surface it.
      googleVerifications.increment(1, { outcome: "error" });
      throw err;
    }

    const serverLine = (purchase.lineItems ?? []).find((li) => li.productId === body.productId);
    if (!serverLine) {
      googleVerifications.increment(1, { outcome: "rejected" });
      return reply.code(422).send({
        error: `Verified purchase does not contain product "${body.productId}"`,
      });
    }
    const mappedPlan = getPlanForGoogleProductId(body.productId);
    if (!mappedPlan) {
      googleVerifications.increment(1, { outcome: "rejected" });
      return reply
        .code(422)
        .send({ error: `Unknown Google Play product "${body.productId}"` });
    }
    if (mappedPlan !== body.planId) {
      googleVerifications.increment(1, { outcome: "rejected" });
      return reply.code(422).send({
        error: `Product "${body.productId}" maps to the ${mappedPlan} plan, not ${body.planId}`,
      });
    }
    const lifecycle = mapGoogleStateToLifecycle(purchase);
    if (lifecycle === "expired" || lifecycle === "revoked" || lifecycle === "refunded") {
      googleVerifications.increment(1, { outcome: "rejected" });
      return reply
        .code(422)
        .send({ error: "This subscription has already expired or been revoked" });
    }

    // Cross-rail guard (mirrors Apple's, incl. the Apple-origin check).
    const tenantSub = await loadTenantSubscription(db, body.tenantId);
    const conflict = crossRailConflict(tenantSub);
    if (conflict) {
      googleVerifications.increment(1, { outcome: "conflict" });
      return reply.code(409).send({
        error:
          "This account already has an active subscription billed outside Google Play. Manage it where it was purchased before buying here.",
        plan: conflict.plan,
        provider: conflict.provider,
      });
    }

    // REPLAY / cross-tenant guard. Play purchase tokens are stable for the
    // life of a subscription, so the ledger row is the token's ONE binding.
    const priorLedger = await loadLedgerByToken(db, body.purchaseToken);
    if (priorLedger && priorLedger.tenantId !== body.tenantId) {
      googleVerifications.increment(1, { outcome: "cross_tenant_replay" });
      await emitBillingAudit(db, log, {
        eventType: "billing.google.replay_blocked",
        tenantId: body.tenantId,
        userId: user.sub,
        resourceId: maskPurchaseToken(body.purchaseToken),
        details: { boundTenantId: priorLedger.tenantId, productId: body.productId },
      });
      return reply.code(409).send({
        error:
          "This purchase is already registered to a different account. A purchase can only unlock the account it was verified for.",
        code: "cross_tenant_replay",
      });
    }

    // linkedPurchaseToken: this purchase REPLACED another (upgrade/downgrade
    // or resignup). Supersede the old ledger row and carry its attribution
    // forward when the client didn't name a learner.
    let learnerId = body.learnerId ?? null;
    let carriedUserId: string | null = null;
    if (purchase.linkedPurchaseToken) {
      const carried = await supersedeLinkedToken(
        db,
        purchase.linkedPurchaseToken,
        body.purchaseToken,
      );
      if (carried) {
        if (!learnerId) learnerId = carried.learnerId;
        carriedUserId = carried.userId;
      }
    }

    const duplicate = Boolean(priorLedger);
    if (!duplicate) {
      await insertGoogleLedgerRow(db, {
        tenantId: body.tenantId,
        userId: user.sub,
        learnerId,
        purchaseToken: body.purchaseToken,
        plan: mappedPlan,
        productId: body.productId,
        purchase,
        source: "verify",
      });
    } else {
      // Same-tenant replay: the binding is already recorded. Because the
      // token is the STABLE subscription identity (a re-verify after a
      // pending purchase settles reuses it), we still converge the mutable
      // state from the freshly verified payload — idempotently.
      if (!learnerId) learnerId = (priorLedger.learnerId as string | null) ?? null;
      await refreshLedgerState(db, body.purchaseToken, purchase);
    }

    const applied = await upsertGoogleSubscription(db, {
      tenantId: body.tenantId,
      userId: user.sub ?? carriedUserId,
      plan: mappedPlan,
      purchaseToken: body.purchaseToken,
      purchase,
      lifecycle,
      eventTime: new Date(),
    });

    // Server-side acknowledge AFTER the durable entitlement write; a
    // settled (non-pending) purchase must be acked within 3 days or Google
    // revokes it. Pending purchases have nothing to acknowledge yet.
    let acknowledged = false;
    if (lifecycle !== "pending_purchase") {
      acknowledged = await acknowledgeAfterEntitlement(db, verifier, {
        purchase,
        productId: body.productId,
        purchaseToken: body.purchaseToken,
        tenantId: body.tenantId,
        userId: user.sub,
      });
      await reconcileLearner(db, {
        learnerId,
        tenantId: body.tenantId,
        userId: user.sub,
        plan: mappedPlan,
        lifecycle,
        purchaseToken: body.purchaseToken,
        purchase,
      });
    }

    if (!duplicate) {
      await emitBillingAudit(db, log, {
        eventType: "billing.google.transaction_verified",
        tenantId: body.tenantId,
        userId: user.sub,
        resourceId: maskPurchaseToken(body.purchaseToken),
        details: {
          plan: mappedPlan,
          productId: body.productId,
          orderId: purchase.latestOrderId ?? null,
          learnerId,
          lifecycleStatus: lifecycle,
          linkedPurchaseToken: purchase.linkedPurchaseToken
            ? maskPurchaseToken(purchase.linkedPurchaseToken)
            : null,
          expiresAt: googleExpiryTime(purchase)?.toISOString() ?? null,
          termsAccepted: body.termsAccepted === true,
        },
      });
    }
    googleVerifications.increment(1, {
      outcome: duplicate ? "duplicate" : lifecycle === "pending_purchase" ? "pending" : "verified",
    });

    // Success ONLY after verification + durable ledger + entitlement write.
    return {
      verified: true,
      duplicate,
      pending: lifecycle === "pending_purchase",
      applied,
      tenantId: body.tenantId,
      plan: mappedPlan,
      status: lifecycleToStripeStatus(lifecycle),
      lifecycleStatus: lifecycle,
      learnerId,
      purchaseToken: maskPurchaseToken(body.purchaseToken),
      expiresAt: googleExpiryTime(purchase)?.toISOString() ?? null,
      acknowledged,
    };
  });

  /**
   * Restore purchases: the client sends the purchase tokens Play Billing
   * reports for the signed-in Google account; each is verified and
   * re-applied idempotently. Expired/unknown-product/pending entries are
   * skipped honestly (never granted); tokens bound to another tenant are
   * refused per-token. An empty result is NOT an error.
   */
  app.post("/api/billing/google/restore", { preHandler: requireAuth }, async (request, reply) => {
    const user = (request as any).user as JWTPayload;
    const body = (request.body ?? {}) as { tenantId?: string; purchaseTokens?: unknown };
    if (!body.tenantId || !Array.isArray(body.purchaseTokens)) {
      return reply
        .code(400)
        .send({ error: "tenantId and a purchaseTokens array are required" });
    }
    if (body.purchaseTokens.length > 25) {
      return reply.code(400).send({ error: "Too many tokens in one restore (max 25)" });
    }
    if (!ensureBillingAccess(user, body.tenantId, reply)) return;

    const verifier = await resolveVerifier(reply);
    if (!verifier) return;

    // Same cross-rail guard as verify.
    const tenantSub = await loadTenantSubscription(db, body.tenantId);
    const conflict = crossRailConflict(tenantSub);
    if (conflict) {
      return reply.code(409).send({
        error:
          "This account already has an active subscription billed outside Google Play. Manage it where it was purchased.",
        provider: conflict.provider,
      });
    }

    let restored = 0;
    let skipped = 0;
    let failed = 0;
    let latestPlan: PlanId | null = null;
    const verifiedTokens: string[] = [];

    for (const token of body.purchaseTokens) {
      if (typeof token !== "string" || !token) {
        failed++;
        continue;
      }
      let purchase: GoogleSubscriptionPurchaseV2;
      try {
        purchase = await verifier.getSubscription(token);
      } catch (err: any) {
        if (err instanceof GooglePurchaseInvalidError) {
          failed++;
          continue;
        }
        // Infra failure: surface it (the whole batch 500s and the client
        // retries) instead of mislabeling it a bad purchase.
        throw err;
      }
      const line = (purchase.lineItems ?? [])[0];
      const productId = line?.productId ?? null;
      const plan = getPlanForGoogleProductId(productId);
      const lifecycle = mapGoogleStateToLifecycle(purchase);
      if (
        !productId ||
        !plan ||
        lifecycle === "expired" ||
        lifecycle === "revoked" ||
        lifecycle === "refunded" ||
        lifecycle === "pending_purchase"
      ) {
        skipped++;
        continue;
      }
      const prior = await loadLedgerByToken(db, token);
      if (prior && prior.tenantId !== body.tenantId) {
        // Never re-attach someone else's purchase; refuse per-token.
        skipped++;
        await emitBillingAudit(db, log, {
          eventType: "billing.google.replay_blocked",
          tenantId: body.tenantId,
          userId: user.sub,
          resourceId: maskPurchaseToken(token),
          details: { boundTenantId: prior.tenantId, source: "restore" },
        });
        continue;
      }
      // Learner attribution comes from the purchase-time ledger row; a
      // restore never invents a learner mapping.
      const learnerId = (prior?.learnerId as string | null) ?? null;
      if (!prior) {
        await insertGoogleLedgerRow(db, {
          tenantId: body.tenantId,
          userId: user.sub,
          learnerId,
          purchaseToken: token,
          plan,
          productId,
          purchase,
          source: "restore",
        });
      } else {
        await refreshLedgerState(db, token, purchase);
      }
      await upsertGoogleSubscription(db, {
        tenantId: body.tenantId,
        userId: user.sub,
        plan,
        purchaseToken: token,
        purchase,
        lifecycle,
        eventTime: new Date(),
      });
      await acknowledgeAfterEntitlement(db, verifier, {
        purchase,
        productId,
        purchaseToken: token,
        tenantId: body.tenantId,
        userId: user.sub,
      });
      await reconcileLearner(db, {
        learnerId,
        tenantId: body.tenantId,
        userId: user.sub,
        plan,
        lifecycle,
        purchaseToken: token,
        purchase,
      });
      await emitBillingAudit(db, log, {
        eventType: "billing.google.transaction_restored",
        tenantId: body.tenantId,
        userId: user.sub,
        resourceId: maskPurchaseToken(token),
        details: { plan, productId, lifecycleStatus: lifecycle },
      });
      restored++;
      verifiedTokens.push(maskPurchaseToken(token));
      latestPlan = plan;
    }

    return {
      tenantId: body.tenantId,
      restored,
      skipped,
      failed,
      plan: latestPlan,
      verifiedTokens,
    };
  });

  /**
   * Real-Time Developer Notifications (Pub/Sub push). Unauthenticated by
   * protocol, like Apple notifications — authenticity comes from (a) the
   * optional RTDN_PUSH_TOKEN shared secret checked constant-time, and (b)
   * the fact that the pushed payload is only a POINTER: every notification
   * is re-verified against the Play API before ANY write.
   */
  app.post("/api/billing/google/rtdn", async (request, reply) => {
    if (!rtdnPushTokenOk(request)) {
      return reply.code(403).send({ error: "Invalid push token" });
    }
    const body = (request.body ?? {}) as {
      message?: { data?: unknown; messageId?: unknown; publishTime?: unknown };
      subscription?: unknown;
    };
    const data = body.message?.data;
    const messageId = body.message?.messageId;
    if (typeof data !== "string" || !data || typeof messageId !== "string" || !messageId) {
      return reply
        .code(400)
        .send({ error: "Pub/Sub push envelope with message.data and message.messageId required" });
    }

    let notification: any;
    try {
      notification = JSON.parse(Buffer.from(data, "base64").toString("utf8"));
    } catch {
      return reply.code(400).send({ error: "message.data is not base64-encoded JSON" });
    }

    const subNotif = notification?.subscriptionNotification;
    const voided = notification?.voidedPurchaseNotification;
    const isTest = Boolean(notification?.testNotification);
    const typeCode = Number(subNotif?.notificationType ?? NaN);
    const typeName = voided
      ? "VOIDED_PURCHASE"
      : isTest
        ? "TEST"
        : Number.isFinite(typeCode)
          ? rtdnTypeName(typeCode)
          : "MALFORMED";
    const eventTime = notification?.eventTimeMillis
      ? new Date(Number(notification.eventTimeMillis))
      : new Date();

    // Verifier availability is checked BEFORE the dedup insert: when the
    // rail is unconfigured we must answer 503 with NO write, otherwise the
    // dedup row would swallow the Pub/Sub redelivery after configuration.
    const verifier = await resolveVerifier(reply);
    if (!verifier) return; // 503 — Pub/Sub retries with backoff

    // Replay protection: the unique insert is the dedup signal (exactly the
    // stripe_webhook_events / apple_notification_events pattern).
    const inserted = await db
      .insert(googlePlayNotificationEvents)
      .values({
        messageId,
        notificationType: typeName,
        subscriptionId: subNotif?.subscriptionId ?? null,
        purchaseToken: subNotif?.purchaseToken ?? voided?.purchaseToken ?? null,
        version: typeof notification?.version === "string" ? notification.version : null,
        publishedAt:
          typeof body.message?.publishTime === "string"
            ? googleTimeToDate(body.message.publishTime)
            : null,
        eventTime,
      })
      .onConflictDoNothing({ target: googlePlayNotificationEvents.messageId })
      .returning({ messageId: googlePlayNotificationEvents.messageId });
    if (inserted.length === 0) {
      googleRtdnReceived.increment(1, { type: typeName, outcome: "duplicate" });
      return { received: true, type: typeName, duplicate: true };
    }

    try {
      const outcome = await handleRtdnNotification(db, verifier, {
        notification,
        typeCode,
        typeName,
        eventTime,
      });
      googleRtdnReceived.increment(1, { type: typeName, outcome });
      await db
        .update(googlePlayNotificationEvents)
        .set({ processedAt: new Date() })
        .where(eq(googlePlayNotificationEvents.messageId, messageId));
      return { received: true, type: typeName, outcome };
    } catch (err: any) {
      googleRtdnReceived.increment(1, { type: typeName, outcome: "error" });
      log.error("google rtdn handler failed", {
        messageId,
        type: typeName,
        err: err?.message ?? String(err),
      });
      await db
        .update(googlePlayNotificationEvents)
        .set({ error: err?.message ?? String(err) })
        .where(eq(googlePlayNotificationEvents.messageId, messageId));
      // 5xx → Pub/Sub redelivers; the dedup row is stamped with the error
      // so reconciliation can find stuck notifications.
      return reply.code(500).send({ error: "Notification handler failed" });
    }
  });

  /**
   * Apply one deduped RTDN. VERIFY-THEN-WRITE: the stored state comes from
   * a fresh purchases.subscriptionsv2.get, never from the pushed body — a
   * lying push cannot move local state. Every branch is idempotent
   * (unique-keyed ledger + staleness-guarded upsert), so redelivery after a
   * mid-flight crash converges instead of double-applying.
   */
  async function handleRtdnNotification(
    db2: any,
    verifier: GoogleVerifier,
    input: { notification: any; typeCode: number; typeName: string; eventTime: Date },
  ): Promise<"applied" | "revoked" | "recorded" | "unattributed" | "unknown_type"> {
    const { notification, typeCode, typeName, eventTime } = input;
    if (notification?.testNotification) return "recorded";

    const voided = notification?.voidedPurchaseNotification;
    const subNotif = notification?.subscriptionNotification;
    const purchaseToken: string | null =
      (typeof subNotif?.purchaseToken === "string" && subNotif.purchaseToken) ||
      (typeof voided?.purchaseToken === "string" && voided.purchaseToken) ||
      null;
    if (!purchaseToken) return "recorded";

    // REVOKED (12), VOIDED (20) and voidedPurchaseNotification force the
    // terminal override — the Play API reports these as plain EXPIRED.
    const override: SubscriptionLifecycleStatus | null = voided
      ? "refunded"
      : typeCode === 12
        ? "revoked"
        : typeCode === 20
          ? "refunded"
          : null;
    if (!voided && !Number.isFinite(typeCode)) return "recorded";
    if (!voided && !RTDN_TYPE_NAMES[typeCode]) {
      log.info("google rtdn: unhandled notification type acknowledged", { typeName });
      return "unknown_type";
    }

    // Attribute via the canonical subscription row first, then the ledger.
    const subRows = await db2
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.googlePurchaseToken, purchaseToken))
      .limit(1);
    const subRow = subRows[0] ?? null;
    const ledgerRow = await loadLedgerByToken(db2, purchaseToken);
    const tenantId: string | null = subRow?.tenantId ?? ledgerRow?.tenantId ?? null;
    const userId: string | null = subRow?.userId ?? ledgerRow?.userId ?? null;
    const learnerId: string | null = (ledgerRow?.learnerId as string | null) ?? null;
    if (!tenantId) {
      // A notification for a purchase we have never seen (e.g. made before
      // this endpoint existed, or verify hasn't arrived yet). Acknowledge —
      // never a fabricated 5xx; verify/restore will attach it later.
      log.warn("google rtdn: no local attribution for purchase token", {
        purchaseTokenSuffix: purchaseToken.slice(-8),
        typeName,
      });
      return "unattributed";
    }

    // VERIFY-THEN-WRITE: fetch canonical state. A token the API now rejects
    // is a dead purchase — only terminal transitions may proceed from that.
    let purchase: GoogleSubscriptionPurchaseV2;
    try {
      purchase = await verifier.getSubscription(purchaseToken);
    } catch (err: any) {
      if (err instanceof GooglePurchaseInvalidError) {
        purchase = { subscriptionState: "SUBSCRIPTION_STATE_EXPIRED", lineItems: [] };
      } else {
        throw err; // infra failure → 500 → Pub/Sub redelivers
      }
    }

    const lifecycle: SubscriptionLifecycleStatus =
      override ?? mapGoogleStateToLifecycle(purchase);
    const productId =
      (purchase.lineItems ?? [])[0]?.productId ??
      (typeof subNotif?.subscriptionId === "string" ? subNotif.subscriptionId : null) ??
      (ledgerRow?.productId as string | null) ??
      null;
    const plan: PlanId | null =
      getPlanForGoogleProductId(productId) ??
      (subRow
        ? normalizeStoredPlan(String(subRow.plan)).planId
        : ledgerRow
          ? normalizeStoredPlan(String(ledgerRow.plan)).planId
          : null);
    if (!plan) return "recorded";

    // Keep the ledger complete/fresh (insert-once keyed on the token).
    if (!ledgerRow && productId) {
      await insertGoogleLedgerRow(db2, {
        tenantId,
        userId,
        learnerId,
        purchaseToken,
        plan,
        productId,
        purchase,
        source: "rtdn",
      });
    } else if (ledgerRow) {
      await refreshLedgerState(db2, purchaseToken, purchase);
    }

    await upsertGoogleSubscription(db2, {
      tenantId,
      userId,
      plan,
      purchaseToken,
      purchase,
      lifecycle,
      eventTime,
    });

    // A purchase that settled via RTDN (e.g. PENDING → PURCHASED) still
    // needs the server-side acknowledge.
    if (
      productId &&
      lifecycle !== "pending_purchase" &&
      lifecycle !== "revoked" &&
      lifecycle !== "refunded" &&
      lifecycle !== "expired"
    ) {
      await acknowledgeAfterEntitlement(db2, verifier, {
        purchase,
        productId,
        purchaseToken,
        tenantId,
        userId,
      });
    }

    await reconcileLearner(db2, {
      learnerId,
      tenantId,
      userId,
      plan,
      lifecycle,
      purchaseToken,
      purchase,
    });

    const revoked = lifecycle === "revoked" || lifecycle === "refunded";
    await emitBillingAudit(db2, log, {
      eventType: revoked
        ? "billing.google.entitlement_revoked"
        : "billing.google.notification_applied",
      tenantId,
      userId,
      resourceId: maskPurchaseToken(purchaseToken),
      details: {
        notificationType: typeName,
        plan,
        lifecycleStatus: lifecycle,
        expiresAt: googleExpiryTime(purchase)?.toISOString() ?? null,
      },
    });
    return revoked ? "revoked" : "applied";
  }
}
