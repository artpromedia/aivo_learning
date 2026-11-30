/**
 * BE-05: a provider payment is bound to exactly one learner of the paying
 * tenant, and a failed learner grant is never acknowledged as applied.
 *
 * Against real PostgreSQL with synthetic households:
 *   1. Two children, two interleaved Stripe checkouts: each child's assignment
 *      links to its OWN subscription row, never the sibling's.
 *   2. A store-rail reconcile (no Stripe subscription id) in a two-subscription
 *      household links no subscription row rather than guessing one.
 *   3. A payment naming another tenant's learner is refused with a
 *      reconciliation error, grants nothing, and leaves the inbox retryable.
 *   4. An interrupted settlement (assignment write fails once) returns 500 and
 *      rolls back; redelivery grants exactly once; a duplicate redelivery is
 *      acknowledged without a second grant.
 */
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import Fastify from "fastify";
import Stripe from "stripe";
import {
  closeDb,
  createDb,
  learners,
  learnerPlanAssignments,
  stripeWebhookEvents,
  subscriptions,
  tenants,
  users,
} from "@aivo/db";
import { dispatchStripeEvent, registerWebhookRoutes } from "../src/routes/webhooks.js";
import {
  LearnerAssignmentReconciliationError,
  reconcileLearnerAssignment,
} from "../src/lib/learner-assignments.js";
import {
  setStripeClientForTests,
  STRIPE_METADATA_LEARNER_KEY,
  STRIPE_METADATA_PLAN_KEY,
  STRIPE_METADATA_TENANT_KEY,
} from "../src/lib/stripe.js";

const skip = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && skip) {
  throw new Error("BE-05 payment binding tests require real Postgres");
}
const secret = "whsec_be05_payment_binding";
const silentLog = { info() {}, warn() {}, error() {} };
let db: any;

before(() => {
  if (!skip) db = createDb(process.env.DATABASE_URL!);
});

beforeEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  setStripeClientForTests(null);
});

after(async () => {
  setStripeClientForTests(null);
  if (db) await closeDb(db);
});

async function seedFamily(children: string[]) {
  const suffix = randomUUID();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `be05-${suffix}`, type: "B2C_FAMILY" })
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: tenant.id,
      name: "BE05 Parent",
      email: `parent-${suffix}@be05.test`,
      role: "PARENT",
    })
    .returning();
  const kids: any[] = [];
  for (const name of children) {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: tenant.id,
        name,
        email: `${name.toLowerCase()}-${suffix}@be05.test`,
        role: "LEARNER",
      })
      .returning();
    const [l] = await db
      .insert(learners)
      .values({ tenantId: tenant.id, parentId: parent.id, userId: u.id, name, gradeLevel: 3 })
      .returning();
    kids.push(l);
  }
  return { tenant, parent, kids };
}

function subscriptionObject(args: {
  subId: string;
  itemId: string;
  tenantId: string;
  userId: string;
  learnerId: string;
  plan: string;
  status?: string;
}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    id: args.subId,
    object: "subscription",
    status: args.status ?? "active",
    customer: `cus_${args.subId}`,
    cancel_at_period_end: false,
    current_period_start: now,
    current_period_end: now + 30 * 86_400,
    items: { data: [{ id: args.itemId, quantity: 1, price: { id: "price_be05_unmapped" } }] },
    metadata: {
      userId: args.userId,
      [STRIPE_METADATA_TENANT_KEY]: args.tenantId,
      [STRIPE_METADATA_LEARNER_KEY]: args.learnerId,
      [STRIPE_METADATA_PLAN_KEY]: args.plan,
    },
  };
}

function subscriptionEvent(obj: any, created: number, id = `evt_${randomUUID()}`) {
  return { id, type: "customer.subscription.created", created, data: { object: obj } } as any;
}

function checkoutCompletedEvent(args: {
  sessionId: string;
  subId: string;
  tenantId: string;
  userId: string;
  learnerId: string;
  plan: string;
  created: number;
}) {
  return {
    id: `evt_${randomUUID()}`,
    type: "checkout.session.completed",
    created: args.created,
    data: {
      object: {
        id: args.sessionId,
        object: "checkout.session",
        client_reference_id: args.tenantId,
        customer: `cus_${args.subId}`,
        subscription: args.subId,
        metadata: {
          userId: args.userId,
          [STRIPE_METADATA_TENANT_KEY]: args.tenantId,
          [STRIPE_METADATA_LEARNER_KEY]: args.learnerId,
          [STRIPE_METADATA_PLAN_KEY]: args.plan,
        },
      },
    },
  } as any;
}

