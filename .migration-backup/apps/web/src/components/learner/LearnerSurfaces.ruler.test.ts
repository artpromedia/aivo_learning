import { describe, it, expect } from "vitest";
import { rulerSegment } from "./LearnerSurfaces";

describe("ink ruler geometry", () => {
  it("draws a straight segment snapped to whole grid units", () => {
    const seg = rulerSegment([100, 100], [221, 103]);
    expect(seg.units).toBe(3);
    expect(seg.d).toBe("M 100 100 L 220 100");
  });
  it("snaps near-vertical drags to vertical", () => {
    expect(rulerSegment([50, 40], [53, 200]).d).toBe("M 50 40 L 50 200");
  });
  it("keeps diagonal angles and measures their real length", () => {
    const seg = rulerSegment([0, 0], [120, 160]);
    expect(seg.units).toBe(5);
    expect(seg.d).toBe("M 0 0 L 120 160");
  });
  it("a tap is a zero-length ruler and is not a stroke", () => {
    expect(rulerSegment([10, 10], [12, 11]).units).toBe(0);
  });
});
