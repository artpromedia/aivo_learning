/**
 * Real-Postgres proof that the distributed limiter holds cluster-wide.
 *
 * Boots against AIVO_TEST_DATABASE_URL when provided (CI provisions one),
 * else skips cleanly. Two independent drizzle handles stand in for two
 * replicas sharing the same Postgres — the limit must hold across both.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import { consumeRateLimit, cleanupExpired } from "../index.js";

const URL = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL || "";
const describeIf = URL ? describe : describe.skip;

let sqlA: ReturnType<typeof postgres> | null = null;
let sqlB: ReturnType<typeof postgres> | null = null;
let replicaA: ReturnType<typeof drizzle> | null = null;
let replicaB: ReturnType<typeof drizzle> | null = null;

describeIf("distributed rate limiter (real Postgres)", () => {
  beforeAll(async () => {
    sqlA = postgres(URL, { max: 4 });
    sqlB = postgres(URL, { max: 4 });
    replicaA = drizzle(sqlA);
    replicaB = drizzle(sqlB);
    await sqlA`
      CREATE TABLE IF NOT EXISTS rate_limits (
        scope varchar(64) NOT NULL,
        subject varchar(255) NOT NULL,
        count integer NOT NULL DEFAULT 0,
        reset_at timestamptz NOT NULL,
        PRIMARY KEY (scope, subject)
      )
    `;
    await sqlA`DELETE FROM rate_limits WHERE scope = 'test:multi'`;
  });

  afterAll(async () => {
    if (sqlA) await sqlA`DELETE FROM rate_limits WHERE scope = 'test:multi'`;
    await sqlA?.end();
    await sqlB?.end();
  });

  it("enforces the burst across two replicas concurrently", async () => {
    const burst = 20;
    const subject = "learner-xyz";
    // Fire 40 concurrent requests split across both replicas.
    const calls = Array.from({ length: 40 }, (_, i) =>
      consumeRateLimit(i % 2 === 0 ? replicaA! : replicaB!, {
        scope: "test:multi",
        subject,
        burst,
        windowSeconds: 60,
      }),
    );
    const decisions = await Promise.all(calls);
    const allowed = decisions.filter((d) => d.allowed).length;
    // Exactly `burst` requests may pass, cluster-wide — not 2×burst.
    expect(allowed).toBe(burst);
    // Blocked decisions carry a positive Retry-After.
    const blocked = decisions.filter((d) => !d.allowed);
    expect(blocked.length).toBe(40 - burst);
    for (const d of blocked) expect(d.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("resets after the window expires", async () => {
    const subject = "learner-reset";
    const first = await consumeRateLimit(replicaA!, {
      scope: "test:multi",
      subject,
      burst: 1,
      windowSeconds: 1,
    });
    expect(first.allowed).toBe(true);
    const second = await consumeRateLimit(replicaA!, {
      scope: "test:multi",
      subject,
      burst: 1,
      windowSeconds: 1,
    });
    expect(second.allowed).toBe(false);
    // Force the window to expire and confirm the counter resets.
    await sqlA!`UPDATE rate_limits SET reset_at = now() - interval '2 seconds' WHERE scope = 'test:multi' AND subject = ${subject}`;
    const third = await consumeRateLimit(replicaA!, {
      scope: "test:multi",
      subject,
      burst: 1,
      windowSeconds: 1,
    });
    expect(third.allowed).toBe(true);
  });

  it("cleanupExpired removes stale windows", async () => {
    await sqlA!`INSERT INTO rate_limits (scope, subject, count, reset_at) VALUES ('test:multi','stale',5, now() - interval '2 hours')`;
    const removed = await cleanupExpired(replicaA!);
    expect(removed).toBeGreaterThanOrEqual(1);
    const rows = await sqlA!`SELECT 1 FROM rate_limits WHERE scope='test:multi' AND subject='stale'`;
    expect(rows.length).toBe(0);
  });
});
