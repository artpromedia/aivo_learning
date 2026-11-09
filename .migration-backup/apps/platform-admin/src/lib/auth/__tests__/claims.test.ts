import { describe, it, expect } from "vitest";
import { validatePlatformClaims, meetsAssurance, type PlatformSession } from "@/lib/auth/claims";

const policy = { audience: "aivo:platform-admin", issuer: "aivo:identity-svc" };

function session(over: Partial<PlatformSession>): PlatformSession {
  return {
    userId: "u1",
    role: "PLATFORM_ADMIN",
    audience: "aivo:platform-admin",
    issuer: "aivo:identity-svc",
    mfa: true,
    assuranceLevel: "aal2",
    issuedAt: 0,
    ...over,
  };
}

describe("platform session claim validation (§10)", () => {
  it("accepts a valid PLATFORM_ADMIN session", () => {
    expect(validatePlatformClaims(session({}), policy)).toEqual({ ok: true });
  });

  it("accepts a scoped internal role", () => {
    expect(validatePlatformClaims(session({ role: "FINANCE" }), policy).ok).toBe(true);
  });

  it("REJECTS a district-admin session even if otherwise well-formed (role gate)", () => {
    const v = validatePlatformClaims(session({ role: "DISTRICT_ADMIN" }), policy);
    expect(v).toEqual({ ok: false, reason: "role-not-permitted" });
  });

  it("REJECTS a school-admin / sped-lead / consumer role", () => {
    for (const role of ["SCHOOL_ADMIN", "SPED_LEAD", "PARENT", "TEACHER", "LEARNER", "CAREGIVER", "THERAPIST"]) {
      expect(validatePlatformClaims(session({ role }), policy).ok).toBe(false);
    }
  });

  it("REJECTS a foreign audience (cross-surface cookie replay defense)", () => {
    const v = validatePlatformClaims(session({ audience: "aivo:district" }), policy);
    expect(v).toEqual({ ok: false, reason: "wrong-audience" });
  });

  it("REJECTS a wrong issuer", () => {
    const v = validatePlatformClaims(session({ issuer: "evil" }), policy);
    expect(v).toEqual({ ok: false, reason: "wrong-issuer" });
  });

  it("REJECTS a session without satisfied MFA", () => {
    const v = validatePlatformClaims(session({ mfa: false }), policy);
    expect(v).toEqual({ ok: false, reason: "mfa-required" });
  });

  it("REJECTS malformed input (fail closed)", () => {
    expect(validatePlatformClaims(null, policy).ok).toBe(false);
    expect(validatePlatformClaims({}, policy).ok).toBe(false);
  });

  it("enforces minimum assurance levels", () => {
    expect(meetsAssurance({ assuranceLevel: "aal2" }, "aal2")).toBe(true);
    expect(meetsAssurance({ assuranceLevel: "aal1" }, "aal2")).toBe(false);
    expect(meetsAssurance({ assuranceLevel: "aal3" }, "aal2")).toBe(true);
  });
});
