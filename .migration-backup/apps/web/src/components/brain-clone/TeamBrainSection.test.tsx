// @vitest-environment jsdom
/**
 * TeamBrainSection — the care-team Learning Brain card renders the brain
 * summary route's typed states honestly (four-area Discovery contract §7):
 *
 *   • governing clone (approved / amended) → "Approved vN" + its effects;
 *   • newest clone back in review → the "In review" chip AND a line saying
 *     the update awaits the family's review — never the generic "not
 *     available yet" card, and no clone content (the route sends none);
 *   • newest clone declined → "Not in use" and a neutral line — never "waiting
 *     for the family's review" (the family already reviewed it);
 *   • nothing built / an error → the honest "not available yet" card.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TeamBrainSummary } from "@/lib/brain-clone";

const summaryResult = vi.fn();
vi.mock("@/lib/api", () => ({
  getTeamBrainSummary: () => summaryResult(),
}));

import { TeamBrainSection } from "./TeamBrainSection";

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  summaryResult.mockReset();
});

async function renderWith(data: TeamBrainSummary | null) {
  summaryResult.mockResolvedValue({ status: "success", data });
  await act(async () => root.render(<TeamBrainSection learnerId="lrn-1" role="teacher" />));
  // Let useResult settle.
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return container.textContent ?? "";
}

const base: TeamBrainSummary = {
  learnerId: "lrn-1",
  role: "teacher",
  learnerLabel: "Ada's Learning Brain",
  status: "approved",
  revision: 2,
  strengths: [],
  supports: [{ label: "Directions read aloud" }],
  focus: [],
};

describe("TeamBrainSection", () => {
  it("renders the governing clone with its revision and effects", async () => {
    const text = await renderWith(base);
    expect(text).toContain("Approved v2");
    expect(text).toContain("Directions read aloud");
    expect(text).not.toContain("waiting for the family");
  });

  it("renders the typed in-review state: the chip and the review line, no effects", async () => {
    const text = await renderWith({
      learnerId: "lrn-1",
      role: "teacher",
      learnerLabel: "Ada's Learning Brain",
      status: "review_required",
      reviewState: "awaiting_family_review",
      strengths: [],
      supports: [],
      focus: [],
    });
    expect(text).toContain("In review");
    expect(text).toContain("An updated profile is waiting for the family");
    expect(text).not.toContain("isn't available for this learner");
    expect(text).not.toContain("Approved");
  });

  it("a declined newest clone is 'Not in use' — never 'waiting for the family's review'", async () => {
    const text = await renderWith({
      learnerId: "lrn-1",
      role: "teacher",
      learnerLabel: "Ada's Learning Brain",
      status: "review_required",
      reviewState: "not_in_use",
      strengths: [],
      supports: [],
      focus: [],
    });
    expect(text).toContain("Not in use");
    expect(text).toContain("No approved profile is in use right now");
    expect(text).not.toContain("waiting for the family");
    expect(text).not.toContain("In review");
    expect(text).not.toContain("Approved");
    expect(text).not.toContain("isn't available for this learner");
  });

  it("no clone yet keeps the honest not-available card", async () => {
    const text = await renderWith(null);
    expect(text).toContain("isn't available for this learner");
    expect(text).not.toContain("In review");
  });
});
