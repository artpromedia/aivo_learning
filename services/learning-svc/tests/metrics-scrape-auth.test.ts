/**
 * Prometheus scrape credential for learning-svc's /metrics (2026-12-04).
 * Staging Prometheus could not scrape learning-svc: /metrics answered 401,
 * and Prometheus can send neither a user JWT nor x-service-token. GET
 * /metrics alone now also accepts a dedicated AIVO_METRICS_SCRAPE_TOKEN as
 * a Bearer credential. Nothing else changes: the token opens no other path,
 * and without it (or with a token too short to trust) /metrics answers 401
 * exactly as before.
 *
 * No store and no network: a bare Fastify app with the real hook and stub
 * routes that answer 200 when the hook lets the request through. Synthetic
 * values only.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const ENV_KEYS = ["NODE_ENV", "INTERNAL_SERVICE_TOKEN", "AIVO_METRICS_SCRAPE_TOKEN"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

const SCRAPE = "synthetic-metrics-scrape-token-0123456789abcdef";
const SERVICE = "synthetic-learning-service-token-0123456789";

let tenant: typeof import("../src/lib/tenant.js");

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE;
  tenant = await import("../src/lib/tenant.js");
});

after(() => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
});

async function withApp(scrapeToken: string | undefined, fn: (app: FastifyInstance) => Promise<void>) {
  if (scrapeToken === undefined) delete process.env.AIVO_METRICS_SCRAPE_TOKEN;
  else process.env.AIVO_METRICS_SCRAPE_TOKEN = scrapeToken;
  const app = Fastify({ logger: false });
  try {
    tenant.registerAuthHook(app);
    app.get("/metrics", async () => "metric 1\n");
    app.post("/metrics", async () => ({ ok: true }));
    app.get("/metrics-export", async () => ({ ok: true }));
    app.get("/api/learning/lesson-reserve/internal/health", async () => ({ ok: true }));
    await app.ready();
    await fn(app);
  } finally {
    await app.close();
  }
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

describe("learning-svc auth hook: the Prometheus scrape token", () => {
  it("opens GET /metrics when the scrape token is configured and presented", async () => {
    await withApp(SCRAPE, async (app) => {
      const res = await app.inject({ method: "GET", url: "/metrics", headers: bearer(SCRAPE) });
      assert.equal(res.statusCode, 200);
      assert.equal((await app.inject({ method: "GET", url: "/metrics?x=1", headers: bearer(SCRAPE) })).statusCode, 200);
    });
  });

  it("opens nothing else: other paths, other methods and look-alike paths still need a credential", async () => {
    await withApp(SCRAPE, async (app) => {
      for (const [method, url] of [
        ["GET", "/api/learning/lesson-reserve/internal/health"],
        ["GET", "/metrics-export"],
        ["POST", "/metrics"],
      ] as const) {
        const res = await app.inject({ method, url, headers: bearer(SCRAPE) });
        assert.equal(res.statusCode, 401, `${method} ${url}`);
      }
    });
  });

  it("refuses a wrong, missing or non-Bearer credential on /metrics", async () => {
    await withApp(SCRAPE, async (app) => {
      for (const headers of [{}, bearer(`${SCRAPE}x`), bearer(SCRAPE.slice(0, -1)), bearer(""), { authorization: SCRAPE }, { authorization: `Basic ${SCRAPE}` }]) {
        const res = await app.inject({ method: "GET", url: "/metrics", headers });
        assert.equal(res.statusCode, 401, JSON.stringify(headers));
      }
      // The scrape token is not a service identity.
      assert.equal((await app.inject({ method: "GET", url: "/metrics", headers: { "x-service-token": SCRAPE } })).statusCode, 401);
    });
  });

  it("is off when the token is unset or shorter than the minimum, so /metrics answers 401 as before", async () => {
    assert.equal(tenant.METRICS_SCRAPE_TOKEN_MIN_LENGTH, 32);
    for (const configured of [undefined, "", "short-token", "x".repeat(31)]) {
      await withApp(configured, async (app) => {
        const presented = configured ?? "";
        const res = await app.inject({ method: "GET", url: "/metrics", headers: bearer(presented) });
        assert.equal(res.statusCode, 401, `configured=${JSON.stringify(configured)}`);
      });
    }
    assert.equal(tenant.metricsScrapeAuthorized(`Bearer ${"x".repeat(32)}`, "x".repeat(32)), true);
    assert.equal(tenant.metricsScrapeAuthorized(`Bearer ${"x".repeat(31)}`, "x".repeat(31)), false);
  });

  it("leaves the existing credentials working on /metrics", async () => {
    await withApp(SCRAPE, async (app) => {
      const res = await app.inject({ method: "GET", url: "/metrics", headers: { "x-service-token": SERVICE } });
      assert.equal(res.statusCode, 200);
    });
  });
});
