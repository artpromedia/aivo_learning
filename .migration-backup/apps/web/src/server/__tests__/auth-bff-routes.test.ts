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
  it("proxies the identity-svc 201 envelope into a Result shape on success", async () => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        user: { id: "u1", email: "p@x", name: "P", role: "PARENT", tenantId: "t1" },
        accessToken: "jwt.abc",
      }), { status: 200 }),
    ));
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(new Request("http://x/api/auth/register", { method: "POST", body: JSON.stringify({ name: "P", email: "p@x", password: "12345678", role: "PARENT" }) }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("success");
    expect(body.data).toEqual({ userId: "u1", email: "p@x", name: "P", role: "parent", tenantId: "t1" });
  });
  it("surfaces a 409 EMAIL_TAKEN when identity-svc says the email is taken", async () => {
    process.env.IDENTITY_SVC_URL = "http://id:3001";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Email already registered" }), { status: 409 })));
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(new Request("http://x/api/auth/register", { method: "POST", body: JSON.stringify({ name: "P", email: "p@x", password: "12345678", role: "PARENT" }) }));
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error.code).toBe("EMAIL_TAKEN");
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
