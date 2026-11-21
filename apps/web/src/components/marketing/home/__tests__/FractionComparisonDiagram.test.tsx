// @vitest-environment jsdom
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/image", () => ({
  default: ({ src, alt, width, height, className }: { src: string; alt: string; width?: number; height?: number; className?: string }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} width={width} height={height} className={className} />
  ),
}));

import {
  FRACTION_DIAGRAM_GEOMETRY,
  FractionComparisonDiagram,
} from "../FractionComparisonDiagram";

describe("FractionComparisonDiagram (equal-whole 3/4 vs 2/3)", () => {
  it("renders mathematically exact equal-sized wholes where 3/4 visibly reaches 1/12 farther than 2/3", () => {
    render(
      <FractionComparisonDiagram
        badge={<span>Illustrative lesson</span>}
        stageLabel="Homework Helper"
        prompt="Compare 3/4 and 2/3"
        tutorHint="Both bars show the same whole. 3/4 reaches 1/12 farther than 2/3."
        parentNote="Parent view: Compared fractions with a visual hint."
        toggleShowLabel="Show 1/12 hint"
        toggleHideLabel="Hide 1/12 hint"
        accessibleSummary="Two equal-sized whole bars aligned from 0 to 1. The top bar shows 3/4 (3 of 4 equal parts). The bottom bar shows 2/3 (2 of 3 equal parts). 3/4 is greater than 2/3 by 1/12."
        wholeLabel="1 whole"
      />
    );

    const wholeThreeFourths = screen.getByTestId("whole-bar-3-4");
    const wholeTwoThirds = screen.getByTestId("whole-bar-2-3");
    const shadedThreeFourths = screen.getByTestId("shaded-bar-3-4");
    const shadedTwoThirds = screen.getByTestId("shaded-bar-2-3");
    const diffBand = screen.getByTestId("fraction-difference-band");

    // Identical left edges and identical whole widths (no CSS gap distortion)
    expect(wholeThreeFourths.getAttribute("x")).toBe(String(FRACTION_DIAGRAM_GEOMETRY.wholeX));
    expect(wholeTwoThirds.getAttribute("x")).toBe(String(FRACTION_DIAGRAM_GEOMETRY.wholeX));
    expect(wholeThreeFourths.getAttribute("width")).toBe(String(FRACTION_DIAGRAM_GEOMETRY.wholeWidth));
    expect(wholeTwoThirds.getAttribute("width")).toBe(String(FRACTION_DIAGRAM_GEOMETRY.wholeWidth));

    // Exact proportional shaded lengths: 3/4 = 252/336 = 0.75, 2/3 = 224/336 = 0.6667
    const w34 = Number(shadedThreeFourths.getAttribute("width"));
    const w23 = Number(shadedTwoThirds.getAttribute("width"));
    const wholeW = Number(wholeThreeFourths.getAttribute("width"));
    expect(w34 / wholeW).toBeCloseTo(3 / 4, 6);
    expect(w23 / wholeW).toBeCloseTo(2 / 3, 6);
    expect(w34).toBeGreaterThan(w23);
    expect(Number(diffBand.getAttribute("width")) / wholeW).toBeCloseTo(1 / 12, 6);

    // Interactive 1/12 alignment hint toggles cleanly
    expect(screen.queryByTestId("twelfths-hint-grid")).toBeNull();
    const toggle = screen.getByRole("button", { name: "Show 1/12 hint" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByTestId("twelfths-hint-grid")).toBeTruthy();
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    // Accessible image title & description present
    const svg = screen.getByTestId("fraction-comparison-svg");
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.querySelector("title")?.textContent).toContain("3/4 and 2/3");
    expect(svg.querySelector("desc")?.textContent).toContain("1/12");

    cleanup();
  });
});
