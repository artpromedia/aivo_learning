/**
 * billing-svc — the platform-admin plan change never records a plan Stripe
 * does not have (ported from fix/admin-saas-authority-repairs, R10).
 *
 * POST /api/billing/:tenantId/plan/change used to log (or silently ignore)
 * a Stripe failure and write subscriptions.plan + seat_pools.planId anyway,
 * to write seat_pools for a tenant with no subscription at all, and to move
 * a tenant with a live Stripe subscription to any non-family plan
 * (enterprise included) in the database only. It now fails closed:
 *
 *   - no subscription row              -> 404 subscription_not_found
 *   - live Stripe sub, no provider price for the target plan
 *                                      -> 409 provider_price_required
 *   - Stripe client not configured     -> 503 provider_unconfigured
 *   - the Stripe update throws         -> 503 provider_update_unconfirmed,
 *                                         reconciliationRequired: true
 *
 * and none of those writes a subscriptions / seat_pools row or the
 * billing.plan.changed audit. A tenant without a Stripe subscription (a
 * contract-billed tenant) has no provider record and still changes locally.
 *
 * No DATABASE_URL: the db is a recording fake, Stripe is the test-only client
 * override, and identity-svc's step-up verifier is a stubbed fetch. Synthetic
 * ids only.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { subscriptions, seatPools } from "@aivo/db";
import { registerSeatRoutes } from "../src/routes/seats.js";
import { setStripeClientForTests } from "../src/lib/stripe.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const ACTOR = "22222222-2222-4222-8222-222222222222";
const SUB_ROW_ID = "33333333-3333-4333-8333-333333333333";
const STRIPE_SUB = "sub_test_plan_change_r10";
const FAMILY_PRICE = "price_test_family_r10";

type Write = { table: "subscriptions" | "seat_pools" | "other"; set: Record<string, unknown> };

/** A drizzle-shaped fake: answers the subscription read, records every write and audit insert. */
function fakeDb(subRow: Record<string, unknown> | null) {
  const writes: Write[] = [];
  const audits: Record<string, any>[] = [];
  const reads: unknown[] = [];
  const selectChain = (rows: unknown[]) => {
    const chain: any = {
      from: (table: unknown) => {
        reads.push(table);
        return chain;
      },
      where: () => chain,
      orderBy: () => chain,
      limit: () => chain,
      then: (res: (v: unknown[]) => unknown, rej?: (e: unknown) => unknown) =>
        Promise.resolve(rows).then(res, rej),
    };
    return chain;
  };
  const tableName = (t: unknown): Write["table"] =>
    t === subscriptions ? "subscriptions" : t === seatPools ? "seat_pools" : "other";
  const db: any = {
    select: () => selectChain(subRow ? [subRow] : []),
    update: (table: unknown) => ({
      set: (set: Record<string, unknown>) => ({
        where: async () => {
          writes.push({ table: tableName(table), set });
          return [];
        },
      }),
    }),
    transaction: async (fn: (tx: any) => Promise<unknown>) =>
      fn({
        execute: async () => [],
        insert: () => ({
          values: (v: Record<string, any>) => ({
            returning: async () => {
              audits.push(v);
              return [v];
            },
          }),
        }),
      }),
  };
  return { db, writes, audits, reads };
}

/** A Stripe client fake whose update can be scripted to fail. */
function fakeStripe(behaviour: { failUpdates: number }) {
  const updates: Array<{ id: string; params: any; opts: any }> = [];
  let remainingFailures = behaviour.failUpdates;
  const client = {
    subscriptions: {
      retrieve: async (id: string) => ({
        id,
        metadata: {},
        items: { data: [{ id: "si_test_item_r10" }] },
      }),
      update: async (id: string, params: any, opts: any) => {
        updates.push({ id, params, opts });
        if (remainingFailures > 0) {
          remainingFailures -= 1;
          throw new Error("synthetic stripe timeout");
        }
        return { id, status: "active" };
      },
    },
  };
  return { client, updates };
}

const subWithStripe = { id: SUB_ROW_ID, tenantId: TENANT, plan: "pro", stripeSubscriptionId: STRIPE_SUB };
const subWithoutStripe = { id: SUB_ROW_ID, tenantId: TENANT, plan: "pro", stripeSubscriptionId: null };

