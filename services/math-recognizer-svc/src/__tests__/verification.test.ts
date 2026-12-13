import { describe, expect, it } from "vitest";
import {
  checkUnitConsistency,
  normalizeMathText,
  verifyEquivalence,
  verifyLines,
  verifyWork,
  VERIFICATION_CLASS_STATES,
} from "../services/verification.js";

describe("verifyEquivalence — fractions, decimals, negatives", () => {
  it("treats 3/4 and 6/8 as equivalent (fraction simplification)", () => {
    const verdict = verifyEquivalence("3/4", "6/8");
    expect(verdict.status).toBe("equivalent");
    expect(verdict.method).toBe("rational-arithmetic");
    expect(verdict.leftValue).toBe("3/4");
    expect(verdict.rightValue).toBe("3/4");
  });

  it("treats 0.75 and 3/4 as equivalent (decimal/fraction)", () => {
    expect(verifyEquivalence("0.75", "3/4").status).toBe("equivalent");
  });

  it("evaluates decimals exactly (0.1 + 0.2 equals 0.3, no float drift)", () => {
    expect(verifyEquivalence("0.1 + 0.2", "0.3").status).toBe("equivalent");
  });

  it("distinguishes 3/4 from 5/8", () => {
    const verdict = verifyEquivalence("3/4", "5/8");
    expect(verdict.status).toBe("not-equivalent");
    expect(verdict.leftValue).toBe("3/4");
    expect(verdict.rightValue).toBe("5/8");
  });

  it("handles signs: -(2-5) equals 3", () => {
    expect(verifyEquivalence("-(2-5)", "3").status).toBe("equivalent");
  });

  it("handles a negative divisor: 3/-4 equals -3/4", () => {
    expect(verifyEquivalence("3/-4", "-3/4").status).toBe("equivalent");
  });
});

describe("verifyEquivalence — algebraic forms", () => {
  it("accepts commuted products (4*8 vs 8*4, l*w vs w*l)", () => {
    expect(verifyEquivalence("4*8", "8*4").status).toBe("equivalent");
    expect(verifyEquivalence("l*w", "w*l").status).toBe("equivalent");
  });

  it("accepts distributive rewrites: 2*(l+w) vs 2*l + 2*w", () => {
    const verdict = verifyEquivalence("2*(l+w)", "2*l + 2*w");
    expect(verdict.status).toBe("equivalent");
    expect(verdict.method).toBe("polynomial-normal-form");
  });

  it("rejects an algebraic error over the same variables", () => {
    expect(verifyEquivalence("2*(l+w)", "2*l + w").status).toBe("not-equivalent");
  });

  it("does not guess across different variable sets (substitution steps)", () => {
    expect(verifyEquivalence("l*w", "8*4").status).toBe("not-enough-evidence");
  });
});

describe("verifyEquivalence — honesty outside supported forms", () => {
  it("returns unsupported (not wrong) for functions like sqrt", () => {
    const verdict = verifyEquivalence("sqrt(4)", "2");
    expect(verdict.status).toBe("unsupported");
    expect(verdict.status).not.toBe("not-equivalent");
  });

  it("returns unsupported for variable exponents", () => {
    expect(verifyEquivalence("2^n", "4").status).toBe("unsupported");
  });

  it("returns unsupported for variable division (rational functions)", () => {
    expect(verifyEquivalence("1/x", "x^-1").status).toBe("unsupported");
  });

  it("returns invalid for division by zero, never a guessed value", () => {
    expect(verifyEquivalence("8/0", "8").status).toBe("invalid");
  });

  it("returns not-enough-evidence for empty input", () => {
    expect(verifyEquivalence("", "3").status).toBe("not-enough-evidence");
  });

  it("marks verdicts over heuristic readings as assumed", () => {
    const verdict = verifyEquivalence("8 x 4", "32");
    expect(verdict.status).toBe("equivalent");
    expect(verdict.basedOnAssumedReading).toBe(true);
  });

  it("never marks an exact-notation verdict as assumed", () => {
    expect(verifyEquivalence("8 * 4", "32").basedOnAssumedReading).toBeUndefined();
  });
});

describe("normalizeMathText — units and ambiguity spans", () => {
  it("strips number-adjacent units and records canonical labels", () => {
    const result = normalizeMathText("32 square cm");
    expect(result.normalizedText).toBe("32");
    expect(result.units).toEqual(["cm^2"]);
  });

  it("compares unit-annotated answers by value (32 cm^2 vs 32)", () => {
    expect(verifyEquivalence("32 cm^2", "32").status).toBe("equivalent");
  });

  it("records the ambiguous bare 'm' strip as an assumed reading", () => {
    const result = normalizeMathText("3m");
    expect(result.units).toEqual(["m"]);
    expect(result.substitutions.length).toBe(1);
    expect(result.substitutions[0].alternative).toContain("variable m");
  });

  it("keeps a lone variable m intact when not number-adjacent", () => {
    const result = normalizeMathText("m + 2");
    expect(result.normalizedText).toBe("m + 2");
    expect(result.units).toEqual([]);
  });

  it("records the number-x-number multiplication heuristic", () => {
    const result = normalizeMathText("8 x 4");
    expect(result.normalizedText).toBe("8 * 4");
    expect(result.substitutions.length).toBe(1);
    expect(result.substitutions[0].assumed).toBe("multiplication");
  });
});

