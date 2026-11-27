/**
 * M4 identity-svc login client — role mapping + token/tenant extraction (mocked fetch),
 * plus the MFA challenge step (mfaPending passthrough, verify-mfa mapping, resend)
 * and the WebAuthn (passkey) ceremony clients (options + verify).
 */
import { describe, it, expect, vi } from "vitest";
import {
  mapIdentityRole,
  loginWithIdentity,
  verifyMfa,
  resendMfaCode,
  webauthnLoginOptions,
  webauthnLoginVerify,
} from "@/lib/auth/identity";

describe("mapIdentityRole", () => {
  it("maps UPPERCASE identity roles including J2 staff roles to the frontend Role union", () => {
    expect(mapIdentityRole("PARENT")).toBe("parent");
    expect(mapIdentityRole("DISTRICT_ADMIN")).toBe("district_admin");
    expect(mapIdentityRole("LEARNER")).toBe("learner");
    expect(mapIdentityRole("COUNSELOR")).toBe("counselor");
    expect(mapIdentityRole("PARAPROFESSIONAL")).toBe("paraprofessional");
    expect(mapIdentityRole("CASE_MANAGER")).toBe("case_manager");
  });
  it("fails closed with an explanation for unknown roles instead of defaulting to parent", () => {
    expect(() => mapIdentityRole("WHO_KNOWS")).toThrow(/not enabled for this workspace/i);
  });
});

describe("loginWithIdentity", () => {
  const fetchOk = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ user: { id: "u1", role: "PARENT", tenantId: "11111111-1111-1111-1111-111111111111" }, accessToken: "jwt.abc.def" }), { status: 200 }),
  );

  it("returns token + tenant UUID on success", async () => {
    const r = await loginWithIdentity("http://id:3001/", "p@demo", "pw", fetchOk);
    // rawRole: the UPPERCASE identity-svc role pre-mapping — the customer
    // session writers key their platform-surface guard on it (red-team P1-1).
    expect(r).toEqual({ ok: true, userId: "u1", role: "parent", rawRole: "PARENT", tenantId: "11111111-1111-1111-1111-111111111111", accessToken: "jwt.abc.def" });
  });

  it("normalizes email casing and whitespace before password login", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        user: { id: "u1", role: "PARENT", tenantId: "11111111-1111-1111-1111-111111111111" },
        accessToken: "jwt.abc.def",
      }), { status: 200 }),
    );

    await loginWithIdentity("http://id", "  Parent@Example.COM  ", "pw", f);

    expect(f).toHaveBeenCalledWith(
      "http://id/api/auth/login",
      expect.objectContaining({
        body: JSON.stringify({ email: "parent@example.com", password: "pw" }),
      }),
    );
  });

  it("carries the user's display name so the session never greets by email", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        user: { id: "u1", name: "Joshua Bosky", role: "PARENT", tenantId: "11111111-1111-1111-1111-111111111111" },
        accessToken: "jwt.abc.def",
      }), { status: 200 }),
    );
    const r = await loginWithIdentity("http://id", "p@demo", "pw", f);
    expect(r.ok).toBe(true);
    expect(r.ok && r.name).toBe("Joshua Bosky");
  });

  it("omits name when identity-svc returns none (session falls back gracefully)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        user: { id: "u1", role: "PARENT", tenantId: "11111111-1111-1111-1111-111111111111" },
        accessToken: "jwt.abc.def",
      }), { status: 200 }),
    );
    const r = await loginWithIdentity("http://id", "p@demo", "pw", f);
    expect(r.ok).toBe(true);
    expect(r.ok && r.name).toBeUndefined();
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
  it("carries the control-plane door on the typed platform_surface_required refusal", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: "platform_surface_required", next: "https://admin.aivolearning.com/login" }),
        { status: 403 },
      ),
    );
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r).toEqual({
      ok: false,
      status: 403,
      error: "platform_surface_required",
      next: "https://admin.aivolearning.com/login",
    });
  });
  it("drops a non-https door and any door on other errors (nothing to relay)", async () => {
    const insecure = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: "platform_surface_required", next: "http://evil.example/login" }),
        { status: 403 },
      ),
    );
    const r1 = await loginWithIdentity("http://id", "x", "y", insecure);
    expect(r1).toEqual({ ok: false, status: 403, error: "platform_surface_required" });

    const otherError = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: "clerk_required", next: "https://admin.aivolearning.com/login" }),
        { status: 403 },
      ),
    );
    const r2 = await loginWithIdentity("http://id", "x", "y", otherError);
    expect(r2).toEqual({ ok: false, status: 403, error: "clerk_required" });
  });
  it("carries identity-svc's cooldown on a 429 (header first, body fallback) so the BFF can relay Retry-After", async () => {
    const withHeader = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "auth_cooldown", retryAfterSeconds: 300 }), { status: 429, headers: { "retry-after": "287" } }),
    );
    expect(await loginWithIdentity("http://id", "x", "y", withHeader)).toEqual({ ok: false, status: 429, error: "auth_cooldown", retryAfterSeconds: 287 });

    const bodyOnly = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "auth_cooldown", retryAfterSeconds: 42.2 }), { status: 429 }));
    expect(await loginWithIdentity("http://id", "x", "y", bodyOnly)).toEqual({ ok: false, status: 429, error: "auth_cooldown", retryAfterSeconds: 43 });

    // Nothing usable → no cooldown claimed; a non-429 never carries one.
    const bare = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Too Many Requests" }), { status: 429, headers: { "retry-after": "soon" } }));
    expect(await loginWithIdentity("http://id", "x", "y", bare)).toEqual({ ok: false, status: 429, error: "Too Many Requests" });
    const unauthorized = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Invalid credentials", retryAfterSeconds: 9 }), { status: 401 }));
    expect(await loginWithIdentity("http://id", "x", "y", unauthorized)).toEqual({ ok: false, status: 401, error: "Invalid credentials" });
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
      rawRole: "DISTRICT_ADMIN",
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

