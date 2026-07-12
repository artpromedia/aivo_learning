/**
 * /api/internal/reports/enrollment — service-token auth, fail-closed
 * behavior, and the tenant-scoped learner count. Thenable drizzle stub —
 * needs no DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerInternalReportsRoutes } from "../src/routes/internal-reports.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const url = `/api/internal/reports/enrollment?tenantId=${TENANT}`;
const authed = { authorization: "Bearer unit-test-token" };

function fakeDb(countValue: number) {
  return {
    select() {
      const q: any = {
        from() {
          return q;
        },
        where() {
          return q;
        },
        then(resolve: any, reject: any) {
          return Promise.resolve([{ n: countValue }]).then(resolve, reject);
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
  "auth contract: 401 without token, 503 when unset, 400 without tenantId, 503 without db",
  withToken(async () => {
    const app = await appWith(fakeDb(0));
    assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);
    assert.equal(
      (await app.inject({ method: "GET", url: "/api/internal/reports/enrollment", headers: authed })).statusCode,
      400,
    );
    await app.close();

    const noDb = await appWith(null);
    assert.equal((await noDb.inject({ method: "GET", url, headers: authed })).statusCode, 503);
    await noDb.close();

    delete process.env.INTERNAL_SERVICE_TOKEN;
    const unset = await appWith(fakeDb(0));
    assert.equal((await unset.inject({ method: "GET", url, headers: authed })).statusCode, 503);
    await unset.close();
  }),
);

test(
  "returns the tenant's learner count (and a real zero when empty)",
  withToken(async () => {
    const app = await appWith(fakeDb(437));
    const res = await app.inject({ method: "GET", url, headers: authed });
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.json(), { tenantId: TENANT, enrollment: 437 });
    await app.close();

    const empty = await appWith(fakeDb(0));
    assert.deepEqual((await empty.inject({ method: "GET", url, headers: authed })).json(), {
      tenantId: TENANT,
      enrollment: 0,
    });
    await empty.close();
  }),
);