async function assignmentsFor(learnerId: string) {
  return db
    .select()
    .from(learnerPlanAssignments)
    .where(eq(learnerPlanAssignments.learnerId, learnerId));
}

async function subscriptionRowId(stripeSubscriptionId: string): Promise<string> {
  const [row] = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId));
  return row.id;
}

async function postSigned(event: any, dispatch: (...args: any[]) => Promise<void>) {
  const rawBody = JSON.stringify(event);
  process.env.STRIPE_SECRET_KEY = "sk_test_be05";
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  // A client with no subscriptions.retrieve: the handler keeps the embedded
  // (signed) payload and makes no network call.
  setStripeClientForTests({ webhooks: Stripe.webhooks } as any);
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (request) => {
    (request as any).rawBody = rawBody;
  });
  registerWebhookRoutes(app as any, db, { dispatch });
  await app.ready();
  try {
    return await app.inject({
      method: "POST",
      url: "/api/billing/webhooks/stripe",
      headers: {
        "stripe-signature": Stripe.webhooks.generateTestHeaderString({ payload: rawBody, secret }),
        "content-type": "application/json",
      },
      payload: event,
    });
  } finally {
    await app.close();
  }
}

async function inboxRow(eventId: string) {
  const [row] = await db
    .select()
    .from(stripeWebhookEvents)
    .where(eq(stripeWebhookEvents.id, eventId));
  return row;
}

test("two interleaved checkouts bind each child to its own subscription row", { skip }, async () => {
  const fam = await seedFamily(["Ada", "Ben"]);
  const [ada, ben] = fam.kids;
  const t = 1_790_000_000;
  const subA = `sub_be05_a_${randomUUID().slice(0, 8)}`;
  const subB = `sub_be05_b_${randomUUID().slice(0, 8)}`;
  const common = { tenantId: fam.tenant.id, userId: fam.parent.id };

  // Interleaved: A starts, B starts, B's subscription lands first, then A's.
  await dispatchStripeEvent(
    db,
    checkoutCompletedEvent({ ...common, sessionId: `cs_${subA}`, subId: subA, learnerId: ada.id, plan: "pro", created: t }),
    silentLog,
  );
  await dispatchStripeEvent(
    db,
    checkoutCompletedEvent({ ...common, sessionId: `cs_${subB}`, subId: subB, learnerId: ben.id, plan: "premium", created: t + 1 }),
    silentLog,
  );
  await dispatchStripeEvent(
    db,
    subscriptionEvent(
      subscriptionObject({ ...common, subId: subB, itemId: `si_${subB}`, learnerId: ben.id, plan: "premium" }),
      t + 2,
    ),
    silentLog,
  );
  await dispatchStripeEvent(
    db,
    subscriptionEvent(
      subscriptionObject({ ...common, subId: subA, itemId: `si_${subA}`, learnerId: ada.id, plan: "pro" }),
      t + 3,
    ),
    silentLog,
  );

  const [adaRow] = await assignmentsFor(ada.id);
  const [benRow] = await assignmentsFor(ben.id);
  assert.equal(adaRow.planId, "pro");
  assert.equal(benRow.planId, "premium");
  assert.equal(adaRow.subscriptionItemId, `si_${subA}`);
  assert.equal(benRow.subscriptionItemId, `si_${subB}`);
  assert.equal(adaRow.subscriptionId, await subscriptionRowId(subA));
  assert.equal(benRow.subscriptionId, await subscriptionRowId(subB));
});

