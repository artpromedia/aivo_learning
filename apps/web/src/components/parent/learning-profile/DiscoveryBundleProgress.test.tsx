// @vitest-environment jsdom
/**
 * DiscoveryBundleProgress — the one bundle across four areas (D01 16):
 *   • four section tiles in the fixed contract order, each with a coverage chip;
 *   • the status names the counted areas; per-item detail and break counts show
 *     only for a PERSISTED bundle (a legacy-inferred one tracked neither);
 *   • Resume appears only when the server says the bundle is resumable.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import {
  completeDiscoveryBundleCoverageFixture,
  discoveryBundleCoverageFixture,
} from "@aivo/aivo-intelligence-contracts/fixtures";
import type { DiscoveryBundleCoverage } from "@aivo/aivo-intelligence-contracts";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { parseDiscoveryCoverage, type FamilyLearningProfileView } from "@/lib/api/family-learning-profile";
import { discoveryAreasFor } from "@/lib/family/learning-profile-model";
import { DiscoveryBundleProgress } from "./DiscoveryBundleProgress";

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

function viewWith(discovery: DiscoveryBundleCoverage): FamilyLearningProfileView {
  return {
    familyViewVersion: "family-learning-profile/2.0",
    academicPlacements: [],
    discovery,
  } as unknown as FamilyLearningProfileView;
}

describe("DiscoveryBundleProgress", () => {
  it("renders four tiles in contract order, the completed status and breaks footer", async () => {
    const coverage = parseDiscoveryCoverage(completeDiscoveryBundleCoverageFixture)!;
    const areas = discoveryAreasFor(viewWith(completeDiscoveryBundleCoverageFixture));
    r = await renderWithIntl(<DiscoveryBundleProgress coverage={coverage} areas={areas} />);
    const tiles = [...r.container.querySelectorAll("[data-section]")].map((t) => t.getAttribute("data-section"));
    expect(tiles).toEqual(["math", "ela", "speech", "sel"]);
    // 3 counted areas (math provisional, speech provisional, sel sufficient).
    expect(r.container.textContent).toContain("Complete · 3 of 4 areas");
    expect(r.container.textContent).toContain("2 breaks taken");
    // Persisted per-item detail (math 6 of 4).
    expect(r.container.textContent).toContain("6 of 4 items");
    expect(r.intlErrors).toEqual([]);
  });

  it("a resumable paused bundle shows the paused status, footer and a Resume button", async () => {
    const coverage = parseDiscoveryCoverage(discoveryBundleCoverageFixture)!;
    const areas = discoveryAreasFor(viewWith(discoveryBundleCoverageFixture));
    const onResume = vi.fn();
    r = await renderWithIntl(<DiscoveryBundleProgress coverage={coverage} areas={areas} onResume={onResume} />);
    expect(r.container.textContent).toContain("Paused after section 2");
    const resume = [...r.container.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("Resume Discovery"));
    expect(resume).toBeTruthy();
    resume!.click();
    expect(onResume).toHaveBeenCalledOnce();
  });

  it("a legacy-inferred bundle shows no per-item detail and no break count", async () => {
    const legacy: DiscoveryBundleCoverage = {
      ...completeDiscoveryBundleCoverageFixture,
      basis: "legacy_inferred",
      breaksTaken: 0,
      areas: completeDiscoveryBundleCoverageFixture.areas.map((a) => ({ ...a, itemsIndependent: 0, itemsNeeded: 0 })),
    };
    const coverage = parseDiscoveryCoverage(legacy)!;
    const areas = discoveryAreasFor(viewWith(legacy));
    r = await renderWithIntl(<DiscoveryBundleProgress coverage={coverage} areas={areas} />);
    expect(r.container.getAttribute).toBeDefined();
    expect(r.container.querySelector('[data-discovery-bundle="legacy_inferred"]')).not.toBeNull();
    expect(r.container.textContent).not.toContain("breaks taken");
    expect(r.container.textContent).not.toContain("items");
  });
});
