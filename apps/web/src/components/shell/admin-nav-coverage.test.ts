import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { navItemsForRole } from "./nav-config";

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
    for (const role of ["district_admin", "school_admin", "sped_lead"] as const) {
      const items = navItemsForRole("admin", role);
      expect(items.length, role).toBeGreaterThanOrEqual(4);
      // The component tabs the first four and puts the rest behind More —
      // nothing authorized is deep-link-only (doc 02, rule 2).
      expect(source).toContain("items.slice(0, 4)");
      expect(source).toContain("items.slice(4)");
    }
  });

  it("keeps rail and tab labels at or above the 11px floor", () => {
    // Doc 11: no critical text below 11px. The rail and tab labels carry
    // meaning, so they may not shrink below the floor.
    const labelSizes = [...source.matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)].map((m) => Number(m[1]));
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

  it("leaves no route to the deleted static sidebar", () => {
    expect(fs.existsSync(path.join(__dirname, "Sidebar.tsx"))).toBe(false);
  });
});
