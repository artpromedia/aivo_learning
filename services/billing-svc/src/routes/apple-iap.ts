/**
 * Apple App Store IAP routes (Workstream 4 / PR3-P1-03) — the iOS StoreKit
 * purchase rail, converging onto the SAME canonical subscription/entitlement
 * rows the Stripe machinery maintains.
 *
 *   POST /api/billing/apple/verify         authenticated purchase verification
 *   POST /api/billing/apple/restore        authenticated restore ("Restore purchases")
 *   POST /api/billing/apple/notifications  App Store Server Notifications V2
 *
 * Every JWS is verified SERVER-SIDE with the official
 * @apple/app-store-server-library SignedDataVerifier (x5c chain up to Apple's
 * Root CA) before anything is trusted — the client's word is never the grant.
 * Success is returned ONLY after verification + a durable ledger row + the
 * entitlement write.
 *
 * Idempotency / replay protection:
 *   - `apple_transactions` is an immutable ledger unique on
 *     (originalTransactionId, transactionId): a replayed verify returns the
 *     recorded outcome and never double-applies.
 *   - `apple_notification_events` dedupes notifications on notificationUUID:
 *     a redelivery acknowledges 200 without re-processing.
 *   - `subscriptions.last_apple_signed_date` is the out-of-order guard
 *     (analog of last_stripe_event_at): older signedDates never regress state.
 *
 * The verifier is injected via `opts.verifierFactory` so unit tests exercise
 * the full route pipeline with a stub verifier while production uses
 * createAppleVerifier() (env + Apple root CAs, fail-closed).
 */
import { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { and, desc, eq, isNull } from "drizzle-orm";
import {
  verifyJWT,
  type JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
} from "@aivo/security";
import { subscriptions, appleTransactions, appleNotificationEvents } from "@aivo/db";
import { adminScopeAllows } from "../lib/tenant-scope.js";
import { authorizeEnrollment, hasEnrollmentPolicy, certificationRequestContext, withEnrollmentAuthorization, UnsupportedEnrollmentError } from "../lib/enrollment-qualification.js";
import {
  isAddOnId,
  isPlanId,
  isSelfServePlan,
  normalizeStoredPlan,
  type AddOnId,
  type PlanId,
  type SubscriptionLifecycleStatus,
} from "@aivo/billing-entitlements";
import { createLogger } from "@aivo/observability";
import {
  AppleNotConfiguredError,
  appleMsToDate,
  createAppleVerifier,
  getAddOnForAppleProductId,
  getPlanForAppleProductId,
  resolveAppleProduct,
  type AppleVerifier,
  type AppleVerifierFactory,
  type JWSTransactionDecodedPayload,
  type ResponseBodyV2DecodedPayload,
} from "../lib/apple.js";
import {
  addOnStatusFromAppleNotification,
  applyFocusAddonState,
  recordFocusAddonAudit,
  crossRailConflictMessage,
  findCrossRailAddonConflict,
  loadFocusAddonRowByIdentity,
} from "../lib/focus-addons.js";
import { reconcileLearnerAssignment, loadLearnerRow } from "../lib/learner-assignments.js";
import { emitBillingAudit } from "../lib/audit.js";
import { claimEvent, markApplied, markFailed } from "../lib/provider-inbox.js";
import { APPLE_INBOX } from "../lib/provider-inbox-rails.js";
import { setAppleReplayHook } from "../lib/replay-hooks.js";
import {
  appleVerifications,
  appleNotificationsReceived,
  subscriptionStateTransitions,
  lifecycleTransitions,
} from "../lib/metrics.js";
import { billingRouteLog } from "../lib/route-log.js";

const log = createLogger("billing-svc.apple-iap");

const BILLING_MANAGER_ROLES = new Set([
  "PARENT",
  "PLATFORM_ADMIN",
  "DISTRICT_ADMIN",
  "SCHOOL_ADMIN",
]);

/** Same bearer-JWT + active-role guard the other billing routes use (plans.ts).
 *  Exported for the Google Play rail (routes/google-play.ts) — one guard,
 *  one set of role rules, both store rails. */
export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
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

export function ensureBillingAccess(
  user: JWTPayload,
  tenantId: string,
  reply: FastifyReply,
): boolean {
  if (user.tenantId !== tenantId && !adminScopeAllows(user, tenantId)) {
    reply.status(403).send({ error: "Access denied" });
    return false;
  }
  if (!BILLING_MANAGER_ROLES.has(user.role)) {
    reply.status(403).send({ error: "Billing is only visible to the account owner" });
    return false;
  }
  return true;
}

/** Entitlement statuses the Apple rail writes (same vocabulary Stripe uses). */
export type AppleEntitlementStatus = "active" | "past_due" | "canceled";

export function mapAppleStatusToEnum(
  status: AppleEntitlementStatus,
): "ACTIVE" | "PAST_DUE" | "CANCELLED" {
  switch (status) {
    case "past_due":
      return "PAST_DUE";
    case "canceled":
      return "CANCELLED";
    default:
      return "ACTIVE";
  }
}

/**
 * Canonical lifecycle projection for the Apple rail (additive — the
 * stripeStatus writes below stay untouched). REFUND/REVOKE carry a
 * revocationDate on the verified transaction, which distinguishes a revoked
 * entitlement from a plain period-end expiry.
 */
export function mapAppleToLifecycle(
  status: AppleEntitlementStatus,
  cancelAtPeriodEnd: boolean,
  revoked: boolean,
): SubscriptionLifecycleStatus {
  if (revoked) return "revoked";
  switch (status) {
    case "past_due":
      // Apple billing retry (incl. grace, subtype GRACE_PERIOD) — the
      // access-keeping retry window.
      return "billing_retry";
    case "canceled":
      return "expired";
    default:
      return cancelAtPeriodEnd ? "cancelled_active" : "active";
  }
}

/** Money truth for the mirrored payment_status column (see paymentStatusFor). */
export function applePaymentStatusFor(status: AppleEntitlementStatus): string | null {
  switch (status) {
    case "active":
      return "paid";
    case "past_due":
      return "failed";
    default:
      return null;
  }
}

interface LedgerInsert {
  tenantId: string;
  userId: string | null;
  learnerId: string | null;
  plan: PlanId;
  decoded: JWSTransactionDecodedPayload;
  source: "verify" | "restore" | "notification";
}

/**
 * Append the immutable ledger row for a verified signed transaction.
 * Returns false when the (originalTransactionId, transactionId) pair was
 * already recorded — the replay/duplicate signal.
 */
async function insertLedgerRow(db: any, args: LedgerInsert): Promise<boolean> {
  const d = args.decoded;
  if (hasEnrollmentPolicy(db) && !d.revocationDate && (d.expiresDate ?? 0) > Date.now()) {
    await authorizeEnrollment(db, { operation: "provider-assignment", paymentProvider: "apple", tenantId: args.tenantId, learnerId: args.learnerId, planId: args.plan });
  }
  const inserted = await db
    .insert(appleTransactions)
    .values({
      tenantId: args.tenantId,
      userId: args.userId,
      learnerId: args.learnerId,
      originalTransactionId: d.originalTransactionId!,
      transactionId: d.transactionId!,
      productId: d.productId!,
      plan: args.plan,
      environment: String(d.environment ?? "unknown"),
      purchaseDate: appleMsToDate(d.purchaseDate),
      expiresDate: appleMsToDate(d.expiresDate),
      revocationDate: appleMsToDate(d.revocationDate),
      signedDate: appleMsToDate(d.signedDate),
      source: args.source,
      rawPayload: d as Record<string, unknown>,
    })
    .onConflictDoNothing({
      target: [appleTransactions.originalTransactionId, appleTransactions.transactionId],
    })
    .returning({ id: appleTransactions.id });
  return inserted.length > 0;
}

interface AppleSubscriptionUpsert {
  tenantId: string;
  userId: string | null;
  plan: PlanId;
  status: AppleEntitlementStatus;
  cancelAtPeriodEnd: boolean;
  decoded: JWSTransactionDecodedPayload;
}

/**
 * Converge the Apple subscription onto the canonical `subscriptions` row
 * (provider='apple', keyed by originalTransactionId). Idempotent and
 * out-of-order safe: an older signedDate never regresses newer state.
 * Returns whether a write was applied (false = stale skip / unattributable).
 */
async function upsertAppleSubscription(db: any, args: AppleSubscriptionUpsert): Promise<boolean> {
  const d = args.decoded;
  const originalTransactionId = d.originalTransactionId!;
  const signedDate = appleMsToDate(d.signedDate) ?? new Date();
  const existing = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.appleOriginalTransactionId, originalTransactionId))
    .limit(1);

  const lifecycleStatus = mapAppleToLifecycle(
    args.status,
    args.cancelAtPeriodEnd,
    Boolean(d.revocationDate),
  );
  const values = {
    plan: args.plan,
    // `stripe_status` is the provider-agnostic authoritative status the
    // entitlement readers consult (plans.ts normalizeStatus, learner
    // assignment fallback). Writing the same lowercase vocabulary here is
    // exactly how the two rails converge on one read path.
    stripeStatus: args.status,
    status: mapAppleStatusToEnum(args.status),
    // Canonical lifecycle enum (additive; the design-handoff status cards
    // switch on this value only).
    lifecycleStatus,
    paymentStatus: applePaymentStatusFor(args.status),
    cancelAtPeriodEnd: args.cancelAtPeriodEnd,
    currentPeriodStart: appleMsToDate(d.purchaseDate),
    currentPeriodEnd: appleMsToDate(d.expiresDate),
    canceledAt: appleMsToDate(d.revocationDate),
    lastAppleSignedDate: signedDate,
    updatedAt: new Date(),
  };

  if (existing.length > 0) {
    const prevSignedAt = existing[0].lastAppleSignedDate as Date | null;
    if (prevSignedAt && signedDate.getTime() < prevSignedAt.getTime()) {
      log.info("apple subscription upsert: ignoring stale signedDate", {
        originalTransactionId,
        signedDate: signedDate.toISOString(),
        prevSignedAt: prevSignedAt.toISOString(),
      });
      return false;
    }
    const prevStatus = (existing[0].stripeStatus as string | null) ?? "unknown";
    if (hasEnrollmentPolicy(db) && ["active", "trialing"].includes(args.status) && (!["active", "trialing"].includes(prevStatus) || existing[0].plan !== args.plan)) {
      const ledger = await loadLedgerAttribution(db, originalTransactionId);
      await authorizeEnrollment(db, { operation: "provider-assignment", paymentProvider: "apple", tenantId: existing[0].tenantId, learnerId: ledger?.learnerId ?? null, planId: args.plan });
    }
    if (prevStatus !== args.status) {
      subscriptionStateTransitions.increment(1, { from: prevStatus, to: args.status });
    }
    const prevLifecycle = (existing[0].lifecycleStatus as string | null) ?? "none";
    if (prevLifecycle !== lifecycleStatus) {
      lifecycleTransitions.increment(1, { from: prevLifecycle, to: lifecycleStatus });
    }
    await db.update(subscriptions).set(values).where(eq(subscriptions.id, existing[0].id));
    return true;
  }

  if (!args.tenantId || !args.userId) {
    log.warn("apple subscription upsert: no attribution for new row", { originalTransactionId });
    return false;
  }
  if (hasEnrollmentPolicy(db) && ["active", "trialing"].includes(args.status)) {
    const ledger = await loadLedgerAttribution(db, originalTransactionId);
    await authorizeEnrollment(db, { operation: "provider-assignment", paymentProvider: "apple", tenantId: args.tenantId, learnerId: ledger?.learnerId ?? null, planId: args.plan });
  }
  await db.insert(subscriptions).values({
    tenantId: args.tenantId,
    userId: args.userId,
    provider: "apple",
    appleOriginalTransactionId: originalTransactionId,
    ...values,
  });
  subscriptionStateTransitions.increment(1, { from: "none", to: args.status });
  return true;
}

/** Latest canonical subscription row for the tenant (Stripe or Apple). */
async function loadTenantSubscription(db: any, tenantId: string) {
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.tenantId, tenantId))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1);
  return rows[0] ?? null;
}

