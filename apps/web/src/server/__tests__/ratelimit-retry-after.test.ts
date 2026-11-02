/**
 * Every 429 a route produces must tell the client WHEN to come back: Retry-After
 * (seconds) mirrors the limiter's retryAfterSeconds. Exercised end-to-end through
 * real route handlers (the layer our route tests operate at — plain Request in,
 * Response out).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { _resetRateLimits, _setRateLimitStore, checkRateLimit } from "../core/ratelimit";
import { POST as newsletterPost } from "@/app/api/marketing/newsletter/route";
import { POST as loginPost } from "@/app/api/auth/login/route";

const IP = "203.0.113.77";

beforeEach(() => {
  _resetRateLimits();
  _setRateLimitStore(null);
  vi.stubEnv("REDIS_URL", ""); // test-env resolution stays in-process
});

afterEach(() => {
  _setRateLimitStore(null);
  vi.unstubAllEnvs();
});

function newsletterReq(email: string): Request {
  return new Request("http://localhost/api/marketing/newsletter", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": IP },
    body: JSON.stringify({ email }),
  });
}

describe("marketing newsletter route", () => {
  it("responds 429 with a Retry-After header once the per-IP budget is spent", async () => {
    // Budget is 5/minute per IP; the first five may fail on COMMS_SVC_URL being
    // unset (503) but must not be rate-limited.
    for (let i = 0; i < 5; i++) {
      const res = await newsletterPost(newsletterReq(`visitor${i}@example.com`));
      expect(res.status).not.toBe(429);
    }
    const res = await newsletterPost(newsletterReq("visitor-final@example.com"));
    expect(res.status).toBe(429);
    const retryAfter = Number(res.headers.get("retry-after"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60); // window is 60s
  });
});

describe("auth login route", () => {
  it("responds 429 with a Retry-After header when the IP+email window is locked", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "http://identity.invalid"); // past the 503 config gate
    const email = "stuffer@example.com";
    // Consume the whole failure budget (10) exactly as failed logins would.
    for (let i = 0; i < 10; i++) {
      await checkRateLimit(`login:${IP}:${email}`, 10, 5 * 60_000);
    }
    const res = await loginPost(
      new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": IP },
        body: JSON.stringify({ email, password: "wrong-horse-battery" }),
      }),
    );
    expect(res.status).toBe(429);
    const retryAfter = Number(res.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(300); // window is 5 minutes
  });

  it("relays identity-svc's own cooldown as a typed 429 WITH its Retry-After, spending none of this guard's budget", async () => {
    vi.stubEnv("IDENTITY_SVC_URL", "http://identity.invalid");
    const email = "cooling@example.com";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "auth_cooldown", retryAfterSeconds: 212 }), { status: 429, headers: { "retry-after": "212" } }),
    );
    try {
      const res = await loginPost(
        new Request("http://localhost/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json", "x-forwarded-for": IP },
          body: JSON.stringify({ email, password: "right-or-wrong" }),
        }),
      );
      expect(res.status).toBe(429);
      expect(res.headers.get("retry-after")).toBe("212");
      expect((await res.json()).error.code).toBe("RATE_LIMITED");
      // The relayed cooldown is not a failed credential: the IP+email failure
      // window is untouched (a compounding lockout was the staging symptom).
      const probe = await checkRateLimit(`login:${IP}:${email}`, 10, 5 * 60_000);
      expect(probe.remaining).toBe(9);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
