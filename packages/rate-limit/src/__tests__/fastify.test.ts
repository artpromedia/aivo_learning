import { describe, expect, it } from "vitest";
import {
  createRateLimitRedis,
  presentedAccessToken,
  principalOrIpRateLimitKey,
  sharedRateLimitOptions,
} from "../fastify.js";

const verify = async (token: string) => {
  if (token === "good") return { sub: "user-1", tenantId: "tenant-1" };
  if (token === "admin") return { sub: "admin-1" };
  throw new Error("invalid token");
};

const req = (headers: Record<string, string> = {}, ip = "10.0.0.9") => ({ ip, headers });

describe("principalOrIpRateLimitKey", () => {
  it("keys a verified bearer by principal, never by IP", async () => {
    expect(await principalOrIpRateLimitKey(req({ authorization: "Bearer good" }), verify)).toBe("principal:tenant-1:user-1");
    expect(await principalOrIpRateLimitKey(req({ cookie: "a=b; access_token=good" }), verify)).toBe("principal:tenant-1:user-1");
    expect(await principalOrIpRateLimitKey(req({ authorization: "Bearer admin" }), verify)).toBe("principal:-:admin-1");
  });

  it("keys everything unverifiable by client IP, so no header can choose a bucket", async () => {
    expect(await principalOrIpRateLimitKey(req(), verify)).toBe("ip:10.0.0.9");
    expect(await principalOrIpRateLimitKey(req({ authorization: "Bearer forged" }), verify)).toBe("ip:10.0.0.9");
    expect(
      await principalOrIpRateLimitKey(req({ "x-forwarded-for": "1.2.3.4", "x-aivo-user": "someone-else" }), verify),
    ).toBe("ip:10.0.0.9");
  });

  it("reads the bearer first, then the access_token cookie", () => {
    expect(presentedAccessToken(req({ authorization: "Bearer a", cookie: "access_token=b" }))).toBe("a");
    expect(presentedAccessToken(req({ cookie: "x=1; access_token=b%2Bc" }))).toBe("b+c");
    expect(presentedAccessToken(req({ authorization: "Basic zzz" }))).toBe(null);
  });
});

/** A fake ioredis `eval` that keeps per-key counters (shared across "replicas"). */
function fakeRedis() {
  const counts = new Map<string, number>();
  const keys: string[] = [];
  return {
    keys,
    down: false,
    async eval(_script: string, _n: number, key: string | number, ttl: string | number) {
      if (this.down) throw new Error("ECONNREFUSED");
      keys.push(String(key));
      const next = (counts.get(String(key)) ?? 0) + 1;
      counts.set(String(key), next);
      return [next, Number(ttl)];
    },
  };
}

function incr(store: any, key: string): Promise<{ current: number; ttl: number }> {
  return new Promise((resolve, reject) =>
    store.incr(key, (err: Error | null, res: any) => (err ? reject(err) : resolve(res)), 60_000, 5),
  );
}

describe("sharedRateLimitOptions", () => {
  it("counts in the shared Redis store, namespaced per service, keyed by verified principal", async () => {
    const redis = fakeRedis();
    const opts = sharedRateLimitOptions({ max: 5, timeWindow: "1 minute", verify, redis, nameSpace: "rl:tutor-svc:" });
    expect(opts.max).toBe(5);
    const keyGenerator = opts.keyGenerator as (r: unknown) => Promise<string>;
    const key = await keyGenerator(req({ authorization: "Bearer good" }));
    expect(key).toBe("principal:tenant-1:user-1");
    const Store = opts.store as new () => any;
    // Two replicas, one shared counter.
    const replicaA = new Store();
    const replicaB = new Store();
    expect((await incr(replicaA, key)).current).toBe(1);
    expect((await incr(replicaB, key)).current).toBe(2);
    expect(redis.keys[0]).toBe("rl:tutor-svc:principal:tenant-1:user-1");
    // Route-level limits get their own prefix.
    const child = replicaA.child({ routeInfo: { method: "POST", url: "/api/x" } });
    await incr(child, key);
    expect(redis.keys[2]).toBe("rl:tutor-svc:POST/api/x-principal:tenant-1:user-1");
  });

  it("fails closed to a per-replica window when Redis errors (never a 500, never unlimited)", async () => {
    const redis = fakeRedis();
    const degraded: unknown[] = [];
    const opts = sharedRateLimitOptions({
      max: 2,
      timeWindow: "1 minute",
      verify,
      redis,
      nameSpace: "rl:t:",
      onDegraded: (err) => degraded.push(err),
    });
    const store = new (opts.store as new () => any)();
    redis.down = true;
    expect((await incr(store, "ip:1.1.1.1")).current).toBe(1);
    expect((await incr(store, "ip:1.1.1.1")).current).toBe(2);
    expect((await incr(store, "ip:1.1.1.1")).current).toBe(3);
    expect(degraded.length).toBe(3);
  });

  it("uses the plugin's in-memory store without Redis", () => {
    const opts = sharedRateLimitOptions({ max: 5, timeWindow: "1 minute", verify, nameSpace: "rl:t:" });
    expect("store" in opts).toBe(false);
    expect("redis" in opts).toBe(false);
  });

  it("creates a Redis client only when REDIS_URL is set", () => {
    expect(createRateLimitRedis({})).toBeUndefined();
    expect(createRateLimitRedis({ REDIS_URL: "  " })).toBeUndefined();
  });
});
