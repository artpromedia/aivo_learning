/**
 * §9 — subscription confirmation email enqueue (DB-backed).
 *
 * Proves that a self-serve subscription becoming active enqueues exactly one
 * `parent.subscription_confirmation` billing-outbox event, that the two webhook
 * entry points (checkout.session.completed + customer.subscription.created)
 * collapse to a single email via the idempotency key, and that a non-live
 * status (incomplete) does NOT enqueue. Skipped when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const silentLog = { info: () => {}, warn: () => {}, error: () => {} };

async function ctx() {
  const { createDb } = await import("@aivo/db");
  const { dispatchStripeEvent } = await import("../src/routes/webhooks.js");
  const db = createDb(process.env.DATABASE_URL!);
  return { db, dispatchStripeEvent };
}

async function teardown(db: any) {
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
}

async function seed(db: any): Promise<{ tenantId: string; userId: string }> {
  const { tenants, users } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `sub-conf-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [u] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Sub Parent", role: "PARENT", email: `sub-conf-${stamp}@test.local` } as any)
    .returning();
  return { tenantId: t.id as string, userId: u.id as string };
}

function subEvent(opts: {
  id: string;
  eventId: string;
  tenantId: string;
  userId: string;
  status?: string;
  type?: "customer.subscription.created" | "customer.subscription.updated";
}): any {
  const nowSec = 1_700_000_000;
  return {
    id: opts.eventId,
    type: opts.type ?? "customer.subscription.created",
    created: nowSec,
    data: {
      object: {
        id: opts.id,
        object: "subscription",
        customer: "cus_test_123",
        status: opts.status ?? "active",
        cancel_at_period_end: false,
        current_period_start: nowSec,
        current_period_end: nowSec + 30 * 86400,
        canceled_at: null,
        trial_end: null,
        items: { data: [{ id: "si_1", price: { id: "price_1" } }] },
        metadata: { aivo_tenant_id: opts.tenantId, userId: opts.userId, aivo_plan_id: "premium" },
      },
    },
  };
}

async function countConfirmations(db: any, subId: string): Promise<number> {
  const { sql } = await import("drizzle-orm");
  const rows: any = await db.execute(
    sql`SELECT id, idempotency_key FROM billing_outbox_events
        WHERE event_type = 'parent.subscription_confirmation' AND aggregate_id = ${subId}`,
  );
  return (Array.isArray(rows) ? rows : rows.rows).length;
}

test("customer.subscription.created enqueues exactly one confirmation; replay is idempotent", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_${Date.now()}`;

    await dispatchStripeEvent(db, subEvent({ id: subId, eventId: "evt_1", tenantId, userId }), silentLog);
    assert.equal(await countConfirmations(db, subId), 1, "one confirmation after create");

    // Replay (a redelivered event with a different event id but same subscription).
    await dispatchStripeEvent(db, subEvent({ id: subId, eventId: "evt_2", tenantId, userId, type: "customer.subscription.updated" }), silentLog);
    assert.equal(await countConfirmations(db, subId), 1, "still one after update/replay");

    const { sql } = await import("drizzle-orm");
    const rows: any = await db.execute(
      sql`SELECT payload FROM billing_outbox_events WHERE event_type='parent.subscription_confirmation' AND aggregate_id=${subId} LIMIT 1`,
    );
    const payload = (Array.isArray(rows) ? rows : rows.rows)[0].payload;
    assert.equal(payload.userId, userId);
    assert.equal(payload.planLabel, "Premium");
    assert.equal(payload.stripeSubscriptionId, subId);
  } finally {
    await teardown(db);
  }
});

test("incomplete status does NOT enqueue a confirmation", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_inc_${Date.now()}`;
    await dispatchStripeEvent(
      db,
      subEvent({ id: subId, eventId: "evt_inc", tenantId, userId, status: "incomplete" }),
      silentLog,
    );
    assert.equal(await countConfirmations(db, subId), 0, "no confirmation for incomplete");
  } finally {
    await teardown(db);
  }
});

test("checkout.completed + subscription.created collapse to one confirmation", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_co_${Date.now()}`;
    const nowSec = 1_700_000_000;
    const checkout: any = {
      id: "evt_co",
      type: "checkout.session.completed",
      created: nowSec,
      data: {
        object: {
          id: "cs_1",
          client_reference_id: tenantId,
          customer: "cus_co",
          subscription: subId,
          metadata: { aivo_tenant_id: tenantId, userId, aivo_plan_id: "premium" },
        },
      },
    };
    await dispatchStripeEvent(db, checkout, silentLog);
    assert.equal(await countConfirmations(db, subId), 1, "checkout enqueues one");

    await dispatchStripeEvent(db, subEvent({ id: subId, eventId: "evt_co2", tenantId, userId, type: "customer.subscription.updated" }), silentLog);
    assert.equal(await countConfirmations(db, subId), 1, "subscription event does not double-send");
  } finally {
    await teardown(db);
  }
});
