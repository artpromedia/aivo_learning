/**
 * C11 verifier probe — the marketing-collector counters are BOUNDED by
 * construction: past MAX_COLLECTOR_LABELS (64) distinct labels every new label
 * collapses into `_other`, existing labels keep counting, the two maps are
 * independent, and reset empties everything.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { _resetMarketingCollectorMetrics, getMarketingCollectorMetrics, recordMarketingCollectorOutcome } from "../core/observability";

beforeEach(() => _resetMarketingCollectorMetrics());

describe("C11 probe — bounded collector counters", () => {
  it("refuses to grow past 64 labels per map; overflow lands in _other; known labels keep counting", () => {
    for (let i = 0; i < 100; i += 1) recordMarketingCollectorOutcome("rejected", `r${i}`);
    const m = getMarketingCollectorMetrics();
    expect(m.rejected).toBe(100);
    expect(Object.keys(m.rejectedByReason)).toHaveLength(65); // 64 + _other
    expect(m.rejectedByReason._other).toBe(36);
    expect(m.rejectedByReason.r0).toBe(1);
    expect(m.rejectedByReason.r99).toBeUndefined();
    recordMarketingCollectorOutcome("rejected", "r0");
    recordMarketingCollectorOutcome("rejected", "r500");
    const after = getMarketingCollectorMetrics();
    expect(after.rejectedByReason.r0).toBe(2);
    expect(after.rejectedByReason._other).toBe(37);
    expect(Object.keys(after.rejectedByReason)).toHaveLength(65);
    // Accepted map is independent and untouched.
    expect(after.accepted).toBe(0);
    expect(after.acceptedByEvent).toEqual({});
  });

  it("snapshots are copies and reset empties both maps", () => {
    recordMarketingCollectorOutcome("accepted", "plan_selected");
    const snap = getMarketingCollectorMetrics();
    snap.acceptedByEvent.plan_selected = 999;
    expect(getMarketingCollectorMetrics().acceptedByEvent.plan_selected).toBe(1);
    _resetMarketingCollectorMetrics();
    expect(getMarketingCollectorMetrics()).toEqual({ accepted: 0, rejected: 0, acceptedByEvent: {}, rejectedByReason: {} });
  });
});
