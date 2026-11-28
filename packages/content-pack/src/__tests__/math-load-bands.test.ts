import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MATH_LOAD_BANDS,
  MATH_LOAD_BAND_ORDER,
  checkMathLoadAgainstBand,
  getMathLoadBand,
} from "../math-load-bands.js";

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

describe("K-8 math-load bands (LJ WS1 / A-03)", () => {
  it("covers every grade K through 8 in monotonically non-decreasing difficulty", () => {
    expect(MATH_LOAD_BAND_ORDER).toEqual(["K", "1", "2", "3", "4", "5", "6", "7", "8"]);
    let prevOperand = 0;
    let prevSteps = 0;
    let prevFk = 0;
    for (const grade of MATH_LOAD_BAND_ORDER) {
      const band = MATH_LOAD_BANDS[grade];
      expect(band.maxOperand).toBeGreaterThanOrEqual(prevOperand);
      expect(band.maxStepsPerProblem).toBeGreaterThanOrEqual(prevSteps);
      expect(band.proseGuidance.maxFleschKincaid).toBeGreaterThan(prevFk);
      expect(band.requiredRepresentation.length).toBeGreaterThan(0);
      prevOperand = band.maxOperand;
      prevSteps = band.maxStepsPerProblem;
      prevFk = band.proseGuidance.maxFleschKincaid;
    }
  });

  it("matches the companion JSON artifact consumed by Python ai-svc", () => {
    const raw = JSON.parse(
      readFileSync(join(pkgRoot, "data/math-load-bands-k8.json"), "utf8"),
    ) as { schema: string; bands: unknown[] };
    expect(raw.schema).toBe("aivo.math-load-bands/v1");
    expect(raw.bands).toEqual(MATH_LOAD_BAND_ORDER.map((g) => MATH_LOAD_BANDS[g]));
  });

  it("resolves flexible grade labels", () => {
    expect(getMathLoadBand("K")?.grade).toBe("K");
    expect(getMathLoadBand(0)?.grade).toBe("K");
    expect(getMathLoadBand("grade-5")?.grade).toBe("5");
    expect(getMathLoadBand("g7")?.grade).toBe("7");
    expect(getMathLoadBand("3-5")?.grade).toBe("5");
    expect(getMathLoadBand("9")).toBeNull();
  });

  it("enforces operand, fraction, decimal, step, and representation ceilings", () => {
    const okG5 = checkMathLoadAgainstBand(
      {
        text: "A bag has 3/4 pound of rice and costs $2.50. Find the cost of 2 bags.",
        stepCount: 2,
        representations: ["ratio_table"],
      },
      "5",
    );
    expect(okG5.passed).toBe(true);
    expect(okG5.violations).toEqual([]);

    const failK = checkMathLoadAgainstBand(
      {
        text: "Add 3/4 and 12.50 to 45.",
        stepCount: 3,
        representations: ["coordinate_grid"],
      },
      "K",
    );
    expect(failK.passed).toBe(false);
    const codes = new Set(failK.violations.map((v) => v.code));
    expect(codes.has("fraction_not_allowed")).toBe(true);
    expect(codes.has("decimal_not_allowed")).toBe(true);
    expect(codes.has("operand_exceeds_band")).toBe(true);
    expect(codes.has("steps_exceed_band")).toBe(true);
    expect(codes.has("missing_required_representation")).toBe(true);

    const failG5Neg = checkMathLoadAgainstBand(
      {
        text: "Compute -3/7 + 0.125 across 4 steps.",
        stepCount: 4,
        representations: ["ratio_table"],
      },
      "5",
    );
    expect(failG5Neg.passed).toBe(false);
    const negCodes = new Set(failG5Neg.violations.map((v) => v.code));
    expect(negCodes.has("negative_fraction_disallowed")).toBe(true);
    expect(negCodes.has("fraction_denominator_disallowed")).toBe(true);
    expect(negCodes.has("decimal_places_exceed_band")).toBe(true);
    expect(negCodes.has("steps_exceed_band")).toBe(true);
  });
});
