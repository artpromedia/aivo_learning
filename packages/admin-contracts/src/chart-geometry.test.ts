import { describe, expect, it } from "vitest";
import { observedSegments, trendMarkerIndices } from "./chart-geometry.js";

describe("observed chart geometry", () => {
  it("splits finite observations into contiguous segments", () => {
    expect(observedSegments([1, 2, null, 4, Number.NaN, 6, 7, Infinity, -Infinity, undefined, 9]))
      .toEqual([
        { start: 0, end: 1 },
        { start: 3, end: 3 },
        { start: 5, end: 6 },
        { start: 10, end: 10 },
      ]);
  });

  it("keeps an isolated observation between the sampled indices", () => {
    const values: Array<number | null> = Array(32).fill(null);
    values[1] = 12;
    expect(trendMarkerIndices(values)).toEqual([1]);
    expect(observedSegments(values)).toEqual([{ start: 1, end: 1 }]);
  });

  it("keeps sampled observations and both ends of every observed segment", () => {
    const values: Array<number | null> = Array(32).fill(null);
    values[1] = 1;
    values[2] = 2;
    values[8] = 3;
    values[9] = 4;
    values[10] = 5;
    values[31] = 6;

    expect(observedSegments(values)).toEqual([
      { start: 1, end: 2 },
      { start: 8, end: 10 },
      { start: 31, end: 31 },
    ]);
    expect(trendMarkerIndices(values)).toEqual([1, 2, 8, 10, 31]);
  });
});