const realFetch = globalThis.fetch;
const savedEnv = {
  STRIPE_PRICE_FAMILY: process.env.STRIPE_PRICE_FAMILY,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
};

beforeEach(() => {
  // identity-svc's step-up verifier accepts (the step-up gate itself is not under test here).
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ valid: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    })) as typeof fetch;
  process.env.STRIPE_PRICE_FAMILY = FAMILY_PRICE;
  delete process.env.STRIPE_SECRET_KEY;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  setStripeClientForTests(null);
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

async function appWith(db: unknown) {
  const app = Fastify({ logger: false });
  registerSeatRoutes(app as any, db);
  await app.ready();
  return app;
}

async function platformBearer() {
  const token = await signJWT({ sub: ACTOR, role: "PLATFORM_ADMIN", availableRoles: ["PLATFORM_ADMIN"] } as any);
  return { authorization: `Bearer ${token}`, "x-step-up-token": "synthetic-step-up" };
}

async function changePlan(app: any, planId: string) {
  return app.inject({
    method: "POST",
    url: `/api/billing/${TENANT}/plan/change`,
    headers: await platformBearer(),
    payload: { planId },
  });
}

test("provider update succeeds: Stripe is swapped first, then both local rows and one audit", async () => {
  const { db, writes, audits } = fakeDb(subWithStripe);
  const stripe = fakeStripe({ failUpdates: 0 });
  setStripeClientForTests(stripe.client);
  const app = await appWith(db);
  try {
    const res = await changePlan(app, "family");
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), { status: "changed", tenantId: TENANT, plan: "family", previousPlan: "pro" });

    assert.equal(stripe.updates.length, 1);
    assert.equal(stripe.updates[0]!.id, STRIPE_SUB);
    assert.deepEqual(stripe.updates[0]!.params.items, [{ id: "si_test_item_r10", price: FAMILY_PRICE }]);
    assert.equal(stripe.updates[0]!.opts.idempotencyKey, `sub:planChange:${STRIPE_SUB}:${FAMILY_PRICE}`);

    assert.deepEqual(
      writes.map((w) => [w.table, w.set.plan ?? w.set.planId]),
      [
        ["subscriptions", "family"],
        ["seat_pools", "family"],
      ],
    );
    assert.equal(audits.length, 1);
    assert.equal(audits[0]!.eventType, "billing.plan.changed");
    assert.equal(audits[0]!.tenantId, TENANT);
    assert.equal(audits[0]!.userId, ACTOR);
    assert.equal(audits[0]!.resourceId, STRIPE_SUB);
    assert.deepEqual(audits[0]!.details, { from: "pro", to: "family" });
  } finally {
    await app.close();
  }
});

test("provider update fails: 503 provider_update_unconfirmed with reconciliationRequired, nothing written", async () => {
  const { db, writes, audits } = fakeDb(subWithStripe);
  const stripe = fakeStripe({ failUpdates: Infinity });
  setStripeClientForTests(stripe.client);
  const app = await appWith(db);
  try {
    const res = await changePlan(app, "family");
    assert.equal(res.statusCode, 503, res.body);
    assert.deepEqual(res.json(), {
      error: "provider_update_unconfirmed",
      code: "provider_update_unconfirmed",
      reconciliationRequired: true,
    });
    assert.equal(stripe.updates.length, 1, "Stripe was attempted");
    assert.deepEqual(writes, [], "no subscriptions / seat_pools write");
    assert.deepEqual(audits, [], "no billing.plan.changed audit for a change that did not happen");
  } finally {
    await app.close();
  }
});

