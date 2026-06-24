/**
 * District school-admin / SPED-lead assignment management page seam
 * (ADMIN-SCOPE-001 / Inc 28).
 *
 * Pins the page surface and nav registration so a future rename or
 * role-gate regression is caught at unit-test time. The page itself
 * is a "use client" component — we can't usefully render it under
 * Vitest's Node environment without a full DOM — so this is a
 * structural-contract test, complementing the integration tests on
 * the identity-svc side (Inc 27).
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { NAV, navItemsForRole } from "@/components/shell/nav-config";
import type { SchoolAssignmentRow } from "@/lib/api";

const REPO_ROOT = path.resolve(__dirname, "../../..");

describe("/admin/district/admins page surface", () => {
  it("page module exists on disk", () => {
    const page = path.join(REPO_ROOT, "src/app/admin/district/admins/page.tsx");
    expect(fs.existsSync(page)).toBe(true);
  });

  it("DistrictSchoolAdmins component exists on disk", () => {
    const comp = path.join(REPO_ROOT, "src/components/admin/DistrictSchoolAdmins.tsx");
    expect(fs.existsSync(comp)).toBe(true);
  });

  it("registers admin.nav.schoolAdmins → /admin/district/admins", () => {
    const items = NAV.admin.filter((i) => i.href === "/admin/district/admins");
    expect(items).toHaveLength(1);
    expect(items[0].key).toBe("admin.nav.schoolAdmins");
  });

  it("is gated to district_admin only — NOT exposed to school admins", () => {
    const item = NAV.admin.find((i) => i.href === "/admin/district/admins");
    expect(item?.roles).toBeDefined();
    expect(item?.roles).toContain("district_admin");
    expect(item?.roles).not.toContain("school_admin");
    expect(item?.roles).not.toContain("sped_lead");
    expect(item?.roles).not.toContain("teacher");
    expect(item?.roles).not.toContain("parent");
  });

  it("district admin sees the school-admins link in their nav", () => {
    const hrefs = navItemsForRole("admin", "district_admin").map((i) => i.href);
    expect(hrefs).toContain("/admin/district/admins");
  });

  it("school_admin does NOT see the link (district-only surface)", () => {
    const hrefs = navItemsForRole("admin", "school_admin").map((i) => i.href);
    expect(hrefs).not.toContain("/admin/district/admins");
  });
});

describe("SchoolAssignmentRow contract (Inc 28)", () => {
  it("admits the canonical shape returned by /api/district/school-assignments", () => {
    // Compile + runtime check: the same fields the page reads. A
    // future contract drift on the identity-svc side (e.g. renaming
    // `schoolName` to `school_name`) would surface here as a TS error
    // rather than a silent empty cell on the page.
    const sample: SchoolAssignmentRow = {
      id: "assignment-uuid",
      userId: "user-uuid",
      userName: "Alex Principal",
      userEmail: "alex@aivo.test",
      userRole: "SCHOOL_ADMIN",
      schoolId: "school-uuid",
      schoolName: "Lincoln Elementary",
      role: "SPED_LEAD",
      assignedAt: "2026-06-01T00:00:00.000Z",
      assignedBy: "actor-uuid",
    };
    expect(sample.role).toBe("SPED_LEAD");
    expect(sample.userName).toBe("Alex Principal");
  });

  it("tolerates nullable assignedBy/userName/userEmail (real-world data)", () => {
    // A backfilled assignment has no assignedBy (it came from the
    // migration); a user with no display name is also valid.
    const sample: SchoolAssignmentRow = {
      id: "x",
      userId: "u",
      userName: null,
      userEmail: null,
      userRole: "SCHOOL_ADMIN",
      schoolId: "s",
      schoolName: "Acme",
      role: "SCHOOL_ADMIN",
      assignedAt: "2026-06-01T00:00:00.000Z",
      assignedBy: null,
    };
    expect(sample.assignedBy).toBeNull();
  });
});
