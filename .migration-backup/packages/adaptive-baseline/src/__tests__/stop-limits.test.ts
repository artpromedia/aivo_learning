/**
 * `shouldStop` item-floor / item-cap overrides (four-area Discovery sections).
 *
 * A section runs one SHORTER run inside the bundle, so it needs its own floor
 * (`SUBJECT_THETA_MIN_ITEMS`) and cap (the section item cap). The overrides are
 * OPTIONAL: a caller that passes neither behaves byte-identically to before
 * (MIN_ITEMS = 6, MAX_ITEMS = 20), which every legacy caller relies on. The
 * MAX_ITEMS hard fatigue bound can only tighten, never widen.
 */
import { describe, it, expect } from "vitest";
import { shouldStop, type BaselineState } from "../index.js";

/** A state with `n` scored (non-skip) responses and a given precision. */
function stateWith(n: number, opts: { theta?: number; infoSum?: number } = {}): BaselineState {
  return {
    theta: opts.theta ?? 0,
    infoSum: opts.infoSum ?? 0,
    administered: Array.from({ length: n }, (_, i) => ({
      itemId: `it-${i}`,
      correct: i % 2 === 0,
      responseTimeMs: 1000,
    })),
    coveredSkills: new Set<string>(),
    readingDifficulty: false,
  };
}

const BOUNDARIES = [0.4, -0.3, -1.0];

describe("shouldStop item-limit overrides", () => {
  it("defaults are unchanged when no override is passed (legacy byte-identical)", () => {
    // MIN_ITEMS = 6: five items with a tight SE still reports in-progress.
    const five = stateWith(5, { infoSum: 100 });
    expect(shouldStop(five).reason).toBe("min_items_pending");
    // ... and identical when an unrelated option is passed but no minItems.
    expect(shouldStop(five, { placementBoundaries: BOUNDARIES }).reason).toBe("min_items_pending");
    // MAX_ITEMS = 20 hard cap.
    expect(shouldStop(stateWith(20)).reason).toBe("max_items");
    expect(shouldStop(stateWith(19)).stop).toBe(false);
  });

  it("minItems override lets a short section early-stop below MIN_ITEMS", () => {
    // Four precise items: the default floor (6) still holds the run open...
    const four = stateWith(4, { theta: 0, infoSum: 100 }); // SE = 0.1 <= SE_STOP
    expect(shouldStop(four, { placementBoundaries: BOUNDARIES }).reason).toBe("min_items_pending");
    // ...but a section floor of 4 lets the SE early-stop fire.
    const decided = shouldStop(four, { placementBoundaries: BOUNDARIES, minItems: 4 });
    expect(decided.stop).toBe(true);
    expect(["se_below_threshold", "placement_stable"]).toContain(decided.reason);
  });

  it("maxItems override caps a section well below the whole-run MAX_ITEMS", () => {
    // Eight served items, no precision: default keeps going, a cap of 8 stops.
    expect(shouldStop(stateWith(8)).stop).toBe(false);
    const capped = shouldStop(stateWith(8), { maxItems: 8 });
    expect(capped.stop).toBe(true);
    expect(capped.reason).toBe("max_items");
    // Seven items under a cap of 8 is still in progress.
    expect(shouldStop(stateWith(7), { maxItems: 8 }).reason).not.toBe("max_items");
  });

  it("an explicit maxItems may widen past MAX_ITEMS, never past ABSOLUTE_ITEM_CAP", () => {
    // BX02: a stated budget (expanded subject floors) runs past 20…
    expect(shouldStop(stateWith(20), { maxItems: 28 }).stop).toBe(false);
    expect(shouldStop(stateWith(28), { maxItems: 28 }).reason).toBe("max_items");
    // …but the absolute learner-time bound always wins…
    expect(shouldStop(stateWith(36), { maxItems: 40 }).reason).toBe("max_items");
    expect(shouldStop(stateWith(35), { maxItems: 40 }).stop).toBe(false);
    // …and an omitted cap still means the legacy MAX_ITEMS.
    expect(shouldStop(stateWith(20)).reason).toBe("max_items");
  });

  it("a minItems above the cap is clamped so the floor never sits above the cap", () => {
    // cap 6, floor requested 10 → floor clamped to 6, so 6 served items are not
    // held below a nonexistent 10-item floor: the cap decides.
    const decided = shouldStop(stateWith(6), { minItems: 10, maxItems: 6 });
    expect(decided.stop).toBe(true);
    expect(decided.reason).toBe("max_items");
  });

  it("non-finite / negative overrides fall back to the constants", () => {
    expect(shouldStop(stateWith(5), { minItems: Number.NaN }).reason).toBe("min_items_pending");
    expect(shouldStop(stateWith(20), { maxItems: -3 }).reason).toBe("max_items");
  });
});
