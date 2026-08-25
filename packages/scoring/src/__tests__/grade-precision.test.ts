/**
 * Grade precision (WS5): an exact grade-equivalent label may print ONLY with
 * validated cut scores + sufficient evidence + acceptable SE. Everything
 * else is an honest band — and a band can never be formatted as a grade.
 */
import { afterEach, describe, expect, it } from "vitest";
import {
  MIN_ITEMS_FOR_EXACT_GRADE,
  clearExactGradeCutScoresForTest,
  registerExactGradeCutScores,
  resolveGradePrecision,
  type ExactGradeCutScoreTable,
} from "../grade-precision.js";

const READING_CUTS: ExactGradeCutScoreTable = {
  subjectKey: "reading",
  version: "reading-cuts-2026.1",
  validation: "equating study 2026-05 (n=1,240, linked to bank v12)",
  cuts: [
    { grade: "3", minTheta: -1.6, maxTheta: -0.8 },
    { grade: "4", minTheta: -0.8, maxTheta: -0.1 },
    { grade: "5", minTheta: -0.1, maxTheta: 0.6 },
    { grade: "6", minTheta: 0.6, maxTheta: 1.4 },
  ],
};

afterEach(() => clearExactGradeCutScoresForTest());

describe("resolveGradePrecision", () => {
  it("withholds an exact grade when NO validated cut scores exist (default registry)", () => {
    const r = resolveGradePrecision({
      subjectKey: "reading",
      theta: -0.4,
      independentItemCount: 24,
      enrolledBand: "6",
    });
    expect(r.calibration).toBe("band");
    expect(r.exactGrade).toBeNull();
    expect(r.reason).toBe("no_validated_cut_scores");
    // Band, not a number: label must contain a range, never a lone grade.
    expect(r.bandLabel).toMatch(/-/);
    expect(r.method).toBe("grade-precision/1.0.0");
  });

  it("withholds an exact grade below the evidence floor even WITH cut scores", () => {
    registerExactGradeCutScores(READING_CUTS);
    const r = resolveGradePrecision({
      subjectKey: "reading",
      theta: -0.4,
      independentItemCount: MIN_ITEMS_FOR_EXACT_GRADE - 1,
      enrolledBand: "6",
    });
    expect(r.calibration).toBe("band");
    expect(r.exactGrade).toBeNull();
    expect(r.reason).toBe("insufficient_evidence");
    expect(r.cutScoreVersion).toBe("reading-cuts-2026.1");
  });

  it("withholds an exact grade when the standard error is too wide", () => {
    registerExactGradeCutScores(READING_CUTS);
    const r = resolveGradePrecision({
      subjectKey: "reading",
      theta: -0.4,
      independentItemCount: 24,
      enrolledBand: "6",
      standardError: 0.6,
    });
    expect(r.calibration).toBe("band");
    expect(r.reason).toBe("standard_error_too_wide");
  });

  it("resolves a validated exact grade when every gate passes", () => {
    registerExactGradeCutScores(READING_CUTS);
    const r = resolveGradePrecision({
      subjectKey: "reading",
      theta: -0.4,
      independentItemCount: 24,
      enrolledBand: "6",
      standardError: 0.2,
    });
    expect(r.calibration).toBe("point");
    expect(r.exactGrade).toBe("4");
    expect(r.bandLabel).toBe("4");
    expect(r.reason).toBe("validated_cut_scores");
    expect(r.cutScoreVersion).toBe("reading-cuts-2026.1");
  });

  it("falls back to a band when theta lies outside the validated cut range", () => {
    registerExactGradeCutScores(READING_CUTS);
    const r = resolveGradePrecision({
      subjectKey: "reading",
      theta: -3.0,
      independentItemCount: 24,
      enrolledBand: "6",
    });
    expect(r.calibration).toBe("band");
    expect(r.reason).toBe("theta_outside_cut_range");
  });

  it("null theta yields a band with the no_theta reason, never a grade", () => {
    const r = resolveGradePrecision({
      subjectKey: "writing",
      theta: null,
      independentItemCount: 0,
      enrolledBand: "6",
    });
    expect(r.calibration).toBe("band");
    expect(r.exactGrade).toBeNull();
    expect(r.reason).toBe("no_theta");
  });

  it("an exact grade never exceeds the enrolled band on the access axis", () => {
    registerExactGradeCutScores({
      ...READING_CUTS,
      cuts: [{ grade: "8", minTheta: -1, maxTheta: 1 }],
    });
    const r = resolveGradePrecision({
      subjectKey: "reading",
      theta: 0,
      independentItemCount: 24,
      enrolledBand: "6",
    });
    expect(r.calibration).toBe("point");
    expect(r.exactGrade).toBe("6");
  });

  it("refuses to register a cut-score table without validation provenance", () => {
    expect(() =>
      registerExactGradeCutScores({ ...READING_CUTS, validation: "" }),
    ).toThrow(/validation provenance/);
  });

  it("band range widens ±1 around the delivery center, clamped to the enrolled band", () => {
    const r = resolveGradePrecision({
      subjectKey: "reading",
      theta: -0.5, // two bands below enrolled under delivery policy → center 4
      independentItemCount: 4,
      enrolledBand: "6",
    });
    expect(r.calibration).toBe("band");
    expect(r.bandMin).toBe("3");
    expect(r.bandMax).toBe("5");
    // The design's flagship label: "Grades 3–5 reading access".
    expect(r.bandLabel).toBe("3-5");
  });
});
