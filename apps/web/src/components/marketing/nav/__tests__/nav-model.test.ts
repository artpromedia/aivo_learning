import { describe, expect, it } from "vitest";
import en from "../../../../../messages/en.json";
import { FOOTER_EXTRA, LEGACY_REDIRECTS, NAV, groupForRoute, isItemCurrent, isLinkActive } from "../nav-model";

const label = (entry: (typeof NAV)[number]) =>
  entry.kind === "link"
    ? en.marketing.nav.items[entry.key as keyof typeof en.marketing.nav.items]
    : en.marketing.nav.groups[entry.key as keyof typeof en.marketing.nav.groups];

describe("marketing nav model", () => {
  it("renders the approved reference order", () => {
    expect(NAV.map(label)).toEqual([
      "How Aivo works",
      "Families",
      "Family experiences",
      "Pricing",
      "Schools & districts",
      "Trust",
    ]);
  });

  it("points each entry at its canonical destination", () => {
    const first = NAV.map((e) => (e.kind === "link" ? e.href : e.items[0].href));
    expect(first).toEqual(["/platform", "/families", "/families/experiences", "/pricing", "/institutions", "/trust"]);
  });

  it("keeps every item label in the English catalog", () => {
    const items = en.marketing.nav.items as Record<string, string>;
    for (const entry of NAV) {
      const keys = entry.kind === "link" ? [entry.key] : entry.items.map((i) => i.key);
      for (const key of keys) expect(items[key], key).toBeTruthy();
    }
    for (const item of FOOTER_EXTRA) if (!item.labelGroup) expect(items[item.key], item.key).toBeTruthy();
  });

  it("marks the direct link, not its parent group item, as current", () => {
    const families = NAV.find((e) => e.kind === "group" && e.id === "families");
    if (families?.kind !== "group") throw new Error("families group missing");
    expect(isLinkActive("/families/experiences", "/families/experiences")).toBe(true);
    expect(groupForRoute("/families/experiences")).toBeNull();
    expect(isItemCurrent("/families", families.items, "/families/experiences")).toBe(false);
    expect(groupForRoute("/families/homeschool")).toBe("families");
    expect(isItemCurrent("/families", families.items, "/families/homeschool")).toBe(false);
    expect(isItemCurrent("/families/homeschool", families.items, "/families/homeschool")).toBe(true);
    expect(isItemCurrent("/families", families.items, "/families")).toBe(true);
    expect(groupForRoute("/trust/security")).toBe("trust");
    expect(isLinkActive("/platform", "/platform")).toBe(true);
  });

  it("keeps the legacy redirects", () => {
    const map = Object.fromEntries(LEGACY_REDIRECTS.map((r) => [r.from, r.to]));
    expect(map["/how-it-works"]).toBe("/platform");
    expect(map["/pricing/family"]).toBe("/families/pricing");
  });
});
