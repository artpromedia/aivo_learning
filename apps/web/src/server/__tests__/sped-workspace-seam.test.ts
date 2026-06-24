/**
 * SPED workspace landing (SCHOOL-SPED-001 / Inc 25).
 *
 * Lightweight integration check: the `/admin/school/sped` page surface
 * must be wired into the role-based nav for SCHOOL_ADMIN AND SPED_LEAD,
 * and the page module must exist. Tests pin contract-level shape so a
 * future rename or guard regression is caught at unit-test time.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NAV, navItemsForRole } from "@/components/shell/nav-config";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("SPED workspace page surface", () => {
  it("ships /admin/school/sped page on disk", () => {
    const page = path.join(REPO_ROOT, "src/app/admin/school/sped/page.tsx");
    expect(fs.existsSync(page)).toBe(true);
  });

  it("ships the SchoolSpedWorkspace component", () => {
    const comp = path.join(REPO_ROOT, "src/components/admin/SchoolSpedWorkspace.tsx");
    expect(fs.existsSync(comp)).toBe(true);
  });

  it("registers admin.nav.sped → /admin/school/sped in the admin nav", () => {
    const items = NAV.admin.filter((i) => i.href === "/admin/school/sped");
    expect(items).toHaveLength(1);
    expect(items[0].key).toBe("admin.nav.sped");
  });

  it("admits both school_admin (principal) and sped_lead", () => {
    const sped = NAV.admin.find((i) => i.href === "/admin/school/sped");
    expect(sped?.roles).toContain("school_admin");
    expect(sped?.roles).toContain("sped_lead");
  });

  it("includes the SPED workspace in nav for SPED leads", () => {
    const hrefs = navItemsForRole("admin", "sped_lead").map((i) => i.href);
    expect(hrefs).toContain("/admin/school/sped");
  });

  it("does NOT include the SPED workspace in nav for parents/teachers", () => {
    // School-scoped admin nav must never leak into non-admin role groups.
    // Confirms the role gate isn't accidentally `undefined` (= all roles).
    const sped = NAV.admin.find((i) => i.href === "/admin/school/sped");
    expect(sped?.roles).toBeDefined();
    expect(sped?.roles).not.toContain("teacher");
    expect(sped?.roles).not.toContain("parent");
  });
});
