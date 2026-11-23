/**
 * /api/internal/reports/subscriptions — service-token auth, fail-closed
 * behavior, plan ranking and MRR math from the plan catalog. Runs on the
 * service's node:test runner; uses a thenable drizzle stub, so it needs no
 * DATABASE_URL (the runner's migrate step is a no-op prerequisite here).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { subscriptions, seatPools } from "@aivo/db";
import { registerInternalReportsRoutes } from "../src/routes/internal-reports.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const url = `/api/internal/reports/subscriptions?tenantId=${TENANT}`;
const authed = { authorization: "Bearer unit-test-token" };

function fakeDb(rowsByTable: Map<unknown, unknown[]>) {
  return {
    select() {
      const q: any = {
        _rows: [] as unknown[],
        from(table: unknown) {
          q._rows = rowsByTable.get(table) ?? [];
          return q;
        },
        where() {
          return q;
        },
        then(resolve: any, reject: any) {
          return Promise.resolve(q._rows).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

async function appWith(db: unknown) {
  const app = Fastify({ logger: false });
  registerInternalReportsRoutes(app as any, db);
  await app.ready();
  return app;
}

function withToken(fn: () => Promise<void>): () => Promise<void> {
  return async () => {
    const prev = process.env.INTERNAL_SERVICE_TOKEN;
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
    try {
      await fn();
    } finally {
      if (prev === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
      else process.env.INTERNAL_SERVICE_TOKEN = prev;
    }
  };
}

test(
  "401 without token / 400 without tenantId / 503 without db",
  withToken(async () => {
    const app = await appWith(fakeDb(new Map()));
    assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);
    assert.equal(
      (await app.inject({ method: "GET", url: "/api/internal/reports/subscriptions", headers: authed })).statusCode,
      400,
    );
    await app.close();
    const noDb = await appWith(null);
    assert.equal((await noDb.inject({ method: "GET", url, headers: authed })).statusCode, 503);
    await noDb.close();
  }),
);

test(
  "plan = highest active tier; MRR sums catalog prices over active subscriptions only",
  withToken(async () => {
    const app = await appWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [
            subscriptions,
            [
              { plan: "pro", status: "ACTIVE", stripeStatus: "active" },
              { plan: "premium", status: "ACTIVE", stripeStatus: "active" },
              { plan: "premium", status: "CANCELLED", stripeStatus: "canceled" }, // excluded
              { plan: "free", status: "ACTIVE", stripeStatus: null }, // legacy enum path
            ],
          ],
          [seatPools, [{ total: 500, used: 437 }]],
        ]),
      ),
    );
    const res = await app.inject({ method: "GET", url, headers: authed });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.plan, "premium");
    // pro 119.00 + premium 149.99 + free 0 = 268.99
    assert.equal(body.mrrUsd, 268.99);
    assert.equal(body.seatsLicensed, 500);
    assert.equal(body.seatsActive, 437);
    await app.close();
  }),
);

test(
  "no subscriptions and no seat pool → real zeros on the free plan",
  withToken(async () => {
    const app = await appWith(fakeDb(new Map()));
    const res = await app.inject({ method: "GET", url, headers: authed });
    assert.deepEqual(res.json(), { tenantId: TENANT, plan: "free", mrrUsd: 0, seatsLicensed: 0, seatsActive: 0 });
    await app.close();
  }),
);

const T2 = "22222222-2222-4222-8222-222222222222";

test("tenantBillingFacts: seat pool bills per seat, honoring the pool override", async () => {
  const { tenantBillingFacts } = await import("../src/routes/internal-reports.js");
  const list = tenantBillingFacts({
    tenantId: TENANT,
    pool: { planId: "enterprise", total: 200, metadata: {} },
    seatLimit: null,
    subs: [{ plan: "enterprise", status: "ACTIVE", stripeStatus: "active" }],
  });
  assert.deepEqual(
    { mrrCents: list.mrrCents, seats: list.seats, basis: list.basis, currency: list.currency, interval: list.interval },
    { mrrCents: 200 * 1000, seats: 200, basis: "seat_pool", currency: "USD", interval: "month" },
  );
  const negotiated = tenantBillingFacts({
    tenantId: TENANT,
    pool: { planId: "enterprise", total: 10, metadata: { perSeatCents: 750 } },
    seatLimit: null,
    subs: [],
  });
  assert.equal(negotiated.mrrCents, 7500);
  const canceled = tenantBillingFacts({
    tenantId: TENANT,
    pool: { planId: "enterprise", total: 10, metadata: {} },
    seatLimit: null,
    subs: [{ plan: "enterprise", status: "CANCELED", stripeStatus: "canceled" }],
  });
  assert.equal(canceled.mrrCents, 0);
  const unpriced = tenantBillingFacts({
    tenantId: TENANT,
    pool: { planId: "bespoke", total: 10, metadata: {} },
    seatLimit: null,
    subs: [],
  });
  assert.equal(unpriced.mrrCents, null);
});

test("tenantBillingFacts: without a pool, catalog price per recognized sub; custom price is unknown", async () => {
  const { tenantBillingFacts } = await import("../src/routes/internal-reports.js");
  const consumer = tenantBillingFacts({
    tenantId: TENANT,
    pool: null,
    seatLimit: null,
    subs: [
      { plan: "pro", status: "ACTIVE", stripeStatus: "active" },
      { plan: "premium", status: null, stripeStatus: "past_due" },
      { plan: "premium", status: null, stripeStatus: "trialing" },
    ],
  });
  assert.equal(consumer.mrrCents, 11900 + 14999);
  assert.equal(consumer.seats, null);
  assert.equal(consumer.basis, "plan_catalog");
  const custom = tenantBillingFacts({
    tenantId: TENANT,
    pool: null,
    seatLimit: 500,
    subs: [{ plan: "enterprise", status: "ACTIVE", stripeStatus: null }],
  });
  assert.equal(custom.mrrCents, null);
  assert.equal(custom.seats, 500);
});

test(
  "billing-accounts: x-service-token auth, one row per billed tenant",
  withToken(async () => {
    const { tenants } = await import("@aivo/db");
    const app = await appWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [subscriptions, [{ tenantId: TENANT, plan: "pro", status: "ACTIVE", stripeStatus: "active" }]],
          [seatPools, [{ tenantId: T2, planId: "enterprise", total: 3, metadata: {} }]],
          [tenants, [{ id: TENANT, seatLimit: null }, { id: T2, seatLimit: 50 }, { id: "33333333-3333-4333-8333-333333333333", seatLimit: 9 }]],
        ]),
      ),
    );
    const path = "/api/internal/reports/billing-accounts";
    assert.equal((await app.inject({ method: "GET", url: path })).statusCode, 401);
    const svc = (name: string, audience = "billing-svc") => ({
      "x-service-token": "unit-test-token",
      "x-internal-service": name,
      "x-aivo-audience": audience,
    });
    assert.equal((await app.inject({ method: "GET", url: path, headers: { "x-service-token": "unit-test-token" } })).statusCode, 401);
    assert.equal((await app.inject({ method: "GET", url: path, headers: svc("lesson-svc") })).statusCode, 403);
    assert.equal((await app.inject({ method: "GET", url: path, headers: svc("admin-svc", "comms-svc") })).statusCode, 401);
    const res = await app.inject({ method: "GET", url: path, headers: svc("admin-svc") });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    const byId = new Map(body.accounts.map((a: any) => [a.tenantId, a]));
    assert.equal(byId.size, 2);
    assert.equal((byId.get(TENANT) as any).mrrCents, 11900);
    assert.equal((byId.get(T2) as any).mrrCents, 3000);
    assert.equal((byId.get(T2) as any).seats, 3);
    assert.equal(typeof body.sourceAsOf, "string");
    await app.close();
  }),
);
