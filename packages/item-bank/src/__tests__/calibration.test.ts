/**
 * Calibration must converge toward observed difficulty, refuse to move on
 * thin evidence, and never teleport an item across the scale in one pass.
 */
import { describe, it, expect } from "vitest";
import { calibrateDifficulties, type CalibrationResponse } from "../calibration.js";

/** Deterministic pseudo-random correctness from the TRUE item model. */
function synthResponses(opts: {
  itemId: string;
  trueDifficulty: number;
  thetas: number[];
}): CalibrationResponse[] {
  let seed = 42;
  const rand = () => {
    // xorshift — deterministic across runs (no Math.random in tests).
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) % 10_000) / 10_000;
  };
  return opts.thetas.map((theta) => ({
    itemId: opts.itemId,
    thetaBefore: theta,
    correct: rand() < 1 / (1 + Math.exp(-(theta - opts.trueDifficulty))),
  }));
}

const THETAS = Array.from({ length: 400 }, (_, i) => -2 + (4 * i) / 399);

describe("calibrateDifficulties", () => {
  it("moves an over-easy authored difficulty toward the observed one", () => {
    // Authored says 1.5 (hard); children answer like it's 0.0.
    const responses = synthResponses({ itemId: "i1", trueDifficulty: 0.0, thetas: THETAS });
    const [update] = calibrateDifficulties(responses, [{ id: "i1", difficulty: 1.5 }], { maxShift: 5 });
    expect(update).toBeDefined();
    expect(update.newDifficulty).toBeLessThan(1.5);
    expect(update.meanResidual).toBeGreaterThan(0); // played easier than authored
  });

  it("moves an over-hard authored difficulty the other way", () => {
    const responses = synthResponses({ itemId: "i1", trueDifficulty: 1.0, thetas: THETAS });
    const [update] = calibrateDifficulties(responses, [{ id: "i1", difficulty: -1.0 }], { maxShift: 5 });
    expect(update.newDifficulty).toBeGreaterThan(-1.0);
  });

  it("refuses to move on fewer than minResponses observations", () => {
    const responses = synthResponses({ itemId: "i1", trueDifficulty: 0, thetas: THETAS.slice(0, 10) });
    const updates = calibrateDifficulties(responses, [{ id: "i1", difficulty: 1.5 }]);
    expect(updates).toHaveLength(0);
  });

  it("clamps per-run drift to maxShift", () => {
    const responses = synthResponses({ itemId: "i1", trueDifficulty: -3, thetas: THETAS });
    const [update] = calibrateDifficulties(responses, [{ id: "i1", difficulty: 3 }], { maxShift: 0.75 });
    expect(update.newDifficulty).toBeGreaterThanOrEqual(3 - 0.75 - 1e-9);
  });

  it("ignores responses for unknown items and non-finite thetas", () => {
    const updates = calibrateDifficulties(
      [
        { itemId: "ghost", correct: true, thetaBefore: 0 },
        { itemId: "i1", correct: true, thetaBefore: Number.NaN },
      ],
      [{ id: "i1", difficulty: 0 }],
    );
    expect(updates).toHaveLength(0);
  });
});
