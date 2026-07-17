import { describe, expect, it } from "vitest";
import {
  consumeRateLimit,
  cleanupExpired,
  enforceRateLimit,
  rateLimitHeaders,
  type RateLimitDb,
} from "../index.js";

/** A fake db that simulates the atomic bucket in memory for unit tests. */
function fakeDb(state: { count: number; resetAt: Date }): RateLimitDb {
  return {
    async execute() {
      // Mimic the RETURNING shape the real query produces.
      const now = Date.now();
      const retry = Math.max(0, Math.ceil((state.resetAt.getTime() - now) / 1000));
      return {
        rows: [
          { count: state.count, reset_at: state.resetAt, retry_after: retry },
        ],
      };
    },
  };
}

describe("consumeRateLimit", () => {
  it("allows when count is within burst and reports remaining", async () => {
    const resetAt = new Date(Date.now() + 60_000);
    const decision = await consumeRateLimit(fakeDb({ count: 3, resetAt }), {
      scope: "ef:write",
      subject: "u1",
      burst: 60,
      windowSeconds: 60,
    });
    expect(decision.allowed).toBe(true);
    expect(decision.count).toBe(3);
    expect(decision.remaining).toBe(57);
    expect(decision.limit).toBe(60);
    expect(decision.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("blocks once count exceeds burst", async () => {
    const resetAt = new Date(Date.now() + 30_000);
    const decision = await consumeRateLimit(fakeDb({ count: 61, resetAt }), {
      scope: "ef:write",
      subject: "u1",
      burst: 60,
      windowSeconds: 60,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.remaining).toBe(0);
    expect(decision.retryAfterSeconds).toBeGreaterThan(0);
    expect(decision.retryAfterSeconds).toBeLessThanOrEqual(30);
  });

  it("rejects invalid options", async () => {
    await expect(
      consumeRateLimit(fakeDb({ count: 1, resetAt: new Date() }), {
        scope: "s",
        subject: "u",
        burst: 0,
        windowSeconds: 60,
      }),
    ).rejects.toThrow(/burst/);
  });
});

describe("rateLimitHeaders", () => {
  it("omits Retry-After when allowed, includes it when blocked", () => {
    const base = {
      count: 1,
      remaining: 5,
      limit: 6,
      resetAtEpochSeconds: 1000,
      retryAfterSeconds: 42,
    };
    expect(rateLimitHeaders({ ...base, allowed: true })["Retry-After"]).toBeUndefined();
    expect(rateLimitHeaders({ ...base, allowed: false })["Retry-After"]).toBe("42");
    expect(rateLimitHeaders({ ...base, allowed: true })["X-RateLimit-Limit"]).toBe("6");
  });
});

describe("enforceRateLimit", () => {
  it("sends a 429 with Retry-After when blocked", async () => {
    const resetAt = new Date(Date.now() + 20_000);
    const headers: Record<string, string> = {};
    let sentCode: number | undefined;
    let sentBody: unknown;
    const reply = {
      header(k: string, v: string) {
        headers[k] = v;
        return reply;
      },
      code(n: number) {
        sentCode = n;
        return {
          send(body: unknown) {
            sentBody = body;
            return reply;
          },
        };
      },
    };
    const ok = await enforceRateLimit(
      fakeDb({ count: 61, resetAt }),
      { scope: "ef:write", subject: "u1", burst: 60, windowSeconds: 60 },
      reply,
    );
    expect(ok).toBe(false);
    expect(sentCode).toBe(429);
    expect(headers["Retry-After"]).toBeDefined();
    expect((sentBody as { error: string }).error).toBe("too_many_requests");
  });

  it("returns true and sets headers when allowed", async () => {
    const resetAt = new Date(Date.now() + 60_000);
    const headers: Record<string, string> = {};
    const reply = {
      header(k: string, v: string) {
        headers[k] = v;
        return reply;
      },
      code() {
        throw new Error("should not send a response when allowed");
      },
    };
    const ok = await enforceRateLimit(
      fakeDb({ count: 2, resetAt }),
      { scope: "ef:write", subject: "u1", burst: 60, windowSeconds: 60 },
      reply,
    );
    expect(ok).toBe(true);
    expect(headers["X-RateLimit-Remaining"]).toBe("58");
    expect(headers["Retry-After"]).toBeUndefined();
  });
});

describe("cleanupExpired", () => {
  it("reports the number of rows removed", async () => {
    const db: RateLimitDb = {
      async execute() {
        return { rowCount: 4 };
      },
    };
    expect(await cleanupExpired(db)).toBe(4);
  });
});
