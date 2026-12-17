import { describe, expect, it } from "vitest";
import {
  getActivityTemplate,
  validatePredictFirstV2,
  validateReadTheResultsV2,
} from "../src/generated-activity.js";

describe("D7-B5: Spark K–5 band extension for predict-first@2 and read-the-results@2", () => {
  it("keeps @1 templates restricted to 6-8 and 9-12", () => {
    expect(getActivityTemplate({ id: "predict-first", version: 1 })?.bands).toEqual(["6-8", "9-12"]);
    expect(getActivityTemplate({ id: "read-the-results", version: 1 })?.bands).toEqual(["6-8", "9-12"]);
  });

  it("predict-first@2 accepts k5 for spark only (1 object, 2 zones, unscored) and rejects other tutors", () => {
    expect(
      validatePredictFirstV2({
        band: "k5",
        tutorSlug: "spark",
        objects: ["wood block"],
        zones: ["sinks", "floats"],
        scoring: "unscored",
      }),
    ).toEqual([]);

    expect(
      validatePredictFirstV2({
        band: "k5",
        tutorSlug: "nova",
        objects: ["wood block"],
        zones: ["sinks", "floats"],
        scoring: "unscored",
      }).length,
    ).toBeGreaterThan(0);

    expect(
      validatePredictFirstV2({
        band: "k5",
        tutorSlug: "spark",
        objects: ["block A", "block B"],
        zones: ["sinks", "floats"],
        scoring: "unscored",
      }).length,
    ).toBeGreaterThan(0);

    expect(
      validatePredictFirstV2({
        band: "k5",
        tutorSlug: "spark",
        objects: ["wood block"],
        zones: ["sinks", "floats"],
        scoring: "keyed",
      }).length,
    ).toBeGreaterThan(0);
  });

  it("read-the-results@2 accepts k5 for spark (<=10) and nova (<=20) with unique extremum and rejects ties or out-of-range values", () => {
    expect(
      validateReadTheResultsV2({
        band: "k5",
        tutorSlug: "spark",
        readings: [2, 5, 9],
        unit: "cm",
        question: "highest",
      }),
    ).toEqual([]);

    expect(
      validateReadTheResultsV2({
        band: "k5",
        tutorSlug: "nova",
        readings: [4, 12, 18, 7],
        unit: "blocks",
        question: "lowest",
      }),
    ).toEqual([]);

    // Out of range for Spark (> 10)
    expect(
      validateReadTheResultsV2({
        band: "k5",
        tutorSlug: "spark",
        readings: [2, 11, 5],
        unit: "cm",
        question: "highest",
      }).length,
    ).toBeGreaterThan(0);

    // Tie for extremum rejected
    expect(
      validateReadTheResultsV2({
        band: "k5",
        tutorSlug: "spark",
        readings: [8, 8, 3],
        unit: "cm",
        question: "highest",
      }).length,
    ).toBeGreaterThan(0);

    // Disallowed tutor in k5
    expect(
      validateReadTheResultsV2({
        band: "k5",
        tutorSlug: "sage",
        readings: [2, 5, 9],
        unit: "pages",
        question: "highest",
      }).length,
    ).toBeGreaterThan(0);
  });
});
