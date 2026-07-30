/**
 * Regression: the "keeps access until {date}" date must be Stripe's truth.
 *
 * A parent on a MONTHLY plan cancelled and saw "Won't renew after May 13,
 * 2027" — a stale local current_period_end (inherited from a 365-day manual
 * grant / missed webhook) that the cancel route re-displayed because it only
 * flipped cancel_at_period_end locally and never persisted the authoritative
 * state Stripe returned. Pinned here at the route boundary:
 *
 *   1. cancel persists Stripe's current_period_end/status/trial_end from the
 *      update response and returns the refreshed date;
 *   2. resume refreshes the same fields;
 *   3. GET self-heals a Stripe-managed row whose period end is implausibly
 *      far out for the strictly-monthly catalog (> ~70 days), exactly once;
 *   4. manual grants (no stripe_subscription_id) keep their own dates — a
 *      grant's far-future expiry is honest and must NOT be "healed";
 *   5. a failed heal never breaks the read — the stored row is served.
 *
 * Uses the test-only Stripe client override (setStripeClientForTests) — no
 * live Stripe. Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

const DAY_S = 86_400;
const nowSec = () => Math.floor(Date.now() / 1000);

let app: any;
let db: any;
let tenantId: string;
let ownerUserId: string;
let subscriptionsTable: any;
let setStripeClientForTests: (c: unknown) => void;

/** Minimal fake of the two Stripe calls the routes make. */
function fakeStripe(sub: Record<string, unknown>, opts: { failRetrieve?: boolean } = {}) {
  const calls: { update: unknown[]; retrieve: unknown[] } = { update: [], retrieve: [] };
  const client = {
    subscriptions: {
      update: async (id: string, params: unknown) => {
        calls.update.push({ id, params });
        return { id, ...sub, cancel_at_period_end: (params as any)?.cancel_at_period_end ?? false };
      },
      retrieve: async (id: string) => {
        calls.retrieve.push(id);
        if (opts.failRetrieve) throw new Error("stripe unreachable (test)");
        return { id, ...sub };
      },
    },
  };
  return { client, calls };
}

async function parentToken() {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub: "00000000-0000-4000-8000-0000000000pe".replace("pe", "0e"),
    role: "PARENT",
    email: "period-end@test.local",
    tenantId,
    name: "Period End Parent",
  } as any);
}

async function seedRow(overrides: Record<string, unknown>) {
  const stamp = Math.random().toString(16).slice(2, 8);
  const [row] = await db
    .insert(subscriptionsTable)
    .values({
      tenantId,
      userId: ownerUserId,
      plan: "pro",
      status: "ACTIVE",
      stripeStatus: "active",
      stripeSubscriptionId: `sub_pe_${stamp}`,
      cancelAtPeriodEnd: false,
      updatedAt: new Date(),
      ...overrides,
    } as any)
    .returning();
  return row;
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const dbmod = await import("@aivo/db");
  const { registerPlanRoutes } = await import("../src/routes/plans.js");
  ({ setStripeClientForTests } = await import("../src/lib/stripe.js"));
  db = dbmod.createDb(process.env.DATABASE_URL!);
  subscriptionsTable = (dbmod as any).subscriptions;
  const [t] = await db
    .insert((dbmod as any).tenants)
    .values({ name: `period-end-${Date.now()}`, type: "B2C_FAMILY" } as any)
    .returning();
  tenantId = t.id as string;
  const [owner] = await db
    .insert((dbmod as any).users)
    .values({
      email: `period-end-${Date.now()}@test.local`,
      passwordHash: "x",
      name: "Period End Owner",
      role: "PARENT",
      tenantId,
    } as any)
    .returning();
  ownerUserId = owner.id as string;
  app = Fastify();
  registerPlanRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  setStripeClientForTests?.(null);
  await app?.close();
  const { closeDb } = await import("@aivo/db");
  if (db) await closeDb(db);
});

