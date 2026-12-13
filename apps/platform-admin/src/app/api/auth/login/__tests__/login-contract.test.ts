/**
 * Platform login BFF contract: whenever this route handles the request, the
 * browser gets JSON `{error|next, requestId}` with Cache-Control: no-store and
 * an x-request-id header — including identity-svc 5xx/timeouts, malformed
 * upstream bodies, and a throwing cookie/session write. The structured log
 * line names the failing stage + upstream status and never carries the
 * email, password, token, or any request/upstream body.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const cookieSet = vi.fn();
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ set: cookieSet })),
}));
vi.mock("@/lib/auth/session", () => ({
  writePlatformSession: vi.fn(async () => {}),
}));
vi.mock("@/lib/env", () => ({
  SESSION: { audience: "aivo:platform-admin", issuer: "aivo:identity-svc" },
}));

import { writePlatformSession } from "@/lib/auth/session";
import { POST } from "../route";

const EMAIL = "ops@aivolearning.com";
const PASSWORD = "correct horse battery staple";
const ACCESS_TOKEN = `h.${Buffer.from(JSON.stringify({ sub: "op_1", role: "PLATFORM_ADMIN" })).toString("base64url")}.s`;

function req(body: unknown = { email: EMAIL, password: PASSWORD }, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("https://admin.aivolearning.com/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const upstream = (payload: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(typeof payload === "string" ? payload : JSON.stringify(payload), {
    status,
    headers: { "content-type": typeof payload === "string" ? "text/html" : "application/json", ...headers },
  });

const fetchMock = vi.fn();
let logs: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  process.env.IDENTITY_SVC_URL = "http://identity-svc:3000";
  vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
  vi.stubGlobal("fetch", fetchMock);
  logs = [];
  vi.spyOn(console, "info").mockImplementation((l: unknown) => void logs.push(String(l)));
  vi.spyOn(console, "error").mockImplementation((l: unknown) => void logs.push(String(l)));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function call(r: NextRequest = req()) {
  const res = await POST(r);
  const body = (await res.json()) as Record<string, unknown>;
  return { res, body };
}

/** The documented envelope — asserted on every path. */
function expectEnvelope(res: Response, body: Record<string, unknown>) {
  expect(res.headers.get("content-type")).toMatch(/^application\/json/);
  expect(res.headers.get("cache-control")).toBe("no-store");
  const id = res.headers.get("x-request-id");
  expect(id).toMatch(/^[A-Za-z0-9._-]{8,64}$/);
  expect(body.requestId).toBe(id);
  expect(typeof body.error === "string" || typeof body.next === "string").toBe(true);
}

function lastLog(): Record<string, unknown> {
  expect(logs.length).toBeGreaterThan(0);
  const joined = logs.join("\n");
  expect(joined).not.toContain(EMAIL);
  expect(joined).not.toContain(PASSWORD);
  expect(joined).not.toContain(ACCESS_TOKEN);
  expect(joined).not.toContain("mfa_tok");
  return JSON.parse(logs[logs.length - 1]!) as Record<string, unknown>;
}

