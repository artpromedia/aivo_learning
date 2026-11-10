import { describe, expect, it } from "vitest";
import { parseSeatUtilizationSummary, summarizeSeatUtilization } from "./seat-utilization.js";

describe("summarizeSeatUtilization", () => {
  it("measures only the finite-cap population and discloses uncapped usage (PD-A09)", () => {
    const s = summarizeSeatUtilization([
      { seatLimit: 100, used: 50 },
      { seatLimit: null, used: 100 },
    ]);
    expect(s.utilizationPct).toBe(50);
    expect(s.capped).toEqual({ tenants: 1, used: 50, capacity: 100 });
    expect(s.uncapped).toEqual({ tenants: 1, used: 100 });
    expect(s.usedAll).toBe(150);
  });

  it("keeps zero caps out of the denominator but counts them over cap when used", () => {
    const s = summarizeSeatUtilization([{ seatLimit: 0, used: 3 }, { seatLimit: 0, used: 0 }]);
    expect(s.utilizationPct).toBeNull();
    expect(s.zeroCap).toEqual({ tenants: 2, used: 3 });
    expect(s.overCap).toBe(1);
  });

  it("returns unknown utilization for an empty or all-uncapped population", () => {
    expect(summarizeSeatUtilization([]).utilizationPct).toBeNull();
    expect(summarizeSeatUtilization([{ seatLimit: null, used: 9 }]).utilizationPct).toBeNull();
  });

  it("counts near-cap and over-cap tenants", () => {
    const s = summarizeSeatUtilization([{ seatLimit: 10, used: 9 }, { seatLimit: 10, used: 11 }, { seatLimit: 10, used: 1 }]);
    expect(s.nearCap).toBe(1);
    expect(s.overCap).toBe(1);
    expect(s.utilizationPct).toBe(70);
  });
});

describe("parseSeatUtilizationSummary", () => {
  it("round-trips a summary and rejects malformed bodies", () => {
    const s = summarizeSeatUtilization([{ seatLimit: 100, used: 50 }, { seatLimit: null, used: 100 }]);
    expect(parseSeatUtilizationSummary(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(parseSeatUtilizationSummary({ tenants: 1 })).toBeNull();
    expect(parseSeatUtilizationSummary(null)).toBeNull();
  });
});