test("cancel persists Stripe's authoritative period end over a stale far-future date", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  // The bug's exact shape: monthly sub, local row says +290 days (stale).
  const staleEnd = new Date(Date.now() + 290 * DAY_S * 1000);
  const realEndSec = nowSec() + 21 * DAY_S; // Stripe's truth: ~3 weeks out
  const row = await seedRow({ currentPeriodEnd: staleEnd });
  const { client, calls } = fakeStripe({
    status: "active",
    current_period_end: realEndSec,
    trial_end: null,
  });
  setStripeClientForTests(client);

  const res = await app.inject({
    method: "POST",
    url: `/api/billing/subscription/${tenantId}/cancel`,
    headers: { authorization: `Bearer ${await parentToken()}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.cancelAtPeriodEnd, true);
  // The response carries the REFRESHED date, not the stale one.
  assert.equal(body.currentPeriodEnd, new Date(realEndSec * 1000).toISOString());
  assert.equal(calls.update.length, 1);

  const [after1] = await db
    .select()
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.id, row.id));
  assert.equal(after1.cancelAtPeriodEnd, true);
  assert.equal(after1.currentPeriodEnd?.toISOString(), new Date(realEndSec * 1000).toISOString());
  await db.delete(subscriptionsTable).where(eq(subscriptionsTable.id, row.id));
});

test("resume refreshes the authoritative fields the same way", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  const staleEnd = new Date(Date.now() + 290 * DAY_S * 1000);
  const realEndSec = nowSec() + 25 * DAY_S;
  const row = await seedRow({ currentPeriodEnd: staleEnd, cancelAtPeriodEnd: true, canceledAt: new Date() });
  const { client } = fakeStripe({ status: "active", current_period_end: realEndSec, trial_end: null });
  setStripeClientForTests(client);

  const res = await app.inject({
    method: "POST",
    url: `/api/billing/subscription/${tenantId}/resume`,
    headers: { authorization: `Bearer ${await parentToken()}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const [after1] = await db
    .select()
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.id, row.id));
  assert.equal(after1.cancelAtPeriodEnd, false);
  assert.equal(after1.canceledAt, null);
  assert.equal(after1.currentPeriodEnd?.toISOString(), new Date(realEndSec * 1000).toISOString());
  await db.delete(subscriptionsTable).where(eq(subscriptionsTable.id, row.id));
});

test("GET self-heals an implausible period end on a Stripe-managed row (once)", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  const staleEnd = new Date(Date.now() + 290 * DAY_S * 1000);
  const realEndSec = nowSec() + 28 * DAY_S;
  const row = await seedRow({ currentPeriodEnd: staleEnd });
  const { client, calls } = fakeStripe({
    status: "active",
    current_period_end: realEndSec,
    trial_end: null,
    cancel_at_period_end: false,
  });
  setStripeClientForTests(client);

  const res = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization: `Bearer ${await parentToken()}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().currentPeriodEnd, new Date(realEndSec * 1000).toISOString());
  assert.equal(calls.retrieve.length, 1);

  // Second read: the row is healed, so NO second Stripe call happens.
  const res2 = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization: `Bearer ${await parentToken()}` },
  });
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.json().currentPeriodEnd, new Date(realEndSec * 1000).toISOString());
  assert.equal(calls.retrieve.length, 1);
  await db.delete(subscriptionsTable).where(eq(subscriptionsTable.id, row.id));
});

test("manual grants (no Stripe id) keep their far-future expiry — never 'healed'", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  const grantEnd = new Date(Date.now() + 300 * DAY_S * 1000);
  const row = await seedRow({ stripeSubscriptionId: null, currentPeriodEnd: grantEnd });
  const { client, calls } = fakeStripe({ status: "active", current_period_end: nowSec() + 28 * DAY_S });
  setStripeClientForTests(client);

  const res = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization: `Bearer ${await parentToken()}` },
  });
  assert.equal(res.statusCode, 200);
  assert.equal(res.json().currentPeriodEnd, grantEnd.toISOString());
  assert.equal(res.json().stripeManaged, false);
  assert.equal(calls.retrieve.length, 0);
  await db.delete(subscriptionsTable).where(eq(subscriptionsTable.id, row.id));
});

test("a failed heal never breaks the read — the stored row is served", { skip: SKIP }, async () => {
  const { eq } = await import("drizzle-orm");
  const staleEnd = new Date(Date.now() + 290 * DAY_S * 1000);
  const row = await seedRow({ currentPeriodEnd: staleEnd });
  const { client } = fakeStripe({ status: "active" }, { failRetrieve: true });
  setStripeClientForTests(client);

  const res = await app.inject({
    method: "GET",
    url: `/api/billing/subscription/${tenantId}`,
    headers: { authorization: `Bearer ${await parentToken()}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().currentPeriodEnd, staleEnd.toISOString());
  await db.delete(subscriptionsTable).where(eq(subscriptionsTable.id, row.id));
});