describe("POST /api/auth/login — envelope contract", () => {
  it("requires workforce SSO before parsing or sending a password when the rollout is enabled", async () => {
    vi.stubEnv("PLATFORM_STAFF_SSO_REQUIRED", "true");
    const r = req();
    const parse = vi.spyOn(r, "json");
    const { res, body } = await call(r);
    expectEnvelope(res, body);
    expect(res.status).toBe(403);
    expect(body.error).toBe("STAFF_SSO_REQUIRED");
    expect(parse).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("keeps password login when customer auth entry v2 is on but staff SSO is not required", async () => {
    vi.stubEnv("AIVO_AUTH_ENTRY_V2", "true");
    vi.stubEnv("PLATFORM_STAFF_SSO_REQUIRED", "");
    fetchMock.mockResolvedValueOnce(upstream({ mfaPending: true, mfaToken: "mfa_tok", mfaMethod: "totp" }));
    const { res, body } = await call();
    expectEnvelope(res, body);
    expect(body.error).not.toBe("STAFF_SSO_REQUIRED");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toContain("/api/auth/admin-login");
  });

  it("identity 401 → 401 INVALID_CREDENTIALS (generic, same as unknown account)", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ error: "Invalid credentials" }, 401));
    const { res, body } = await call();
    expect(res.status).toBe(401);
    expect(body.error).toBe("INVALID_CREDENTIALS");
    expectEnvelope(res, body);
    expect(lastLog()).toMatchObject({ event: "platform_login", stage: "identity", upstreamStatus: 401, cause: "INVALID_CREDENTIALS" });
  });

  it("identity 400 (schema-rejected email) is indistinguishable from a wrong password", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ error: "body/email must match format" }, 400));
    const { res, body } = await call();
    expect(res.status).toBe(401);
    expect(body).toEqual({ error: "INVALID_CREDENTIALS", requestId: res.headers.get("x-request-id") });
  });

  it("identity 403 (wrong surface) → 403 ROLE_NOT_AUTHORIZED with no upstream prose", async () => {
    fetchMock.mockResolvedValueOnce(
      upstream({ error: "District administrators must sign in at district.aivolearning.com.", wrongSurface: "district" }, 403),
    );
    const { res, body } = await call();
    expect(res.status).toBe(403);
    expect(body.error).toBe("ROLE_NOT_AUTHORIZED");
    expect(JSON.stringify(body)).not.toContain("district");
    expectEnvelope(res, body);
  });

  it("identity 429 → 429 RATE_LIMITED and forwards Retry-After", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ error: "Too Many Requests" }, 429, { "retry-after": "42" }));
    const { res, body } = await call();
    expect(res.status).toBe(429);
    expect(body.error).toBe("RATE_LIMITED");
    expect(res.headers.get("retry-after")).toBe("42");
    expectEnvelope(res, body);
  });

  it.each([500, 502, 503])("identity %i → 503 UNAVAILABLE, upstream status logged", async (status) => {
    fetchMock.mockResolvedValueOnce(upstream("<html>stack trace at db.select()</html>", status));
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(body.error).toBe("UNAVAILABLE");
    expect(JSON.stringify(body)).not.toContain("stack");
    expectEnvelope(res, body);
    expect(lastLog()).toMatchObject({ stage: "identity", upstreamStatus: status, cause: "UPSTREAM_ERROR", status: 503 });
  });

  it("identity MFA delivery failure → 503 MFA_DELIVERY_FAILED", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ error: "Failed to send verification code.", code: "MFA_DELIVERY_FAILED" }, 503));
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(body.error).toBe("MFA_DELIVERY_FAILED");
    expect(lastLog()).toMatchObject({ upstreamCode: "MFA_DELIVERY_FAILED" });
  });

  it("identity timeout → 503 UNAVAILABLE, cause IDENTITY_TIMEOUT", async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("timed out"), { name: "TimeoutError" }));
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(body.error).toBe("UNAVAILABLE");
    expectEnvelope(res, body);
    expect(lastLog()).toMatchObject({ cause: "IDENTITY_TIMEOUT" });
  });

  it("identity unreachable (ECONNREFUSED) → 503 UNAVAILABLE, cause IDENTITY_UNREACHABLE", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(lastLog()).toMatchObject({ cause: "IDENTITY_UNREACHABLE" });
    expectEnvelope(res, body);
  });

  it("IDENTITY_SVC_URL unset → 503 UNAVAILABLE, cause IDENTITY_UNCONFIGURED", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(lastLog()).toMatchObject({ cause: "IDENTITY_UNCONFIGURED" });
    expectEnvelope(res, body);
  });

  it("INTERNAL_SERVICE_KEY unset → 503 UNAVAILABLE, cause IDENTITY_UNCONFIGURED, no upstream call", async () => {
    vi.stubEnv("INTERNAL_SERVICE_KEY", "");
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(lastLog()).toMatchObject({ cause: "IDENTITY_UNCONFIGURED" });
    expectEnvelope(res, body);
  });

  it("presents the internal service key to identity-svc admin-login", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ mfaPending: true, mfaToken: "t", mfaMethod: "totp" }, 200));
    await call();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://identity-svc:3000/api/auth/admin-login");
    expect((init.headers as Record<string, string>)["x-internal-key"]).toBe("test-internal-key");
  });

  it.each([
    ["non-JSON 200", "<html>ok</html>"],
    ["JSON array", [1, 2]],
    ["missing token and role", { user: {} }],
    ["mfaPending without token", { mfaPending: true }],
  ])("malformed upstream success (%s) → 503 UNAVAILABLE, cause MALFORMED_LOGIN", async (_label, payload) => {
    fetchMock.mockResolvedValueOnce(upstream(payload as unknown, 200));
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(body.error).toBe("UNAVAILABLE");
    expectEnvelope(res, body);
    expect(lastLog()).toMatchObject({ cause: "MALFORMED_LOGIN", upstreamStatus: 200 });
  });

  it("non-platform role with valid credentials → 403 ROLE_NOT_AUTHORIZED (role gate kept)", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ accessToken: "a.b.c", user: { id: "u1", role: "TEACHER" } }));
    const { res, body } = await call();
    expect(res.status).toBe(403);
    expect(body.error).toBe("ROLE_NOT_AUTHORIZED");
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("MFA-pending success → 200 {next:/login/mfa}, challenge + method cookies set server-side", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ mfaPending: true, mfaToken: "mfa_tok_123", mfaMethod: "email" }));
    const { res, body } = await call();
    expect(res.status).toBe(200);
    expect(body.next).toBe("/login/mfa");
    expect(JSON.stringify(body)).not.toContain("mfa_tok");
    expectEnvelope(res, body);
    expect(cookieSet).toHaveBeenCalledWith("aivo_platform_mfa_challenge", "mfa_tok_123", expect.objectContaining({ httpOnly: true, secure: true, sameSite: "strict" }));
    expect(cookieSet).toHaveBeenCalledWith("aivo_platform_mfa_method", "email", expect.anything());
    expect(lastLog()).toMatchObject({ stage: "mfa_cookie", outcome: "MFA_PENDING" });
  });

  it("session success → 200 {next:/platform} and the session is written", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ accessToken: ACCESS_TOKEN, user: { id: "op_1", role: "SUPPORT", name: "Op" } }));
    const { res, body } = await call();
    expect(res.status).toBe(200);
    expect(body.next).toBe("/platform");
    expectEnvelope(res, body);
    expect(writePlatformSession).toHaveBeenCalledWith(expect.objectContaining({ role: "SUPPORT", userId: "op_1", audience: "aivo:platform-admin" }));
    expect(lastLog()).toMatchObject({ stage: "session_write", outcome: "SESSION_ISSUED" });
  });

  it("thrown session write → 503 UNAVAILABLE JSON (not an HTML 500)", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ accessToken: ACCESS_TOKEN, user: { id: "op_1", role: "PLATFORM_ADMIN" } }));
    vi.mocked(writePlatformSession).mockRejectedValueOnce(new Error(`PLATFORM_SESSION_KEY missing ${ACCESS_TOKEN}`));
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(body.error).toBe("UNAVAILABLE");
    expectEnvelope(res, body);
    expect(lastLog()).toMatchObject({ stage: "session_write", cause: "Error" });
  });

  it("thrown MFA cookie write → 503 UNAVAILABLE JSON", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ mfaPending: true, mfaToken: "mfa_tok_123", mfaMethod: "totp" }));
    cookieSet.mockImplementationOnce(() => {
      throw new Error("Cookies can only be modified in a Server Action or Route Handler");
    });
    const { res, body } = await call();
    expect(res.status).toBe(503);
    expect(body.error).toBe("UNAVAILABLE");
    expectEnvelope(res, body);
    expect(lastLog()).toMatchObject({ stage: "mfa_cookie" });
  });

  it.each([
    ["empty object", {}],
    ["non-JSON body", "email=x&password=y"],
    ["non-string fields", { email: ["a"], password: 1 }],
  ])("%s → 400 FIELDS_REQUIRED without calling identity", async (_label, payload) => {
    const { res, body } = await call(req(payload));
    expect(res.status).toBe(400);
    expect(body.error).toBe("FIELDS_REQUIRED");
    expect(fetchMock).not.toHaveBeenCalled();
    expectEnvelope(res, body);
  });

  it("adopts a shape-valid inbound x-request-id and forwards it to identity-svc", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ error: "Invalid credentials" }, 401));
    const { res } = await call(req(undefined, { "x-request-id": "edge-req-12345678" }));
    expect(res.headers.get("x-request-id")).toBe("edge-req-12345678");
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect((init.headers as Record<string, string>)["x-request-id"]).toBe("edge-req-12345678");
    expect(lastLog()).toMatchObject({ requestId: "edge-req-12345678" });
  });

  it("replaces an invalid inbound x-request-id", async () => {
    fetchMock.mockResolvedValueOnce(upstream({ error: "Invalid credentials" }, 401));
    const { res } = await call(req(undefined, { "x-request-id": "bad id <script>" }));
    expect(res.headers.get("x-request-id")).not.toContain("<");
  });
});