/** Earliest ledger row for an Apple subscription — purchase-time attribution. */
async function loadLedgerAttribution(db: any, originalTransactionId: string) {
  const rows = await db
    .select()
    .from(appleTransactions)
    .where(eq(appleTransactions.originalTransactionId, originalTransactionId))
    .orderBy(appleTransactions.createdAt)
    .limit(1);
  return rows[0] ?? null;
}

async function reconcileLearner(
  db: any,
  args: {
    learnerId: string | null;
    tenantId: string | null;
    userId: string | null;
    plan: PlanId;
    status: AppleEntitlementStatus;
    cancelAtPeriodEnd: boolean;
    decoded: JWSTransactionDecodedPayload;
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
      // the Apple rail feeds the SAME per-learner assignment pipeline.
      stripeStatus: args.status,
      subscriptionItemId: args.decoded.originalTransactionId ?? null,
      currentPeriodStart: appleMsToDate(args.decoded.purchaseDate),
      currentPeriodEnd: appleMsToDate(args.decoded.expiresDate),
      cancelAtPeriodEnd: args.cancelAtPeriodEnd,
      selectedSubjects: null,
      // The verified store product is the purchase record: it names the
      // offer version the family bought, whatever is on sale now.
      offerVersion: resolveAppleProduct(args.decoded.productId)?.offerVersion ?? null,
    });
  } catch (err: any) {
    log.warn("apple learner assignment reconcile failed", {
      learnerId: args.learnerId,
      err: err?.message ?? String(err),
    });
    if (hasEnrollmentPolicy(db)) throw err;
  }
}

export interface AppleIapRouteOptions {
  /** Injectable verifier factory (tests); defaults to the real Apple verifier. */
  verifierFactory?: AppleVerifierFactory;
}

