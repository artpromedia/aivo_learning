// @vitest-environment jsdom
/**
 * SubjectPlacementOverview — exactly four areas, fixed order (D01 16):
 *   • Math · ELA · Speech · SEL render as four cards in that order;
 *   • an out-of-blueprint science placement is never a fifth tile;
 *   • opening evidence reports the area key to the parent.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { familyLearningProfileViewV2Fixture } from "@aivo/aivo-intelligence-contracts/fixtures";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import type { FamilyLearningProfileView } from "@/lib/api/family-learning-profile";
import { SubjectPlacementOverview } from "./SubjectPlacementOverview";

const view = familyLearningProfileViewV2Fixture as unknown as FamilyLearningProfileView;

let r: IntlRender | null = null;
afterEach(() => {
  r?.unmount();
  r = null;
});

describe("SubjectPlacementOverview", () => {
  it("renders exactly the four areas in contract order (science dropped)", async () => {
    r = await renderWithIntl(<SubjectPlacementOverview view={view} learnerName="Sam" onOpenEvidence={() => {}} />);
    const keys = [...r.container.querySelectorAll("[data-area]")].map((c) => c.getAttribute("data-area"));
    expect(keys).toEqual(["math", "ela", "speech", "sel"]);
    // The fixture carries an out-of-blueprint science placement — never a tile.
    expect(keys).not.toContain("science");
    expect(r.intlErrors).toEqual([]);
  });

  it("reports the area key when a card's evidence link is opened", async () => {
    const onOpen = vi.fn();
    r = await renderWithIntl(<SubjectPlacementOverview view={view} learnerName="Sam" onOpenEvidence={onOpen} />);
    const math = r.container.querySelector('[data-area="math"]')!;
    const link = [...math.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("See evidence"))!;
    await act(async () => link.click());
    expect(onOpen).toHaveBeenCalledWith("math");
  });
});
