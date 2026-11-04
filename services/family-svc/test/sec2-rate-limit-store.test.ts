/**
 * SEC-2 — family-svc's global limiter (consent, PIN-help and every other
 * family route sit behind it) is shared by every replica when Redis is
 * configured: a principal cannot multiply the 120/min ceiling by landing on
 * more pods, and the counter is namespaced to family-svc. A Redis error
 * fails closed to a per-replica window (never a 500, never unlimited).
 *
 * No database: the limiter runs in onRequest, before any handler.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import { initKeys, signJWT } from "@aivo/security";
import { familyRateLimitOptions, RATE_LIMIT_MAX } from "../src/lib/rate-limit.js";

let token = "";

before(async () => {
  await initKeys();
  token = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "PARENT" }, "10m");
});

function fakeRedis() {
  const counts = new Map<string, number>();
  return {
    counts,
    down: false,
    async eval(_script: string, _n: number, key: string | number, ttl: string | number) {
      if (this.down) throw new Error("ECONNREFUSED");
      const next = (counts.get(String(key)) ?? 0) + 1;
      counts.set(String(key), next);
      return [next, Number(ttl)];
    },
  };
}

async function replica(redis: ReturnType<typeof fakeRedis>, onDegraded?: (err: unknown) => void) {
  const app = Fastify({ logger: false });
  await app.register(rateLimit, familyRateLimitOptions(undefined, redis, onDegraded));
  app.post("/api/family/tutor/consent", async () => ({ ok: true }));
  await app.ready();
  return app;
}

const consent = (app: Awaited<ReturnType<typeof replica>>) =>
  app
    .inject({ method: "POST", url: "/api/family/tutor/consent", headers: { authorization: `Bearer ${token}` } })
    .then((r) => r.statusCode);

test("one Redis-backed counter across replicas, namespaced to family-svc", async () => {
  const redis = fakeRedis();
  const [a, b] = [await replica(redis), await replica(redis)];
  try {
    for (let i = 0; i < RATE_LIMIT_MAX; i += 1) assert.equal(await consent(i % 2 ? a : b), 200, `request ${i}`);
    assert.equal(await consent(a), 429);
    assert.equal(await consent(b), 429);
    const keys = [...redis.counts.keys()];
    assert.equal(keys.length, 1);
    assert.match(keys[0]!, /^rl:family-svc:principal:/);
  } finally {
    await a.close();
    await b.close();
  }
});

test("a Redis outage is reported and still limits (per replica) instead of failing every request", async () => {
  const redis = fakeRedis();
  redis.down = true;
  const degraded: unknown[] = [];
  const app = await replica(redis, (err) => degraded.push(err));
  try {
    for (let i = 0; i < RATE_LIMIT_MAX; i += 1) assert.equal(await consent(app), 200);
    assert.equal(await consent(app), 429);
    assert.equal(degraded.length, RATE_LIMIT_MAX + 1, "every request consulted the shared store first");
  } finally {
    await app.close();
  }
});
