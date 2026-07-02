/**
 * Geometry-surface math tests — shoelace area, perimeter, interior angles (convex +
 * reflex/concave, both windings, screen y-down coords), grid snapping, and clamping.
 * Pure logic — runs under Node, no DOM needed.
 */
import { describe, expect, it } from "vitest";
import { clamp, interiorAngles, polygonArea, polygonPerimeter, signedArea, snapTo, type Pt } from "../geometry";

const rightTriangle: Pt[] = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 0, y: 4 }]; // 3-4-5
const square: Pt[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
// Concave L-shape (4×4 square minus its 2×2 top-right corner), counter-clockwise.
const lShape: Pt[] = [
  { x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 4 }, { x: 0, y: 4 },
];

describe("polygonArea (shoelace)", () => {
  it("computes known shapes", () => {
    expect(polygonArea(rightTriangle)).toBeCloseTo(6);
    expect(polygonArea(square)).toBeCloseTo(16);
    expect(polygonArea(lShape)).toBeCloseTo(12); // 16 − 4 notch
  });

  it("is winding-independent (absolute), while signedArea flips", () => {
    const cw = [...square].reverse();
    expect(polygonArea(cw)).toBeCloseTo(16);
    expect(signedArea(square)).toBeCloseTo(16);
    expect(signedArea(cw)).toBeCloseTo(-16);
  });

  it("degenerates to 0 for fewer than 3 points", () => {
    expect(polygonArea([])).toBe(0);
    expect(polygonArea([{ x: 1, y: 1 }, { x: 5, y: 5 }])).toBe(0);
  });
});

describe("polygonPerimeter", () => {
  it("computes known shapes (closed loop)", () => {
    expect(polygonPerimeter(rightTriangle)).toBeCloseTo(12); // 3 + 4 + 5
    expect(polygonPerimeter(square)).toBeCloseTo(16);
    expect(polygonPerimeter(lShape)).toBeCloseTo(16); // same as the full square
  });

  it("is 0 for fewer than 2 points", () => {
    expect(polygonPerimeter([{ x: 2, y: 2 }])).toBe(0);
  });
});

describe("interiorAngles", () => {
  it("right triangle: 90° + the 3-4-5 acute angles, summing to 180", () => {
    const [a, b, c] = interiorAngles(rightTriangle);
    expect(a).toBeCloseTo(90, 5);
    expect(b).toBeCloseTo(53.13010235, 5); // atan(4/3)
    expect(c).toBeCloseTo(36.86989765, 5); // atan(3/4)
    expect(a + b + c).toBeCloseTo(180, 5);
  });

  it("square: four 90° corners in either winding (incl. y-down screen coords)", () => {
    for (const pts of [square, [...square].reverse()]) {
      for (const angle of interiorAngles(pts)) expect(angle).toBeCloseTo(90, 5);
    }
  });

  it("concave polygon: reflex corner reads 270°, sum = (n−2)·180", () => {
    for (const pts of [lShape, [...lShape].reverse()]) {
      const angles = interiorAngles(pts);
      const reflexIdx = pts.findIndex((p) => p.x === 2 && p.y === 2);
      expect(angles[reflexIdx]).toBeCloseTo(270, 5);
      angles.forEach((angle, i) => { if (i !== reflexIdx) expect(angle).toBeCloseTo(90, 5); });
      expect(angles.reduce((s, angle) => s + angle, 0)).toBeCloseTo((pts.length - 2) * 180, 5);
    }
  });

  it("returns 0s for degenerate inputs", () => {
    expect(interiorAngles([])).toEqual([]);
    expect(interiorAngles([{ x: 0, y: 0 }, { x: 1, y: 0 }])).toEqual([0, 0]);
  });
});

describe("snapTo / clamp", () => {
  it("snaps to the nearest grid multiple", () => {
    expect(snapTo(35, 24)).toBe(24);
    expect(snapTo(37, 24)).toBe(48);
    expect(snapTo(-13, 24)).toBe(-24);
    expect(snapTo(17, 0)).toBe(17); // no grid → unchanged
  });

  it("clamps into [min, max]", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(15, 0, 10)).toBe(10);
    expect(clamp(7, 0, 10)).toBe(7);
  });
});
