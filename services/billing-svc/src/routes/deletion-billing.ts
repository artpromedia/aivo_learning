import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { focusAddonSubscriptions, householdBillingAccounts, learnerPlanAssignments, learnerSubscriptions, learners, subscriptions } from "@aivo/db";
import { normalizeStoredPlan } from "@aivo/billing-entitlements";
import { createLogger } from "@aivo/observability";
import { resolveServiceIdentity } from "@aivo/security";
import { emitBillingAudit } from "../lib/audit.js";
import { isUuid } from "../lib/free-activation.js";
import { loadLearnerRow } from "../lib/learner-assignments.js";
import { cancelStripeSubscriptionNow, getStripe, STRIPE_METADATA_LEARNER_KEY, STRIPE_METADATA_TENANT_KEY } from "../lib/stripe.js";

const log = createLogger("billing-svc.deletion-billing");

type Subject = { tenantId: string; requesterId: string; learnerId: string | null; requestId: string };
type Target = { subscriptionId: string; itemId: string | null; learnerId: string | null; entire: boolean };
const ended = new Set(["canceled", "cancelled", "expired", "incomplete_expired", "refunded", "revoked", "chargeback"]);

class BillingReviewRequired extends Error {}

/** A provider read on every attempt makes a completed cancellation replayable after worker failure. */
async function stopTarget(target: Target, subject: Subject) {
  const stripe = getStripe();
  const sub = await stripe.subscriptions.retrieve(target.subscriptionId);
  if (sub.status === "canceled" || sub.status === "incomplete_expired") return;
  const owner = sub.metadata?.userId;
  const tenant = sub.metadata?.[STRIPE_METADATA_TENANT_KEY];
  const child = sub.metadata?.[STRIPE_METADATA_LEARNER_KEY];
  if ((owner && owner !== subject.requesterId) || (tenant && tenant !== subject.tenantId)) {
    throw new BillingReviewRequired();
  }
  if (target.entire) {
    const cancelled = await cancelStripeSubscriptionNow(sub.id);
    if (cancelled.status !== "canceled") throw new BillingReviewRequired();
    return;
  }
  if (!target.learnerId || (child && child !== target.learnerId)) throw new BillingReviewRequired();
  if (sub.items.has_more) throw new BillingReviewRequired();
  const items = sub.items.data;
  const item = target.itemId ? items.find((it) => it.id === target.itemId) : null;
  if (target.itemId && !item) {
    // Resolve a disappeared item by its provider id. A second read distinguishes
    // a retried removal from a stale pointer to an item on another subscription.
    try {
      await stripe.subscriptionItems.retrieve(target.itemId);
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "resource_missing") return;
      throw error;
    }
    throw new BillingReviewRequired();
  }
  if (!item && child !== target.learnerId) throw new BillingReviewRequired();
  if (item?.quantity && item.quantity > 1) throw new BillingReviewRequired();
  if (items.length === 1 && (items[0]?.quantity ?? 1) === 1) {
    const cancelled = await cancelStripeSubscriptionNow(sub.id);
    if (cancelled.status !== "canceled") throw new BillingReviewRequired();
    return;
  }
  if (!item) throw new BillingReviewRequired();
  const result = await stripe.subscriptionItems.del(item.id, { proration_behavior: "create_prorations" }, {
    idempotencyKey: `erasure:${subject.requestId}:item:${item.id}`,
  });
  if (!result.deleted) throw new BillingReviewRequired();
}

