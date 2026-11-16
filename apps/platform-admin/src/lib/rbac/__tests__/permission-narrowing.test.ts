import { describe, expect, it, vi } from "vitest";
import { Permission } from "@aivo/security/permissions";

vi.mock("server-only", () => ({}));

import { navForRole } from "../nav";
import { canManage, canSee, NAV_MANAGE_PERMISSION } from "../roles";
import { sourcesForRole } from "@/lib/dashboard/registry";

describe("A01 & A02 RBAC permission narrowing", () => {
  it("hides permissioned nav groups and dashboard sources when effective permissions are empty", () => {
    const emptyNav = navForRole("finance", []);
    const emptyNavKeys = emptyNav.flatMap((g) => g.items.map((i) => i.navKey));
    expect(emptyNavKeys).not.toContain("billing");
    expect(emptyNavKeys).not.toContain("coupons");
    expect(emptyNavKeys).not.toContain("campaigns");

    const emptySources = sourcesForRole("finance", []);
    expect(emptySources).toEqual([]);
  });

  it("narrows nav and dashboard sources to only explicitly granted capabilities", () => {
    const partialPerms = [Permission.PlatformRead, Permission.PriceCampaignsDraft];
    const navKeys = navForRole("finance", partialPerms).flatMap((g) => g.items.map((i) => i.navKey));
    expect(navKeys).not.toContain("billing");
    expect(navKeys).not.toContain("coupons");

    const sources = sourcesForRole("super", [Permission.PlatformRead, Permission.SecurityRead]);
    expect(sources).toContain("metrics");
    expect(sources).toContain("security");
    expect(sources).not.toContain("billing");
    expect(sources).not.toContain("audit");
  });

  it("restricts tutor-ops manage authority to PLATFORM_ADMIN while leaving Security read-only", () => {
    expect(NAV_MANAGE_PERMISSION["tutor-ops"]).toBe(Permission.All);
    expect(canSee("security", "tutor-ops")).toBe(true);
    expect(canManage("security", "tutor-ops")).toBe(false);
    expect(canManage("super", "tutor-ops")).toBe(true);
  });
});
