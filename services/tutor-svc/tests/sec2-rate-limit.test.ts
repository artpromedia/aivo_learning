/**
 * SEC-2: tutor-svc's global limiter (every AI route sits behind it) is shared
 * by every replica when Redis is configured and counts a verified bearer by
 * its principal, everything else by client IP.
 *
 *   - two replicas share ONE counter: a user cannot multiply the ceiling by
 *     spreading requests across pods;
 *   - users are isolated from each other;
 *   - a forged bearer or a spoofed X-Forwarded-For never gets its own bucket
 *     (trustProxy is off unless TRUSTED_PROXY_CIDRS names the proxy).
 */
process.env.NODE_ENV = "test";

import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import rateLimit from "@fastify/rate-limit";
import { initKeys, signJWT } from "@aivo/security";
import { tutorRateLimitOptions, TUTOR_RATE_LIMIT_MAX } from "../src/lib/rate-limit-options.js";

/** A fake ioredis `eval` with the store script's semantics: one shared counter per key. */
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

async function replica(redis: ReturnType<typeof fakeRedis>): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(rateLimit, tutorRateLimitOptions(redis) as any);
  app.get("/api/tutors/chat-probe", async () => ({ ok: true }));
  await app.ready();
  return app;
}

let tokenA = "";
let tokenB = "";

before(async () => {
  await initKeys();
  tokenA = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "LEARNER" }, "10m");
  tokenB = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "PARENT" }, "10m");
});

const hit = (app: FastifyInstance, headers: Record<string, string>) =>
  app.inject({ method: "GET", url: "/api/tutors/chat-probe", headers }).then((r) => r.statusCode);

describe("tutor-svc shared rate limit", () => {
  it("one counter across replicas, keyed by the verified principal", async () => {
    const redis = fakeRedis();
    const [a, b] = [await replica(redis), await replica(redis)];
    const user = { authorization: `Bearer ${tokenA}` };
    for (let i = 0; i < TUTOR_RATE_LIMIT_MAX; i++) {
      assert.equal(await hit(i % 2 === 0 ? a : b, user), 200, `request ${i}`);
    }
    assert.equal(await hit(a, user), 429, "the ceiling holds across replicas");
    assert.equal(await hit(b, user), 429);
    assert.equal(await hit(b, { authorization: `Bearer ${tokenB}` }), 200, "another user has their own bucket");
    assert.ok([...redis.counts.keys()].every((k) => k.startsWith("rl:tutor-svc:")), "namespaced per service");
    await a.close();
    await b.close();
  });

  it("a forged bearer or spoofed X-Forwarded-For is counted by client IP, together", async () => {
    const redis = fakeRedis();
    const app = await replica(redis);
    for (let i = 0; i < TUTOR_RATE_LIMIT_MAX; i++) {
      const headers =
        i % 2 === 0
          ? { authorization: `Bearer forged.${i}.token` }
          : { "x-forwarded-for": `203.0.113.${i % 250}` };
      assert.equal(await hit(app, headers), 200);
    }
    assert.equal(await hit(app, { "x-forwarded-for": "198.51.100.7" }), 429);
    assert.deepEqual([...redis.counts.keys()], ["rl:tutor-svc:ip:127.0.0.1"]);
    await app.close();
  });
});