test("retry after a failed provider update succeeds once, with the same Stripe idempotency key", async () => {
  const { db, writes, audits } = fakeDb(subWithStripe);
  const stripe = fakeStripe({ failUpdates: 1 });
  setStripeClientForTests(stripe.client);
  const app = await appWith(db);
  try {
    const first = await changePlan(app, "family");
    assert.equal(first.statusCode, 503, first.body);
    assert.deepEqual(writes, []);
    assert.deepEqual(audits, []);

    const retry = await changePlan(app, "family");
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().plan, "family");

    assert.equal(stripe.updates.length, 2);
    assert.equal(
      stripe.updates[0]!.opts.idempotencyKey,
      stripe.updates[1]!.opts.idempotencyKey,
      "the retry replays the same Stripe idempotency key, so a landed first attempt is not applied twice",
    );
    assert.equal(writes.filter((w) => w.table === "subscriptions").length, 1);
    assert.equal(writes.filter((w) => w.table === "seat_pools").length, 1);
    assert.equal(audits.length, 1, "exactly one billing.plan.changed audit across the failure and the retry");
  } finally {
    await app.close();
  }
});

test("Stripe client unconfigured: 503 provider_unconfigured, no reconciliation needed, nothing written", async () => {
  const { db, writes, audits } = fakeDb(subWithStripe);
  // No client override and no STRIPE_SECRET_KEY: getStripe() throws StripeNotConfiguredError.
  const app = await appWith(db);
  try {
    const res = await changePlan(app, "family");
    assert.equal(res.statusCode, 503, res.body);
    assert.deepEqual(res.json(), {
      error: "provider_unconfigured",
      code: "provider_unconfigured",
      reconciliationRequired: false,
    });
    assert.deepEqual(writes, []);
    assert.deepEqual(audits, []);
  } finally {
    await app.close();
  }
});

test("no provider price for the target plan on a live Stripe subscription: 409 provider_price_required", async () => {
  for (const planId of ["enterprise", "premium", "pro", "free"]) {
    const { db, writes, audits } = fakeDb(subWithStripe);
    const stripe = fakeStripe({ failUpdates: 0 });
    setStripeClientForTests(stripe.client);
    const app = await appWith(db);
    try {
      const res = await changePlan(app, planId);
      assert.equal(res.statusCode, 409, `${planId}: ${res.body}`);
      assert.deepEqual(res.json(), { error: "provider_price_required", code: "provider_price_required" });
      assert.equal(stripe.updates.length, 0, `${planId}: Stripe is not called`);
      assert.deepEqual(writes, [], `${planId}: nothing written`);
      assert.deepEqual(audits, [], `${planId}: no audit`);
    } finally {
      await app.close();
    }
  }
});

test("family with STRIPE_PRICE_FAMILY unset on a live Stripe subscription is refused the same way", async () => {
  delete process.env.STRIPE_PRICE_FAMILY;
  const { db, writes, audits } = fakeDb(subWithStripe);
  const stripe = fakeStripe({ failUpdates: 0 });
  setStripeClientForTests(stripe.client);
  const app = await appWith(db);
  try {
    const res = await changePlan(app, "family");
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().code, "provider_price_required");
    assert.equal(stripe.updates.length, 0);
    assert.deepEqual(writes, []);
    assert.deepEqual(audits, []);
  } finally {
    await app.close();
  }
});

test("no subscription row: 404 subscription_not_found and the seat pool is not moved", async () => {
  const { db, writes, audits } = fakeDb(null);
  const app = await appWith(db);
  try {
    const res = await changePlan(app, "enterprise");
    assert.equal(res.statusCode, 404, res.body);
    assert.deepEqual(res.json(), { error: "subscription_not_found", code: "subscription_not_found" });
    assert.deepEqual(writes, []);
    assert.deepEqual(audits, []);
  } finally {
    await app.close();
  }
});

test("a subscription with no Stripe record (contract-billed) still changes locally, without calling Stripe", async () => {
  const { db, writes, audits } = fakeDb(subWithoutStripe);
  const stripe = fakeStripe({ failUpdates: 0 });
  setStripeClientForTests(stripe.client);
  const app = await appWith(db);
  try {
    const res = await changePlan(app, "enterprise");
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().plan, "enterprise");
    assert.equal(stripe.updates.length, 0);
    assert.deepEqual(
      writes.map((w) => w.table),
      ["subscriptions", "seat_pools"],
    );
    assert.equal(audits.length, 1);
    assert.equal(audits[0]!.resourceId, TENANT);
  } finally {
    await app.close();
  }
});

