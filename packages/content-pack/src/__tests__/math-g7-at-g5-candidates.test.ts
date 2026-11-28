import { describe, expect, it } from "vitest";
import { MATH_G7_AT_G5_VARIANT_CANDIDATES } from "../leveled-variants/math-g7-at-g5-candidates.js";
import { checkMathLoadAgainstBand } from "../math-load-bands.js";
import { validateContentPack } from "../validate.js";

function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const stripped = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = stripped.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

function measureFkGrade(text: string): number {
  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const words = text.match(/[A-Za-z]+/g) ?? [];
  if (sentences.length === 0 || words.length === 0) return 0;
  const syllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
  return 0.39 * (words.length / sentences.length) + 11.8 * (syllables / words.length) - 15.59;
}

describe("Grade-7-at-Grade-5 leveled math variant candidates (LJ WS1)", () => {
  it("covers all 16 authored Grade-7 objectives exceeding FK 6.5 and stays pending_human_review", () => {
    expect(MATH_G7_AT_G5_VARIANT_CANDIDATES).toHaveLength(16);
    const seen = new Set<string>();
    for (const candidate of MATH_G7_AT_G5_VARIANT_CANDIDATES) {
      expect(seen.has(candidate.objective.skillCode)).toBe(false);
      seen.add(candidate.objective.skillCode);
      expect(candidate.reviewStatus).toBe("pending_human_review");
      expect(candidate.approvedBy).toBeNull();
      expect(candidate.objective.targetGrade).toBe("7");
      expect(candidate.deliveryLevel).toBe("5");
      expect(candidate.sourceFkGrade).toBeGreaterThan(6.5);
    }
  });

  it("validates every candidate against @aivo/content-pack schema with zero issues", () => {
    for (const candidate of MATH_G7_AT_G5_VARIANT_CANDIDATES) {
      const issues = validateContentPack(candidate.contentPack);
      expect(issues, `${candidate.templateId}: ${JSON.stringify(issues)}`).toEqual([]);
    }
  });

  it("keeps every leveled candidate at or below FK 6.5 and within Grade-5 math load", () => {
    for (const candidate of MATH_G7_AT_G5_VARIANT_CANDIDATES) {
      const prose = candidate.lessonSteps
        .map((s) => [s.prompt, ...(s.choices ?? []).map((c) => c.label)].join(" "))
        .join(" ");
      const fk = measureFkGrade(prose);
      expect(fk, `${candidate.templateId} FK=${fk.toFixed(2)}`).toBeLessThanOrEqual(6.5);

      const load = checkMathLoadAgainstBand(
        {
          text: prose,
          stepCount: candidate.maxStepCount,
          representations: candidate.representations,
        },
        "5",
      );
      expect(load.violations, `${candidate.templateId} math load`).toEqual([]);
    }
  });
});
