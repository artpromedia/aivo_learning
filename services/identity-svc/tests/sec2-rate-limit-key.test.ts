/**
 * SEC-2 — identity-svc's global limiter (lib/rate-limit-options.ts, the exact
 * options buildApp registers):
 *
 *   - a verified bearer is counted by its principal, so users behind one
 *     proxy address do not share (or exhaust) one bucket;
 *   - anything unverifiable (no bearer, a forged token, a spoofed
 *     X-Forwarded-For) is counted by client IP, together;
 *   - with Redis configured the counter is shared by every replica and
 *     namespaced to identity-svc.
 *
 * No DB: the limiter runs in onRequest, before any handler.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

let tokenA = "";
let tokenB = "";

before(async () => {
  const { initKeys, signJWT } = await import("@aivo/security");
  await initKeys();
  tokenA = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "PARENT" }, "10m");
  tokenB = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "PARENT" }, "10m");
});

function fakeRedis() {
  const counts = new Map<string, number>();
  return {
    counts,
    async eval(_script: string, _n: number, key: string | number, ttl: string | number) {
      const next = (counts.get(String(key)) ?? 0) + 1;
      counts.set(String(key), next);
      return [next, Number(ttl)];
    },
  };
}

async function limitedApp(redis?: unknown) {
  const Fastify = (await import("fastify")).default;
  const rateLimit = (await import("@fastify/rate-limit")).default;
  const { identityRateLimitOptions } = await import("../src/lib/rate-limit-options");
  const app = Fastify();
  await app.register(rateLimit, identityRateLimitOptions(redis) as any);
  app.get("/api/ping", async () => ({ ok: true }));
  await app.ready();
  return app;
}

const ping = (app: any, headers: Record<string, string> = {}) =>
  app.inject({ method: "GET", url: "/api/ping", headers }).then((r: any) => r.statusCode as number);

test("keying: verified users behind one address get their own buckets; forged bearers and spoofed X-Forwarded-For share the client-IP bucket", async () => {
  const app = await limitedApp();
  try {
    for (let i = 0; i < 300; i += 1) assert.equal(await ping(app, { authorization: `Bearer ${tokenA}` }), 200);
    assert.equal(await ping(app, { authorization: `Bearer ${tokenA}` }), 429);
    assert.equal(await ping(app, { authorization: `Bearer ${tokenB}` }), 200, "another user is not throttled");
    // Nothing unverifiable can mint a bucket of its own: they all land in
    // the one client-IP bucket, untouched by the users above.
    for (let i = 0; i < 300; i += 1) {
      const headers = i % 2 ? { authorization: `Bearer forged-${i}` } : { "x-forwarded-for": `203.0.113.${i % 250}` };
      assert.equal(await ping(app, headers), 200, `unverified request ${i}`);
    }
    assert.equal(await ping(app, { "x-forwarded-for": "198.51.100.1" }), 429);
    assert.equal(await ping(app, { authorization: "Bearer forged-again" }), 429);
  } finally {
    await app.close();
  }
});

test("with Redis the counter is shared across replicas and namespaced", async () => {
  const redis = fakeRedis();
  const [a, b] = [await limitedApp(redis), await limitedApp(redis)];
  try {
    for (let i = 0; i < 300; i += 1) {
      assert.equal(await ping(i % 2 ? a : b, { authorization: `Bearer ${tokenA}` }), 200);
    }
    assert.equal(await ping(a, { authorization: `Bearer ${tokenA}` }), 429);
    assert.equal(await ping(b, { authorization: `Bearer ${tokenA}` }), 429);
    const keys = [...redis.counts.keys()];
    assert.equal(keys.length, 1);
    assert.match(keys[0]!, /^rl:identity-svc:principal:/);
  } finally {
    await a.close();
    await b.close();
  }
});