test("the platform-only and step-up gates still run before any read or provider call", async () => {
  // A district admin of the addressed tenant is refused (plan change is platform-only).
  {
    const { db, writes, reads } = fakeDb(subWithStripe);
    const stripe = fakeStripe({ failUpdates: 0 });
    setStripeClientForTests(stripe.client);
    const app = await appWith(db);
    try {
      const token = await signJWT({
        sub: ACTOR,
        role: "DISTRICT_ADMIN",
        tenantId: TENANT,
        availableRoles: ["DISTRICT_ADMIN"],
      } as any);
      const res = await app.inject({
        method: "POST",
        url: `/api/billing/${TENANT}/plan/change`,
        headers: { authorization: `Bearer ${token}` },
        payload: { planId: "family" },
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.deepEqual(reads, []);
      assert.deepEqual(writes, []);
      assert.equal(stripe.updates.length, 0);
    } finally {
      await app.close();
    }
  }
  // A rejected step-up stops a platform admin before the subscription read.
  {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ valid: false, reason: "missing" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      })) as typeof fetch;
    const { db, writes, reads } = fakeDb(subWithStripe);
    const stripe = fakeStripe({ failUpdates: 0 });
    setStripeClientForTests(stripe.client);
    const app = await appWith(db);
    try {
      const res = await changePlan(app, "family");
      assert.equal(res.statusCode, 401, res.body);
      assert.equal(res.json().code, "STEP_UP_REQUIRED");
      assert.deepEqual(reads, []);
      assert.deepEqual(writes, []);
      assert.equal(stripe.updates.length, 0);
    } finally {
      await app.close();
    }
  }
});

// ── O20 (owner accepted the recommended default on 2026-11-15) ───────────────

test("O20: an unknown planId is refused with 400 invalid_plan_id before any read or write", async () => {
  for (const planId of ["gold", "PREMIUM ", "", "enterprise; drop"]) {
    const { db, writes, audits, reads } = fakeDb(subWithoutStripe);
    const stripe = fakeStripe({ failUpdates: 0 });
    setStripeClientForTests(stripe.client);
    const app = await appWith(db);
    try {
      const res = await changePlan(app, planId);
      assert.equal(res.statusCode, 400, `${JSON.stringify(planId)}: ${res.body}`);
      assert.deepEqual(res.json(), { error: "invalid_plan_id", code: "invalid_plan_id" });
      assert.deepEqual(reads, [], "the subscription is not read");
      assert.deepEqual(writes, []);
      assert.deepEqual(audits, []);
      assert.equal(stripe.updates.length, 0);
    } finally {
      await app.close();
    }
  }
});

test("O20: an Apple or Google store-billed row is refused with 409 store_billed_subscription", async () => {
  for (const provider of ["apple", "google"]) {
    for (const planId of ["enterprise", "pro", "family"]) {
      const { db, writes, audits } = fakeDb({
        id: SUB_ROW_ID,
        tenantId: TENANT,
        plan: "premium",
        provider,
        stripeSubscriptionId: null,
      });
      const stripe = fakeStripe({ failUpdates: 0 });
      setStripeClientForTests(stripe.client);
      const app = await appWith(db);
      try {
        const res = await changePlan(app, planId);
        assert.equal(res.statusCode, 409, `${provider}/${planId}: ${res.body}`);
        assert.deepEqual(res.json(), {
          error: "store_billed_subscription",
          code: "store_billed_subscription",
        });
        assert.deepEqual(writes, [], `${provider}/${planId}: nothing written`);
        assert.deepEqual(audits, [], `${provider}/${planId}: no audit`);
        assert.equal(stripe.updates.length, 0);
      } finally {
        await app.close();
      }
    }
  }
});

test("O20: a contract-billed stripe-provider row without a Stripe subscription still changes locally", async () => {
  const { db, writes } = fakeDb({ ...subWithoutStripe, provider: "stripe" });
  const app = await appWith(db);
  try {
    const res = await changePlan(app, "enterprise");
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(
      writes.map((w) => w.table),
      ["subscriptions", "seat_pools"],
    );
  } finally {
    await app.close();
  }
});
