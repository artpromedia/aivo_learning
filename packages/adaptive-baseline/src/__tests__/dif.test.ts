/**
 * GL-A5-6 — Mantel-Haenszel DIF + field-test promotion.
 *
 * The statistic must detect PLANTED differential functioning (a focal group
 * disadvantaged at matched ability) and stay near-null for a fair item, and
 * the promotion gate must reject a category-C item, hold an under-powered
 * one for review, and promote a clean one.
 */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PROMOTION_THRESHOLDS,
  fieldTestPromotion,
  mantelHaenszelDif,
  type DifResponse,
  type FieldTestItemStats,
} from "../dif.js";

/** Build responses across `strata`, each with `perGroup` examinees per group,
 *  where reference answers correctly with prob refP[k] and focal with focalP[k]. */
function synth(refP: number[], focalP: number[], perGroup: number): DifResponse[] {
  const out: DifResponse[] = [];
  for (let k = 0; k < refP.length; k++) {
    const refCorrect = Math.round(refP[k]! * perGroup);
    const focalCorrect = Math.round(focalP[k]! * perGroup);
    for (let i = 0; i < perGroup; i++) {
      out.push({ group: "reference", stratum: k, correct: i < refCorrect });
      out.push({ group: "focal", stratum: k, correct: i < focalCorrect });
    }
  }
  return out;
}

describe("mantelHaenszelDif", () => {
  it("reports negligible DIF for a fair item (same odds at matched ability)", () => {
    const p = [0.3, 0.5, 0.7];
    const result = mantelHaenszelDif(synth(p, p, 100));
    expect(Math.abs(result.dDif)).toBeLessThan(1.0);
    expect(result.category).toBe("A");
    expect(result.usableStrata).toBe(3);
  });

  it("detects planted DIF against the focal group as category C", () => {
    // At every matched-ability stratum the focal group is ~25pp less likely
    // to answer correctly — a large, consistent disadvantage. Under the ETS
    // convention a reference-favored item has NEGATIVE D-DIF.
    const ref = [0.45, 0.65, 0.85];
    const focal = [0.2, 0.4, 0.6];
    const result = mantelHaenszelDif(synth(ref, focal, 150));
    expect(result.oddsRatio).toBeGreaterThan(1); // reference favored
    expect(result.dDif).toBeLessThan(-1.5);
    expect(result.significant).toBe(true);
    expect(result.category).toBe("C");
  });

  it("is symmetric in sign when the focal group is ADVANTAGED", () => {
    const ref = [0.2, 0.4, 0.6];
    const focal = [0.45, 0.65, 0.85];
    const result = mantelHaenszelDif(synth(ref, focal, 150));
    expect(result.dDif).toBeGreaterThan(1.5); // focal favored ⇒ positive D-DIF
    expect(result.category).toBe("C");
  });

  it("ignores strata missing a group or lacking variation", () => {
    const responses: DifResponse[] = [
      // Stratum 0: reference only — no matched comparison.
      { group: "reference", stratum: 0, correct: true },
      { group: "reference", stratum: 0, correct: false },
      // Stratum 1: both groups, real variation.
      { group: "reference", stratum: 1, correct: true },
      { group: "reference", stratum: 1, correct: false },
      { group: "focal", stratum: 1, correct: true },
      { group: "focal", stratum: 1, correct: false },
    ];
    expect(mantelHaenszelDif(responses).usableStrata).toBe(1);
  });
});

describe("fieldTestPromotion", () => {
  const cleanDif = mantelHaenszelDif(synth([0.3, 0.5, 0.7], [0.3, 0.5, 0.7], 100));
  const largeDif = mantelHaenszelDif(synth([0.45, 0.65, 0.85], [0.2, 0.4, 0.6], 150));

  function stats(over: Partial<FieldTestItemStats> = {}): FieldTestItemStats {
    return {
      itemId: "item-1",
      responseCount: 400,
      pValue: 0.55,
      pointBiserial: 0.35,
      dif: cleanDif,
      ...over,
    };
  }

  it("promotes a clean, well-powered, discriminating item", () => {
    const result = fieldTestPromotion(stats());
    expect(result.decision).toBe("promote");
  });

  it("rejects a category-C DIF item regardless of data volume", () => {
    const result = fieldTestPromotion(stats({ dif: largeDif, responseCount: 5000 }));
    expect(result.decision).toBe("reject");
    expect(result.reasons[0]).toContain("dif-category-C");
  });

  it("holds an under-powered item for review, never promotes on thin data", () => {
    const result = fieldTestPromotion(stats({ responseCount: 50 }));
    expect(result.decision).toBe("review");
    expect(result.reasons[0]).toContain("insufficient-responses");
  });

  it("rejects items breaching quality floors with reasons", () => {
    const tooHard = fieldTestPromotion(stats({ pValue: 0.02 }));
    expect(tooHard.decision).toBe("reject");
    expect(tooHard.reasons).toContain("too-hard");
    const nonDiscriminating = fieldTestPromotion(stats({ pointBiserial: 0.05 }));
    expect(nonDiscriminating.decision).toBe("reject");
    expect(nonDiscriminating.reasons).toContain("low-discrimination");
  });

  it("routes a category-B item to human review", () => {
    // Construct a moderate, significant DIF (1.0 ≤ |D-DIF| < 1.5).
    const modP_ref = [0.4, 0.6, 0.8];
    const modP_focal = [0.28, 0.48, 0.68];
    const moderate = mantelHaenszelDif(synth(modP_ref, modP_focal, 300));
    expect(moderate.category).toBe("B");
    const result = fieldTestPromotion(stats({ dif: moderate }));
    expect(result.decision).toBe("review");
    expect(result.reasons[0]).toContain("dif-category-B");
  });

  it("exposes sane default thresholds", () => {
    expect(DEFAULT_PROMOTION_THRESHOLDS.minResponses).toBeGreaterThan(0);
    expect(DEFAULT_PROMOTION_THRESHOLDS.minPValue).toBeLessThan(
      DEFAULT_PROMOTION_THRESHOLDS.maxPValue,
    );
  });
});