describe("checkUnitConsistency", () => {
  it("returns not-enough-evidence when no units are present", () => {
    expect(checkUnitConsistency([], []).status).toBe("not-enough-evidence");
  });

  it("accepts a length unit in the work with its squared unit on the answer", () => {
    expect(checkUnitConsistency(["cm", "cm"], ["cm^2"]).status).toBe("equivalent");
  });

  it("flags mixed base units", () => {
    const verdict = checkUnitConsistency(["cm"], ["m"]);
    expect(verdict.status).toBe("not-equivalent");
    expect(verdict.detail).toContain("cm");
  });
});

describe("verifyWork — first-divergence detection", () => {
  it("verifies a correct chain end to end (no divergence)", () => {
    const result = verifyWork({ typedWork: "2*(8+4)\n2*12\n24", finalAnswer: 24 });
    expect(result.firstDivergenceIndex).toBeNull();
    expect(result.steps).toHaveLength(4);
    expect(result.steps[1].linkToPrevious?.status).toBe("equivalent");
    expect(result.steps[3].source).toBe("finalAnswer");
  });

  it("finds the first step not equivalent to the previous", () => {
    const result = verifyWork({ typedWork: "2*(8+4)\n2*10\n20" });
    expect(result.firstDivergenceIndex).toBe(1);
    expect(result.steps[1].linkToPrevious?.status).toBe("not-equivalent");
  });

  it("flags an internally false equality chain at its own index", () => {
    const result = verifyWork({ typedWork: "8*4 = 31" });
    expect(result.firstDivergenceIndex).toBe(0);
    expect(result.steps[0].internalChain?.[0].status).toBe("not-equivalent");
  });

  it("follows linear equation solving steps (2x+4=10 → 2x=6 → x=3 → 3)", () => {
    const result = verifyWork({
      typedWork: "2*x + 4 = 10\n2*x = 6\nx = 3",
      finalAnswer: 3,
    });
    expect(result.firstDivergenceIndex).toBeNull();
    expect(result.steps[1].linkToPrevious?.status).toBe("equivalent");
    expect(result.steps[2].linkToPrevious?.status).toBe("equivalent");
    expect(result.steps[3].linkToPrevious?.status).toBe("equivalent");
  });

  it("catches a wrong equation transformation", () => {
    const result = verifyWork({ typedWork: "2*x + 4 = 10\n2*x = 5" });
    expect(result.firstDivergenceIndex).toBe(1);
  });

  it("tolerates labeled chains like 'area = 8*4 = 32'", () => {
    const result = verifyWork({ typedWork: "area = 8*4 = 32", finalAnswer: 32 });
    expect(result.firstDivergenceIndex).toBeNull();
    expect(result.steps[1].linkToPrevious?.status).toBe("equivalent");
  });

  it("does not call a substitution step a divergence (unknown stays unknown)", () => {
    const result = verifyWork({ typedWork: "l*w\n8*4\n32" });
    expect(result.firstDivergenceIndex).toBeNull();
    expect(result.steps[1].linkToPrevious?.status).toBe("not-enough-evidence");
  });

  it("does not call an unsupported step a divergence", () => {
    const result = verifyWork({ typedWork: "sqrt(16)\n4" });
    expect(result.steps[0].parse).toBe("unsupported");
    expect(result.firstDivergenceIndex).toBeNull();
  });

  it("treats a mathematically invalid step as the divergence point", () => {
    const result = verifyWork({ typedWork: "8/0" });
    expect(result.steps[0].parse).toBe("invalid");
    expect(result.firstDivergenceIndex).toBe(0);
  });

  it("carries unit consistency across work and answer", () => {
    const result = verifyWork({ typedWork: "8 cm * 4 cm", finalAnswer: "32 cm^2" });
    expect(result.firstDivergenceIndex).toBeNull();
    expect(result.unitConsistency.status).toBe("equivalent");
    expect(result.units).toEqual({ work: ["cm", "cm"], answer: ["cm^2"] });
  });

  it("flags mixed units between work and answer", () => {
    const result = verifyWork({ typedWork: "8 cm * 4 cm", finalAnswer: "32 m^2" });
    expect(result.unitConsistency.status).toBe("not-equivalent");
  });

  it("marks verdicts downstream of an assumed reading", () => {
    const result = verifyWork({ typedWork: "8 x 4", finalAnswer: 32 });
    expect(result.steps[0].basedOnAssumedReading).toBe(true);
    expect(result.steps[1].linkToPrevious?.basedOnAssumedReading).toBe(true);
    expect(result.substitutions.length).toBeGreaterThan(0);
  });
});

describe("verifyLines", () => {
  it("uses the supplied line boundaries without splitting delimiters", () => {
    const result = verifyLines(["1 + 1; 2 + 2", "5"]);
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0].text).toBe("1 + 1; 2 + 2");
  });
});

describe("verification class truth", () => {
  it("declares live classes as live and refused classes as unsupported", () => {
    expect(VERIFICATION_CLASS_STATES["fraction-equivalence"]).toBe("live");
    expect(VERIFICATION_CLASS_STATES["linear-equation-single-unknown"]).toBe("live");
    expect(VERIFICATION_CLASS_STATES["nonlinear-equations"]).toBe("unsupported");
    expect(VERIFICATION_CLASS_STATES["functions-radicals-trig-logs"]).toBe("unsupported");
  });
});
