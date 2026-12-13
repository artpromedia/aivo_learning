// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let pathname = "/admin/district/learners";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ refresh: vi.fn() }),
}));

import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../../messages/en.json";
import { orgSections } from "@/components/admin/v2/sections";
import { adminNavGroups, adminPhoneLayout, navItemsForRole } from "@/components/shell/nav-config";
import { AdminRailNav } from "../AdminRailNav";
import { AdminNavDrawer } from "../AdminNavDrawer";
import { isAdminNavItemActive } from "../nav-active";

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
function render(node: React.ReactNode) {
  act(() => {
    root.render(
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={enMessages as never}>
        {node}
      </NextIntlClientProvider>,
    );
  });
}

describe("customer-admin nav registry (R4)", () => {
  it("keeps evidence in the district rail only and has no receipts index (B1, B2)", () => {
    const districtHrefs = navItemsForRole("admin", "district_admin").map((i) => i.href);
    expect(districtHrefs).toContain("/admin/evidence");
    expect(districtHrefs.some((h) => h.startsWith("/admin/receipts"))).toBe(false);
    for (const role of ["school_admin", "sped_lead"] as const) {
      const roleHrefs = navItemsForRole("admin", role).map((i) => i.href);
      expect(roleHrefs).not.toContain("/admin/evidence");
    }
  });

  it.each(["district_admin", "school_admin", "sped_lead"] as const)(
    "keeps evidence district-only in the %s workspace, groups and phone menu",
    (role) => {
      const sections = orgSections(role, "en").flatMap(({ items }) => items);
      const groups = adminNavGroups(role).flatMap(({ items }) => items);
      const { tabs, more } = adminPhoneLayout(role);
      const landmark = role === "district_admin" ? "/admin/district/learners" : "/admin/school/sped";
      for (const items of [sections, groups, [...tabs, ...more]]) {
        const destinations = items.map(({ href }) => href);
        expect(destinations).toContain(landmark);
        if (role === "district_admin") {
          expect(destinations.filter((href) => href === "/admin/evidence")).toHaveLength(1);
        } else {
          expect(destinations).not.toContain("/admin/evidence");
        }
      }
    },
  );

  it("groups the district console like the approved rail", () => {
    const groups = adminNavGroups("district_admin");
    expect(groups.map((g) => g.labelKey)).toEqual([
      "admin.navGroups.commandCenter",
      "admin.navGroups.orgPeople",
      "admin.navGroups.learningSupport",
      "admin.navGroups.dataOps",
      "admin.navGroups.trustAdmin",
    ]);
    const dataOps = groups.find((g) => g.id === "data-ops")!.items.map((i) => i.href);
    expect(dataOps).toContain("/admin/district/corrections");
  });
});

describe("AdminRailNav", () => {
  it("marks exactly the current console with aria-current=page", () => {
    pathname = "/admin/district/learners/l1";
    render(<AdminRailNav role="district_admin" />);
    const current = container.querySelectorAll('a[aria-current="page"]');
    expect(current).toHaveLength(1);
    expect(current[0].getAttribute("href")).toBe("/admin/district/learners");
    expect(container.querySelector('nav[aria-label="Main navigation"]')).not.toBeNull();
  });

  it("highlights only the longest match for nested consoles and the canonical SPED route", () => {
    const items = navItemsForRole("admin", "school_admin");
    const sped = items.find((i) => i.href === "/admin/school/sped")!;
    const reviews = items.find((i) => i.href === "/admin/school/sped/reviews")!;
    expect(isAdminNavItemActive("/admin/school/sped/reviews", reviews, items)).toBe(true);
    expect(isAdminNavItemActive("/admin/school/sped/reviews", sped, items)).toBe(false);
    expect(isAdminNavItemActive("/admin/school/sch-1/sped", sped, items)).toBe(true);
    const overview = items.find((i) => i.href === "/admin")!;
    expect(isAdminNavItemActive("/admin/school/classes", overview, items)).toBe(false);
  });

  it("is the full rail ≥1024, an icon rail 834–1023 and hidden <834", () => {
    pathname = "/admin";
    render(<AdminRailNav role="district_admin" />);
    const aside = container.querySelector('[data-e2e="admin-rail"]')!;
    expect(aside.className).toMatch(/\bhidden\b/);
    expect(aside.className).toContain("min-[834px]:flex");
    expect(aside.className).toContain("w-[88px]");
    expect(aside.className).toContain("lg:w-[248px]");
    // Group headings are screen-reader-only in icon mode and visible ≥1024.
    const heading = container.querySelector("nav h2")!;
    expect(heading.className).toContain("sr-only");
    expect(heading.className).toContain("lg:not-sr-only");
    // Every link carries a visible focus outline.
    for (const a of container.querySelectorAll("a")) expect(a.className).toContain("focus-visible:outline");
  });
});

describe("AdminNavDrawer (<834)", () => {
  it("opens a modal with the grouped nav and closes on navigation", () => {
    pathname = "/admin";
    render(<AdminNavDrawer role="school_admin" />);
    const trigger = container.querySelector("button[aria-haspopup='dialog']") as HTMLButtonElement;
    expect(trigger.parentElement!.className).toContain("min-[834px]:hidden");
    expect(trigger.textContent).toBe("Open navigation");
    expect(trigger.hasAttribute("aria-controls")).toBe(false);
    act(() => trigger.click());
    const dialog = container.querySelector('[role="dialog"]')!;
    const drawerId = trigger.getAttribute("aria-controls");
    expect(drawerId).toBeTruthy();
    expect(dialog.id).toBe(drawerId);
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(dialog.getAttribute("aria-labelledby")).toBe(`${drawerId}-title`);
    expect(dialog.querySelector("h2")?.textContent).toBe("Navigation");
    expect(dialog.querySelector('nav[aria-label="Main navigation"]')).not.toBeNull();
    expect(dialog.querySelector('a[aria-current="page"]')?.getAttribute("href")).toBe("/admin");
    act(() => (dialog.querySelector('a[href="/admin/school/classes"]') as HTMLAnchorElement).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});
