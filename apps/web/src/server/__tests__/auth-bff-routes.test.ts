/**
 * Web BFF auth-proxy routes — /api/auth/register, /api/auth/forgot-password,
 * /api/auth/reset-password, /api/auth/verify-email. Each proxies a typed envelope
 * to identity-svc and returns 503 when IDENTITY_SVC_URL isn't set, so the
 * SignupForm / ForgotForm / VerifyEmailView / ResetPasswordView aren't routing
 * users to dead endpoints in local dev.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const ORIG_URL = process.env.IDENTITY_SVC_URL;

beforeEach(() => {
  vi.restoreAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
  if (ORIG_URL === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = ORIG_URL;
});

describe("/api/auth/register BFF route", () => {
  it("returns 503 when IDENTITY_SVC_URL is unset", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(new Request("http://x/api/auth/register", { method: "POST", body: JSON.stringify({ name: "A", email: "a@x", password: "12345678", role: "PARENT" }) }));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.status).toBe("error");
    expect(body.error.code).toBe("IDENTITY_UNCONFIGURED");
  });
  it("rejects an unsupported role with 400", async () => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(new Request("http://x/api/auth/register", { method: "POST", body: JSON.stringify({ name: "A", email: "a@x", password: "12345678", role: "PLATFORM_ADMIN" }) }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("BAD_ROLE");
  });
  it("returns the same private receipt for either address across both identity versions", async () => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    const { POST } = await import("@/app/api/auth/register/route");
    for (const [status, upstream] of [
      [200, { status: "check_email" }],
      [200, { user: { id: "u1", email: "p@x", tenantId: "t1" }, accessToken: "private" }],
      [409, { error: "Email already registered" }],
    ] as const) {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(upstream), {
        status, headers: { "set-cookie": "refreshToken=private" },
      })));
      const res = await POST(new Request("http://x/api/auth/register", {
        method: "POST", body: JSON.stringify({ name: "P", email: "p@x", password: "12345678", role: "PARENT" }),
      }));
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.has("set-cookie")).toBe(false);
      expect(await res.json()).toEqual({ status: "success", data: { next: "check_email" } });
    }
  });
  it("does not send malformed roles to the identity service", async () => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    const upstream = vi.fn();
    vi.stubGlobal("fetch", upstream);
    const { POST } = await import("@/app/api/auth/register/route");
    const result = await POST(new Request("http://x/api/auth/register", {
      method: "POST", body: JSON.stringify({ name: "P", email: "p@x", password: "12345678", role: ["PARENT"] }),
    }));
    expect(result.status).toBe(400);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(upstream).not.toHaveBeenCalled();
  });
  it.each([
    [200, { user: { id: {} } }, 502],
    [200, { status: "error", user: { id: "private" } }, 502],
    [409, { error: "different conflict" }, 409],
    [400, { reasons: ["private diagnostic", "too_short", { secret: "private" }] }, 400],
  ] as const)("does not acknowledge or expose a malformed response or unrelated conflict (%s)", async (status, body, expected) => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(body, { status })));
    const { POST } = await import("@/app/api/auth/register/route");
    const result = await POST(new Request("http://x/api/auth/register", {
      method: "POST", body: JSON.stringify({ name: "P", email: "p@x", password: "12345678", role: "PARENT" }),
    }));
    expect(result.status).toBe(expected);
    const payload = await result.json();
    expect(payload.status).toBe("error");
    expect(JSON.stringify(payload)).not.toContain("private");
    if (expected === 400) expect(payload.error.details).toEqual(["too_short"]);
  });
  it.each([400, 410, 429, 503])("preserves a non-registration refusal (%s)", async (status) => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: "private diagnostic", reasons: ["too_short"], minLength: 12,
    }), { status })));
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(new Request("http://x/api/auth/register", {
      method: "POST", body: JSON.stringify({ name: "P", email: "p@x", password: "12345678", role: "PARENT" }),
    }));
    const body = await res.json();
    expect(res.status).toBe(status);
    expect(body.status).toBe("error");
    expect(body.error.message).not.toContain("private");
    expect(body.error.details).toEqual(status === 400 ? ["too_short"] : undefined);
  });
});

describe("/api/auth/forgot-password BFF route", () => {
  it("returns 503 when identity-svc unconfigured", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const { POST } = await import("@/app/api/auth/forgot-password/route");
    const res = await POST(new Request("http://x/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: "p@x" }) }));
    expect(res.status).toBe(503);
  });
  it("proxies the identity-svc generic 'if-registered' response on success", async () => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, message: "If that email is registered, a reset link has been sent." }), { status: 200 }),
    ));
    const { POST } = await import("@/app/api/auth/forgot-password/route");
    const res = await POST(new Request("http://x/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: "p@x" }) }));
    expect(res.status).toBe(200);
    expect((await res.json()).ok).toBe(true);
  });
});

describe("/api/auth/verify-email BFF route", () => {
  it("returns 400 when token missing", async () => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    const { POST } = await import("@/app/api/auth/verify-email/route");
    const res = await POST(new Request("http://x/api/auth/verify-email", { method: "POST", body: JSON.stringify({}) }));
    expect(res.status).toBe(400);
  });
});

describe("/api/auth/reset-password BFF route", () => {
  it("returns 400 when token or newPassword missing", async () => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    const { POST } = await import("@/app/api/auth/reset-password/route");
    const res = await POST(new Request("http://x/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token: "abc" }) }));
    expect(res.status).toBe(400);
  });
});
