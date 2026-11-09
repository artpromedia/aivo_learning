/**
 * Round 9 — the step-up exchange RETAINS the exact grant identity-svc
 * returns (no local re-mint exists).
 * Round 10 — the grant travels ONLY in the response: it is never parked on
 * the session (a session-held copy leaked to whichever BFF request ran
 * next and, being single-use, was burned before the intended mutation).
 * Code factors are two-stage and HONEST: initiation reports the factor
 * identity-svc actually issued (plus the masked email destination), and
 * verification sends the code as totpCode / emailCode / recoveryCode per
 * what the operator actually typed. These tests pin all of it:
 *   - the token identity-svc returns is the token the client receives,
 *     byte for byte, and the session write carries NO grant;
 *   - initiate surfaces identity's ACTUAL factor + sentTo, not the request;
 *   - verify kind=recovery forwards recoveryCode;
 *   - a verify response without a stepUpToken is a refusal, never a mint;
 *   - the legacy single-shot {method:"totp", code} contract is gone (400).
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

function req(body: Record<string, unknown>): NextRequest {
  return new NextRequest("http://admin.local/api/auth/step-up", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "config.write", ...body }),
  });
}

const json = (payload: unknown, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });

beforeEach(() => {
  vi.clearAllMocks();
  process.env.IDENTITY_SVC_URL = "http://identity-svc.test:3000";
  vi.mocked(readPlatformSession).mockResolvedValue(SESSION_FIXTURE as never);
});

describe("platform-admin step-up handoff (rounds 9 + 10)", () => {
  it("verify returns the EXACT identity-issued stepUpToken and parks NOTHING on the session", async () => {
    const identityGrant = "header.identity-grant-payload.sig";
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(
        json({ stepUpToken: identityGrant, scope: "config:update", factor: "totp" }),
      );
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(
      req({ method: "code", stage: "verify", challengeToken: "chal.jwt", kind: "totp", code: "123456" }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; token: string; scope: string };
    // Byte-for-byte the token identity-svc issued — no local re-mint exists.
    expect(body.token).toBe(identityGrant);
    expect(body.scope).toBe("config:update");

    // identity's verify door received the code as a TOTP code.
    const verifyBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(verifyBody.totpCode).toBe("123456");
    expect(verifyBody.challengeToken).toBe("chal.jwt");

    // Round 10: the session write carries chip state ONLY — never the grant.
    expect(writePlatformSession).toHaveBeenCalledTimes(1);
    const written = vi.mocked(writePlatformSession).mock.calls[0][0];
    expect(written).not.toHaveProperty("stepUpToken");
    expect(written.stepUpScope).toBe("config:update");
    expect(typeof written.stepUpUntil).toBe("number");
  });

  it("initiate reports identity's ACTUAL factor and masked email destination, not the requested factor", async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce(
      // Operator asked for totp; identity has no authenticator enrolled and
      // issued an email challenge instead, emailing a code to the masked
      // destination.
      json({ factor: "email", challengeToken: "chal.email.jwt", email: { sentTo: "o***@a***.com" } }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(req({ method: "code", stage: "initiate", factor: "totp" }));
    expect(res.status).toBe(200);
    const body = (await res.json()) as { factor: string; challengeToken: string; sentTo?: string };
    expect(body.factor).toBe("email");
    expect(body.challengeToken).toBe("chal.email.jwt");
    expect(body.sentTo).toBe("o***@a***.com");
    // The requested factor still went upstream (identity applies its own
    // downgrade-only policy).
    const initBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(initBody.factor).toBe("totp");
    // Initiation mints nothing and parks nothing.
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("verify kind=recovery forwards the code as recoveryCode", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(json({ stepUpToken: "grant.jwt", scope: "config:update", factor: "recovery" }));
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(
      req({ method: "code", stage: "verify", challengeToken: "chal.jwt", kind: "recovery", code: "F3K9-Q7ZP" }),
    );
    expect(res.status).toBe(200);
    const verifyBody = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(verifyBody.recoveryCode).toBe("F3K9-Q7ZP");
    expect(verifyBody.totpCode).toBeUndefined();
    expect(verifyBody.emailCode).toBeUndefined();
  });

  it("refuses when identity verifies but returns no stepUpToken (never mints a substitute)", async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce(json({}));
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(
      req({ method: "code", stage: "verify", challengeToken: "chal.jwt", kind: "totp", code: "123456" }),
    );
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "step_up_failed" });
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("refuses on a failed identity verify without touching the session", async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce(json({ error: "Verification failed" }, 400));
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(
      req({ method: "code", stage: "verify", challengeToken: "chal.jwt", kind: "totp", code: "123456" }),
    );
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "step_up_failed" });
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("the legacy single-shot {method:'totp', code} contract is gone — 400, nothing forwarded", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const res = await POST(req({ method: "totp", code: "123456" }));
    expect(res.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(writePlatformSession).not.toHaveBeenCalled();
  });
});
