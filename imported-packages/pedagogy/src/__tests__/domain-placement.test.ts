/**
 * DomainPlacement.confidence is deprecated and nullable (implementation
 * contract §5.7): the item-count ramp it carried is not an uncertainty, new
 * rows will carry null, and legacy rows keep their number. The type checks
 * here are enforced by `pnpm --filter @aivo/pedagogy typecheck`.
 */
import { describe, expect, expectTypeOf, it } from "vitest";

import type { DomainPlacement } from "../index.js";

const placement = (confidence: number | null): DomainPlacement => ({
  targetGrade: "7",
  currentInstructionalLevel: "5",
  currentIndependentLevel: "5",
  currentSupportedLevel: "5",
  confidence,
  evidenceSources: ["baseline_adaptive"],
  lastUpdatedAt: "2026-09-25T00:00:00.000Z",
});

describe("DomainPlacement.confidence", () => {
  it("is number | null — a new row carries null, a legacy row keeps its number", () => {
    expectTypeOf<DomainPlacement["confidence"]>().toEqualTypeOf<number | null>();
    expect(placement(null).confidence).toBeNull();
    expect(placement(0.63).confidence).toBe(0.63);
  });
});