describe("webauthnLoginOptions", () => {
  const forward = { "x-forwarded-host": "app.dev.local:3000", "x-forwarded-proto": "https" };

  it("posts the mfaToken and forwards the browser-facing host/proto headers", async () => {
    const options = { challenge: "Y2hhbGxlbmdl", rpId: "app.dev.local", allowCredentials: [{ id: "Y3JlZA", type: "public-key" }] };
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ options, challengeToken: "webauthn-challenge.jwt" }), { status: 200 }),
    );
    const r = await webauthnLoginOptions("http://id:3001/", "challenge.jwt", forward, f);
    expect(r).toEqual({ ok: true, options, challengeToken: "webauthn-challenge.jwt" });
    expect(f).toHaveBeenCalledWith(
      "http://id:3001/api/auth/mfa/webauthn/login/options",
      expect.objectContaining({
        method: "POST",
        // The RP ID / expected origin are derived from these headers server-side
        // (mfa-webauthn.ts) — dropping them would break the ceremony in dev.
        headers: expect.objectContaining({
          "content-type": "application/json",
          "x-forwarded-host": "app.dev.local:3000",
          "x-forwarded-proto": "https",
        }),
        body: JSON.stringify({ mfaToken: "challenge.jwt" }),
      }),
    );
  });
  it("surfaces no-passkey-enrolled (400)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "No passkey enrolled for this account" }), { status: 400 }),
    );
    const r = await webauthnLoginOptions("http://id", "challenge.jwt", forward, f);
    expect(r).toEqual({ ok: false, status: 400, error: "No passkey enrolled for this account" });
  });
  it("surfaces an expired mfaToken (401)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "MFA session expired" }), { status: 401 }),
    );
    const r = await webauthnLoginOptions("http://id", "stale.jwt", forward, f);
    expect(r).toEqual({ ok: false, status: 401, error: "MFA session expired" });
  });
  it("surfaces a lockout (429)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Account temporarily locked" }), { status: 429 }),
    );
    const r = await webauthnLoginOptions("http://id", "challenge.jwt", forward, f);
    expect(r).toEqual({ ok: false, status: 429, error: "Account temporarily locked" });
  });
  it("fails closed on a 200 missing options or challengeToken", async () => {
    for (const body of [{ options: { challenge: "x" } }, { challengeToken: "t" }, { options: "nope", challengeToken: "t" }]) {
      const f = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
      const r = await webauthnLoginOptions("http://id", "challenge.jwt", forward, f);
      expect(r).toEqual({ ok: false, status: 502, error: "identity-svc returned an unexpected response" });
    }
  });
  it("treats an unreachable identity-svc as a 502", async () => {
    const f = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    const r = await webauthnLoginOptions("http://id", "challenge.jwt", forward, f);
    expect(r).toEqual({ ok: false, status: 502, error: "identity-svc unreachable" });
  });
});

