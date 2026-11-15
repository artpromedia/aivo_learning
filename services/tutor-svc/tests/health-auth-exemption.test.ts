/**
 * tutor-svc's global auth hook (lib/tenant.ts) exempted every URL that
 * merely STARTED with /health, so a route such as /health-report or
 * /health/learners would have been served without a credential: the same
 * prefix-bypass class as the old /docs and /json exemption (deferred item
 * X11). The probe paths are now matched exactly, query string ignored.
 *
 * No store and no network: a bare Fastify app with the real hook and stub
 * routes that answer 200 when the hook lets the request through.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";

const SAVED = { NODE_ENV: process.env.NODE_ENV, INTERNAL_SERVICE_TOKEN: process.env.INTERNAL_SERVICE_TOKEN };
let registerAuthHook: (app: FastifyInstance) => void;

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.INTERNAL_SERVICE_TOKEN = "synthetic-tutor-health-token-0123456789";
  ({ registerAuthHook } = await import("../src/lib/tenant.js"));
});

after(() => {
  for (const [key, value] of Object.entries(SAVED)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("tutor-svc auth hook: probe exemptions are exact", () => {
  it("exempts /, /health and /api/tutors/version only", async () => {
    const open = ["/", "/health", "/health?probe=1", "/api/tutors/version"];
    const closed = ["/health-report", "/healthz", "/health/learners", "/api/tutors/version-history"];
    const app = Fastify({ logger: false });
    try {
      registerAuthHook(app);
      for (const url of [...open, ...closed]) {
        const route = url.split("?")[0]!;
        if (!app.hasRoute({ method: "GET", url: route })) app.get(route, async () => ({ ok: true }));
      }
      await app.ready();
      for (const url of open) assert.equal((await app.inject({ method: "GET", url })).statusCode, 200, url);
      for (const url of closed) assert.equal((await app.inject({ method: "GET", url })).statusCode, 401, url);
    } finally {
      await app.close();
    }
  });
});
