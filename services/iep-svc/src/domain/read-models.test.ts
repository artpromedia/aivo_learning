import { describe, expect, it } from "vitest";
import { suppressSmallCohort, wordedProgressStatus } from "./read-models.js";

describe("wordedProgressStatus", () => {
  it("is worded, never a bare number, for every status", () => {
    for (const status of ["on_track", "mastered", "insufficient_data", "regressing"] as const) {
      const text = wordedProgressStatus(status);
      expect(typeof text).toBe("string");
      expect(text.length).toBeGreaterThan(0);
      expect(/^\d+$/.test(text)).toBe(false);
    }
  });
});

describe("suppressSmallCohort", () => {
  it("passes through zero", () => {
    expect(suppressSmallCohort(0)).toEqual({ count: 0 });
  });

  it("suppresses 1..9", () => {
    for (const n of [1, 5, 9]) {
      expect(suppressSmallCohort(n)).toEqual({ count: null, unavailableReason: "suppressed_small_cohort" });
    }
  });

  it("passes through 10 and above", () => {
    expect(suppressSmallCohort(10)).toEqual({ count: 10 });
    expect(suppressSmallCohort(250)).toEqual({ count: 250 });
  });
});