test("store-rail reconcile never guesses a subscription row in a two-subscription household", { skip }, async () => {
  const fam = await seedFamily(["Cal", "Dee", "Eli"]);
  const [cal, dee, eli] = fam.kids;
  const t = 1_790_000_100;
  const common = { tenantId: fam.tenant.id, userId: fam.parent.id };
  for (const [kid, n] of [[cal, 0], [dee, 1]] as const) {
    const subId = `sub_be05_s${n}_${randomUUID().slice(0, 8)}`;
    await dispatchStripeEvent(
      db,
      subscriptionEvent(
        subscriptionObject({ ...common, subId, itemId: `si_${subId}`, learnerId: kid.id, plan: "pro" }),
        t + n,
      ),
      silentLog,
    );
  }

  const result = await reconcileLearnerAssignment(db, {
    learnerId: eli.id,
    tenantId: fam.tenant.id,
    accountOwnerId: fam.parent.id,
    plan: "pro",
    stripeStatus: "active",
    subscriptionItemId: `apple_otx_${randomUUID().slice(0, 8)}`,
    currentPeriodStart: new Date(),
    currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
    cancelAtPeriodEnd: false,
  });
  assert.ok(result);
  const [eliRow] = await assignmentsFor(eli.id);
  assert.equal(eliRow.subscriptionId, null, "an ambiguous household must not borrow a sibling's subscription row");
});

test("a payment naming another tenant's learner is refused and stays retryable", { skip }, async () => {
  const payer = await seedFamily(["Fay"]);
  const other = await seedFamily(["Gus"]);
  const gus = other.kids[0];
  const subId = `sub_be05_x_${randomUUID().slice(0, 8)}`;
  const obj = subscriptionObject({
    tenantId: payer.tenant.id,
    userId: payer.parent.id,
    subId,
    itemId: `si_${subId}`,
    learnerId: gus.id,
    plan: "premium",
  });

  await assert.rejects(
    dispatchStripeEvent(db, subscriptionEvent(obj, 1_790_000_200), silentLog),
    (err: unknown) =>
      err instanceof LearnerAssignmentReconciliationError && err.reason === "learner_tenant_mismatch",
  );
  assert.equal((await assignmentsFor(gus.id)).length, 0);

  const event = subscriptionEvent(obj, 1_790_000_201);
  const res = await postSigned(event, dispatchStripeEvent);
  assert.equal(res.statusCode, 500, "the provider must be told to redeliver");
  assert.equal((await inboxRow(event.id)).status, "retryable");
  assert.equal((await assignmentsFor(gus.id)).length, 0);
});

test("interrupted settlement is retried and grants exactly once; duplicates are no-ops", { skip }, async () => {
  const fam = await seedFamily(["Hal"]);
  const hal = fam.kids[0];
  const subId = `sub_be05_r_${randomUUID().slice(0, 8)}`;
  const event = subscriptionEvent(
    subscriptionObject({
      tenantId: fam.tenant.id,
      userId: fam.parent.id,
      subId,
      itemId: `si_${subId}`,
      learnerId: hal.id,
      plan: "pro",
    }),
    1_790_000_300,
  );

  // First delivery: the learner assignment write fails mid-settlement.
  let failNext = true;
  const flakyDispatch = async (tx: any, ev: any, log: any) => {
    if (!failNext) return dispatchStripeEvent(tx, ev, log);
    failNext = false;
    const flaky = new Proxy(tx, {
      get(target, prop, receiver) {
        if (prop === "insert") {
          return (table: unknown) => {
            if (table === learnerPlanAssignments) throw new Error("simulated connection reset");
            return target.insert(table);
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    return dispatchStripeEvent(flaky, ev, log);
  };

  const first = await postSigned(event, flakyDispatch);
  assert.equal(first.statusCode, 500, "a failed grant must not be acknowledged");
  assert.equal((await inboxRow(event.id)).status, "retryable");
  assert.equal((await assignmentsFor(hal.id)).length, 0);
  const subRows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, subId));
  assert.equal(subRows.length, 0, "the subscription write rolled back with the failed grant");

  const retry = await postSigned(event, flakyDispatch);
  assert.equal(retry.statusCode, 200);
  assert.equal((await inboxRow(event.id)).status, "applied");
  const granted = await assignmentsFor(hal.id);
  assert.equal(granted.length, 1);
  assert.equal(granted[0].planId, "pro");
  assert.equal(granted[0].status, "active");

  const dup = await postSigned(event, flakyDispatch);
  assert.equal(dup.statusCode, 200);
  assert.equal(dup.json().duplicate, true);
  assert.equal((await assignmentsFor(hal.id)).length, 1);
});
