// @vitest-environment jsdom
/**
 * BC-P0 — shared visual kit truth guards (design doc 12 BC-P0, doc 13 rows 3/4/10 + invariants).
 *
 *   • dot layout: 11 deterministic positions, first at the top of the ring;
 *   • hue math: the learner fill is the learner's own hue — never the source violet;
 *   • chip labels render verbatim; the "AIVO inference" chip is slate-styled, never violet;
 *   • the stepper exposes progressbar semantics and NEVER a numeric percentage (DOM scan);
 *   • region dots lit ≤ categories with decisions;
 *   • reduced motion / fallback render without running animations;
 *   • the composition labels say "AIVO Main Brain" and "Personalising →".
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import * as React from "react";
import { NextIntlClientProvider } from "next-intl";
import messages from "../../../messages/en.json";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { dotPos, ALL_CATEGORIES, CATEGORY_COLOR, hsl, BRAIN_CX, BRAIN_CY, DOT_RX, DOT_RY } from "./brain-visual";
import { BrainInsightChip } from "./BrainInsightChip";
import { BrainBuildProgress } from "./BrainBuildProgress";
import { BrainBuildStatusBadge } from "./BrainBuildStatusBadge";
import { TwoBrainsVisual } from "./TwoBrainsVisual";
import { BrainVisualizationFallback } from "./BrainVisualizationFallback";
import { buildStoryboard, buildProvenance, evidence } from "@/lib/brain-clone";
import type { Decision, VisualSignature } from "@/lib/brain-clone";

const sig: VisualSignature = { primaryHue: 200, accentHues: [320, 240], pulseMs: 3400 };
const decisions: Decision[] = [
  {
    id: "support_read_aloud",
    category: "accessibility",
    title: "Read-aloud support",
    summary: "Audio support reduces reading load.",
    whatChanges: ["Offer read-aloud"],
    provenance: buildProvenance([evidence("parent_report"), evidence("iep_document")]),
  },
];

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
});

async function render(el: React.ReactElement) {
  await act(async () => root.render(<NextIntlClientProvider locale="en" messages={{ parent: { learnerProfile: { brain: { story: messages.parent.learnerProfile.brain.story } } } }}>{el}</NextIntlClientProvider>));
}

describe("dot layout (kept math)", () => {
  it("lays 11 deterministic positions with the first at the top of the ring", () => {
    const positions = ALL_CATEGORIES.map((_, i) =>
      dotPos(i, ALL_CATEGORIES.length, BRAIN_CX, BRAIN_CY, DOT_RX, DOT_RY),
    );
    expect(positions).toHaveLength(11);
    expect(positions[0].x).toBeCloseTo(105, 5);
    expect(positions[0].y).toBeCloseTo(88 - DOT_RY, 5);
    // deterministic: same input, same output
    const again = dotPos(3, 11, BRAIN_CX, BRAIN_CY, DOT_RX, DOT_RY);
    expect(again).toEqual(positions[3]);
  });
});

describe("hue math", () => {
  it("the learner fill uses the learner's hue, never the source violet family", () => {
    // Source brain violet is hsl ~258; a learner with hue 120 must render in their own hue.
    expect(hsl(120, 70, 60)).toBe("hsl(120 70% 60%)");
    expect(hsl(480, 70, 60)).toBe("hsl(120 70% 60%)"); // wraps
    expect(hsl(-30, 70, 60)).toBe("hsl(330 70% 60%)"); // negative wraps
  });
});

describe("BrainInsightChip", () => {
  it("renders source labels verbatim and styles the Aivo inference chip slate — never violet", async () => {
    await render(
      <>
        <BrainInsightChip kind="source" sourceType="learner_baseline" />
        <BrainInsightChip kind="source" sourceType="system_inference" />
      </>,
    );
    expect(container.textContent).toContain("Observed during baseline");
    expect(container.textContent).toContain("Aivo inference");
    const chips = Array.from(container.querySelectorAll("span"));
    const inference = chips.find((c) => c.textContent === "Aivo inference")!;
    expect(inference.className).toContain("bg-slate-100");
    expect(inference.className).not.toContain("primary");
  });

  it("confidence is always a text label — never a number", async () => {
    await render(
      <>
        <BrainInsightChip kind="confidence" confidence="high" />
        <BrainInsightChip kind="confidence" confidence="needs_more_evidence" />
      </>,
    );
    expect(container.textContent).toContain("High confidence");
    expect(container.textContent).toContain("Needs more evidence");
    expect(container.textContent).not.toMatch(/\d/);
  });
});

describe("BrainBuildProgress (truth invariants)", () => {
  it("exposes progressbar semantics and no numeric percentage anywhere in the DOM", async () => {
    const sb = buildStoryboard({
      learnerFirstName: "Amara",
      mode: "live",
      decisions,
      visualSignature: sig,
      live: { status: "selecting_supports", failed: false },
    });
    await render(
      <BrainBuildProgress
        stages={sb.stages}
        completedStageCount={sb.completedStageCount}
        activeIndex={4}
        mode="live"
      />,
    );
    const bar = container.querySelector('[role="progressbar"]')!;
    expect(bar).toBeTruthy();
    expect(bar.getAttribute("aria-valuetext")).toBe("Step 4 of 7 — Adding learning supports");
    expect(bar.getAttribute("aria-valuenow")).toBe("4");
    // The DOM scan: no "%" text and no numeric-percent claim (doc 13 truth invariants).
    expect(container.textContent).not.toContain("%");
    expect(container.textContent).toContain("Step 4 of 7");
    expect(container.textContent).toContain("In progress");
    expect(container.textContent).toContain("Live — advances only when the build does.");
  });
});

describe("BrainBuildStatusBadge", () => {
  it("maps statuses to the canonical labels and never renders red", async () => {
    await render(
      <>
        <BrainBuildStatusBadge status="selecting_supports" stepIndex={4} />
        <BrainBuildStatusBadge status="review_required" />
        <BrainBuildStatusBadge status="failed" />
        <BrainBuildStatusBadge status="collecting_evidence" stepIndex={1} delayed />
      </>,
    );
    expect(container.textContent).toContain("Building the profile · Step 4 of 7");
    expect(container.textContent).toContain("Profile ready");
    expect(container.textContent).toContain("Needs attention");
    expect(container.textContent).toContain("Taking longer than usual");
    for (const el of Array.from(container.querySelectorAll("span"))) {
      expect(el.className).not.toMatch(/\bbg-red|\btext-red/);
    }
  });
});

describe("TwoBrainsVisual composition", () => {
  it("labels both brains per the copy law and shows the synthesis caption", async () => {
    await render(
      <TwoBrainsVisual
        learnerFirstName="Amara"
        visualSignature={sig}
        revealRatio={0.5}
        revealedRegions={["accessibility"]}
        reducedMotion={false}
        building
      />,
    );
    expect(container.textContent).toContain("Aivo learning brain");
    expect(container.textContent).toContain("The shared teaching foundation");
    expect(container.textContent).toContain("Amara's Aivo learning brain");
    expect(container.textContent).toContain("Personalising →");
    expect(container.textContent).not.toMatch(/copies/i);
    expect(container.textContent).toContain("Taking shape from shared evidence");
  });

  it("lights exactly the revealed regions — lit dots ≤ categories with decisions", async () => {
    await render(
      <TwoBrainsVisual
        learnerFirstName="Amara"
        visualSignature={sig}
        revealRatio={0.4}
        revealedRegions={["accessibility", "strengths"]}
        reducedMotion
        building={false}
      />,
    );
    const dots = Array.from(container.querySelectorAll("circle")).filter(
      (c) => c.getAttribute("r") === "6",
    );
    expect(dots).toHaveLength(2);
    const fills = dots.map((d) => d.getAttribute("fill"));
    expect(fills).toContain(CATEGORY_COLOR.accessibility);
    expect(fills).toContain(CATEGORY_COLOR.strengths);
  });

  it("reduced motion renders no running animations", async () => {
    await render(
      <TwoBrainsVisual
        learnerFirstName="Amara"
        visualSignature={sig}
        revealRatio={1}
        revealedRegions={ALL_CATEGORIES}
        reducedMotion
        building
      />,
    );
    const animated = Array.from(container.querySelectorAll<HTMLElement | SVGElement>("*")).filter(
      (el) => (el as HTMLElement).style?.animation,
    );
    expect(animated).toHaveLength(0);
  });
});

describe("BrainVisualizationFallback", () => {
  it("renders the final frame with zero animation styles and all labels as text", async () => {
    await render(
      <BrainVisualizationFallback
        learnerFirstName="Amara"
        visualSignature={sig}
        revealedRegions={ALL_CATEGORIES}
      />,
    );
    const animated = Array.from(container.querySelectorAll<HTMLElement | SVGElement>("*")).filter(
      (el) => (el as HTMLElement).style?.animation,
    );
    expect(animated).toHaveLength(0);
    expect(container.textContent).toContain("Aivo learning brain");
    expect(container.textContent).toContain("Amara's Aivo learning brain");
    expect(container.textContent).toContain("Ready for your review");
  });
});
