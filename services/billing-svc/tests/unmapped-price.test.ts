/**
 * B15 (G-050): a Stripe subscription whose price maps to no configured plan
 * and whose metadata names none used to fall back to "family", which
 * normalizes to premium all-access. It is now stored `unmapped` (the Free
 * floor), audited, and paged as `billing.price_unmapped`; once ops maps the
 * price, the next event re-resolves the plan and sends the confirmation the
 * parent never got. Annual prices map like monthly ones.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getPlanForPriceId } from "../src/lib/stripe.js";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP)
  throw new Error("unmapped price tests require real Postgres");

const silentLog = { info: () => {}, warn: () => {}, error: () => {} };
let db: any;
let schema: any;
let dispatchStripeEvent: typeof import("../src/routes/webhooks.js").dispatchStripeEvent;
let entitlements: any;
const alerts: any[] = [];

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
  ({ dispatchStripeEvent } = await import("../src/routes/webhooks.js"));
  entitlements = await import("@aivo/billing-entitlements");
  const sink = await import("../src/lib/ops-alert-sink.js");
  sink.setBillingOpsAlertSink(async (a) => {
    alerts.push(a);
  });
});

after(async () => {
  if (db) await schema.closeDb(db);
});

test("annual and monthly prices both map to their plan; unknown prices map to nothing", () => {
  const prev = { ...process.env };
  process.env.STRIPE_PRICE_PRO = "price_pro_m";
  process.env.STRIPE_PRICE_PRO_ANNUAL = "price_pro_y";
  process.env.STRIPE_PRICE_PREMIUM_ANNUAL = "price_prem_y";
  try {
    assert.equal(getPlanForPriceId("price_pro_m"), "pro");
    assert.equal(getPlanForPriceId("price_pro_y"), "pro");
    assert.equal(getPlanForPriceId("price_prem_y"), "premium");
    assert.equal(getPlanForPriceId("price_mystery"), null);
  } finally {
    for (const k of ["STRIPE_PRICE_PRO", "STRIPE_PRICE_PRO_ANNUAL", "STRIPE_PRICE_PREMIUM_ANNUAL"]) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
});

async function seedFamily() {
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `b15-unmapped-${suffix}`, type: "B2C_FAMILY" })
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Unmapped parent", email: `unmapped-${suffix}@b15.test`, role: "PARENT" })
    .returning();
  const [learnerUser] = await db
    .insert(schema.users)
    .values({ tenantId: tenant.id, name: "Unmapped learner", email: `unmapped-l-${suffix}@b15.test`, role: "LEARNER" })
    .returning();
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Unmapped learner" })
    .returning();
  return { suffix, tenantId: tenant.id, parentId: parent.id, learnerId: learner.id };
}

function subscriptionEvent(f: any, type: string, priceId: string, createdSec: number) {
  const now = Math.floor(Date.now() / 1000);
  return {
    id: `evt_unmapped_${randomUUID()}`,
    type,
    created: createdSec,
    data: {
      object: {
        id: `sub_unmapped_${f.suffix}`,
        object: "subscription",
        status: "active",
        customer: `cus_unmapped_${f.suffix}`,
        cancel_at_period_end: false,
        current_period_start: now - 86_400,
        current_period_end: now + 29 * 86_400,
        // No aivo_plan_id: only the price could name the plan.
        metadata: { aivo_tenant_id: f.tenantId, userId: f.parentId, aivo_learner_id: f.learnerId },
        items: { data: [{ id: `si_unmapped_${f.suffix}`, price: { id: priceId } }] },
      },
    },
  } as any;
}

async function confirmations(stripeSubscriptionId: string) {
  return db
    .select()
    .from(schema.billingOutboxEvents)
    .where(
      and(
        eq(schema.billingOutboxEvents.aggregateId, stripeSubscriptionId),
        eq(schema.billingOutboxEvents.eventType, "parent.subscription_confirmation"),
      ),
    );
}

test("unknown price + no plan metadata → plan `unmapped`, Free floor, alert + audit, no confirmation", { skip: SKIP }, async () => {
  const f = await seedFamily();
  const subId = `sub_unmapped_${f.suffix}`;
  const t0 = Math.floor(Date.now() / 1000);
  delete process.env.STRIPE_PRICE_PRO;
  await dispatchStripeEvent(db, subscriptionEvent(f, "customer.subscription.created", "price_mystery", t0), silentLog);

  const [row] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.stripeSubscriptionId, subId));
  assert.equal(row.plan, "unmapped");
  assert.equal(entitlements.normalizeStoredPlan(row.plan).planId, "free");
  assert.equal(entitlements.isLivePaidCoverage(entitlements.normalizeStoredPlan(row.plan).planId, row.stripeStatus), false);

  const [assignment] = await db
    .select()
    .from(schema.learnerPlanAssignments)
    .where(eq(schema.learnerPlanAssignments.learnerId, f.learnerId));
  assert.equal(assignment.planId, "free");
  assert.equal(assignment.sponsorshipType, "free");

  const alert = alerts.find((a) => a.context?.kind === "billing.price_unmapped" && a.context?.stripeSubscriptionId === subId);
  assert.ok(alert, "ops must be paged");
  assert.equal(alert.severity, "critical");
  const audits = await db
    .select()
    .from(schema.auditEvents)
    .where(and(eq(schema.auditEvents.eventType, "billing.plan.price_unmapped"), eq(schema.auditEvents.resourceId, subId)));
  assert.equal(audits.length, 1);
  assert.equal((await confirmations(subId)).length, 0);

  // A later event with the same unknown price does not page again.
  const pagesFor = () =>
    alerts.filter((a) => a.context?.kind === "billing.price_unmapped" && a.context?.stripeSubscriptionId === subId)
      .length;
  await dispatchStripeEvent(db, subscriptionEvent(f, "customer.subscription.updated", "price_mystery", t0 + 10), silentLog);
  assert.equal(pagesFor(), 1);

  // Ops maps the price: the next event re-resolves the plan and confirms once.
  process.env.STRIPE_PRICE_PRO = "price_mystery";
  try {
    await dispatchStripeEvent(db, subscriptionEvent(f, "customer.subscription.updated", "price_mystery", t0 + 20), silentLog);
  } finally {
    delete process.env.STRIPE_PRICE_PRO;
  }
  const [mapped] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.stripeSubscriptionId, subId));
  assert.equal(mapped.plan, "pro");
  assert.equal((await confirmations(subId)).length, 1);
});

test("checkout.session.completed without plan metadata stores `unmapped`, never family", { skip: SKIP }, async () => {
  const f = await seedFamily();
  const subId = `sub_checkout_unmapped_${f.suffix}`;
  await dispatchStripeEvent(
    db,
    {
      id: `evt_cs_${f.suffix}`,
      type: "checkout.session.completed",
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: `cs_${f.suffix}`,
          object: "checkout.session",
          client_reference_id: f.tenantId,
          customer: `cus_cs_${f.suffix}`,
          subscription: subId,
          metadata: { userId: f.parentId },
        },
      },
    } as any,
    silentLog,
  );
  const [row] = await db.select().from(schema.subscriptions).where(eq(schema.subscriptions.stripeSubscriptionId, subId));
  assert.equal(row.plan, "unmapped");
  assert.equal((await confirmations(subId)).length, 0);
  assert.ok(alerts.some((a) => a.context?.kind === "billing.price_unmapped" && a.context?.stripeSubscriptionId === subId));
});
