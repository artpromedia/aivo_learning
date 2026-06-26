import { describe, it, expect } from "vitest";
import { isPlatformSurfaceRequest, isAdminPath } from "@/lib/admin-isolation";

describe("enterprise app refuses the Platform Admin surface (§4)", () => {
  it("treats /platform and legacy /admin/platform as platform-surface (→ 404)", () => {
    expect(isPlatformSurfaceRequest("/platform")).toBe(true);
    expect(isPlatformSurfaceRequest("/platform/tenants")).toBe(true);
    expect(isPlatformSurfaceRequest("/admin/platform")).toBe(true);
    expect(isPlatformSurfaceRequest("/admin/platform/feature-flags")).toBe(true);
  });

  it("does NOT block legitimate org-admin routes", () => {
    expect(isPlatformSurfaceRequest("/admin")).toBe(false);
    expect(isPlatformSurfaceRequest("/admin/district/schools")).toBe(false);
    expect(isPlatformSurfaceRequest("/admin/school/staff")).toBe(false);
    expect(isPlatformSurfaceRequest("/admin/settings")).toBe(false);
    // A marketing page that merely starts with "platform" in a deeper segment is unaffected:
    expect(isPlatformSurfaceRequest("/features")).toBe(false);
  });

  it("marks org-admin surfaces noindex (§16)", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/district")).toBe(true);
    expect(isAdminPath("/parent/home")).toBe(false);
  });
});
