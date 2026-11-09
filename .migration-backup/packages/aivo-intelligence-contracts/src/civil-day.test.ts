import { describe, expect, it } from "vitest";
import {
  allocateDayWorkload,
  civilDayWindow,
  dayKeyInTimezone,
} from "./civil-day.js";
describe("N3 civil day and feasible work (T07–T09)", () => {
  it("keeps Chicago evening across UTC midnight in one day", () => {
    for (const instant of ["2026-10-19T23:50Z", "2026-10-20T00:10Z"])
      expect(dayKeyInTimezone(new Date(instant), "America/Chicago")).toBe(
        "2026-10-19",
      );
    expect(
      dayKeyInTimezone(new Date("2026-10-19T23:50Z"), "Africa/Lagos"),
    ).toBe("2026-10-20");
    expect(dayKeyInTimezone(new Date("2026-10-19T23:50Z"), "Asia/Dubai")).toBe(
      "2026-10-20",
    );
  });
  it("ends pauses at actual next midnight through both DST transitions", () => {
    for (const [instant, hours] of [
      ["2026-03-08T16:00Z", 23],
      ["2026-11-01T16:00Z", 25],
    ] as const) {
      const w = civilDayWindow(new Date(instant), "America/Chicago");
      expect((w.end.getTime() - w.start.getTime()) / 3_600_000).toBe(hours);
      expect(
        dayKeyInTimezone(new Date(w.end.getTime() - 1), "America/Chicago"),
      ).toBe(w.day);
      expect(dayKeyInTimezone(w.end, "America/Chicago")).not.toBe(w.day);
    }
  });
  it("preserves an oversized school obligation and offers a bounded shorter session", () => {
    const input = {
      availableMinutes: 15,
      completedMinutes: 4,
      items: [
        { id: "school", minutes: 20, required: true, priority: 0 },
        ...Array.from({ length: 10 }, (_, n) => ({
          id: `review-${n}`,
          minutes: 3,
          required: false,
          priority: 1,
        })),
      ],
    };
    const result = allocateDayWorkload(input);
    expect(result.recommendedMinutes).toBeLessThanOrEqual(11);
    expect(result.requiredIds).toContain("school");
    expect(result.conflict?.kind).toBe("adult_reprioritization_required");
    expect(
      allocateDayWorkload({ ...input, restDay: true }).recommendedIds,
    ).toEqual([]);
  });
  it("never counts unknown duration as zero or duplicates the same source", () => {
    const result = allocateDayWorkload({
      availableMinutes: 10,
      completedMinutes: 5,
      items: [
        { id: "a", minutes: 3, required: false, priority: 0 },
        { id: "a", minutes: 3, required: false, priority: 0 },
        { id: "b", minutes: null, required: true, priority: 0 },
      ],
    });
    expect(result.recommendedIds).toEqual(["a"]);
    expect(result.deferred).toContainEqual({
      id: "b",
      reason: "duration_unknown",
    });
  });
});