export function registerAppleIapRoutes(
  app: FastifyInstance,
  db: any,
  opts: AppleIapRouteOptions = {},
) {
  const verifierFactory: AppleVerifierFactory = opts.verifierFactory ?? createAppleVerifier;

  async function resolveVerifier(reply: FastifyReply): Promise<AppleVerifier | null> {
    try {
      return await verifierFactory();
    } catch (err) {
      if (err instanceof AppleNotConfiguredError) {
        reply.code(503).send({ error: err.message });
        return null;
      }
      throw err;
    }
  }

  // R15: publish the Apple replay dispatcher for the scheduled inbox-replay
  // job. Replay NEVER trusts stored bytes: the stored signedPayload is
  // re-verified through the same cert-chain verifier as the live webhook
  // before any application. Rows without a stored payload (recorded before
  // the column existed) stay unrecoverable-by-replay — reconciliation's.
  setAppleReplayHook(async (db2, row) => {
    const signedPayload = typeof row.signedPayload === "string" ? row.signedPayload : null;
    if (!signedPayload) return "unrecoverable";
    let verifier: AppleVerifier;
    try {
      verifier = await verifierFactory();
    } catch (err) {
      if (err instanceof AppleNotConfiguredError) return "unrecoverable";
      throw err;
    }
    let payload: ResponseBodyV2DecodedPayload;
    try {
      payload = await verifier.verifyAndDecodeNotification(signedPayload);
    } catch {
      // A payload that no longer verifies must never be applied.
      return "unrecoverable";
    }
    await handleAppleNotification(db2, verifier, payload);
    return "replayed";
  });

  /**
   * Authenticated purchase verification. The mobile client sends the raw
   * signed transaction (JWS) it got from StoreKit; we verify it against
   * Apple's cert chain, map the product onto the canonical plan, append the
   * immutable ledger row, and apply the entitlement — in that order. Any
   * verification failure means NO write of any kind.
   */
  app.post("/api/billing/apple/verify", { preHandler: requireAuth }, async (request, reply) => {
    const user = (request as any).user as JWTPayload;
    const body = (request.body ?? {}) as {
      tenantId?: string;
      planId?: string;
      addOnId?: string;
      learnerId?: string;
      signedTransaction?: string;
    };
    if (!body.tenantId || !body.signedTransaction || (!body.planId && !body.addOnId)) {
      return reply
        .code(400)
        .send({ error: "tenantId, signedTransaction and planId or addOnId are required" });
    }
    if (body.planId && body.addOnId) {
      return reply
        .code(400)
        .send({ error: "Send either planId (base plan) or addOnId (add-on), not both" });
    }
    if (body.planId && (!isPlanId(body.planId) || !isSelfServePlan(body.planId))) {
      // An add-on id in the planId field is rejected here too: "focus" is
      // never a PlanId and must never enter the plan pipeline.
      return reply
        .code(400)
        .send({ error: "planId must be a self-serve plan (pro or premium)" });
    }
    if (body.addOnId && !isAddOnId(body.addOnId)) {
      return reply.code(400).send({ error: `Unknown addOnId "${body.addOnId}"` });
    }
    if (body.addOnId && !body.learnerId) {
      // Add-ons are strictly per learner — there is no tenant-level Focus.
      return reply.code(400).send({ error: "learnerId is required for an add-on purchase" });
    }
    if (!ensureBillingAccess(user, body.tenantId, reply)) return;

    const verifier = await resolveVerifier(reply);
    if (!verifier) return;

    let decoded: JWSTransactionDecodedPayload;
    try {
      decoded = await verifier.verifyAndDecodeTransaction(body.signedTransaction);
    } catch (err: any) {
      appleVerifications.increment(1, { outcome: "rejected" });
      log.warn("apple verify: signed transaction failed verification", {
        tenantId: body.tenantId,
        err: err?.message ?? String(err),
      });
      // Fail closed with NO ledger/entitlement write of any kind.
      return reply
        .code(401)
        .send({ error: "Apple signed transaction failed verification" });
    }

    if (!decoded?.originalTransactionId || !decoded.transactionId || !decoded.productId) {
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply
        .code(422)
        .send({ error: "Verified payload is missing its transaction identity" });
    }
    // SERVER-authoritative product resolution: a product either maps to a
    // base PLAN or to an ADD-ON — never both, never guessed. The client's
    // claimed planId/addOnId must agree with the verified productId.
    const mappedAddOn = getAddOnForAppleProductId(decoded.productId);
    const mappedPlan = getPlanForAppleProductId(decoded.productId);
    if (!mappedPlan && !mappedAddOn) {
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply
        .code(422)
        .send({ error: `Unknown App Store product "${decoded.productId}"` });
    }
    if (body.planId && !mappedPlan) {
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply.code(422).send({
        error: `Product "${decoded.productId}" is the ${mappedAddOn} add-on, not a base plan`,
      });
    }
    if (body.addOnId && !mappedAddOn) {
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply.code(422).send({
        error: `Product "${decoded.productId}" is a base plan, not an add-on`,
      });
    }
    if (mappedPlan && body.planId && mappedPlan !== body.planId) {
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply.code(422).send({
        error: `Product "${decoded.productId}" maps to the ${mappedPlan} plan, not ${body.planId}`,
      });
    }
    if (mappedAddOn && body.addOnId && mappedAddOn !== body.addOnId) {
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply.code(422).send({
        error: `Product "${decoded.productId}" maps to the ${mappedAddOn} add-on, not ${body.addOnId}`,
      });
    }
    if (decoded.revocationDate) {
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply
        .code(422)
        .send({ error: "This transaction has been refunded or revoked by Apple" });
    }
    const expiresDate = appleMsToDate(decoded.expiresDate);
    if (expiresDate && expiresDate.getTime() < Date.now()) {
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply.code(422).send({ error: "This subscription has already expired" });
    }

    // ── ADD-ON verification (AIVO Focus): its own domain, never the plan
    // pipeline, never `subscriptions` / `apple_transactions` plan rows. ──
    const certification = certificationRequestContext(user, request.headers, "provider-assignment");
    if (certification.certificationToken && decoded.environment !== "Production") throw new UnsupportedEnrollmentError();
    if (mappedAddOn) {
      const learnerId = body.learnerId!;
      await authorizeEnrollment(db, { operation: "provider-assignment", paymentProvider: "apple", tenantId: body.tenantId, learnerId, planId: mappedAddOn, ...certification });
      const learner = await loadLearnerRow(db, learnerId);
      if (!learner || learner.tenantId !== body.tenantId) {
        appleVerifications.increment(1, { outcome: "rejected" });
        return reply
          .code(422)
          .send({ error: "learnerId does not belong to this tenant" });
      }
      // Replay protection: one originalTransactionId, one binding, forever.
      const bound = await loadFocusAddonRowByIdentity(
        db,
        "appleOriginalTransactionId",
        decoded.originalTransactionId,
      );
      if (bound && (bound.tenantId !== body.tenantId || bound.learnerId !== learnerId)) {
        appleVerifications.increment(1, { outcome: "conflict" });
        await recordFocusAddonAudit(db, {
          eventType: "billing.focus.replay_blocked",
          tenantId: body.tenantId,
          userId: user.sub,
          resourceId: decoded.originalTransactionId,
          details: { addOnId: mappedAddOn, boundTenantId: bound.tenantId },
        });
        return reply.code(409).send({
          error:
            "This purchase is already registered to a different account or learner. A purchase can only unlock what it was verified for.",
          code: "cross_tenant_replay",
        });
      }
      // Cross-rail guard: one live paid Focus per learner across ALL rails.
      const conflict = await findCrossRailAddonConflict(
        db,
        body.tenantId,
        learnerId,
        mappedAddOn,
        "apple",
      );
      if (conflict) {
        appleVerifications.increment(1, { outcome: "conflict" });
        await recordFocusAddonAudit(db, {
          eventType: "billing.focus.cross_origin_blocked",
          tenantId: body.tenantId,
          userId: user.sub,
          resourceId: learnerId,
          details: { addOnId: mappedAddOn, managedOn: conflict.managedOn, attemptedOn: "apple" },
        });
        return reply.code(409).send({
          error: crossRailConflictMessage(conflict.managedOn),
          code: conflict.code,
          managedOn: conflict.managedOn,
        });
      }
      const duplicate = Boolean(bound);
      const result = await applyFocusAddonState(db, {
        tenantId: body.tenantId,
        learnerId,
        accountOwnerId: user.sub,
        addOnId: mappedAddOn,
        provider: "apple",
        status: "active",
        identity: {
          column: "appleOriginalTransactionId",
          value: decoded.originalTransactionId,
        },
        productId: decoded.productId,
        currentPeriodStart: appleMsToDate(decoded.purchaseDate),
        currentPeriodEnd: expiresDate,
        cancelAtPeriodEnd: false,
        eventTime: appleMsToDate(decoded.signedDate) ?? new Date(),
        eventPayload: { transactionId: decoded.transactionId, via: "verify" },
      });
      await recordFocusAddonAudit(db, {
        eventType: "billing.focus.addon_verified",
        tenantId: body.tenantId,
        userId: user.sub,
        resourceId: decoded.originalTransactionId,
        details: {
          addOnId: mappedAddOn,
          productId: decoded.productId,
          transactionId: decoded.transactionId,
          learnerId,
          environment: String(decoded.environment ?? "unknown"),
          expiresAt: expiresDate?.toISOString() ?? null,
        },
      });
      appleVerifications.increment(1, { outcome: duplicate ? "duplicate" : "verified" });
      // Success ONLY after verification + the durable entitlement write.
      return {
        verified: true,
        duplicate,
        applied: result.applied,
        tenantId: body.tenantId,
        addOnId: mappedAddOn,
        learnerId,
        status: (result.row?.status as string) ?? "active",
        transactionId: decoded.transactionId,
        originalTransactionId: decoded.originalTransactionId,
        expiresAt: expiresDate?.toISOString() ?? null,
      };
    }

    if (!mappedPlan) {
      // Unreachable (the add-on branch returned above; unknown products
      // 422'd earlier) — kept as a type-narrowing fail-closed guard.
      appleVerifications.increment(1, { outcome: "rejected" });
      return reply
        .code(422)
        .send({ error: `Unknown App Store product "${decoded.productId}"` });
    }

    // Cross-rail guard: a tenant with a live Stripe subscription must not
    // double-subscribe through the App Store — states would diverge and the
    // parent would pay twice. Clear 409 instead.
    const tenantSub = await loadTenantSubscription(db, body.tenantId);
    if (tenantSub && tenantSub.stripeSubscriptionId && tenantSub.provider !== "apple") {
      const s = String(tenantSub.stripeStatus ?? "").toLowerCase();
      if (s === "active" || s === "trialing" || s === "past_due") {
        appleVerifications.increment(1, { outcome: "conflict" });
        return reply.code(409).send({
          error:
            "This account already has an active subscription billed outside the App Store. Manage it from aivo on the web before purchasing here.",
          plan: normalizeStoredPlan(String(tenantSub.plan ?? "")).planId,
          provider: "stripe",
        });
      }
    }

    const learnerId = body.learnerId ?? null;
    const verifiedBody = Object.freeze({ ...body, tenantId: body.tenantId });
    const verifiedTransaction = Object.freeze({ ...decoded, originalTransactionId: decoded.originalTransactionId, transactionId: decoded.transactionId, productId: decoded.productId });
    return withEnrollmentAuthorization(db, { operation: "provider-assignment", tenantId: body.tenantId, learnerId, planId: mappedPlan, ...certification }, async (db) => {
    const body = verifiedBody, decoded = verifiedTransaction;
    const freshLedgerRow = await insertLedgerRow(db, {
      tenantId: body.tenantId,
      userId: user.sub,
      learnerId,
      plan: mappedPlan,
      decoded,
      source: "verify",
    });
    if (!freshLedgerRow) {
      // Replay of an already-recorded transaction: return the RECORDED
      // outcome; the entitlement is never applied a second time.
      appleVerifications.increment(1, { outcome: "duplicate" });
      const rows = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.appleOriginalTransactionId, decoded.originalTransactionId))
        .limit(1);
      const recorded = rows[0] ?? null;
      return {
        verified: true,
        duplicate: true,
        tenantId: body.tenantId,
        plan: recorded ? normalizeStoredPlan(String(recorded.plan)).planId : mappedPlan,
        status: (recorded?.stripeStatus as string | null) ?? "active",
        transactionId: decoded.transactionId,
        originalTransactionId: decoded.originalTransactionId,
        expiresAt: expiresDate?.toISOString() ?? null,
      };
    }

    await upsertAppleSubscription(db, {
      tenantId: body.tenantId,
      userId: user.sub,
      plan: mappedPlan,
      status: "active",
      cancelAtPeriodEnd: false,
      decoded,
    });
    await reconcileLearner(db, {
      learnerId,
      tenantId: body.tenantId,
      userId: user.sub,
      plan: mappedPlan,
      status: "active",
      cancelAtPeriodEnd: false,
      decoded,
    });
    await emitBillingAudit(db, log, {
      eventType: "billing.apple.transaction_verified",
      tenantId: body.tenantId,
      userId: user.sub,
      resourceId: decoded.originalTransactionId,
      details: {
        plan: mappedPlan,
        productId: decoded.productId,
        transactionId: decoded.transactionId,
        learnerId,
        environment: String(decoded.environment ?? "unknown"),
        expiresAt: expiresDate?.toISOString() ?? null,
      },
    });
    appleVerifications.increment(1, { outcome: "verified" });

    // Success ONLY after verification + durable ledger + entitlement write.
    return {
      verified: true,
      duplicate: false,
      tenantId: body.tenantId,
      plan: mappedPlan,
      status: "active",
      learnerId,
      transactionId: decoded.transactionId,
      originalTransactionId: decoded.originalTransactionId,
      expiresAt: expiresDate?.toISOString() ?? null,
    };
    });
  });

  /**
   * Restore purchases: the client sends the signed transactions StoreKit
   * reports for the signed-in Apple ID; each is verified and re-applied
   * idempotently. Expired/revoked/unknown-product entries are skipped
   * honestly (never granted), invalid JWS are counted as failed.
   */
  app.post("/api/billing/apple/restore", { preHandler: requireAuth }, async (request, reply) => {
    const user = (request as any).user as JWTPayload;
    const body = (request.body ?? {}) as { tenantId?: string; signedTransactions?: unknown };
    if (!body.tenantId || !Array.isArray(body.signedTransactions) || body.signedTransactions.length === 0) {
      return reply
        .code(400)
        .send({ error: "tenantId and a non-empty signedTransactions array are required" });
    }
    if (body.signedTransactions.length > 25) {
      return reply.code(400).send({ error: "Too many transactions in one restore (max 25)" });
    }
    if (!ensureBillingAccess(user, body.tenantId, reply)) return;

    const verifier = await resolveVerifier(reply);
    if (!verifier) return;

    // Same cross-rail guard as verify.
    const tenantSub = await loadTenantSubscription(db, body.tenantId);
    if (tenantSub && tenantSub.stripeSubscriptionId && tenantSub.provider !== "apple") {
      const s = String(tenantSub.stripeStatus ?? "").toLowerCase();
      if (s === "active" || s === "trialing" || s === "past_due") {
        return reply.code(409).send({
          error:
            "This account already has an active subscription billed outside the App Store. Manage it from aivo on the web.",
          provider: "stripe",
        });
      }
    }

    let restored = 0;
    let skipped = 0;
    let failed = 0;
    let latestPlan: PlanId | null = null;
    // The client may acknowledge only transactions that completed this
    // server-verification pipeline. Returning transaction identities avoids
    // finishing revoked, expired, unknown-product, or invalid purchases.
    const verifiedTransactionIds: string[] = [];

    for (const jws of body.signedTransactions) {
      if (typeof jws !== "string" || !jws) {
        failed++;
        continue;
      }
      let decoded: JWSTransactionDecodedPayload;
      try {
        decoded = await verifier.verifyAndDecodeTransaction(jws);
      } catch {
        failed++;
        continue;
      }
      if (!decoded?.originalTransactionId || !decoded.transactionId || !decoded.productId) {
        failed++;
        continue;
      }
      const expiresDate = appleMsToDate(decoded.expiresDate);
      // ADD-ON restore (AIVO Focus): SAME-ORIGIN re-link only. Attribution
      // (tenant + learner) comes from the purchase-time binding — a restore
      // never invents a learner mapping, and a transaction bound to another
      // tenant is never re-attached.
      const restoreAddOn = getAddOnForAppleProductId(decoded.productId);
      if (restoreAddOn) {
        if (decoded.revocationDate || (expiresDate && expiresDate.getTime() < Date.now())) {
          skipped++;
          continue;
        }
        const bound = await loadFocusAddonRowByIdentity(
          db,
          "appleOriginalTransactionId",
          decoded.originalTransactionId,
        );
        if (!bound) {
          // Never verified here → no learner attribution exists. Skipped
          // honestly; the purchase flow (verify with learnerId) attaches it.
          skipped++;
          continue;
        }
        if (bound.tenantId !== body.tenantId) {
          skipped++;
          await recordFocusAddonAudit(db, {
            eventType: "billing.focus.replay_blocked",
            tenantId: body.tenantId,
            userId: user.sub,
            resourceId: decoded.originalTransactionId,
            details: { addOnId: restoreAddOn, boundTenantId: bound.tenantId, source: "restore" },
          });
          continue;
        }
        await applyFocusAddonState(db, {
          tenantId: bound.tenantId,
          learnerId: bound.learnerId,
          accountOwnerId: bound.accountOwnerId ?? user.sub,
          addOnId: restoreAddOn,
          provider: "apple",
          status: "active",
          identity: {
            column: "appleOriginalTransactionId",
            value: decoded.originalTransactionId,
          },
          productId: decoded.productId,
          currentPeriodStart: appleMsToDate(decoded.purchaseDate),
          currentPeriodEnd: expiresDate,
          cancelAtPeriodEnd: Boolean(bound.cancelAtPeriodEnd),
          eventTime: appleMsToDate(decoded.signedDate) ?? new Date(),
          eventPayload: { transactionId: decoded.transactionId, via: "restore" },
        });
        await recordFocusAddonAudit(db, {
          eventType: "billing.focus.addon_restored",
          tenantId: bound.tenantId,
          userId: user.sub,
          resourceId: decoded.originalTransactionId,
          details: {
            addOnId: restoreAddOn,
            productId: decoded.productId,
            transactionId: decoded.transactionId,
            learnerId: bound.learnerId,
          },
        });
        restored++;
        verifiedTransactionIds.push(decoded.transactionId);
        continue;
      }
      const plan = getPlanForAppleProductId(decoded.productId);
      if (
        !plan ||
        decoded.revocationDate ||
        (expiresDate && expiresDate.getTime() < Date.now())
      ) {
        skipped++;
        continue;
      }
      // Learner attribution comes from the purchase-time ledger row; a
      // restore never invents a learner mapping.
      const prior = await loadLedgerAttribution(db, decoded.originalTransactionId);
      const learnerId = (prior?.learnerId as string | null) ?? null;
      await insertLedgerRow(db, {
        tenantId: body.tenantId,
        userId: user.sub,
        learnerId,
        plan,
        decoded,
        source: "restore",
      });
      // Re-applying the same state is idempotent (staleness-guarded), so a
      // restore of an already-active subscription converges without churn.
      await upsertAppleSubscription(db, {
        tenantId: body.tenantId,
        userId: user.sub,
        plan,
        status: "active",
        cancelAtPeriodEnd: false,
        decoded,
      });
      await reconcileLearner(db, {
        learnerId,
        tenantId: body.tenantId,
        userId: user.sub,
        plan,
        status: "active",
        cancelAtPeriodEnd: false,
        decoded,
      });
      await emitBillingAudit(db, log, {
        eventType: "billing.apple.transaction_restored",
        tenantId: body.tenantId,
        userId: user.sub,
        resourceId: decoded.originalTransactionId,
        details: { plan, productId: decoded.productId, transactionId: decoded.transactionId },
      });
      restored++;
      verifiedTransactionIds.push(decoded.transactionId);
      latestPlan = plan;
    }

    return {
      tenantId: body.tenantId,
      restored,
      skipped,
      failed,
      plan: latestPlan,
      verifiedTransactionIds,
    };
  });

  /**
   * App Store Server Notifications V2. Unauthenticated by protocol — the
   * authenticity check IS the signedPayload JWS verification (Apple cert
   * chain), the analog of Stripe's constructEvent. Replays dedupe on
   * notificationUUID; unknown types are recorded and acknowledged.
   */
  app.post("/api/billing/apple/notifications", async (request, reply) => {
    const body = (request.body ?? {}) as { signedPayload?: unknown };
    if (typeof body.signedPayload !== "string" || !body.signedPayload) {
      return reply.code(400).send({ error: "signedPayload required" });
    }

    const verifier = await resolveVerifier(reply);
    if (!verifier) return; // 503 — Apple retries with backoff

    let payload: ResponseBodyV2DecodedPayload;
    try {
      payload = await verifier.verifyAndDecodeNotification(body.signedPayload);
    } catch (err: any) {
      log.warn("apple notifications: signedPayload failed verification", {
        err: err?.message ?? String(err),
      });
      return reply.code(401).send({ error: "signedPayload failed verification" });
    }

    const notificationType = String(payload.notificationType ?? "");
    const subtype = payload.subtype ? String(payload.subtype) : null;
    const notificationUUID = payload.notificationUUID;
    if (!notificationUUID) {
      return reply.code(422).send({ error: "Verified payload missing notificationUUID" });
    }

    // GL-F04: durable inbox CLAIM, not a bare dedup insert. The pre-fix code
    // acknowledged every redelivery whose notificationUUID already existed —
    // including one whose handler had failed and one whose process died right
    // after the insert — so a failed Apple notification was acknowledged
    // forever and never retried.
    let claim;
    try {
      claim = await claimEvent(db, APPLE_INBOX, notificationUUID, {
        notificationUUID,
        notificationType,
        subtype,
        signedDate: appleMsToDate(payload.signedDate),
        // R15: the Apple-signed JWS, stored VERIFIED-AS-DELIVERED so the
        // replay job can re-verify and re-apply this row after Apple stops
        // redelivering. Replay never trusts the stored bytes: it runs them
        // through the same cert-chain verifier as this webhook.
        signedPayload: body.signedPayload,
      });
      // A redelivery of a pre-existing row conflicts on insert and keeps the
      // old columns — backfill the payload for rows recorded before it was
      // stored, so they become replayable too. Best-effort: a failed
      // backfill must never fail the claim it rides on.
      try {
        await db
          .update(appleNotificationEvents)
          .set({ signedPayload: body.signedPayload })
          .where(
            and(
              eq(appleNotificationEvents.notificationUUID, notificationUUID),
              isNull(appleNotificationEvents.signedPayload),
            ),
          );
      } catch {
        // Ignored — the stored-at-claim payload path already covers new rows.
      }
    } catch (err: any) {
      log.error("apple notification inbox claim failed", {
        notificationUUID,
        err: err?.message ?? String(err),
      });
      // No durable claim → no guarantee. Ask Apple to redeliver rather than
      // apply an unrecorded effect.
      return reply.code(503).send({ error: "Notification inbox unavailable — retry" });
    }

    if (claim.decision === "already_applied") {
      appleNotificationsReceived.increment(1, { type: notificationType, outcome: "duplicate" });
      return { received: true, type: notificationType, duplicate: true };
    }
    if (claim.decision === "in_progress") {
      appleNotificationsReceived.increment(1, { type: notificationType, outcome: "duplicate" });
      return reply
        .code(409)
        .send({ error: "Notification is being processed by another worker — retry" });
    }
    if (claim.decision === "dead_letter") {
      log.error("apple notification is dead-lettered — operator action required", {
        notificationUUID,
        notificationType,
        attempts: claim.attempt,
      });
      return { received: true, type: notificationType, deadLettered: true };
    }

    try {
      const outcome = await handleAppleNotification(db, verifier, payload);
      appleNotificationsReceived.increment(1, { type: notificationType, outcome });
      const recorded = await markApplied(
        db,
        APPLE_INBOX,
        notificationUUID,
        claim.leaseOwner,
      );
      if (!recorded) {
        log.warn("apple notification applied but the inbox lease had been reassigned", {
          notificationUUID,
          notificationType,
        });
      }
      return { received: true, type: notificationType, outcome };
    } catch (err: any) {
      appleNotificationsReceived.increment(1, { type: notificationType, outcome: "error" });
      log.error("apple notification handler failed", {
        notificationUUID,
        notificationType,
        attempt: claim.attempt,
        err: err?.message ?? String(err),
      });
      const failure = await markFailed(
        db,
        APPLE_INBOX,
        notificationUUID,
        claim.leaseOwner,
        err,
        claim.attempt,
      );
      // 5xx → Apple redelivers, AND the row is now `retryable`, so the
      // replay job recovers it even if Apple stops retrying first.
      return reply.code(500).send({
        error: "Notification handler failed",
        inbox: failure.status,
        attempt: failure.attempt,
      });
    }
  });

  /**
   * Apply one verified notification. Every branch is idempotent (ledger
   * insert-once + staleness-guarded subscription upsert), so redelivery
   * after a mid-flight crash converges instead of double-applying.
   */
  async function handleAppleNotification(
    db2: any,
    verifier: AppleVerifier,
    payload: ResponseBodyV2DecodedPayload,
  ): Promise<"applied" | "revoked" | "recorded" | "unknown_type" | "unattributed"> {
    const notificationType = String(payload.notificationType ?? "");
    const subtype = payload.subtype ? String(payload.subtype) : null;
    const data = payload.data;

    // Notifications with no transaction payload (TEST, EXTERNAL_PURCHASE_TOKEN,
    // ...) carry nothing to apply — record + acknowledge.
    if (!data?.signedTransactionInfo) return "recorded";

    // The inner transaction/renewal JWS are verified with the same cert-chain
    // rigor as the envelope. A tampered inner payload throws → 500 → retry.
    const txn = await verifier.verifyAndDecodeTransaction(data.signedTransactionInfo);
    const renewal = data.signedRenewalInfo
      ? await verifier.verifyAndDecodeRenewalInfo(data.signedRenewalInfo).catch(() => null)
      : null;
    if (!txn?.originalTransactionId || !txn.transactionId) return "recorded";

    // ADD-ON notifications (AIVO Focus) route to the add-on domain and must
    // NEVER reach the plan attribution below — the stored-plan
    // normalization there would grandfather an unknown value onto premium.
    const notificationAddOn = getAddOnForAppleProductId(txn.productId);
    if (notificationAddOn) {
      return handleAppleFocusNotification(db2, {
        notificationType,
        subtype,
        addOnId: notificationAddOn,
        txn,
        renewal,
      });
    }

    // Attribute to a tenant via the canonical subscription row first, then
    // the purchase-time ledger. A notification for a subscription we have
    // never seen is recorded + acknowledged (Apple sends these e.g. for
    // purchases made before this endpoint existed) — never a fabricated 5xx.
    const subRows = await db2
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.appleOriginalTransactionId, txn.originalTransactionId))
      .limit(1);
    const subRow = subRows[0] ?? null;
    const ledgerRow = await loadLedgerAttribution(db2, txn.originalTransactionId);
    const tenantId: string | null = subRow?.tenantId ?? ledgerRow?.tenantId ?? null;
    const userId: string | null = subRow?.userId ?? ledgerRow?.userId ?? null;
    const learnerId: string | null = (ledgerRow?.learnerId as string | null) ?? null;
    if (!tenantId) {
      log.warn("apple notification: no local attribution for subscription", {
        originalTransactionId: txn.originalTransactionId,
        notificationType,
      });
      return "unattributed";
    }

    const mappedPlan: PlanId | null =
      getPlanForAppleProductId(txn.productId) ??
      (subRow
        ? normalizeStoredPlan(String(subRow.plan)).planId
        : ledgerRow
          ? normalizeStoredPlan(String(ledgerRow.plan)).planId
          : null);
    if (!mappedPlan) return "recorded";
    const plan: PlanId = mappedPlan;

    // autoRenewStatus: 1 = will renew, 0 = auto-renew off (cancel at period end).
    const cancelAtPeriodEnd = renewal
      ? Number(renewal.autoRenewStatus ?? 1) === 0
      : Boolean(subRow?.cancelAtPeriodEnd);

    let status: AppleEntitlementStatus;
    let revoked = false;
    switch (notificationType) {
      case "SUBSCRIBED":
      case "DID_RENEW":
      case "OFFER_REDEEMED":
        // New/renewed period → extend: currentPeriodEnd = new expiresDate.
        status = "active";
        break;
      case "DID_CHANGE_RENEWAL_STATUS":
      case "DID_CHANGE_RENEWAL_PREF": {
        // Renewal preference changes don't end the current period; state
        // stays whatever the period says, cancelAtPeriodEnd tracks the pref.
        const expiresAt = appleMsToDate(txn.expiresDate);
        status = expiresAt && expiresAt.getTime() < Date.now() ? "canceled" : "active";
        break;
      }
      case "DID_FAIL_TO_RENEW":
        // Billing retry (and Apple's grace period, subtype GRACE_PERIOD):
        // past_due keeps the learner assignment in its grace vocabulary,
        // exactly like a failed Stripe invoice does.
        status = "past_due";
        break;
      case "EXPIRED":
      case "GRACE_PERIOD_EXPIRED":
        status = "canceled";
        break;
      case "REFUND":
      case "REVOKE":
        status = "canceled";
        revoked = true;
        break;
      default:
        // Unknown/unhandled type: the dedup row above already recorded it;
        // acknowledge without fabricating a failure or touching entitlement.
        log.info("apple notification: unhandled type acknowledged", {
          notificationType,
          subtype,
        });
        return "unknown_type";
    }

    // Immutable ledger append for this transaction (renewals carry a NEW
    // transactionId; replays of one we saw conflict and are skipped).
    await insertLedgerRow(db2, {
      tenantId,
      userId,
      learnerId,
      plan,
      decoded: txn,
      source: "notification",
    });
    await upsertAppleSubscription(db2, {
      tenantId,
      userId,
      plan,
      status,
      cancelAtPeriodEnd,
      decoded: txn,
    });
    await reconcileLearner(db2, {
      learnerId,
      tenantId,
      userId,
      plan,
      status,
      cancelAtPeriodEnd,
      decoded: txn,
    });
    await emitBillingAudit(db2, log, {
      eventType: revoked ? "billing.apple.entitlement_revoked" : "billing.apple.notification_applied",
      tenantId,
      userId,
      resourceId: txn.originalTransactionId,
      details: {
        notificationType,
        subtype,
        plan,
        status,
        cancelAtPeriodEnd,
        transactionId: txn.transactionId,
        expiresAt: appleMsToDate(txn.expiresDate)?.toISOString() ?? null,
      },
    });
    return revoked ? "revoked" : "applied";
  }

  /**
   * Apply one verified ADD-ON notification (AIVO Focus) to the add-on
   * domain. Attribution comes STRICTLY from the purchase-time binding
   * (focus_addon_subscriptions on originalTransactionId): a notification
   * for an add-on we have never verified is recorded + acknowledged, never
   * a fabricated grant. Grace/billing-retry keep the entitlement granted;
   * REFUND/REVOKE turn it off immediately; renewals extend the period.
   */
  async function handleAppleFocusNotification(
    db2: any,
    input: {
      notificationType: string;
      subtype: string | null;
      addOnId: AddOnId;
      txn: JWSTransactionDecodedPayload;
      renewal: Awaited<ReturnType<AppleVerifier["verifyAndDecodeRenewalInfo"]>> | null;
    },
  ): Promise<"applied" | "revoked" | "recorded" | "unknown_type" | "unattributed"> {
    const { notificationType, subtype, addOnId, txn, renewal } = input;
    const bound = await loadFocusAddonRowByIdentity(
      db2,
      "appleOriginalTransactionId",
      txn.originalTransactionId!,
    );
    if (!bound) {
      log.warn("apple focus notification: no local binding for add-on subscription", {
        originalTransactionId: txn.originalTransactionId,
        notificationType,
      });
      return "unattributed";
    }
    const expiresAt = appleMsToDate(txn.expiresDate);
    const status = addOnStatusFromAppleNotification(notificationType, subtype, expiresAt);
    if (status === null) {
      log.info("apple focus notification: unhandled type acknowledged", {
        notificationType,
        subtype,
      });
      return "unknown_type";
    }
    // autoRenewStatus: 1 = will renew, 0 = auto-renew off (cancel at period end).
    const cancelAtPeriodEnd = renewal
      ? Number(renewal.autoRenewStatus ?? 1) === 0
      : Boolean(bound.cancelAtPeriodEnd);
    const graceExpiresAt =
      status === "grace" ? appleMsToDate((renewal as any)?.gracePeriodExpiresDate) : null;
    const result = await applyFocusAddonState(db2, {
      tenantId: bound.tenantId,
      learnerId: bound.learnerId,
      accountOwnerId: bound.accountOwnerId ?? null,
      addOnId,
      provider: "apple",
      status,
      identity: { column: "appleOriginalTransactionId", value: txn.originalTransactionId! },
      productId: txn.productId ?? bound.productId ?? null,
      currentPeriodStart: appleMsToDate(txn.purchaseDate),
      currentPeriodEnd: expiresAt,
      cancelAtPeriodEnd,
      graceExpiresAt,
      eventTime: appleMsToDate(txn.signedDate) ?? new Date(),
      eventPayload: { notificationType, subtype, transactionId: txn.transactionId },
    });
    const revoked = status === "revoked" || status === "refunded";
    await recordFocusAddonAudit(db2, {
      eventType: revoked ? "billing.focus.addon_revoked" : "billing.focus.notification_applied",
      tenantId: bound.tenantId,
      userId: bound.accountOwnerId ?? null,
      resourceId: txn.originalTransactionId!,
      details: {
        addOnId,
        notificationType,
        subtype,
        status,
        cancelAtPeriodEnd,
        applied: result.applied,
        expiresAt: expiresAt?.toISOString() ?? null,
      },
    });
    return revoked ? "revoked" : "applied";
  }
}
