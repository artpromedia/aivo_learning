/**
 * Control-plane Clerk session bridge contract (WS-R2).
 *
 * Pins the four postures that keep this door safe:
 *   - DARK: flag unset → non-disclosing 404 and the exchange is never called;
 *   - mfaPending → the challenge rides the strict aivo_platform_mfa_challenge
 *     cookie and the client is sent to /login/mfa — no session yet;
 *   - refusals map to non-disclosing copy with the upstream status;
 *   - a non-pending success FAILS SAFE (502): this handler must never mint
 *     an aal2 session no MFA step actually earned.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/identity", () => ({
  platformClerkExchange: vi.fn(),
}));

const cookieSet = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({ set: cookieSet }),
}));

import { platformClerkExchange } from "@/lib/auth/identity";
import { POST } from "../route";

function request(token?: string): NextRequest {
  return new NextRequest("https://admin.aivolearning.com/api/auth/clerk/session", {
    method: "POST",
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

describe("platform-admin Clerk session bridge", () => {
  const priorFlag = process.env.PLATFORM_CLERK_ENABLED;
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.PLATFORM_CLERK_ENABLED = "true";
  });
  afterEach(() => {
    if (priorFlag === undefined) delete process.env.PLATFORM_CLERK_ENABLED;
    else process.env.PLATFORM_CLERK_ENABLED = priorFlag;
  });

  it("dark by default: without the flag the route is a non-disclosing 404", async () => {
    delete process.env.PLATFORM_CLERK_ENABLED;
    const res = await POST(request("clerk_tok"));
    expect(res.status).toBe(404);
    expect(platformClerkExchange).not.toHaveBeenCalled();
  });

  it("no bearer → 401, exchange never called", async () => {
    const res = await POST(request());
    expect(res.status).toBe(401);
    expect(platformClerkExchange).not.toHaveBeenCalled();
  });

  it("mfaPending → strict challenge cookie + sealed Clerk-binding cookie + /login/mfa, no session write", async () => {
    vi.mocked(platformClerkExchange).mockResolvedValue({
      ok: true,
      mfaPending: true,
      challengeToken: "mfa_tok_1",
      method: "totp",
      clerk: { issuer: "https://clerk.platform.test", subject: "user_2op", sessionId: "sess_2op" },
    });
    const res = await POST(request("clerk_tok"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ next: "/login/mfa" });
    expect(cookieSet).toHaveBeenCalledWith(
      "aivo_platform_mfa_challenge",
      "mfa_tok_1",
      expect.objectContaining({ httpOnly: true, secure: true, sameSite: "strict", maxAge: 300 }),
    );
    // P1-3: the verified Clerk identity rides its own sealed strict cookie,
    // tied to this exact challenge, so /api/auth/mfa can anchor the session.
    expect(cookieSet).toHaveBeenCalledWith(
      "aivo_platform_clerk_binding",
      expect.any(String),
      expect.objectContaining({ httpOnly: true, secure: true, sameSite: "strict", maxAge: 300 }),
    );
  });

  it("mfaPending WITHOUT the verified Clerk identity fails SAFE — 502, no cookies", async () => {
    vi.mocked(platformClerkExchange).mockResolvedValue({
      ok: true,
      mfaPending: true,
      challengeToken: "mfa_tok_1",
      method: "totp",
    });
    const res = await POST(request("clerk_tok"));
    expect(res.status).toBe(502);
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("LINK_REQUIRED → 403 provisioning copy; INVALID_CREDENTIALS → 401", async () => {
    vi.mocked(platformClerkExchange).mockResolvedValue({
      ok: false,
      status: 403,
      error: "LINK_REQUIRED",
    });
    const res = await POST(request("clerk_tok"));
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toMatch(/not yet provisioned/);

    vi.mocked(platformClerkExchange).mockResolvedValue({
      ok: false,
      status: 401,
      error: "INVALID_CREDENTIALS",
    });
    expect((await POST(request("clerk_tok"))).status).toBe(401);
  });

  it("a non-pending success fails SAFE — 502, never a session", async () => {
    vi.mocked(platformClerkExchange).mockResolvedValue({
      ok: true,
      mfaPending: false,
      userId: "op_1",
      role: "PLATFORM_ADMIN",
      tenantId: null,
      accessToken: "tok",
    });
    const res = await POST(request("clerk_tok"));
    expect(res.status).toBe(502);
    expect(cookieSet).not.toHaveBeenCalled();
  });
});
