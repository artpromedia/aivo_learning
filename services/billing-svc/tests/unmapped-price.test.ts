/**
 * O40 (gap G-050): a Stripe price that maps to no plan, on a subscription
 * whose metadata names none, grants no paid plan. Owner accepted the
 * recommended default on 2026-11-15.
 *
 * Before the change both plan paths in webhooks.ts fell back to "family",
 * which normalizeStoredPlan reads as premium: every assertion below on the
 * written plan failed on that code, and no page was raised.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import type Stripe from "stripe";
import { normalizeStoredPlan } from "@aivo/billing-entitlements";
import { subscriptions } from "@aivo/db";
import { dispatchStripeEvent, UNMAPPED_PRICE_PLAN } from "../src/routes/webhooks.js";
import { setBillingOpsPager, type BillingOpsPageInput } from "../src/lib/ops-pager.js";

const silentLog = { info: () => {}, warn: () => {}, error: () => {} };

interface Write {
  op: "insert" | "update";
  table: unknown;
  payload: any;
}

function makeDb(seedSelects: unknown[][] = []) {
  const writes: Write[] = [];
  let selectIdx = 0;
  const chain = (payload: unknown, onValues?: (v: any) => void) => {
    const c: any = {
      from: () => c,
      where: () => c,
      orderBy: () => c,
      limit: () => c,
      values: (v: any) => {
        onValues?.(v);
        return c;
      },
      set: (v: any) => {
        onValues?.(v);
        return c;
      },
      onConflictDoNothing: () => c,
      onConflictDoUpdate: () => c,
      returning: () => Promise.resolve(payload),
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve(payload).then(resolve, reject),
    };
    return c;
  };
  return {
    writes,
    db: {
      select: () => chain(seedSelects[selectIdx++] ?? []),
      insert: (table: unknown) =>
        chain([{ id: "stub-id" }], (payload) => writes.push({ op: "insert", table, payload })),
      update: (table: unknown) =>
        chain([], (payload) => writes.push({ op: "update", table, payload })),
    },
  };
}

const pages: BillingOpsPageInput[] = [];
setBillingOpsPager(async (input) => {
  pages.push(input);
});
afterEach(() => {
  pages.length = 0;
  delete process.env.STRIPE_PRICE_PRO;
});

function subEvent(
  type: string,
  priceId: string,
  metadata: Record<string, string>,
  created = "2026-11-15T12:00:00Z",
): Stripe.Event {
  return {
    id: `evt_${type}_${priceId}`,
    type,
    created: Math.floor(new Date(created).getTime() / 1000),
    data: {
      object: {
        id: "sub_o40",
        metadata,
        status: "active",
        customer: "cus_o40",
        items: { data: [{ id: "si_1", price: { id: priceId } }] },
        cancel_at_period_end: false,
        current_period_start: 1_763_000_000,
        current_period_end: 1_765_600_000,
      },
    },
  } as unknown as Stripe.Event;
}

const subscriptionWrites = (writes: Write[]) => writes.filter((w) => w.table === subscriptions);

test("O40: a new subscription on an unmapped price is recorded without a paid plan and pages ops", async () => {
  const { db, writes } = makeDb([[]]);
  await dispatchStripeEvent(
    db as any,
    subEvent("customer.subscription.created", "price_rotated_unmapped", {
      aivo_tenant_id: "t-o40",
      userId: "u-o40",
    }),
    silentLog,
  );
  const rows = subscriptionWrites(writes).filter((w) => w.op === "insert");
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.payload.plan, UNMAPPED_PRICE_PLAN);
  assert.equal(normalizeStoredPlan(rows[0]!.payload.plan).planId, "free");
  assert.equal(rows[0]!.payload.stripePriceId, "price_rotated_unmapped");
  assert.equal(pages.length, 1);
  assert.equal(pages[0]!.severity, "critical");
  assert.match(pages[0]!.message, /price_rotated_unmapped/);
  assert.equal(pages[0]!.context?.priceId, "price_rotated_unmapped");
  assert.equal(pages[0]!.context?.outcome, "recorded_without_paid_plan");
});

test("O40: an update on an unmapped price keeps the stored plan and pages ops", async () => {
  const { db, writes } = makeDb([
    [
      {
        id: "row-1",
        tenantId: "t-o40",
        userId: "u-o40",
        plan: "pro",
        stripeStatus: "active",
        cancelAtPeriodEnd: false,
        lastStripeEventAt: new Date("2026-11-15T11:00:00Z"),
      },
    ],
  ]);
  await dispatchStripeEvent(
    db as any,
    subEvent("customer.subscription.updated", "price_rotated_unmapped", {
      aivo_tenant_id: "t-o40",
      userId: "u-o40",
    }),
    silentLog,
  );
  const updates = subscriptionWrites(writes).filter((w) => w.op === "update");
  assert.equal(updates.length, 1);
  assert.equal(updates[0]!.payload.plan, "pro");
  assert.equal(pages.length, 1);
  assert.equal(pages[0]!.context?.priceId, "price_rotated_unmapped");
  assert.equal(pages[0]!.context?.outcome, "kept_stored_plan");
  assert.equal(pages[0]!.context?.storedPlan, "pro");
});

test("O40: a checkout whose metadata names no plan records the row on the free plan and pages ops", async () => {
  const { db, writes } = makeDb([[]]);
  await dispatchStripeEvent(
    db as any,
    {
      id: "evt_checkout_o40",
      type: "checkout.session.completed",
      created: Math.floor(new Date("2026-11-15T12:00:00Z").getTime() / 1000),
      data: {
        object: {
          id: "cs_o40",
          client_reference_id: "t-o40",
          customer: "cus_o40",
          subscription: "sub_o40",
          metadata: { userId: "u-o40" },
        },
      },
    } as unknown as Stripe.Event,
    silentLog,
  );
  const rows = subscriptionWrites(writes).filter((w) => w.op === "insert");
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.payload.plan, "free");
  assert.equal(pages.length, 1);
  assert.equal(pages[0]!.context?.stripeSubscriptionId, "sub_o40");
  assert.equal(pages[0]!.context?.outcome, "recorded_without_paid_plan");
});

test("O40: a mapped price and a metadata plan still resolve as before, with no page", async () => {
  process.env.STRIPE_PRICE_PRO = "price_pro_mapped";
  const mapped = makeDb([[]]);
  await dispatchStripeEvent(
    mapped.db as any,
    subEvent("customer.subscription.created", "price_pro_mapped", {
      aivo_tenant_id: "t-o40",
      userId: "u-o40",
    }),
    silentLog,
  );
  assert.equal(subscriptionWrites(mapped.writes).find((w) => w.op === "insert")!.payload.plan, "pro");

  const legacy = makeDb([[]]);
  await dispatchStripeEvent(
    legacy.db as any,
    subEvent("customer.subscription.created", "price_grandfathered", {
      aivo_tenant_id: "t-o40",
      userId: "u-o40",
      aivo_plan_id: "family",
    }),
    silentLog,
  );
  assert.equal(subscriptionWrites(legacy.writes).find((w) => w.op === "insert")!.payload.plan, "family");
  assert.equal(pages.length, 0);
});

test("O40: a price mapped after the alert writes the mapped plan on the next event", async () => {
  process.env.STRIPE_PRICE_PRO = "price_rotated_unmapped";
  const { db, writes } = makeDb([
    [
      {
        id: "row-1",
        tenantId: "t-o40",
        userId: "u-o40",
        plan: "free",
        stripeStatus: "active",
        cancelAtPeriodEnd: false,
        lastStripeEventAt: new Date("2026-11-15T11:00:00Z"),
      },
    ],
  ]);
  await dispatchStripeEvent(
    db as any,
    subEvent("customer.subscription.updated", "price_rotated_unmapped", {
      aivo_tenant_id: "t-o40",
      userId: "u-o40",
    }),
    silentLog,
  );
  assert.equal(subscriptionWrites(writes).find((w) => w.op === "update")!.payload.plan, "pro");
  assert.equal(pages.length, 0);
});
