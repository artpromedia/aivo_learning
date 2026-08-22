/**
 * Round 9 — the step-up exchange RETAINS the exact grant identity-svc
 * returns. The old handler read only `verifyRes.ok`, DISCARDED identity's
 * jti/sid/factor-bound stepUpToken, and minted an unbound local one that
 * the backends' round-8+ verifiers reject. These tests pin the repair:
 *   - the token identity-svc returns is the token the client receives,
 *     byte for byte;
 *   - the same exact token is stamped once onto the session (for the BFF's
 *     single forwarding attempt) alongside the UI chip state;
 *   - a verify response without a stepUpToken is a refusal, never a mint.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/session", () => ({
  readPlatformSession: vi.fn(),
  writePlatformSession: vi.fn(),
}));
vi.mock("@/lib/auth/claims", () => ({
  validatePlatformClaims: vi.fn(() => ({ ok: true })),
}));
vi.mock("@/lib/auth/rbac", () => ({
  actorFromSession: vi.fn(() => ({})),
  can: vi.fn(() => true),
}));
vi.mock("@aivo/security/platform", () => ({
  highRiskOperation: vi.fn(() => ({
    permission: "platform.config.update",
    scope: "config:update",
  })),
}));
vi.mock("@/lib/auth/mint", () => ({
  isJwtExpired: vi.fn(() => false),
  mintPlatformServiceToken: vi.fn(),
}));
vi.mock("@/lib/auth/audit", () => ({
  buildHighRiskAuditEvent: vi.fn((e: unknown) => e),
  emitPlatformAudit: vi.fn(),
}));
vi.mock("@/lib/env", () => ({
  SESSION: { audience: "aivo:platform-admin", issuer: "aivo:identity-svc" },
}));

import { readPlatformSession, writePlatformSession } from "@/lib/auth/session";
import { POST } from "../route";

const SESSION_FIXTURE = {
  userId: "op_1",
  role: "PLATFORM_ADMIN",
  email: "ops@aivolearning.com",
  accessToken: "tok_live",
  audience: "aivo:platform-admin",
  issuer: "aivo:identity-svc",
  mfa: true,
  assuranceLevel: "aal2",
  issuedAt: Date.now(),
};

function totpRequest(): NextRequest {
  return new NextRequest("http://admin.local/api/auth/step-up", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "config.update", method: "totp", code: "123456" }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.IDENTITY_SVC_URL = "http://identity-svc.test:3000";
  vi.mocked(readPlatformSession).mockResolvedValue(SESSION_FIXTURE as never);
});

describe("platform-admin step-up handoff (round 9)", () => {
  it("returns and stores the EXACT identity-issued stepUpToken", async () => {
    const identityGrant = "header.identity-grant-payload.sig";
    const fetchSpy = vi
      .fn()
      // initiate
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ factor: "totp", challengeToken: "chal.jwt" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      // verify — identity returns the real grant
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ stepUpToken: identityGrant, scope: "config:update", factor: "totp" }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(totpRequest());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; token: string; scope: string };
    // Byte-for-byte the token identity-svc issued — no local re-mint exists.
    expect(body.token).toBe(identityGrant);
    expect(body.scope).toBe("config:update");

    // The session holds the SAME exact token once, plus the UI chip state.
    expect(writePlatformSession).toHaveBeenCalledTimes(1);
    const written = vi.mocked(writePlatformSession).mock.calls[0][0] as Record<string, unknown>;
    expect(written.stepUpToken).toBe(identityGrant);
    expect(written.stepUpScope).toBe("config:update");
    expect(typeof written.stepUpUntil).toBe("number");
  });

  it("refuses when identity verifies but returns no stepUpToken (never mints a substitute)", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ factor: "totp", challengeToken: "chal.jwt" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({}), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(totpRequest());
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "step_up_failed" });
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("refuses on a failed identity verify without touching the session", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ factor: "totp", challengeToken: "chal.jwt" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "Verification failed" }), {
          status: 400,
          headers: { "content-type": "application/json" },
        }),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(totpRequest());
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "step_up_failed" });
    expect(writePlatformSession).not.toHaveBeenCalled();
  });
});
