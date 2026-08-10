/**
 * GL-A7-2 — calibrated candidate scoring + ranking.
 *
 * The count-proxy (0.5 + 0.1 × n) is gone: confidence now aggregates the
 * per-item evidence strengths the evidence already carried, shrunk toward
 * an uncertain prior for small sets, capped below certainty, and pinned to
 * SCORING_VERSION so outcome-based recalibration stays traceable.
 */
import { describe, expect, it } from "vitest";
import {
  SCORING_VERSION,
  calibratedConfidence,
  evidenceStrength,
  rankRecommendations,
} from "../services/candidate-scoring.js";
import type { RecommendationEvidence } from "../services/types.js";

function ev(over: Partial<RecommendationEvidence> = {}): RecommendationEvidence {
  return { source: "teacher_observation", summary: "obs", ...over } as RecommendationEvidence;
}

describe("evidenceStrength", () => {
  it("prefers the explicit weight, then signal confidence, then the default", () => {
    expect(evidenceStrength(ev({ weight: 0.9 }))).toBe(0.9);
    expect(evidenceStrength(ev({ metadata: { confidence: 0.8 } }))).toBe(0.8);
    expect(evidenceStrength(ev())).toBe(0.6);
  });

  it("ignores out-of-range weights instead of trusting them", () => {
    expect(evidenceStrength(ev({ weight: 7 }))).toBe(0.6);
    expect(evidenceStrength(ev({ metadata: { confidence: -2 } }))).toBe(0.6);
  });
});

describe("calibratedConfidence", () => {
  it("weighs evidence QUALITY: few strong items beat many weak ones", () => {
    const strong = calibratedConfidence([ev({ weight: 0.95 }), ev({ weight: 0.95 }), ev({ weight: 0.95 })]);
    const weak = calibratedConfidence(Array.from({ length: 10 }, () => ev({ weight: 0.3 })));
    expect(strong).toBeGreaterThan(weak);
    // The old count-proxy said the opposite: 10 items -> 0.95 cap, 3 -> 0.8.
  });

  it("shrinks small evidence sets toward the uncertain prior", () => {
    const one = calibratedConfidence([ev({ weight: 0.95 })]);
    const many = calibratedConfidence(Array.from({ length: 8 }, () => ev({ weight: 0.95 })));
    expect(one).toBeLessThan(many);
    expect(one).toBeLessThan(0.7); // (0.5*2 + 0.95) / 3
  });

  it("returns the prior for empty evidence — never invents confidence", () => {
    expect(calibratedConfidence([])).toBe(0.5);
  });

  it("is capped below certainty", () => {
    const maxed = calibratedConfidence(Array.from({ length: 100 }, () => ev({ weight: 1 })));
    expect(maxed).toBeLessThanOrEqual(0.95);
  });

  it("pins a scoring version for recalibration traceability", () => {
    expect(SCORING_VERSION).toMatch(/^evidence-shrinkage\/\d+\.\d+\.\d+$/);
  });
});

describe("rankRecommendations", () => {
  it("orders by confidence desc with a deterministic tiebreak", () => {
    const ranked = rankRecommendations([
      { confidence: 0.6, type: "b_type" },
      { confidence: 0.9, type: "z_type" },
      { confidence: 0.6, type: "a_type" },
    ]);
    expect(ranked.map((r) => r.type)).toEqual(["z_type", "a_type", "b_type"]);
  });

  it("does not mutate the input", () => {
    const input = [
      { confidence: 0.1, type: "x" },
      { confidence: 0.9, type: "y" },
    ];
    rankRecommendations(input);
    expect(input[0].type).toBe("x");
  });
});
