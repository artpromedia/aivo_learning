/**
 * M4 identity-svc login client — role mapping + token/tenant extraction (mocked fetch),
 * plus the MFA challenge step (mfaPending passthrough, verify-mfa mapping, resend).
 */
import { describe, it, expect, vi } from "vitest";
import { mapIdentityRole, loginWithIdentity, verifyMfa, resendMfaCode } from "@/lib/auth/identity";

describe("mapIdentityRole", () => {
  it("maps UPPERCASE identity roles to the frontend Role union", () => {
    expect(mapIdentityRole("PARENT")).toBe("parent");
    expect(mapIdentityRole("DISTRICT_ADMIN")).toBe("district_admin");
    expect(mapIdentityRole("LEARNER")).toBe("learner");
  });
  it("falls back to parent for unknown roles", () => {
    expect(mapIdentityRole("WHO_KNOWS")).toBe("parent");
  });
});

describe("loginWithIdentity", () => {
  const fetchOk = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ user: { id: "u1", role: "PARENT", tenantId: "11111111-1111-1111-1111-111111111111" }, accessToken: "jwt.abc.def" }), { status: 200 }),
  );

  it("returns token + tenant UUID on success", async () => {
    const r = await loginWithIdentity("http://id:3001/", "p@demo", "pw", fetchOk);
    expect(r).toEqual({ ok: true, userId: "u1", role: "parent", tenantId: "11111111-1111-1111-1111-111111111111", accessToken: "jwt.abc.def" });
  });

  it("extracts the permissions claim from the access token (ADMIN-RBAC-002)", async () => {
    // Compose a token with a real permissions array in the payload — the
    // header + signature don't need to be valid; loginWithIdentity decodes
    // without verifying (it just received this from a trusted call).
    const payload = Buffer.from(JSON.stringify({
      sub: "u1",
      role: "SCHOOL_ADMIN",
      tenantId: "lincoln",
      permissions: ["iep:read", "school:write", "staff:read"],
    })).toString("base64url");
    const fakeToken = `header.${payload}.signature`;
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        user: { id: "u1", role: "SCHOOL_ADMIN", tenantId: "lincoln" },
        accessToken: fakeToken,
      }), { status: 200 }),
    );
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r.ok).toBe(true);
    expect(r.ok && r.permissions).toEqual(["iep:read", "school:write", "staff:read"]);
  });

  it("omits permissions when the token claim is missing/empty/malformed", async () => {
    const payload = Buffer.from(JSON.stringify({ sub: "u1", role: "PARENT" })).toString("base64url");
    const fakeToken = `h.${payload}.s`;
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        user: { id: "u1", role: "PARENT", tenantId: "fam" },
        accessToken: fakeToken,
      }), { status: 200 }),
    );
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r.ok).toBe(true);
    expect(r.ok && r.permissions).toBeUndefined();
  });
  it("surfaces invalid credentials (401)", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Invalid credentials" }), { status: 401 }));
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r).toEqual({ ok: false, status: 401, error: "Invalid credentials" });
  });
  it("does not leak a half-session when MFA is pending", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ mfaPending: true, mfaToken: "t" }), { status: 200 }));
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r.ok).toBe(false);
  });
  it("passes the MFA challenge through as a structured result (never a token)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ mfaPending: true, mfaToken: "challenge.jwt", mfaMethod: "totp" }), { status: 200 }),
    );
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r).toEqual({ ok: false, mfaPending: true, mfaToken: "challenge.jwt", mfaMethod: "totp" });
  });
  it("defaults an unspecified challenge method to email", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ mfaPending: true, mfaToken: "challenge.jwt" }), { status: 200 }),
    );
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r).toEqual({ ok: false, mfaPending: true, mfaToken: "challenge.jwt", mfaMethod: "email" });
  });
  it("fails closed when mfaPending arrives without a challenge token", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ mfaPending: true }), { status: 200 }));
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r).toEqual({ ok: false, status: 502, error: "identity-svc returned an unexpected response" });
  });
  it("treats an unreachable identity-svc as a 502", async () => {
    const f = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r).toEqual({ ok: false, status: 502, error: "identity-svc unreachable" });
  });
});

