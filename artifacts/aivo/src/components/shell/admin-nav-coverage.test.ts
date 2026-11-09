import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { adminPhoneLayout, navItemsForRole } from "./nav-config";

/**
 * ANAV-01's static half (admin design doc 11; packet A10): admin navigation
 * exists at every width. The old sidebar was `hidden lg:flex` with no
 * alternative below 1024px — administrators on school-office tablets or at
 * 200% zoom had no navigation at all (D18). The Playwright sweep drives the
 * widths; these tests pin the structure that makes the sweep passable.
 */
describe("admin navigation never disappears", () => {
  const source = fs.readFileSync(path.join(__dirname, "AdminResponsiveNav.tsx"), "utf8");

  it("renders a mode for desktop, tablet and phone", () => {
    // Sidebar ≥1280, rail 768–1279, bottom tabs <768. Each mode's presence is
    // asserted through the class pairs that gate it.
    expect(source).toMatch(/hidden[^"]*xl:flex/); // sidebar
    expect(source).toMatch(/hidden[^"]*md:flex[^"]*xl:hidden/); // rail
    expect(source).toMatch(/md:hidden/); // bottom tabs + sheet
  });

  it("keeps every authorized console reachable on the phone: 4 tabs + More", () => {
    // Tabs + More must partition the role's full registry — nothing
    // authorized is deep-link-only (doc 02, rule 2).
    expect(source).toContain("adminPhoneLayout(role)");
    for (const role of ["district_admin", "school_admin", "sped_lead"] as const) {
      const items = navItemsForRole("admin", role);
      const { tabs, more } = adminPhoneLayout(role);
      expect(tabs.length, role).toBe(4);
      expect([...tabs, ...more].map((i) => i.href).sort()).toEqual(items.map((i) => i.href).sort());
    }
  });

  it("tabs the consoles doc 11 names, per role", () => {
    // Phone tabs are NAMED, not positional: a principal tabs Classes/Import/
    // Reports; a district admin tabs Learners/Compliance/Reports & exports.
    expect(adminPhoneLayout("school_admin").tabs.map((i) => i.href)).toEqual([
      "/admin", "/admin/school/classes", "/admin/school/import", "/admin/school/reports",
    ]);
    expect(adminPhoneLayout("district_admin").tabs.map((i) => i.href)).toEqual([
      "/admin", "/admin/district/learners", "/admin/district/iep", "/admin/district/exports",
    ]);
  });

  it("keeps rail and tab labels at or above the 11px floor", () => {
    // Doc 11: no critical text below 11px. The rail and tab labels carry
    // meaning, so they may not shrink below the floor.
    const scale: Record<string, number> = {
      xs: 12, sm: 14, base: 16, lg: 18, xl: 22, "2xl": 28,
      "3xl": 32, "4xl": 40, "5xl": 48, "6xl": 56,
    };
    const labelSizes = [...source.matchAll(/text-(xs|sm|base|lg|xl|[2-6]xl)|text-\[(\d+(?:\.\d+)?)px\]/g)]
      .map((match) => (match[1] ? scale[match[1]] : Number(match[2])));
    expect(labelSizes.length).toBeGreaterThan(0);
    expect(labelSizes.filter((px) => px < 11)).toEqual([]);
  });

  it("gives the district admin its new data & integration consoles", () => {
    const hrefs = navItemsForRole("admin", "district_admin").map((item) => item.href);
    expect(hrefs).toContain("/admin/district/exports");
    expect(hrefs).toContain("/admin/district/sso");
    expect(hrefs).toContain("/admin/district/scim");
    // And keeps them from school-scoped roles.
    for (const role of ["school_admin", "sped_lead"] as const) {
      const other = navItemsForRole("admin", role).map((item) => item.href);
      expect(other).not.toContain("/admin/district/sso");
      expect(other).not.toContain("/admin/district/scim");
    }
  });

  it("keeps the continuity inbox available to school and district admins only", () => {
    expect(navItemsForRole("admin", "school_admin").map((item) => item.href)).toContain("/admin/continuity");
    expect(navItemsForRole("admin", "district_admin").map((item) => item.href)).toContain("/admin/continuity");
    expect(navItemsForRole("admin", "sped_lead").map((item) => item.href)).not.toContain("/admin/continuity");
  });

  it("leads the SPED lead's tabs with their day: Today, Reviews, Caseload, Interventions (redesign Phase 11)", () => {
    // For a SPED lead the tabs are the shared /admin Today view plus their
    // deadline-driven consoles — not borrowed principal consoles.
    expect(adminPhoneLayout("sped_lead").tabs.map((item) => item.href)).toEqual([
      "/admin",
      "/admin/school/sped/reviews",
      "/admin/school/sped/caseload",
      "/admin/school/sped/interventions",
    ]);
    // The SPED families/consent console sits behind More on phones but stays
    // reachable (rule 2).
    const hrefs = navItemsForRole("admin", "sped_lead").map((item) => item.href);
    expect(hrefs).toContain("/admin/school/sped");
  });

  it("leaves no route to the deleted static sidebar", () => {
    expect(fs.existsSync(path.join(__dirname, "Sidebar.tsx"))).toBe(false);
  });
});
