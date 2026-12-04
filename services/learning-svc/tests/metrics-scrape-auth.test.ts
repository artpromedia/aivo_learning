/**
 * Prometheus could not scrape learning-svc: the global auth hook
 * (lib/tenant.ts) answers 401 to GET /metrics without a user JWT or the
 * fleet-wide x-service-token, and a ServiceMonitor can present neither
 * (staging, 2026-12-04: lesson_reserve_depth had no data at all).
 *
 * The hook now also accepts METRICS_SCRAPE_TOKEN as a Bearer on GET /metrics
 * and nowhere else, and it sets no principal. No store and no network: a
 * bare Fastify app with the real hook and stub routes. Synthetic values only.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const ENV_KEYS = ["NODE_ENV", "INTERNAL_SERVICE_TOKEN", "METRICS_SCRAPE_TOKEN"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

const SCRAPE = "synthetic-learning-scrape-token-0123456789";
const SERVICE = "synthetic-learning-service-token-0123456789";

let registerAuthHook: (app: FastifyInstance) => void;

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE;
  ({ registerAuthHook } = await import("../src/lib/tenant.js"));
});

after(() => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
});

async function withApp(scrapeToken: string | undefined, run: (app: FastifyInstance) => Promise<void>): Promise<void> {
  if (scrapeToken === undefined) delete process.env.METRICS_SCRAPE_TOKEN;
  else process.env.METRICS_SCRAPE_TOKEN = scrapeToken;
  const app = Fastify({ logger: false });
  try {
    registerAuthHook(app);
    const echo = async (req: { auth?: unknown }) => ({ auth: req.auth ?? null });
    app.get("/metrics", echo);
    app.post("/metrics", echo);
    app.get("/metrics-export", echo);
    app.get("/api/learning/lessons", echo);
    await app.ready();
    await run(app);
  } finally {
    await app.close();
  }
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

describe("learning-svc auth hook: Prometheus scrape credential", () => {
  it("GET /metrics with the scrape token is served, with no principal", async () => {
    await withApp(SCRAPE, async (app) => {
      for (const url of ["/metrics", "/metrics?scrape=1"]) {
        const res = await app.inject({ method: "GET", url, headers: bearer(SCRAPE) });
        assert.equal(res.statusCode, 200, url);
        assert.deepEqual(res.json(), { auth: null });
      }
    });
  });

  it("GET /metrics without a credential, or with a wrong one, is still 401", async () => {
    await withApp(SCRAPE, async (app) => {
      assert.equal((await app.inject({ method: "GET", url: "/metrics" })).statusCode, 401);
      assert.equal((await app.inject({ method: "GET", url: "/metrics", headers: bearer(`${SCRAPE}x`) })).statusCode, 401);
      assert.equal((await app.inject({ method: "GET", url: "/metrics", headers: { "x-service-token": SCRAPE } })).statusCode, 401);
    });
  });

  it("the scrape token opens nothing but GET /metrics", async () => {
    await withApp(SCRAPE, async (app) => {
      for (const [method, url] of [["POST", "/metrics"], ["GET", "/metrics-export"], ["GET", "/api/learning/lessons"]] as const) {
        assert.equal((await app.inject({ method, url, headers: bearer(SCRAPE) })).statusCode, 401, `${method} ${url}`);
      }
    });
  });

  it("with no scrape token configured, no bearer opens /metrics", async () => {
    for (const configured of [undefined, ""]) {
      await withApp(configured, async (app) => {
        for (const presented of ["", SCRAPE]) {
          const res = await app.inject({ method: "GET", url: "/metrics", headers: bearer(presented) });
          assert.equal(res.statusCode, 401, `configured=${JSON.stringify(configured)} presented=${JSON.stringify(presented)}`);
        }
      });
    }
  });

  it("the internal service token still reaches /metrics as before", async () => {
    await withApp(SCRAPE, async (app) => {
      const res = await app.inject({ method: "GET", url: "/metrics", headers: { "x-service-token": SERVICE } });
      assert.equal(res.statusCode, 200);
    });
  });
});
