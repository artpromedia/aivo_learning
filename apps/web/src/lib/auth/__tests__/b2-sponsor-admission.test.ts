import { describe, it, expect } from "vitest";
import { mapIdentityRole, mapIdentityRoleStrict } from "../identity";
import { isAdminRole, roleHome } from "../roles";
import { normalizeLegacySponsorSession, type SessionData } from "../session";
import {
  ADMIN_ROLES,
  DISTRICT_CONSOLE_ROLES,
  PLATFORM_ROLES_NEVER_ALLOWED,
  SPONSOR_CONSOLE_ROLES,
} from "@/lib/admin/access";

function fakeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

describe("D14 B2.1: sponsor web role, legacy session compatibility, and admission boundary", () => {
  it("maps NONPROFIT_ADMIN and FOUNDATION_ADMIN to sponsor_admin landing at /admin/sponsor", () => {
    expect(mapIdentityRole("NONPROFIT_ADMIN")).toBe("sponsor_admin");
    expect(mapIdentityRole("FOUNDATION_ADMIN")).toBe("sponsor_admin");
    expect(mapIdentityRoleStrict("NONPROFIT_ADMIN")).toBe("sponsor_admin");
    expect(mapIdentityRoleStrict("FOUNDATION_ADMIN")).toBe("sponsor_admin");
    expect(isAdminRole("sponsor_admin")).toBe(true);
    expect(roleHome("sponsor_admin")).toBe("/admin/sponsor");
  });

  it("keeps already-issued sponsor cookies (role=district_admin + sponsor JWT claim) working as sponsor_admin", () => {
    for (const jwtRole of ["NONPROFIT_ADMIN", "FOUNDATION_ADMIN"] as const) {
      const legacyCookie: SessionData = {
        userId: "u-sponsor-1",
        role: "district_admin",
        tenantId: "t-sponsor-1",
        accessToken: fakeJwt({ sub: "u-sponsor-1", role: jwtRole, tenantId: "t-sponsor-1" }),
      };
      const normalized = normalizeLegacySponsorSession(legacyCookie);
      expect(normalized.role).toBe("sponsor_admin");
      expect(normalized.tenantId).toBe("t-sponsor-1");
    }

    const realDistrictCookie: SessionData = {
      userId: "u-dist-1",
      role: "district_admin",
      tenantId: "t-dist-1",
      accessToken: fakeJwt({ sub: "u-dist-1", role: "DISTRICT_ADMIN", tenantId: "t-dist-1" }),
    };
    expect(normalizeLegacySponsorSession(realDistrictCookie).role).toBe("district_admin");
  });

  it("admits sponsor_admin, keeps district_admin until D4.3 runs, and never admits platform_admin", () => {
    expect(ADMIN_ROLES).toContain("sponsor_admin");
    expect(SPONSOR_CONSOLE_ROLES).toContain("sponsor_admin");
    expect(SPONSOR_CONSOLE_ROLES).toContain("district_admin");
    expect(DISTRICT_CONSOLE_ROLES).not.toContain("sponsor_admin");
    for (const forbidden of PLATFORM_ROLES_NEVER_ALLOWED) {
      expect(SPONSOR_CONSOLE_ROLES).not.toContain(forbidden);
      expect(ADMIN_ROLES).not.toContain(forbidden);
    }
  });
});
