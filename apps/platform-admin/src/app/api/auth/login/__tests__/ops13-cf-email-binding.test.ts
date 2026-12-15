/**
 * D18 OPS-13: Cloudflare Access email binding at staff sign-in (`POST /api/auth/login`).
 *
 * `middleware.ts` strips any client-supplied `x-aivo-cf-*` header and stamps
 * `x-aivo-cf-access-email` ONLY from a cryptographically verified
 * `Cf-Access-Jwt-Assertion`. Under the adopted single-sign-in plan
 * (`one-console-plan.md` §10, D18 Choice 1), staff pass Cloudflare Access and
 * then sign in with password + MFA; sign-in MUST refuse when the verified
 * Cloudflare Access email differs from the staff member's email.
 *
 * Paired with Devin's OPS-13 login binding (`cbc73c64`), verifying match
 * (case-insensitive), local-dev absence, and 403 `CF_ACCESS_EMAIL_MISMATCH`
 * refusal before calling identity-svc.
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
import { CF_ACCESS_EMAIL_HEADER } from "@/lib/security/request-gate";
import { POST } from "../route";

const STAFF_EMAIL = "ops@aivolearning.com";
const OTHER_CF_EMAIL = "other-staff@aivolearning.com";
const PASSWORD = "correct horse battery staple";
const ACCESS_TOKEN = `h.${Buffer.from(JSON.stringify({ sub: "op_1", role: "SUPPORT" })).toString("base64url")}.s`;

function loginReq(email: string, cfAccessEmail?: string): NextRequest {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (cfAccessEmail !== undefined) {
    headers[CF_ACCESS_EMAIL_HEADER] = cfAccessEmail;
  }
  return new NextRequest("https://admin.aivolearning.com/api/auth/login", {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password: PASSWORD }),
  });
}

function upstreamOk(email: string) {
  return new Response(
    JSON.stringify({
      accessToken: ACCESS_TOKEN,
      user: { id: "op_1", role: "SUPPORT", email, name: "Staff Operator" },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  process.env.IDENTITY_SVC_URL = "http://identity-svc:3000";
  vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
  vi.stubEnv("PLATFORM_STAFF_SSO_REQUIRED", "");
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("D18 OPS-13 — Cloudflare Access email binding on POST /api/auth/login", () => {
  it("allows sign-in when x-aivo-cf-access-email matches the staff member's email case-insensitively", async () => {
    fetchMock.mockResolvedValueOnce(upstreamOk(STAFF_EMAIL));
    const res = await POST(loginReq(STAFF_EMAIL, "OPS@AivoLearning.com"));
    expect(res.status).toBe(200);
    expect(writePlatformSession).toHaveBeenCalledTimes(1);
  });

  it("allows sign-in when x-aivo-cf-access-email is absent (local dev without Cloudflare Access)", async () => {
    fetchMock.mockResolvedValueOnce(upstreamOk(STAFF_EMAIL));
    const res = await POST(loginReq(STAFF_EMAIL));
    expect(res.status).toBe(200);
    expect(writePlatformSession).toHaveBeenCalledTimes(1);
  });

  it("OPS-13: refuses sign-in with 403 CF_ACCESS_EMAIL_MISMATCH before identity-svc and writes no session or MFA cookie", async () => {
    fetchMock.mockResolvedValueOnce(upstreamOk(STAFF_EMAIL));
    const res = await POST(loginReq(STAFF_EMAIL, OTHER_CF_EMAIL));
    const body = (await res.json()) as Record<string, unknown>;
    expect(res.status).toBe(403);
    expect(body.error).toBe("CF_ACCESS_EMAIL_MISMATCH");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(writePlatformSession).not.toHaveBeenCalled();
    expect(cookieSet).not.toHaveBeenCalled();
  });
});
