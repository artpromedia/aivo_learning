/**
 * tutor-svc's global auth hook (lib/tenant.ts) answers 401 to GET /metrics
 * without a user JWT or x-service-token, the same as learning-svc, so a
 * ServiceMonitor could not scrape it. The hook now also accepts
 * METRICS_SCRAPE_TOKEN as a Bearer on GET /metrics and nowhere else, and
 * sets no principal. Bare Fastify app, real hook, synthetic values only.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const ENV_KEYS = ["NODE_ENV", "INTERNAL_SERVICE_TOKEN", "METRICS_SCRAPE_TOKEN"] as const;
const SAVED: Record<string, string | undefined> = {};
for (const key of ENV_KEYS) SAVED[key] = process.env[key];

const SCRAPE = "synthetic-tutor-scrape-token-0123456789";

let registerAuthHook: (app: FastifyInstance) => void;

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.INTERNAL_SERVICE_TOKEN = "synthetic-tutor-service-token-0123456789";
  ({ registerAuthHook } = await import("../src/lib/tenant.js"));
});

after(() => {
  for (const key of ENV_KEYS) {
    if (SAVED[key] === undefined) delete process.env[key];
    else process.env[key] = SAVED[key];
  }
});

async function statuses(scrapeToken: string | undefined, requests: Array<[string, string, Record<string, string>]>): Promise<number[]> {
  if (scrapeToken === undefined) delete process.env.METRICS_SCRAPE_TOKEN;
  else process.env.METRICS_SCRAPE_TOKEN = scrapeToken;
  const app = Fastify({ logger: false });
  try {
    registerAuthHook(app);
    const echo = async (req: { auth?: unknown }) => ({ auth: req.auth ?? null });
    app.get("/metrics", echo);
    app.post("/metrics", echo);
    app.get("/api/tutors/sessions", echo);
    await app.ready();
    const out: number[] = [];
    for (const [method, url, headers] of requests) {
      const res = await app.inject({ method: method as "GET" | "POST", url, headers });
      if (res.statusCode === 200) assert.deepEqual(res.json(), { auth: null }, `${method} ${url} set a principal`);
      out.push(res.statusCode);
    }
    return out;
  } finally {
    await app.close();
  }
}

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

describe("tutor-svc auth hook: Prometheus scrape credential", () => {
  it("opens GET /metrics only, and only with the configured token", async () => {
    assert.deepEqual(
      await statuses(SCRAPE, [
        ["GET", "/metrics", bearer(SCRAPE)],
        ["GET", "/metrics?scrape=1", bearer(SCRAPE)],
        ["GET", "/metrics", {}],
        ["GET", "/metrics", bearer(`${SCRAPE}x`)],
        ["POST", "/metrics", bearer(SCRAPE)],
        ["GET", "/api/tutors/sessions", bearer(SCRAPE)],
      ]),
      [200, 200, 401, 401, 401, 401],
    );
  });

  it("with no scrape token configured, no bearer opens /metrics", async () => {
    for (const configured of [undefined, ""]) {
      assert.deepEqual(await statuses(configured, [["GET", "/metrics", bearer("")], ["GET", "/metrics", bearer(SCRAPE)]]), [401, 401]);
    }
  });
});