async function stopOwnedBilling(db: any, subject: Subject) {
  const { tenantId, requesterId, learnerId, requestId } = subject;
  const targets = new Map<string, Target>();
  const stores = new Set<"apple" | "google">();
  let sponsored = false;
  const add = (provider: string, subscriptionId: string | null, itemId: string | null, child: string | null) => {
    if (provider === "apple" || provider === "google") { stores.add(provider); return; }
    if (provider !== "stripe" || !subscriptionId) throw new BillingReviewRequired();
    const entire = learnerId === null;
    const key = entire ? subscriptionId : `${subscriptionId}:${itemId ?? child}`;
    targets.set(key, { subscriptionId, itemId, learnerId: child, entire });
  };
  // Only the bill payer's household is eligible; an org contract is never a deletion target.
  const accounts = await db.select().from(householdBillingAccounts).where(eq(householdBillingAccounts.accountOwnerId, requesterId));
  for (const account of accounts) {
    if (account.tenantId !== tenantId) continue;
    const rows = await db.select().from(learnerSubscriptions).where(eq(learnerSubscriptions.householdBillingAccountId, account.id));
    for (const row of rows) {
      if ((learnerId && row.learnerId !== learnerId) || ended.has(row.status)) continue;
      if (row.fundingSource !== "consumer") { sponsored = true; continue; }
      add(row.provider, row.providerSubscriptionId, row.providerSubscriptionItemId, row.learnerId);
    }
  }

  const addons = await db.select().from(focusAddonSubscriptions).where(and(
    eq(focusAddonSubscriptions.tenantId, tenantId), eq(focusAddonSubscriptions.accountOwnerId, requesterId),
  ));
  for (const row of addons) {
    if ((learnerId && learnerId !== row.learnerId) || ended.has(row.status)) continue;
    add(row.provider, row.stripeSubscriptionId, null, row.learnerId);
  }

  // Older purchases may exist only in subscriptions / learner_plan_assignments.
  // A legacy tenant plan applies to one child only when the roster is unambiguous.
  const userRows = await db.select().from(subscriptions).where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.userId, requesterId)));
  const assignments = learnerId
    ? await db.select().from(learnerPlanAssignments).where(eq(learnerPlanAssignments.learnerId, learnerId))
    : [];
  const roster = learnerId && userRows.length
    ? await db.select({ id: learners.id }).from(learners).where(eq(learners.tenantId, tenantId)).limit(2) : [];
  for (const row of userRows) {
    if (ended.has(String(row.stripeStatus ?? row.status).toLowerCase())) continue;
    if (!["free", "pro", "premium", "family", "single", "enterprise", "school", "district"].includes(String(row.plan).toLowerCase())) {
      throw new BillingReviewRequired();
    }
    if (normalizeStoredPlan(row.plan).sponsorshipType !== "consumer") continue;
    if (row.stripeSubscriptionId && [...targets.values()].some((t) => t.subscriptionId === row.stripeSubscriptionId)) continue;
    // A price-free trial has no provider subscription to stop. An unresolved
    // paid Stripe record requires reconciliation before an erasure receipt.
    if (row.provider === "stripe" && !row.stripeSubscriptionId && !row.stripeCustomerId && row.stripeStatus === "trialing") continue;
    const assignment = assignments.find((a: typeof learnerPlanAssignments.$inferSelect) =>
      a.subscriptionId === row.id && a.accountOwnerId === requesterId && !ended.has(a.status));
    const single = roster.length === 1 && roster[0]?.id === learnerId;
    if (learnerId && !assignment && !single) {
      // An unassigned legacy payer row in a multi-child family has no safe
      // deletion target. Skip only when there is positive sibling evidence.
      const mappings = await db.select().from(learnerPlanAssignments).where(eq(learnerPlanAssignments.subscriptionId, row.id));
      if (mappings.some((a: typeof learnerPlanAssignments.$inferSelect) =>
        a.accountOwnerId === requesterId && a.learnerId !== learnerId && !ended.has(a.status))) continue;
      if (row.provider === "stripe" && row.stripeSubscriptionId) {
        const sub = await getStripe().subscriptions.retrieve(row.stripeSubscriptionId);
        const mapped = sub.metadata?.[STRIPE_METADATA_LEARNER_KEY];
        if (mapped === learnerId) {
          add(row.provider, row.stripeSubscriptionId, null, learnerId);
          continue;
        }
        if (mapped) continue;
      }
      throw new BillingReviewRequired();
    }
    if (learnerId && single && !assignment && row.provider === "stripe" && row.stripeSubscriptionId) {
      const sub = await getStripe().subscriptions.retrieve(row.stripeSubscriptionId);
      const mapped = sub.metadata?.[STRIPE_METADATA_LEARNER_KEY];
      if (mapped && mapped !== learnerId) throw new BillingReviewRequired();
      if (!mapped && (sub.items.has_more || sub.items.data.length !== 1 || (sub.items.data[0]?.quantity ?? 1) !== 1)) throw new BillingReviewRequired();
      add(row.provider, row.stripeSubscriptionId, sub.items.data[0]?.id ?? null, learnerId);
    } else {
      add(row.provider, row.stripeSubscriptionId, assignment?.subscriptionItemId ?? null, learnerId);
    }
  }
  for (const target of targets.values()) await stopTarget(target, subject);
  return { requestId, stores: [...stores], status: stores.size ? "store_managed" : targets.size ? "cancelled" : sponsored ? "sponsored" : "no_subscription" };
}

export function registerDeletionBilling(app: FastifyInstance, db: any) {
  app.post<{ Body: Subject }>("/api/billing/internal/learner-deletion/cancel", async (req, reply) => {
    const caller = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "billing-svc" });
    if (caller.kind !== "service") return reply.code(401).send({ code: "SERVICE_TOKEN_INVALID" });
    const input = req.body;
    if (!input || !isUuid(input.tenantId) || !isUuid(input.requesterId) ||
        (input.learnerId !== null && !isUuid(input.learnerId)) || typeof input.requestId !== "string" ||
        !/^[a-zA-Z0-9_-]{1,100}$/.test(input.requestId)) return reply.code(400).send({ code: "INVALID_DELETION_SCOPE" });
    if (caller.identity.serviceName !== "data-governance-svc" || caller.identity.tenantId !== input.tenantId) {
      return reply.code(403).send({ code: "DELETION_SCOPE_DENIED" });
    }
    if (input.learnerId) {
      const learner = await loadLearnerRow(db, input.learnerId);
      if (!learner || learner.tenantId !== input.tenantId) return reply.code(403).send({ code: "DELETION_SCOPE_DENIED" });
      if (learner.parentId !== input.requesterId) return reply.code(403).send({ code: "BILLING_OWNER_REQUIRED" });
    }
    try {
      const result = await stopOwnedBilling(db, input);
      await emitBillingAudit(db, log, {
        eventType: "billing.subscription.canceled",
        tenantId: input.tenantId,
        userId: input.requesterId,
        resourceId: input.learnerId ?? input.requestId,
        details: {
          requestId: input.requestId,
          status: result.status,
          stores: result.stores,
          reason: "learner_deletion",
        },
      });
      return result;
    } catch (error) {
      return reply.code(error instanceof BillingReviewRequired ? 409 : 503).send({
        code: error instanceof BillingReviewRequired ? "BILLING_REVIEW_REQUIRED" : "BILLING_PROVIDER_UNAVAILABLE",
      });
    }
  });
}
