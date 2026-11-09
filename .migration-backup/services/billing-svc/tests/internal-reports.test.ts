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
    // pro 39.99 + premium 59.99 + free 0 = 99.98
    assert.equal(body.mrrUsd, 99.98);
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
