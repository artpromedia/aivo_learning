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
 * Round 10 — the step-up grant travels ONLY with the request that presents
 * it. The round-9 session-grant fallback is GONE: a grant parked on the
 * session was handed to whichever request the BFF served next — a polling
 * GET or a concurrent background call — and, being single-use downstream,
 * was burned before the mutation it was minted for. These tests pin the new
 * contract end to end: only the intended mutation carries the exact
 * identity token, exactly once; unrelated traffic between elevation and
 * retry never sees a step-up header; a stale grant on a legacy session
 * cookie is dead; and an upstream failure surfaces as 502 with the session
 * untouched (the client still holds its token for the retry).
 */
describe("BFF step-up grant handling (round 10 — explicit handoff only)", () => {
  beforeEach(() => {
    vi.mocked(isJwtExpired).mockReturnValue(false);
  });

  const GET_HANDLER = POST; // proxy() serves every verb; POST export used for both.

  function bffGetRequest(): [NextRequest, { params: Promise<{ svc: string; path: string[] }> }] {
    const req = new NextRequest("http://admin.local/api/bff/billing/api/billing/admin/coupons", {
      method: "GET",
    });
    return [req, { params: Promise.resolve({ svc: "billing", path: ["api", "billing", "admin", "coupons"] }) }];
  }

  it("a polling GET between elevation and the mutation carries NO step-up header — even with live chip state and a legacy stale grant on the cookie", async () => {
    vi.mocked(readPlatformSession).mockResolvedValue({
      ...SESSION_FIXTURE,
      stepUpUntil: Date.now() + 200_000,
      stepUpScope: "config:update",
      // A pre-round-10 cookie may still carry this key; it must be inert.
      stepUpToken: "identity.grant.stale",
    } as never);
    const fetchSpy = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const [req, ctx] = bffGetRequest();
    const res = await GET_HANDLER(req, ctx);

    expect(res.status).toBe(200);
    const upstreamHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(upstreamHeaders.get("x-step-up-token")).toBeNull();
    // The BFF no longer rewrites the session for step-up bookkeeping.
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("a concurrent background request without the header never inherits a grant", async () => {
    vi.mocked(readPlatformSession).mockResolvedValue({
      ...SESSION_FIXTURE,
      stepUpUntil: Date.now() + 200_000,
      stepUpScope: "config:update",
      stepUpToken: "identity.grant.stale",
    } as never);
    const fetchSpy = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const [req, ctx] = couponCreateRequest(); // a POST that presents no token
    const res = await POST(req, ctx);

    expect(res.status).toBe(200);
    const upstreamHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(upstreamHeaders.get("x-step-up-token")).toBeNull();
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("the intended mutation's client-presented grant is forwarded VERBATIM, exactly once", async () => {
    const fetchSpy = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const req = new NextRequest("http://admin.local/api/bff/billing/api/billing/admin/coupons", {
      method: "POST",
      headers: { "content-type": "application/json", "x-step-up-token": "identity.grant.exact" },
      body: JSON.stringify({ code: "100OFF" }),
    });
    const ctx = {
      params: Promise.resolve({ svc: "billing", path: ["api", "billing", "admin", "coupons"] }),
    };
    const res = await POST(req, ctx);

    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const upstreamHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    // The EXACT token identity-svc issued — never a local re-mint.
    expect(upstreamHeaders.get("x-step-up-token")).toBe("identity.grant.exact");
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("an upstream network failure surfaces as 502 and leaves the session untouched — the client still holds its grant for the retry", async () => {
    const fetchSpy = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchSpy);

    const req = new NextRequest("http://admin.local/api/bff/billing/api/billing/admin/coupons", {
      method: "POST",
      headers: { "content-type": "application/json", "x-step-up-token": "identity.grant.exact" },
      body: JSON.stringify({ code: "100OFF" }),
    });
    const ctx = {
      params: Promise.resolve({ svc: "billing", path: ["api", "billing", "admin", "coupons"] }),
    };
    const res = await POST(req, ctx);

    expect(res.status).toBe(502);
    await expect(res.json()).resolves.toEqual({ error: "SERVICE_UNREACHABLE" });
    expect(writePlatformSession).not.toHaveBeenCalled();
  });

  it("live stepUpUntil chip state alone mints nothing (no header, no session write)", async () => {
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
