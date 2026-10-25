/**
 * B15 (G-033): chargeback lifecycle on a plan charge, through the real
 * Stripe webhook route against Postgres.
 *
 *   charge.dispute.created         → dispute_open flag + audit + alert, access unchanged
 *   charge.dispute.closed (lost)   → plan revoked like a full refund (dispute_lost)
 *   charge.dispute.closed (won)    → flag cleared, access unchanged
 *   a late `created` after closing → never re-opens the dispute
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP)
  throw new Error("dispute lifecycle tests require real Postgres");

let db: any;
let schema: any;
let fx: typeof import("./helpers/revocation-fixtures.js");
let stripeMod: typeof import("../src/lib/stripe.js");
const alerts: any[] = [];

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
  fx = await import("./helpers/revocation-fixtures.js");
  stripeMod = await import("../src/lib/stripe.js");
  const sink = await import("../src/lib/ops-alert-sink.js");
  sink.setBillingOpsAlertSink(async (a) => {
    alerts.push(a);
  });
});

after(async () => {
  if (db) await schema.closeDb(db);
});

function dispute(f: any, status: string) {
  return {
    id: `dp_b15_${f.suffix}`,
    object: "dispute",
    charge: f.chargeId,
    status,
    amount: 3999,
    currency: "usd",
    reason: "fraudulent",
  };
}

async function setup() {
  const f = await fx.seedPlanFixture(db);
  const fake = fx.makeFakeStripe({
    items: [f.subscriptionItemId],
    charges: { [f.chargeId]: f.invoiceId },
  });
  stripeMod.setStripeClientForTests(fake.client);
  const hook = await fx.webhookApp(db);
  return { f, fake, hook };
}

async function subRow(id: string) {
  const [row] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.id, id));
  return row;
}

async function assignmentStatus(id: string) {
  const [row] = await db
    .select()
    .from(schema.learnerPlanAssignments)
    .where(eq(schema.learnerPlanAssignments.id, id));
  return row.status;
}

test("created → flag only; closed lost → revoked", { skip: SKIP }, async () => {
  const { f, fake, hook } = await setup();
  try {
    const t0 = Math.floor(Date.now() / 1000);
    const opened = await hook.deliver(fx.stripeEvent("charge.dispute.created", dispute(f, "needs_response"), t0));
    assert.equal(opened.statusCode, 200, opened.body);
    let row = await subRow(f.subscriptionRowId);
    assert.equal(row.disputeOpen, true);
    assert.equal(row.disputeId, `dp_b15_${f.suffix}`);
    assert.equal(row.stripeStatus, "active");
    assert.equal(row.canceledReason, null);
    assert.equal(await assignmentStatus(f.assignmentId), "active");
    assert.equal(fake.calls.cancel.length, 0);
    assert.ok(alerts.some((a) => a.context?.kind === "billing.dispute.opened"));

    const closed = await hook.deliver(fx.stripeEvent("charge.dispute.closed", dispute(f, "lost"), t0 + 60));
    assert.equal(closed.statusCode, 200, closed.body);
    row = await subRow(f.subscriptionRowId);
    assert.equal(row.disputeOpen, false);
    assert.equal(row.stripeStatus, "canceled");
    assert.equal(row.canceledReason, "dispute_lost");
    assert.equal(row.lifecycleStatus, "revoked");
    assert.equal(await assignmentStatus(f.assignmentId), "canceled");
    assert.equal(fake.calls.cancel.length, 1);
    assert.equal(fake.calls.cancel[0].params.prorate, false);
    const audits = await db
      .select()
      .from(schema.auditEvents)
      .where(
        and(
          eq(schema.auditEvents.eventType, "billing.plan.dispute_revoked"),
          eq(schema.auditEvents.resourceId, f.stripeSubscriptionId),
        ),
      );
    assert.equal(audits.length, 1);

    // A `created` redelivered after the close must not re-open it.
    const late = await hook.deliver(fx.stripeEvent("charge.dispute.created", dispute(f, "needs_response"), t0 + 1));
    assert.equal(late.statusCode, 200);
    row = await subRow(f.subscriptionRowId);
    assert.equal(row.disputeOpen, false);
  } finally {
    await hook.app.close();
    stripeMod.setStripeClientForTests(null);
  }
});

test("closed won → flag cleared, access unchanged", { skip: SKIP }, async () => {
  const { f, fake, hook } = await setup();
  try {
    const t0 = Math.floor(Date.now() / 1000);
    assert.equal((await hook.deliver(fx.stripeEvent("charge.dispute.created", dispute(f, "needs_response"), t0))).statusCode, 200);
    assert.equal((await subRow(f.subscriptionRowId)).disputeOpen, true);
    const won = await hook.deliver(fx.stripeEvent("charge.dispute.closed", dispute(f, "won"), t0 + 60));
    assert.equal(won.statusCode, 200, won.body);
    const row = await subRow(f.subscriptionRowId);
    assert.equal(row.disputeOpen, false);
    assert.equal(row.stripeStatus, "active");
    assert.equal(row.canceledReason, null);
    assert.equal(await assignmentStatus(f.assignmentId), "active");
    assert.equal(fake.calls.cancel.length, 0);
  } finally {
    await hook.app.close();
    stripeMod.setStripeClientForTests(null);
  }
});

test("a dispute on a charge with no plan subscription alerts and changes nothing", { skip: SKIP }, async () => {
  const { f, hook } = await setup();
  try {
    const orphan = { ...dispute(f, "needs_response"), id: `dp_orphan_${f.suffix}`, charge: "ch_unknown" };
    const res = await hook.deliver(fx.stripeEvent("charge.dispute.created", orphan));
    assert.equal(res.statusCode, 200, res.body);
    assert.ok(alerts.some((a) => a.context?.kind === "billing.dispute.unattributed"));
    assert.equal((await subRow(f.subscriptionRowId)).disputeOpen, false);
  } finally {
    await hook.app.close();
    stripeMod.setStripeClientForTests(null);
  }
});
