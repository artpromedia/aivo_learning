import { describe, expect, it } from "vitest";
import { assignableOperatorRoles } from "@aivo/security";
import { effectivePermissions, hasPermission, Permission } from "@aivo/security/permissions";
import {
  canManage,
  canSee,
  IMPERSONATION_ROLES,
  NAV_PERMISSION,
  navManagePermission,
  platformRoleFromWire,
} from "../roles";

const WIRE_ROLES = [
  "PLATFORM_ADMIN",
  "DEVOPS",
  "FINANCE",
  "SALES",
  "MARKETING",
  "SECURITY",
  "SUPPORT",
  "ENGINEERING",
  "CUSTOMER_CARE",
] as const;

function canSeeConsole(wireRole: (typeof WIRE_ROLES)[number], navKey: string, explicit?: readonly string[]) {
  const role = platformRoleFromWire(wireRole);
  if (!role) return false;
  const permissions = effectivePermissions(wireRole, explicit);
  const required = NAV_PERMISSION[navKey];
  return canSee(role, navKey) && (!required || hasPermission(permissions, required));
}

function canManageConsole(wireRole: (typeof WIRE_ROLES)[number], navKey: string, explicit?: readonly string[]) {
  const role = platformRoleFromWire(wireRole);
  if (!role) return false;
  const permissions = effectivePermissions(wireRole, explicit);
  const required = navManagePermission(navKey);
  return canManage(role, navKey) && (!required || hasPermission(permissions, required));
}

describe("operator workflow role policy composition", () => {
  it("matches every shared provisioning role to frontend policy", () => {
    const contractRoles = assignableOperatorRoles();
    expect(contractRoles).toHaveLength(9);
    expect(contractRoles.map(({ role }) => role).sort()).toEqual([...WIRE_ROLES].sort());
    for (const definition of contractRoles) {
      const privileged = definition.role === "PLATFORM_ADMIN";
      expect(definition.policy, definition.role).toBe(privileged ? "privileged_seat" : "credential_invite");
      expect(definition.provisionable, definition.role).toBe(!privileged);
      expect(platformRoleFromWire(definition.role), definition.role).toBeTruthy();
    }
  });

  it("maps all nine wire roles and composes effective permissions with route policy", () => {
    for (const wireRole of WIRE_ROLES) {
      expect(platformRoleFromWire(wireRole), wireRole).toBeTruthy();
      expect(Array.isArray(effectivePermissions(wireRole))).toBe(true);
    }

    for (const wireRole of WIRE_ROLES) {
      const allowed = wireRole === "PLATFORM_ADMIN";
      expect(canSeeConsole(wireRole, "access")).toBe(allowed);
      expect(canManageConsole(wireRole, "access")).toBe(allowed);
      expect(hasPermission(effectivePermissions(wireRole), Permission.StaffProvision)).toBe(allowed);
    }
  });

  it("limits support management to CUSTOMER_CARE and SUPPORT", () => {
    for (const wireRole of WIRE_ROLES) {
      const allowed = wireRole === "CUSTOMER_CARE" || wireRole === "SUPPORT" || wireRole === "PLATFORM_ADMIN";
      expect(canSeeConsole(wireRole, "support")).toBe(allowed);
      expect(canManageConsole(wireRole, "support")).toBe(allowed);
    }
  });

  it("keeps Customer Care out of impersonation and support permissions without grants fail closed", () => {
    const care = platformRoleFromWire("CUSTOMER_CARE")!;
    expect(canSeeConsole("CUSTOMER_CARE", "impersonation")).toBe(false);
    expect(IMPERSONATION_ROLES).not.toContain(care);
    expect(hasPermission(effectivePermissions("CUSTOMER_CARE"), Permission.ImpersonationStart)).toBe(false);
    expect(canSeeConsole("SUPPORT", "support", [])).toBe(false);
    expect(canManageConsole("SUPPORT", "support", [])).toBe(false);
  });

  it("keeps Engineering read-only across navigation and restricts compliance to its policy seats", () => {
    const managedConsoleKeys = Object.keys(NAV_PERMISSION).filter((navKey) => navKey !== "settings");
    for (const navKey of managedConsoleKeys) {
      expect(canManageConsole("ENGINEERING", navKey), navKey).toBe(false);
    }
    expect(canSeeConsole("ENGINEERING", "access")).toBe(false);
    expect(canSeeConsole("ENGINEERING", "support")).toBe(false);
    for (const wireRole of ["SECURITY", "FINANCE"] as const) {
      expect(hasPermission(effectivePermissions(wireRole), Permission.ComplianceRead)).toBe(true);
      expect(canSeeConsole(wireRole, "compliance")).toBe(true);
    }
  });
});
