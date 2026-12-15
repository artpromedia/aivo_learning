import { describe, expect, it, vi } from "vitest";
import { Permission, permissionsForRole } from "@aivo/security/permissions";
import { controlPlaneNavigation } from "@/components/nav/control-plane-nav";
import { PLATFORM_NAV } from "@/components/nav/platform-admin-nav";
import { platformRoleFromWire, ROLE_ACCESS, type PlatformRole } from "@/lib/rbac/roles";

vi.mock("server-only", () => ({}));

const wireRoles = ["PLATFORM_ADMIN", "DEVOPS", "ENGINEERING", "MARKETING", "FINANCE", "SALES", "SECURITY", "SUPPORT", "CUSTOMER_CARE"];
function nav(role: PlatformRole, permissions: readonly string[]) {
  return controlPlaneNavigation(role, permissions, (key) => key);
}
const paths = (role: PlatformRole, permissions: readonly string[]) => {
  const result = nav(role, permissions);
  return [...result.groups.flatMap((g) => g.items), ...Object.values(result.children).flat()].map((i) => i.href);
};

describe("control plane server navigation", () => {
  it("keeps routing unchanged across all seven workspaces and nests Intelligence", () => {
    const result = nav("super", [Permission.All]);
    expect(result.groups.map((g) => g.groupKey)).toEqual(["command", "customers", "revenue", "learning", "models", "trust", "platform"]);
    const models = result.groups.find((g) => g.groupKey === "models")!;
    expect(models.items.map((item) => item.navKey)).toEqual(["tutor-ops", "model-readiness", "ai-governance", "intel-overview"]);
    expect(result.children["intel-overview"]).toHaveLength(12);
    expect(paths("super", [Permission.All])).not.toContain("/platform/intel/state-gallery");
    expect(result.settings?.href).toBe("/platform/settings");
  });
  it.each(wireRoles)("intersects the registry and baseline, then honors explicit revocation for %s", (wire) => {
    const role = platformRoleFromWire(wire)!;
    const visible = paths(role, permissionsForRole(wire));
    expect(new Set(visible).size).toBe(visible.length);
    for (const item of PLATFORM_NAV.flatMap((g) => g.items)) {
      expect(visible.includes(item.href), item.navKey).toBe(Boolean(ROLE_ACCESS[role][item.navKey]));
    }
    expect(nav(role, [])).toEqual({ groups: [], actions: [], children: {}, settings: undefined });
  });
  it("never serializes restricted labels, actions, URLs or source keys for Customer Care", () => {
    const result = nav("care", permissionsForRole("CUSTOMER_CARE"));
    // D18 choice 7: Care reads the status page (platform) and Focus ops (trust).
    expect(result.groups.map((g) => g.groupKey)).toEqual(["command", "customers", "trust", "platform"]);
    expect(JSON.stringify(result)).not.toMatch(/impersonation|support-view-state|generateKey|inviteOperator|privacy-jobs|providers/i);
    expect(result.actions).toEqual([]);
  });
  it("keeps child policies independent of the parent", () => {
    expect(paths("sales", permissionsForRole("SALES"))).not.toContain("/platform/billing/service-cost");
    expect(paths("finance", permissionsForRole("FINANCE"))).toContain("/platform/billing/service-cost");
    expect(paths("security", permissionsForRole("SECURITY"))).not.toContain("/platform/privacy/requests");
    expect(paths("super", [Permission.PlatformRead])).not.toContain("/platform/integrations/providers");
    expect(nav("super", [Permission.PlatformRead, Permission.UserRead, Permission.RoleGrant]).actions).toEqual([]);
    expect(nav("engineering", permissionsForRole("ENGINEERING")).actions).toEqual([]);
  });
});
