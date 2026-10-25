/**
 * Shared Postgres fixtures for the B15 revocation suites (plan refunds,
 * disputes, operator revoke): a family tenant with a parent, one learner on
 * a live Pro plan assignment riding a Stripe subscription, and the invoice
 * mirror row that links the subscription's charge to it.
 *
 * The fake Stripe client is a REAL Stripe instance (so webhook signature
 * verification in the route stays real) with the resource calls the
 * revocation path makes replaced by recorders.
 */
import { randomUUID } from "node:crypto";
import Stripe from "stripe";
import Fastify from "fastify";
import {
  invoices,
  learnerPlanAssignments,
  learners,
  subscriptions,
  tenants,
  tutorSubscriptions,
  users,
} from "@aivo/db";

export const WEBHOOK_SECRET = "whsec_b15_revocation_suite_secret";

export interface PlanFixture {
  suffix: string;
  tenantId: string;
  parentId: string;
  parentEmail: string;
  learnerId: string;
  subscriptionRowId: string;
  stripeSubscriptionId: string;
  subscriptionItemId: string;
  invoiceId: string;
  chargeId: string;
  assignmentId: string;
}

export async function seedPlanFixture(
  db: any,
  opts: { stripeStatus?: string; withTutorAddon?: boolean } = {},
): Promise<PlanFixture> {
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `b15-revocation-${suffix}`, type: "B2C_FAMILY" })
    .returning();
  const parentEmail = `parent-${suffix}@b15-revocation.test`;
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "B15 parent", email: parentEmail, role: "PARENT" })
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "B15 learner",
      email: `learner-${suffix}@b15-revocation.test`,
      role: "LEARNER",
    })
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "B15 learner" })
    .returning();
  const stripeSubscriptionId = `sub_b15_${suffix}`;
  const subscriptionItemId = `si_b15_${suffix}`;
  const status = opts.stripeStatus ?? "active";
  const now = Date.now();
  const [subRow] = await db
    .insert(subscriptions)
    .values({
      tenantId: tenant.id,
      userId: parent.id,
      plan: "pro",
      stripeCustomerId: `cus_b15_${suffix}`,
      stripeSubscriptionId,
      stripeStatus: status,
      status: status === "canceled" ? "CANCELLED" : "ACTIVE",
      lifecycleStatus: status === "canceled" ? "expired" : "active",
      currentPeriodStart: new Date(now - 10 * 86_400_000),
      currentPeriodEnd: new Date(now + 20 * 86_400_000),
      lastStripeEventAt: new Date(now - 86_400_000),
    })
    .returning();
  const [assignment] = await db
    .insert(learnerPlanAssignments)
    .values({
      learnerId: learner.id,
      tenantId: tenant.id,
      accountOwnerId: parent.id,
      planId: "pro",
      planVersion: "b15-test",
      subscriptionId: subRow.id,
      subscriptionItemId,
      status: status === "canceled" ? "canceled" : "active",
      sponsorshipType: "consumer",
    })
    .returning();
  const invoiceId = `in_b15_${suffix}`;
  await db.insert(invoices).values({
    tenantId: tenant.id,
    stripeInvoiceId: invoiceId,
    stripeSubscriptionId,
    status: "paid",
    amountDue: 3999,
    amountPaid: 3999,
    currency: "usd",
  });
  if (opts.withTutorAddon) {
    await db.insert(tutorSubscriptions).values({
      tenantId: tenant.id,
      userId: parent.id,
      tutorSku: "ADDON_TUTOR_CODING",
      status: "active",
      stripeItemId: `si_b15_tutor_${suffix}`,
    });
  }
  return {
    suffix,
    tenantId: tenant.id,
    parentId: parent.id,
    parentEmail,
    learnerId: learner.id,
    subscriptionRowId: subRow.id,
    stripeSubscriptionId,
    subscriptionItemId,
    invoiceId,
    chargeId: `ch_b15_${suffix}`,
    assignmentId: assignment.id,
  };
}

export interface FakeStripeCalls {
  cancel: Array<{ id: string; params: any }>;
  refunds: Array<{ params: any; opts: any }>;
  invoiceLists: any[];
  chargeRetrieves: string[];
}

/**
 * A real Stripe instance (webhook verification) whose subscription, invoice,
 * charge and refund calls are recorded. `items` are the subscription items
 * the cancel echoes back; `charges` maps a charge id to its invoice.
 */
export function makeFakeStripe(
  fx: { items?: string[]; charges?: Record<string, string>; paidInvoice?: any } = {},
  opts: { failCancel?: boolean } = {},
) {
  const real = new Stripe("sk_test_b15_fake", { apiVersion: "2025-01-27.acacia" as any });
  const calls: FakeStripeCalls = { cancel: [], refunds: [], invoiceLists: [], chargeRetrieves: [] };
  const canceled = new Set<string>();
  const subFor = (id: string, status: string) => ({
    id,
    status,
    items: { data: (fx.items ?? []).map((itemId) => ({ id: itemId })) },
  });
  const client: any = Object.create(real);
  client.subscriptions = {
    cancel: async (id: string, params: any) => {
      calls.cancel.push({ id, params });
      if (opts.failCancel) throw new Error("stripe cancel unavailable");
      if (canceled.has(id)) throw new Error("subscription already canceled");
      canceled.add(id);
      return subFor(id, "canceled");
    },
    retrieve: async (id: string) => subFor(id, canceled.has(id) ? "canceled" : "active"),
  };
  client.invoices = {
    list: async (params: any) => {
      calls.invoiceLists.push(params);
      return { data: fx.paidInvoice ? [fx.paidInvoice] : [] };
    },
    retrieve: async (id: string) => ({ id, subscription: null }),
  };
  client.charges = {
    retrieve: async (id: string) => {
      calls.chargeRetrieves.push(id);
      return { id, invoice: fx.charges?.[id] ?? null };
    },
  };
  client.refunds = {
    create: async (params: any, reqOpts: any) => {
      calls.refunds.push({ params, opts: reqOpts });
      return { id: `re_${calls.refunds.length}_${params.charge ?? params.payment_intent}` };
    },
  };
  return { client, calls };
}

/** A webhook app wired to `db`, delivering signed Stripe events. */
export async function webhookApp(db: any) {
  const { registerWebhookRoutes } = await import("../../src/routes/webhooks.js");
  process.env.STRIPE_SECRET_KEY ??= "sk_test_b15_revocation";
  process.env.STRIPE_WEBHOOK_SECRET = WEBHOOK_SECRET;
  let rawBody = "";
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req) => {
    (req as any).rawBody = rawBody;
  });
  registerWebhookRoutes(app as any, db);
  await app.ready();
  return {
    app,
    async deliver(event: Record<string, unknown>) {
      rawBody = JSON.stringify(event);
      return app.inject({
        method: "POST",
        url: "/api/billing/webhooks/stripe",
        headers: {
          "stripe-signature": Stripe.webhooks.generateTestHeaderString({
            payload: rawBody,
            secret: WEBHOOK_SECRET,
          }),
          "content-type": "application/json",
        },
        payload: rawBody,
      });
    },
  };
}

export function stripeEvent(type: string, object: Record<string, unknown>, createdSec?: number) {
  return {
    id: `evt_b15_${randomUUID()}`,
    object: "event",
    type,
    created: createdSec ?? Math.floor(Date.now() / 1000),
    data: { object },
  };
}