describe("verifyMfa", () => {
  it("maps a verified challenge exactly like a login (role + permissions from the token)", async () => {
    const payload = Buffer.from(
      JSON.stringify({ sub: "u1", role: "DISTRICT_ADMIN", permissions: ["iep:read", "staff:read"] }),
    ).toString("base64url");
    const fakeToken = `h.${payload}.s`;
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: "u1", email: "da@district.k12.us", name: "Dana Admin", role: "DISTRICT_ADMIN", tenantId: "22222222-2222-2222-2222-222222222222" },
          accessToken: fakeToken,
          usedRecoveryCode: false,
          mustChangePassword: false,
        }),
        { status: 200 },
      ),
    );
    const r = await verifyMfa("http://id:3001/", "challenge.jwt", "123456", f);
    expect(r).toEqual({
      ok: true,
      userId: "u1",
      role: "district_admin",
      tenantId: "22222222-2222-2222-2222-222222222222",
      accessToken: fakeToken,
      email: "da@district.k12.us",
      name: "Dana Admin",
      permissions: ["iep:read", "staff:read"],
    });
    // Posted to the verify endpoint with the challenge token + code.
    expect(f).toHaveBeenCalledWith(
      "http://id:3001/api/auth/verify-mfa",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ mfaToken: "challenge.jwt", code: "123456" }) }),
    );
  });
  it("surfaces a wrong code (400) with the attempts remaining", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Invalid code", attemptsRemaining: 3 }), { status: 400 }),
    );
    const r = await verifyMfa("http://id", "challenge.jwt", "000000", f);
    expect(r).toEqual({ ok: false, status: 400, error: "Invalid code", attemptsRemaining: 3 });
  });
  it("surfaces a lockout (429) with retry-after seconds when provided", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: "Account temporarily locked due to too many failed attempts.", retryAfterSeconds: 640 }),
        { status: 429 },
      ),
    );
    const r = await verifyMfa("http://id", "challenge.jwt", "000000", f);
    expect(r).toEqual({
      ok: false,
      status: 429,
      error: "Account temporarily locked due to too many failed attempts.",
      retryAfterSeconds: 640,
    });
  });
  it("surfaces an expired challenge (401)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "MFA session expired. Please login again." }), { status: 401 }),
    );
    const r = await verifyMfa("http://id", "stale.jwt", "123456", f);
    expect(r).toEqual({ ok: false, status: 401, error: "MFA session expired. Please login again." });
  });
  it("fails closed on a 200 without user/accessToken", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const r = await verifyMfa("http://id", "challenge.jwt", "123456", f);
    expect(r).toEqual({ ok: false, status: 502, error: "identity-svc returned an unexpected response" });
  });
  it("treats an unreachable identity-svc as a 502", async () => {
    const f = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    const r = await verifyMfa("http://id", "challenge.jwt", "123456", f);
    expect(r).toEqual({ ok: false, status: 502, error: "identity-svc unreachable" });
  });
});

describe("resendMfaCode", () => {
  it("resolves ok with the remaining resend budget", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ success: true, resendsRemaining: 1 }), { status: 200 }),
    );
    const r = await resendMfaCode("http://id", "challenge.jwt", f);
    expect(r).toEqual({ ok: true, resendsRemaining: 1 });
    expect(f).toHaveBeenCalledWith(
      "http://id/api/auth/mfa/resend",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ mfaToken: "challenge.jwt" }) }),
    );
  });
  it("surfaces the resend cap (429)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Maximum resends reached. Please login again." }), { status: 429 }),
    );
    const r = await resendMfaCode("http://id", "challenge.jwt", f);
    expect(r).toEqual({ ok: false, status: 429, error: "Maximum resends reached. Please login again." });
  });
  it("surfaces the non-email refusal (400, downgrade protection)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Resend is only available for email codes." }), { status: 400 }),
    );
    const r = await resendMfaCode("http://id", "totp-challenge.jwt", f);
    expect(r).toEqual({ ok: false, status: 400, error: "Resend is only available for email codes." });
  });
});
