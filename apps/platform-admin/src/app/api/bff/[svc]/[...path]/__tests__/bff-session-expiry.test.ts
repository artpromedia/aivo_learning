/**
 * BFF token-refresh contract (the coupon-create HTTP_401 incident).
 *
 * identity-svc access tokens live 15m; the platform session cookie lives 30m.
 * Past minute 15 the BFF must re-mint from the validated session. These tests
 * pin the two failure-mode behaviors:
 *   - re-mint IMPOSSIBLE (no JWT_PRIVATE_KEY) → typed 401 session_expired,
 *     and the dead token is NEVER forwarded downstream;
 *   - re-mint works → the minted token (not the expired one) reaches the
 *     backend and the upstream response passes through.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth/session", () => ({
  readPlatformSession: vi.fn(),
  writePlatformSession: vi.fn(),
}));
vi.mock("@/lib/auth/mint", () => ({
  isJwtExpired: vi.fn(),
  mintPlatformServiceToken: vi.fn(),
}));

import { readPlatformSession, writePlatformSession } from "@/lib/auth/session";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { POST } from "../route";

const SESSION_FIXTURE = {
  userId: "op_1",
  role: "PLATFORM_ADMIN",
  email: "ops@aivolearning.com",
  accessToken: "tok_expired",
  audience: "aivo:platform-admin",
  issuer: "aivo:identity-svc",
  mfa: true,
  assuranceLevel: "aal2",
  issuedAt: Date.now(),
};

function couponCreateRequest(): [NextRequest, { params: Promise<{ svc: string; path: string[] }> }] {
  const req = new NextRequest("http://admin.local/api/bff/billing/api/billing/admin/coupons", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code: "100OFF", couponType: "DISCOUNT", discountPct: 100 }),
  });
  return [req, { params: Promise.resolve({ svc: "billing", path: ["api", "billing", "admin", "coupons"] }) }];
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.BILLING_SVC_URL = "http://billing-svc.test:3000";
  vi.mocked(readPlatformSession).mockResolvedValue(SESSION_FIXTURE as never);
});

describe("BFF proxy when the access token has expired", () => {
  it("refuses with a typed 401 session_expired when re-minting is impossible", async () => {
    vi.mocked(isJwtExpired).mockReturnValue(true);
    vi.mocked(mintPlatformServiceToken).mockResolvedValue(null); // no JWT_PRIVATE_KEY
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const [req, ctx] = couponCreateRequest();
    const res = await POST(req, ctx);

    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toEqual({ error: "session_expired", code: "SESSION_EXPIRED" });
    // The known-dead token must never reach the backend.
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("forwards the freshly minted token (not the expired one) when re-minting works", async () => {
    vi.mocked(isJwtExpired).mockReturnValue(true);
    vi.mocked(mintPlatformServiceToken).mockResolvedValue("tok_minted");
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, code: "100OFF" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const [req, ctx] = couponCreateRequest();
    const res = await POST(req, ctx);

    expect(res.status).toBe(201);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const upstreamHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(upstreamHeaders.get("authorization")).toBe("Bearer tok_minted");
  });

  it("forwards a still-valid stored token unchanged", async () => {
    vi.mocked(isJwtExpired).mockReturnValue(false);
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ coupons: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const [req, ctx] = couponCreateRequest();
    const res = await POST(req, ctx);

    expect(res.status).toBe(200);
    expect(mintPlatformServiceToken).not.toHaveBeenCalled();
    const upstreamHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(upstreamHeaders.get("authorization")).toBe("Bearer tok_expired");
  });
});

/**
 * Round 9 — the BFF forwards the EXACT identity-issued step-up grant held on
 * the session, exactly once, and never manufactures one locally (the old
 * mintStepUpToken fallback is gone; stepUpUntil is UI state, not a mint
 * authority).
 */
describe("BFF step-up grant forwarding (round 9)", () => {
  beforeEach(() => {
    vi.mocked(isJwtExpired).mockReturnValue(false);
  });

  it("forwards the session-held identity grant once and clears it from the session", async () => {
    vi.mocked(readPlatformSession).mockResolvedValue({
      ...SESSION_FIXTURE,
      stepUpUntil: Date.now() + 200_000,
      stepUpScope: "config:update",
      stepUpToken: "identity.grant.exact",
    } as never);
    const fetchSpy = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const [req, ctx] = couponCreateRequest();
    const res = await POST(req, ctx);

    expect(res.status).toBe(200);
    const upstreamHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    // The EXACT token identity-svc issued — never a local re-mint.
    expect(upstreamHeaders.get("x-step-up-token")).toBe("identity.grant.exact");
    // Cleared after its first forwarding attempt: the rewritten session no
    // longer carries the grant (UI chip state survives).
    expect(writePlatformSession).toHaveBeenCalledTimes(1);
    const rewritten = vi.mocked(writePlatformSession).mock.calls[0][0] as Record<string, unknown>;
    expect(rewritten.stepUpToken).toBeUndefined();
    expect(rewritten.stepUpScope).toBe("config:update");
  });

  it("prefers a client-presented grant verbatim and leaves the session copy alone", async () => {
    vi.mocked(readPlatformSession).mockResolvedValue({
      ...SESSION_FIXTURE,
      stepUpToken: "identity.grant.session",
    } as never);
    const fetchSpy = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const req = new NextRequest("http://admin.local/api/bff/billing/api/billing/admin/coupons", {
      method: "POST",
      headers: { "content-type": "application/json", "x-step-up-token": "identity.grant.client" },
      body: JSON.stringify({ code: "100OFF" }),
    });
    const ctx = {
      params: Promise.resolve({ svc: "billing", path: ["api", "billing", "admin", "coupons"] }),
    };
    const res = await POST(req, ctx);

    expect(res.status).toBe(200);
    const upstreamHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(upstreamHeaders.get("x-step-up-token")).toBe("identity.grant.client");
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("forwards NO step-up header when the session holds no identity grant (live stepUpUntil alone mints nothing)", async () => {
    vi.mocked(readPlatformSession).mockResolvedValue({
      ...SESSION_FIXTURE,
      stepUpUntil: Date.now() + 200_000,
      stepUpScope: "config:update",
    } as never);
    const fetchSpy = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const [req, ctx] = couponCreateRequest();
    const res = await POST(req, ctx);

    expect(res.status).toBe(200);
    const upstreamHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(upstreamHeaders.get("x-step-up-token")).toBeNull();
    expect(writePlatformSession).not.toHaveBeenCalled();
  });
});
