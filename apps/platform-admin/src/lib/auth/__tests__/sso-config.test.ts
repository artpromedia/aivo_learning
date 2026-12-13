/**
 * staffSsoRequired follows PLATFORM_STAFF_SSO_REQUIRED only. AIVO_AUTH_ENTRY_V2
 * drives customer account entry and must not switch staff to workforce SSO.
 */
import { describe, it, expect } from "vitest";
import { staffSsoRequired } from "@/lib/auth/sso-config";

describe("staffSsoRequired", () => {
  it("is off by default", () => {
    expect(staffSsoRequired({})).toBe(false);
  });

  it("is on only for the exact value \"true\"", () => {
    expect(staffSsoRequired({ PLATFORM_STAFF_SSO_REQUIRED: "true" })).toBe(true);
    for (const value of ["false", "TRUE", "True", "1", "yes", "", " true"]) {
      expect(staffSsoRequired({ PLATFORM_STAFF_SSO_REQUIRED: value })).toBe(false);
    }
  });

  it("ignores AIVO_AUTH_ENTRY_V2", () => {
    expect(staffSsoRequired({ AIVO_AUTH_ENTRY_V2: "true" })).toBe(false);
    expect(staffSsoRequired({ AIVO_AUTH_ENTRY_V2: "false", PLATFORM_STAFF_SSO_REQUIRED: "true" })).toBe(true);
  });
});