describe("webauthnLoginVerify", () => {
  const forward = { "x-forwarded-host": "app.dev.local:3000", "x-forwarded-proto": "https" };
  const assertion = {
    id: "Y3JlZA",
    rawId: "Y3JlZA",
    type: "public-key",
    response: { clientDataJSON: "e30", authenticatorData: "QQ", signature: "Uw", userHandle: null },
    clientExtensionResults: {},
  };

  it("maps a verified assertion exactly like verifyMfa (role + permissions from the token)", async () => {
    const payload = Buffer.from(
      JSON.stringify({ sub: "u1", role: "DISTRICT_ADMIN", permissions: ["iep:read", "staff:read"] }),
    ).toString("base64url");
    const fakeToken = `h.${payload}.s`;
    const f = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: { id: "u1", email: "da@district.k12.us", name: "Dana Admin", role: "DISTRICT_ADMIN", tenantId: "22222222-2222-2222-2222-222222222222" },
          accessToken: fakeToken,
          mustChangePassword: false,
        }),
        { status: 200 },
      ),
    );
    const r = await webauthnLoginVerify("http://id:3001/", "webauthn-challenge.jwt", assertion, forward, f);
    expect(r).toEqual({
      ok: true,
      userId: "u1",
      role: "district_admin",
      rawRole: "DISTRICT_ADMIN",
      tenantId: "22222222-2222-2222-2222-222222222222",
      accessToken: fakeToken,
      email: "da@district.k12.us",
      name: "Dana Admin",
      permissions: ["iep:read", "staff:read"],
    });
    // Posted to the verify endpoint with the challenge token + assertion,
    // forwarding the same browser-facing headers as the options call.
    expect(f).toHaveBeenCalledWith(
      "http://id:3001/api/auth/mfa/webauthn/login/verify",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining(forward),
        body: JSON.stringify({ challengeToken: "webauthn-challenge.jwt", response: assertion }),
      }),
    );
  });
  it("surfaces a failed/unknown credential (400)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Unknown credential" }), { status: 400 }),
    );
    const r = await webauthnLoginVerify("http://id", "webauthn-challenge.jwt", assertion, forward, f);
    expect(r).toEqual({ ok: false, status: 400, error: "Unknown credential" });
  });
  it("surfaces a lockout (429)", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "Account temporarily locked" }), { status: 429 }),
    );
    const r = await webauthnLoginVerify("http://id", "webauthn-challenge.jwt", assertion, forward, f);
    expect(r).toEqual({ ok: false, status: 429, error: "Account temporarily locked" });
  });
  it("fails closed on a 200 without user/accessToken", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ verified: true }), { status: 200 }));
    const r = await webauthnLoginVerify("http://id", "webauthn-challenge.jwt", assertion, forward, f);
    expect(r).toEqual({ ok: false, status: 502, error: "identity-svc returned an unexpected response" });
  });
  it("treats an unreachable identity-svc as a 502", async () => {
    const f = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    const r = await webauthnLoginVerify("http://id", "webauthn-challenge.jwt", assertion, forward, f);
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
