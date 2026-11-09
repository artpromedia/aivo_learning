/**
 * IX04 — identity-svc's global per-IP limiter (300/min, the exact options
 * buildApp registers via lib/rate-limit-options.ts) must not throttle the
 * service-token hot path integration-svc drives from one pod IP: every LTI
 * launch calls /internal/lms/link-user and a SIS run sends one
 * /internal/roster/users/upsert per record. Without a valid service bearer,
 * and on every other route, the limiter applies exactly as before.
 *
 * No DB: the requests carry bodies that fail validation (400) before any
 * query, so a 429 can only come from the limiter.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SERVICE_TOKEN = "ix04-rate-limit-test-token";

async function buildLimitedApp() {
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  const Fastify = (await import("fastify")).default;
  const rateLimit = (await import("@fastify/rate-limit")).default;
  const { identityRateLimitOptions } = await import("../src/lib/rate-limit-options");
  const { registerInternalLmsRoutes } = await import("../src/routes/internal-lms");
  const { registerInternalRosterRoutes } = await import("../src/routes/internal-roster");
  const app = Fastify();
  await app.register(rateLimit, identityRateLimitOptions() as any);
  const noDb: any = new Proxy({}, { get: () => { throw new Error("no DB access expected"); } });
  registerInternalLmsRoutes(app, noDb);
  registerInternalRosterRoutes(app, noDb);
  app.get("/api/ping", async () => ({ ok: true }));
  await app.ready();
  return app;
}

async function burst(app: any, n: number, opts: any): Promise<Record<number, number>> {
  const counts: Record<number, number> = {};
  for (let i = 0; i < n; i += 1) {
    const res = await app.inject(opts);
    counts[res.statusCode] = (counts[res.statusCode] ?? 0) + 1;
  }
  return counts;
}

test("valid service bearer: >300 link-user and roster calls from one IP are never 429", async () => {
  const app = await buildLimitedApp();
  try {
    const auth = { authorization: `Bearer ${SERVICE_TOKEN}` };
    const link = await burst(app, 320, {
      method: "POST",
      url: "/internal/lms/link-user",
      headers: auth,
      payload: { tenantId: "not-a-uuid" },
    });
    assert.deepEqual(link, { 400: 320 });
    const roster = await burst(app, 320, {
      method: "POST",
      url: "/internal/roster/users/upsert",
      headers: auth,
      payload: { tenantId: "t", provider: "oneroster", record: {} },
    });
    assert.equal(roster[429], undefined, JSON.stringify(roster));
    assert.equal((roster[400] ?? 0), 320, JSON.stringify(roster));
  } finally {
    await app.close();
  }
});

test("no / wrong bearer and every other route stay limited at 300 per IP", async () => {
  const app = await buildLimitedApp();
  try {
    const wrong = await burst(app, 320, {
      method: "POST",
      url: "/internal/lms/link-user",
      headers: { authorization: "Bearer wrong" },
      payload: {},
    });
    assert.deepEqual(wrong, { 401: 300, 429: 20 });
  } finally {
    await app.close();
  }

  const app2 = await buildLimitedApp();
  try {
    // A valid service bearer does not exempt a non-internal route.
    const other = await burst(app2, 305, {
      method: "GET",
      url: "/api/ping",
      headers: { authorization: `Bearer ${SERVICE_TOKEN}` },
    });
    assert.deepEqual(other, { 200: 300, 429: 5 });
  } finally {
    await app2.close();
  }
});

test("exemption is off when INTERNAL_SERVICE_TOKEN is unset", async () => {
  const { isRateLimitExemptServiceCall } = await import("../src/routes/internal-roster");
  const req = { url: "/internal/lms/link-user", headers: { authorization: "Bearer " } };
  const saved = process.env.INTERNAL_SERVICE_TOKEN;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  try {
    assert.equal(isRateLimitExemptServiceCall(req), false);
    assert.equal(isRateLimitExemptServiceCall({ ...req, headers: {} }), false);
  } finally {
    if (saved !== undefined) process.env.INTERNAL_SERVICE_TOKEN = saved;
  }
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  assert.equal(
    isRateLimitExemptServiceCall({ url: "/internal/roster/users/upsert?x=1", headers: { authorization: `Bearer ${SERVICE_TOKEN}` } }),
    true,
  );
  assert.equal(
    isRateLimitExemptServiceCall({ url: "/internal/reports/x", headers: { authorization: `Bearer ${SERVICE_TOKEN}` } }),
    false,
  );
});
