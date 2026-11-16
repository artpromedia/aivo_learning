/**
 * SIMULATED parameter-recovery, minimum-sample guardrail, fit-flag, and
 * Mean/Sigma anchor-linking tests for `irt-calibration.ts`.
 *
 * NOTE: Every learner ability `theta` and response vector in this file is
 * synthetically SIMULATED with a seeded PRNG to verify the statistical
 * estimation pipeline mathematically. Zero real learner responses are claimed
 * or stored here.
 */
import { describe, expect, it } from "vitest";
import {
  applyScaleLink,
  fitBankItemsMle,
  fitSingleItemMle,
  irtProbability,
  linkScaleMeanSigma,
  type AnchorItemPair,
  type IrtObservation,
} from "../irt-calibration.js";

/** Deterministic Mulberry32 PRNG for reproducible simulated responses. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function boxMullerNormal(rand: () => number, mean = 0, sd = 1): number {
  const u1 = Math.max(1e-12, rand());
  const u2 = rand();
  return mean + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

describe("irt-calibration (SIMULATED responses)", () => {
  it("refuses any item below minSampleSize and excludes skipped/accessBarrier responses", () => {
    const obs: IrtObservation[] = [];
    for (let i = 0; i < 29; i += 1) {
      obs.push({ itemKey: "sim.item.small", theta: (i - 14) * 0.2, correct: i > 14 });
    }
    // Add 10 skipped/barrier responses — must NOT count toward minSampleSize = 30
    for (let i = 0; i < 5; i += 1) {
      obs.push({ itemKey: "sim.item.small", theta: 0, correct: false, skipped: true });
      obs.push({ itemKey: "sim.item.small", theta: 0, correct: false, accessBarrier: true });
    }
    const res = fitSingleItemMle({ itemKey: "sim.item.small", c: 0.2 }, obs);
    expect("insufficient" in res).toBe(true);
    if ("insufficient" in res) {
      expect(res.insufficient).toEqual({
        itemKey: "sim.item.small",
        observedResponses: 29,
        excludedNeutral: 10,
        minSampleSize: 30,
        reason: "below_min_sample_size",
      });
    }
  });

  it("recovers true 2-PL and fixed-c 3-PL parameters from SIMULATED responses", () => {
    const rand = mulberry32(20261116);
    const simulatedItems = [
      { itemKey: "sim.2pl.easy", trueA: 1.0, trueB: -1.2, c: 0 },
      { itemKey: "sim.2pl.mid", trueA: 1.35, trueB: 0.15, c: 0 },
      { itemKey: "sim.3pl.hard", trueA: 1.15, trueB: 1.1, c: 0.2 },
    ];
    const observations: IrtObservation[] = [];
    const nPerItem = 600;
    for (const item of simulatedItems) {
      for (let i = 0; i < nPerItem; i += 1) {
        const theta = boxMullerNormal(rand, item.trueB * 0.4, 1.3);
        const p = irtProbability(theta, item.trueA, item.trueB, item.c);
        observations.push({
          itemKey: item.itemKey,
          theta,
          correct: rand() < p,
        });
      }
    }

    const result = fitBankItemsMle(
      simulatedItems.map((it) => ({ itemKey: it.itemKey, c: it.c })),
      observations,
      { minSampleSize: 30 },
    );

    expect(result.insufficient).toEqual([]);
    expect(result.fitted).toHaveLength(3);

    for (const trueItem of simulatedItems) {
      const est = result.fitted.find((f) => f.itemKey === trueItem.itemKey)!;
      expect(est.converged).toBe(true);
      expect(est.calibrationMethod).toBe(trueItem.c > 0 ? "field_calibrated_3pl" : "field_calibrated_2pl");
      expect(est.calibrationSampleSize).toBe(nPerItem);
      expect(Math.abs(est.irt.b - trueItem.trueB)).toBeLessThan(0.2);
      expect(Math.abs(est.irt.a - trueItem.trueA)).toBeLessThan(0.25);
      expect(est.irt.c).toBe(trueItem.c);
      expect(est.seB).toBeGreaterThan(0);
      expect(est.seB).toBeLessThan(0.25);
      expect(est.seA).not.toBeNull();
      expect(est.seA!).toBeGreaterThan(0);
      expect(est.infit).toBeGreaterThan(0.8);
      expect(est.infit).toBeLessThan(1.2);
      expect(est.outfit).toBeGreaterThan(0.75);
      expect(est.outfit).toBeLessThan(1.25);
      expect(est.fitFlags).toEqual([]);
    }
  });

  it("flags misfitting or boundary-hitting simulated response patterns cleanly", () => {
    const allCorrectObs: IrtObservation[] = Array.from({ length: 40 }, (_, i) => ({
      itemKey: "sim.boundary",
      theta: -1 + i * 0.05,
      correct: true,
    }));
    const boundary = fitSingleItemMle({ itemKey: "sim.boundary", c: 0 }, allCorrectObs);
    expect("fitted" in boundary).toBe(true);
    if ("fitted" in boundary) {
      expect(boundary.fitted.fitFlags).toContain("boundary_hit");
    }

    // Guttman-violating random noise far in tails triggers misfit flags
    const noisyObs: IrtObservation[] = [];
    for (let i = 0; i < 60; i += 1) {
      const theta = i < 30 ? -3.0 : 3.0;
      const correct = i < 30; // high ability misses, low ability answers right -> severe misfit
      noisyObs.push({ itemKey: "sim.misfit", theta, correct });
    }
    const misfit = fitSingleItemMle(
      { itemKey: "sim.misfit", c: 0, initialA: 1.0, initialB: 0 },
      noisyObs,
      { estimateDiscrimination: false },
    );
    expect("fitted" in misfit).toBe(true);
    if ("fitted" in misfit) {
      expect(misfit.fitted.outfit).toBeGreaterThan(1.6);
      expect(misfit.fitted.fitFlags).toContain("misfit_outfit");
    }
  });

  it("links new batch parameters onto the reference scale via Mean/Sigma anchor linking", () => {
    // True linear transform: theta_ref = 1.25 * theta_new - 0.50
    const slopeTrue = 1.25;
    const interceptTrue = -0.5;
    const anchors: AnchorItemPair[] = [-1.5, -0.5, 0.5, 1.5].map((bRef, idx) => ({
      itemKey: `anchor.${idx}`,
      referenceA: 1.1,
      referenceB: bRef,
      estimatedA: 1.1 * slopeTrue,
      estimatedB: (bRef - interceptTrue) / slopeTrue,
    }));

    const link = linkScaleMeanSigma(anchors);
    expect(link.slope).toBeCloseTo(slopeTrue, 3);
    expect(link.intercept).toBeCloseTo(interceptTrue, 3);
    expect(link.anchorRmsdB).toBeCloseTo(0, 4);

    const linked = applyScaleLink({ a: 1.5, b: 0.8, c: 0.2 }, link);
    expect(linked.b).toBeCloseTo(1.25 * 0.8 - 0.5, 3);
    expect(linked.a).toBeCloseTo(1.5 / 1.25, 3);
    expect(linked.c).toBe(0.2);

    expect(() => linkScaleMeanSigma([anchors[0]])).toThrow(/at least 2 anchor items/);
  });
});
