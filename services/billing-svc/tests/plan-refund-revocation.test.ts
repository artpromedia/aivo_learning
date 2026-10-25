/**
 * B15 (G-033): a FULL refund of a plan charge revokes paid access within one
 * webhook delivery; a replay changes nothing; a PARTIAL refund only audits
 * and alerts. Drives the real Stripe webhook route (real signature
 * verification, real provider inbox) against Postgres; Stripe's API calls go
 * to a recording fake. Skips without DATABASE_URL like the other DB suites.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP)
  throw new Error("plan refund revocation tests require real Postgres");

let db: any;
let schema: any;
let fx: typeof import("./helpers/revocation-fixtures.js");
let stripeMod: typeof import("../src/lib/stripe.js");
let alertSink: typeof import("../src/lib/ops-alert-sink.js");
let isLivePaidCoverage: (plan: string, status: string | null) => boolean;
let loadLearnerEffectivePlan: (db: any, learnerId: string, tenantId: string | null) => Promise<any>;
const alerts: any[] = [];

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
  fx = await import("./helpers/revocation-fixtures.js");
  stripeMod = await import("../src/lib/stripe.js");
  alertSink = await import("../src/lib/ops-alert-sink.js");
  alertSink.setBillingOpsAlertSink(async (a) => {
    alerts.push(a);
  });
  ({ isLivePaidCoverage } = (await import("@aivo/billing-entitlements")) as any);
  ({ loadLearnerEffectivePlan } = await import("../src/lib/learner-assignments.js"));
});

after(async () => {
  if (db) await schema.closeDb(db);
});

function refundedCharge(f: any, amount: number, refunded: number) {
  return {
    id: f.chargeId,
    object: "charge",
    amount,
    amount_refunded: refunded,
    refunded: refunded >= amount,
    currency: "usd",
    invoice: f.invoiceId,
  };
}

async function subRow(id: string) {
  const [row] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, id));
  return row;
}

async function endedEmails(stripeSubscriptionId: string) {
  return db
    .select()
    .from(schema.billingOutboxEvents)
    .where(
      and(
        eq(schema.billingOutboxEvents.eventType, "parent.subscription_ended"),
        eq(schema.billingOutboxEvents.aggregateId, stripeSubscriptionId),
      ),
    );
}

async function auditCount(eventType: string, resourceId: string) {
  const rows = await db
    .select()
    .from(schema.auditEvents)
    .where(and(eq(schema.auditEvents.eventType, eventType), eq(schema.auditEvents.resourceId, resourceId)));
  return rows.length;
}

test("full refund → Stripe sub cancelled, row canceled/refunded, learner at Free, email enqueued", { skip: SKIP }, async () => {
  const f = await fx.seedPlanFixture(db);
  const { client, calls } = fx.makeFakeStripe({ items: [f.subscriptionItemId] });
  stripeMod.setStripeClientForTests(client);
  const hook = await fx.webhookApp(db);
  try {
    const event = fx.stripeEvent("charge.refunded", refundedCharge(f, 3999, 3999));
    const res = await hook.deliver(event);
    assert.equal(res.statusCode, 200, res.body);

    assert.equal(calls.cancel.length, 1);
    assert.equal(calls.cancel[0].id, f.stripeSubscriptionId);
    assert.equal(calls.cancel[0].params.prorate, false);

    const row = await subRow(f.subscriptionRowId);
    assert.equal(row.stripeStatus, "canceled");
    assert.equal(row.status, "CANCELLED");
    assert.equal(row.canceledReason, "refunded");
    assert.equal(row.lifecycleStatus, "refunded");

    const [assignment] = await db
      .select()
      .from(schema.learnerPlanAssignments)
      .where(eq(schema.learnerPlanAssignments.id, f.assignmentId));
    assert.equal(assignment.status, "canceled");
    const effective = await loadLearnerEffectivePlan(db, f.learnerId, f.tenantId);
    assert.equal(isLivePaidCoverage(effective.planId, effective.status), false);

    assert.equal((await endedEmails(f.stripeSubscriptionId)).length, 1);
    assert.equal(await auditCount("billing.plan.refund_revoked", f.stripeSubscriptionId), 1);
    assert.ok(alerts.some((a) => a.context?.kind === "billing.plan.refund_revoked"));

    // Replay of the SAME delivery: the inbox answers duplicate, nothing re-runs.
    const replay = await hook.deliver(event);
    assert.equal(replay.statusCode, 200);
    assert.equal(replay.json().duplicate, true);
    // A second, distinct refund event for the same charge is latched off by
    // canceled_reason: no second cancel, email or audit.
    const again = await hook.deliver(fx.stripeEvent("charge.refunded", refundedCharge(f, 3999, 3999)));
    assert.equal(again.statusCode, 200, again.body);
    assert.equal(calls.cancel.length, 1);
    assert.equal((await endedEmails(f.stripeSubscriptionId)).length, 1);
    assert.equal(await auditCount("billing.plan.refund_revoked", f.stripeSubscriptionId), 1);
  } finally {
    await hook.app.close();
    stripeMod.setStripeClientForTests(null);
  }
});

test("a stale subscription.updated after the refund cannot re-activate the plan", { skip: SKIP }, async () => {
  const f = await fx.seedPlanFixture(db);
  const { client } = fx.makeFakeStripe({ items: [f.subscriptionItemId] });
  stripeMod.setStripeClientForTests(client);
  const hook = await fx.webhookApp(db);
  try {
    const refundAt = Math.floor(Date.now() / 1000);
    assert.equal((await hook.deliver(fx.stripeEvent("charge.refunded", refundedCharge(f, 3999, 3999), refundAt))).statusCode, 200);
    const racing = fx.stripeEvent(
      "customer.subscription.updated",
      {
        id: f.stripeSubscriptionId,
        object: "subscription",
        status: "active",
        customer: `cus_b15_${f.suffix}`,
        cancel_at_period_end: false,
        metadata: { aivo_tenant_id: f.tenantId, aivo_plan_id: "pro", userId: f.parentId },
        items: { data: [{ id: f.subscriptionItemId, price: { id: "price_unknown" } }] },
      },
      refundAt + 5,
    );
    assert.equal((await hook.deliver(racing)).statusCode, 200);
    const row = await subRow(f.subscriptionRowId);
    assert.equal(row.stripeStatus, "canceled");
    assert.equal(row.canceledReason, "refunded");
  } finally {
    await hook.app.close();
    stripeMod.setStripeClientForTests(null);
  }
});

test("Stripe's own subscription.deleted for our cancel keeps the refunded state and sends no second email", { skip: SKIP }, async () => {
  const f = await fx.seedPlanFixture(db);
  const { client } = fx.makeFakeStripe({ items: [f.subscriptionItemId] });
  stripeMod.setStripeClientForTests(client);
  const hook = await fx.webhookApp(db);
  try {
    const refundAt = Math.floor(Date.now() / 1000);
    assert.equal((await hook.deliver(fx.stripeEvent("charge.refunded", refundedCharge(f, 3999, 3999), refundAt))).statusCode, 200);
    const deleted = fx.stripeEvent(
      "customer.subscription.deleted",
      {
        id: f.stripeSubscriptionId,
        object: "subscription",
        status: "canceled",
        canceled_at: refundAt + 1,
        metadata: { aivo_tenant_id: f.tenantId, userId: f.parentId },
        items: { data: [{ id: f.subscriptionItemId, price: { id: "price_unknown" } }] },
      },
      refundAt + 1,
    );
    assert.equal((await hook.deliver(deleted)).statusCode, 200);
    const row = await subRow(f.subscriptionRowId);
    assert.equal(row.lifecycleStatus, "refunded");
    assert.equal(row.canceledReason, "refunded");
    assert.equal((await endedEmails(f.stripeSubscriptionId)).length, 1);
  } finally {
    await hook.app.close();
    stripeMod.setStripeClientForTests(null);
  }
});

test("partial refund → audit + alert only, access unchanged", { skip: SKIP }, async () => {
  const f = await fx.seedPlanFixture(db);
  const { client, calls } = fx.makeFakeStripe({ items: [f.subscriptionItemId] });
  stripeMod.setStripeClientForTests(client);
  const hook = await fx.webhookApp(db);
  try {
    const res = await hook.deliver(fx.stripeEvent("charge.refunded", refundedCharge(f, 3999, 1000)));
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(calls.cancel.length, 0);
    const row = await subRow(f.subscriptionRowId);
    assert.equal(row.stripeStatus, "active");
    assert.equal(row.canceledReason, null);
    const [assignment] = await db
      .select()
      .from(schema.learnerPlanAssignments)
      .where(eq(schema.learnerPlanAssignments.id, f.assignmentId));
    assert.equal(assignment.status, "active");
    assert.equal((await endedEmails(f.stripeSubscriptionId)).length, 0);
    assert.equal(await auditCount("billing.plan.partial_refund", f.stripeSubscriptionId), 1);
    assert.ok(alerts.some((a) => a.context?.kind === "billing.plan.partial_refund"));
  } finally {
    await hook.app.close();
    stripeMod.setStripeClientForTests(null);
  }
});

test("a Stripe cancel failure rolls back and leaves the event retryable", { skip: SKIP }, async () => {
  const f = await fx.seedPlanFixture(db);
  const { client } = fx.makeFakeStripe({ items: [f.subscriptionItemId] }, { failCancel: true });
  stripeMod.setStripeClientForTests(client);
  const hook = await fx.webhookApp(db);
  try {
    const event = fx.stripeEvent("charge.refunded", refundedCharge(f, 3999, 3999));
    const res = await hook.deliver(event);
    assert.equal(res.statusCode, 500);
    const row = await subRow(f.subscriptionRowId);
    assert.equal(row.stripeStatus, "active");
    assert.equal(row.canceledReason, null);
    const [inbox] = await db
      .select()
      .from(schema.stripeWebhookEvents)
      .where(eq(schema.stripeWebhookEvents.id, event.id));
    assert.equal(inbox.status, "retryable");
  } finally {
    await hook.app.close();
    stripeMod.setStripeClientForTests(null);
  }
});
