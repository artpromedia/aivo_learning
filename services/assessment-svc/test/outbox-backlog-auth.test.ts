/**
 * assessment-svc GET /internal/outbox-backlog fails closed (deferred item
 * X8). It used to skip the x-service-token check when INTERNAL_SERVICE_TOKEN
 * was unset and answer anyone with the outbox backlog. Now:
 *   - no token configured  -> 503, whatever the caller presents
 *   - token configured     -> 401 on a missing / wrong / dev token
 *   - the configured token -> the route runs (here: a db double that
 *     answers an empty backlog)
 *
 * No database: `buildApp` is driven with a db double. Synthetic values only.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FastifyInstance } from "fastify";

const TOKEN = "synthetic-assessment-outbox-token-0123456";
const URL = "/internal/outbox-backlog";
const tokenWas = process.env.INTERNAL_SERVICE_TOKEN;

/** A drizzle-shaped double whose every select chain resolves to no rows. */
function emptyDb(): unknown {
  const chain: any = new Proxy(function () {}, {
    get(_target, prop) {
      if (prop === "then") return (resolve: (rows: unknown[]) => void) => resolve([]);
      return chain;
    },
    apply() {
      return chain;
    },
  });
  return { select: () => chain, execute: async () => ({ rows: [] }) };
}

async function build(token: string | undefined): Promise<FastifyInstance> {
  if (token === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = token;
  const { buildApp } = await import("../src/index.js");
  const app = await buildApp(emptyDb() as any);
  await app.ready();
  return app;
}

describe("assessment-svc /internal/outbox-backlog service token", () => {
  before(() => {
    delete process.env.INTERNAL_SERVICE_TOKEN;
  });
  after(() => {
    if (tokenWas === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = tokenWas;
  });

  for (const unset of [undefined, ""]) {
    it(`answers 503 when no token is configured (${JSON.stringify(unset)})`, async () => {
      const app = await build(unset);
      try {
        for (const headers of [{}, { "x-service-token": "" }, { "x-service-token": "aivo-internal-dev-token" }, { "x-service-token": TOKEN }]) {
          const res = await app.inject({ method: "GET", url: URL, headers });
          assert.equal(res.statusCode, 503, JSON.stringify(headers));
        }
      } finally {
        await app.close();
      }
    });
  }

  it("answers 401 on a missing, wrong or dev token when one is configured", async () => {
    const app = await build(TOKEN);
    try {
      for (const headers of [
        {},
        { "x-service-token": "" },
        { "x-service-token": `${TOKEN.slice(0, -1)}X` },
        { "x-service-token": TOKEN.slice(0, 8) },
        { "x-service-token": "aivo-internal-dev-token" },
      ]) {
        const res = await app.inject({ method: "GET", url: URL, headers });
        assert.equal(res.statusCode, 401, JSON.stringify(headers));
      }
    } finally {
      await app.close();
    }
  });

  it("lets the configured token through to the route", async () => {
    const app = await build(TOKEN);
    try {
      const res = await app.inject({ method: "GET", url: URL, headers: { "x-service-token": TOKEN } });
      assert.notEqual(res.statusCode, 401, res.body);
      assert.notEqual(res.statusCode, 503, res.body);
    } finally {
      await app.close();
    }
  });
});
