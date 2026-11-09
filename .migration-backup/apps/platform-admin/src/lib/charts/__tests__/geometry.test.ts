import { describe, it, expect } from "vitest";
import {
  niceCeil,
  linePoints,
  linePath,
  areaPath,
  donutArcs,
  bars,
  clampPct,
  polar,
} from "@/lib/charts/geometry";

describe("niceCeil", () => {
  it("rounds up to 1/2/5 × 10^n ceilings", () => {
    expect(niceCeil(7)).toBe(10);
    expect(niceCeil(12)).toBe(20);
    expect(niceCeil(23)).toBe(50);
    expect(niceCeil(99)).toBe(100);
    expect(niceCeil(100)).toBe(100);
  });
  it("guards non-positive / non-finite input", () => {
    expect(niceCeil(0)).toBe(1);
    expect(niceCeil(-5)).toBe(1);
    expect(niceCeil(Number.NaN)).toBe(1);
  });
});

describe("linePoints", () => {
  it("maps values to a padded box with larger values higher (smaller y)", () => {
    const pts = linePoints([0, 5, 10], { width: 100, height: 100, min: 0, max: 10 });
    expect(pts).toEqual([
      { x: 0, y: 100 },
      { x: 50, y: 50 },
      { x: 100, y: 0 },
    ]);
  });
  it("centers a single point and never divides by zero on a flat/zero series", () => {
    expect(linePoints([4], { width: 100, height: 40 })[0].x).toBe(50);
    const flat = linePoints([0, 0, 0], { width: 100, height: 100 });
    expect(flat.every((p) => Number.isFinite(p.y))).toBe(true);
  });
  it("returns [] for an empty series", () => {
    expect(linePoints([], { width: 100, height: 100 })).toEqual([]);
  });
});

describe("linePath / areaPath", () => {
  it("builds an M/L polyline", () => {
    expect(linePath([{ x: 0, y: 1 }, { x: 2, y: 3 }])).toBe("M 0 1 L 2 3");
  });
  it("closes an area path down to the baseline", () => {
    expect(areaPath([{ x: 0, y: 1 }, { x: 2, y: 3 }], 10)).toBe("M 0 1 L 2 3 L 2 10 L 0 10 Z");
  });
  it("returns empty string with no points", () => {
    expect(linePath([])).toBe("");
    expect(areaPath([], 10)).toBe("");
  });
});

describe("donutArcs", () => {
  it("emits an annulus arc per non-zero slice when >1 slice is present", () => {
    const arcs = donutArcs([1, 1], { size: 100, thickness: 20 });
    expect(arcs).toHaveLength(2);
    expect(arcs.every((a) => a.fraction === 0.5)).toBe(true);
    expect(arcs.every((a) => a.d.startsWith("M") && !a.full)).toBe(true);
  });
  it("flags a lone non-zero slice as a full ring (no degenerate 360° arc)", () => {
    const arcs = donutArcs([0, 5, 0], { size: 100, thickness: 20 });
    expect(arcs[1].full).toBe(true);
    expect(arcs[1].fraction).toBe(1);
    expect(arcs[0].d).toBe("");
  });
  it("returns zeroed arcs when the total is 0", () => {
    expect(donutArcs([0, 0], { size: 100, thickness: 20 })).toEqual([
      { d: "", fraction: 0, full: false },
      { d: "", fraction: 0, full: false },
    ]);
  });
});

describe("bars", () => {
  it("scales bar heights to a nice max and floors the box", () => {
    const rects = bars([0, 10], { width: 100, height: 100, gap: 0, max: 10 });
    expect(rects[0].height).toBe(0);
    expect(rects[1].height).toBe(100);
    expect(rects[1].y).toBe(0);
  });
});

describe("clampPct", () => {
  it("clamps to [0,100] and guards NaN", () => {
    expect(clampPct(-5)).toBe(0);
    expect(clampPct(50)).toBe(50);
    expect(clampPct(150)).toBe(100);
    expect(clampPct(Number.NaN)).toBe(0);
  });
});

describe("polar", () => {
  it("places 0 radians at +x", () => {
    expect(polar(0, 0, 1, 0)).toEqual({ x: 1, y: 0 });
  });
});
