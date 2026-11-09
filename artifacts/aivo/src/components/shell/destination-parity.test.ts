import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { NAV, ADMIN_PHONE_TABS, adminNavGroups } from "./nav-config";
import type { Role } from "@/lib/contracts/types";

/**
 * Destination parity — the test that was missing.
 *
 * admin-nav-coverage.test.ts checks the registry against itself, and
 * routes.test.ts checks host isolation. Neither asserts that a destination the
 * shell can GENERATE has a route file behind it, which is why a sidebar item
 * pointing at /platform/intel/coverage and a palette hit pointing at
 * /admin/school/learners both passed CI while 404-ing in production.
 *
 * This walks every href the customer-admin shell can emit — grouped nav, flat
 * nav, phone tabs, and every /admin/... string literal or template in the jump
 * palette — and resolves it against the App Router tree.
 */

const APP_DIR = resolve(__dirname, "../../app");
const PALETTE = resolve(__dirname, "./AdminJumpPalette.tsx");

/** Resolve a URL path to a page.tsx, honouring [dynamic] segments. */
function routeExists(urlPath: string): boolean {
  const segments = urlPath.split("?")[0].split("#")[0].split("/").filter(Boolean);
  let dir = APP_DIR;
  for (const segment of segments) {
    const exact = join(dir, segment);
    if (existsSync(exact) && statSync(exact).isDirectory()) {
      dir = exact;
      continue;
    }
    // Fall back to a dynamic segment ([id], [learnerId], [...slug]).
    const dynamic = readdirSync(dir, { withFileTypes: true }).find(
      (entry) => entry.isDirectory() && entry.name.startsWith("[") && entry.name.endsWith("]"),
    );
    if (!dynamic) return false;
    dir = join(dir, dynamic.name);
  }
  return existsSync(join(dir, "page.tsx"));
}

/** Every /admin/... destination literal or template in the palette source. */
function paletteDestinations(): string[] {
  const source = readFileSync(PALETTE, "utf8");
  const found = new Set<string>();
  // "/admin/x", '/admin/x', `/admin/x/${id}`
  const pattern = /["'`](\/admin\/[^"'`]*)["'`]/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    // A template expression stands in for one dynamic segment.
    found.add(match[1].replace(/\$\{[^}]*\}/g, "__dynamic__"));
  }
  return [...found];
}

const ADMIN_ROLES: Role[] = ["district_admin", "school_admin", "sped_lead"];

describe("admin destination parity", () => {
  it("every flat nav href resolves to a route file", () => {
    const broken = NAV.admin
      .map((item) => item.href)
      .filter((href) => href && !routeExists(href));
    expect(broken).toEqual([]);
  });

  it("every grouped nav href resolves, for every admin role", () => {
    const broken: string[] = [];
    for (const role of ADMIN_ROLES) {
      for (const group of adminNavGroups(role)) {
        for (const item of group.items) {
          if (item.href && !routeExists(item.href)) broken.push(`${role}: ${item.href}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  it("every phone tab resolves to a route file", () => {
    const broken: string[] = [];
    for (const [role, tabs] of Object.entries(ADMIN_PHONE_TABS)) {
      for (const href of tabs ?? []) {
        if (!routeExists(href)) broken.push(`${role}: ${href}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("every palette destination resolves to a route file", () => {
    const broken = paletteDestinations().filter((href) => !routeExists(href));
    expect(broken).toEqual([]);
  });

  it("an entity result never points at its own directory", () => {
    // The defect this pass fixes: hits were built from row.id and then given a
    // collection href, so search could find a record but never open one.
    const source = readFileSync(PALETTE, "utf8");
    const collectionHrefs = [
      '"/admin/district/learners"',
      '"/admin/district/staff"',
      '"/admin/school/learners"',
      '"/admin/school/staff"',
    ];
    const offenders = collectionHrefs.filter((literal) => source.includes(`href: ${literal}`));
    expect(offenders).toEqual([]);
  });

  it("the palette trigger is visible at every breakpoint", () => {
    const source = readFileSync(PALETTE, "utf8");
    // `hidden … sm:inline-flex` left phones with no way to open search at all.
    expect(source).not.toMatch(/className="hidden[^"]*sm:inline-flex/);
  });

  it("the palette traps focus using the shared hook", () => {
    const source = readFileSync(PALETTE, "utf8");
    expect(source).toContain("useFocusTrap");
  });

  it("app router tree is where this test thinks it is", () => {
    expect(existsSync(join(APP_DIR, "admin", "page.tsx"))).toBe(true);
    expect(dirname(PALETTE).endsWith("shell")).toBe(true);
  });
});
