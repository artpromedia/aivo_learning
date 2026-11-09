import { describe, it, expect } from "vitest";
import { can, canAny, type PlatformActor } from "@/lib/auth/rbac";
import { Permission } from "@aivo/security/permissions";

const platformAdmin: PlatformActor = { id: "a", role: "PLATFORM_ADMIN" };
const finance: PlatformActor = { id: "f", role: "FINANCE" };
const support: PlatformActor = { id: "s", role: "SUPPORT" };
const districtAdmin: PlatformActor = { id: "d", role: "DISTRICT_ADMIN", permissions: ["*"] };

describe("platform RBAC (§11)", () => {
  it("platform_admin holds the wildcard — every platform permission", () => {
    expect(can(platformAdmin, Permission.TenantWrite)).toBe(true);
    expect(can(platformAdmin, Permission.ImpersonationStart)).toBe(true);
    expect(can(platformAdmin, Permission.FeatureFlagsWrite)).toBe(true);
  });

  it("scopes Finance to billing/compliance, NOT tenant or security writes", () => {
    expect(can(finance, Permission.BillingManage)).toBe(true);
    expect(can(finance, Permission.ComplianceRead)).toBe(true);
    expect(can(finance, Permission.TenantWrite)).toBe(false);
    expect(can(finance, Permission.SecurityWrite)).toBe(false);
    expect(can(finance, Permission.ImpersonationStart)).toBe(false);
  });

  it("scopes Support to support/user reads, not destructive grants", () => {
    expect(can(support, Permission.SupportRead)).toBe(true);
    expect(can(support, Permission.FeatureFlagsWrite)).toBe(false);
    expect(can(support, Permission.TenantWrite)).toBe(false);
  });

  it("NEVER authorizes a non-platform role, even with a forged '*' permission claim", () => {
    expect(can(districtAdmin, Permission.PlatformRead)).toBe(false);
    expect(can(districtAdmin, Permission.TenantRead)).toBe(false);
    expect(canAny(districtAdmin, [Permission.PlatformRead, Permission.BillingRead])).toBe(false);
  });

  it("honours session-supplied grants over role defaults for platform roles", () => {
    const scoped: PlatformActor = { id: "x", role: "ENGINEERING", permissions: [Permission.FeatureFlagsRead] };
    expect(can(scoped, Permission.FeatureFlagsRead)).toBe(true);
    expect(can(scoped, Permission.SecurityWrite)).toBe(false);
  });
});
