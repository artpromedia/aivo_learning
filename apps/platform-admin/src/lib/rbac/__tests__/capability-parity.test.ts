/**
 * Frontend ⊆ canonical policy (admin-estate Prompt 2's DoD: "Frontend
 * visibility and backend enforcement agree").
 *
 * For every role × console in the hand-maintained UX matrix (ROLE_ACCESS):
 *   - a VISIBLE console requires the role's canonical baseline to hold the
 *     console's visibility permission (else requireConsole would 403 what
 *     the nav shows — the exact drift this converges);
 *   - a MANAGE console additionally requires the console's manage
 *     permission (else the chrome offers mutations the services deny).
 *
 * The matrix may deliberately show LESS than the policy grants (UX
 * narrowing is allowed); it can never show more. Direction matters: this
 * test pins UI ⊆ policy, and the pinned role × capability matrix in
 * @aivo/security tests pins the policy itself.
 */
import { describe, it, expect } from "vitest";
import { Permission, permissionsForRole, hasPermission } from "@aivo/security/permissions";
import {
  ROLES,
  ROLE_ACCESS,
  NAV_PERMISSION,
  NAV_MANAGE_PERMISSION,
  navManagePermission,
  platformRoleFromWire,
  type PlatformRole,
} from "@/lib/rbac/roles";

/** UX family → wire role (inverse of platformRoleFromWire, asserted below). */
const WIRE_ROLE: Record<PlatformRole, string> = {
  super: "PLATFORM_ADMIN",
  devops: "DEVOPS",
  finance: "FINANCE",
  sales: "SALES",
  marketing: "MARKETING",
  security: "SECURITY",
  support: "SUPPORT",
  engineering: "ENGINEERING",
  care: "CUSTOMER_CARE",
};

describe("UI role matrix ⊆ canonical platform capability policy", () => {
  it("the wire-role map round-trips every UX family", () => {
    for (const [family, wire] of Object.entries(WIRE_ROLE)) {
      expect(platformRoleFromWire(wire)).toBe(family);
    }
  });

  for (const family of Object.keys(ROLES) as PlatformRole[]) {
    const wire = WIRE_ROLE[family];
    const baseline = permissionsForRole(wire);

    it(`${family} (${wire}): every visible console is backed by its read permission`, () => {
      for (const [navKey, level] of Object.entries(ROLE_ACCESS[family])) {
        const perm = NAV_PERMISSION[navKey];
        expect(perm, `console ${navKey} missing from NAV_PERMISSION`).toBeDefined();
        expect(
          hasPermission(baseline, perm!),
          `${wire} sees "${navKey}" in the UX matrix but its baseline lacks ${perm}`,
        ).toBe(true);
        if (level === "manage") {
          const managePerm = navManagePermission(navKey)!;
          expect(
            hasPermission(baseline, managePerm),
            `${wire} manages "${navKey}" in the UX matrix but its baseline lacks ${managePerm}`,
          ).toBe(true);
        }
      }
    });
  }

  it("read-only Engineering has no manage row anywhere in the matrix", () => {
    expect(Object.values(ROLE_ACCESS.engineering).every((l) => l === "read")).toBe(true);
  });

  it("super-admin-only consoles are manage-mapped to the wildcard", () => {
    expect(NAV_MANAGE_PERMISSION["status-page"]).toBe(Permission.All);
    expect(NAV_MANAGE_PERMISSION["curriculum-ops"]).toBe(Permission.All);
    // …and no non-super family claims manage on them in the matrix.
    for (const family of Object.keys(ROLES) as PlatformRole[]) {
      if (family === "super") continue;
      expect(ROLE_ACCESS[family]["status-page"] ?? "read").not.toBe("manage");
      expect(ROLE_ACCESS[family]["curriculum-ops"]).toBeUndefined();
    }
  });

  it("jobs visibility is jobs:read; mutation is jobs:manage (the split that keeps Engineering read-only)", () => {
    expect(NAV_PERMISSION.jobs).toBe(Permission.JobsRead);
    expect(NAV_MANAGE_PERMISSION.jobs).toBe(Permission.JobsManage);
    const engineering = permissionsForRole("ENGINEERING");
    expect(hasPermission(engineering, Permission.JobsRead)).toBe(true);
    expect(hasPermission(engineering, Permission.JobsManage)).toBe(false);
  });
});
