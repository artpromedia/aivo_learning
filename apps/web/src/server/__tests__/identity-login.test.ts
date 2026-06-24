/**
 * M4 identity-svc login client — role mapping + token/tenant extraction (mocked fetch).
 */
import { describe, it, expect, vi } from "vitest";
import { mapIdentityRole, loginWithIdentity } from "@/lib/auth/identity";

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
  it("treats an unreachable identity-svc as a 502", async () => {
    const f = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    const r = await loginWithIdentity("http://id", "x", "y", f);
    expect(r).toEqual({ ok: false, status: 502, error: "identity-svc unreachable" });
  });
});
