import { describe, expect, it } from "vitest";
import { formatDueDateTime, formatPlanDay } from "./today-plan-display";

describe("Today plan dates", () => {
  it("formats the plan's civil day in its timezone, independent of the browser date", () => {
    expect(formatPlanDay("2026-01-15", "Pacific/Auckland", "en")).toBe("Thursday, January 15");
  });

  it("formats required-item due dates in the plan timezone", () => {
    expect(formatDueDateTime("2026-01-15T09:00:00.000Z", "Pacific/Auckland", "en")).toContain("Jan 15");
  });

  it("does not invent a date when an older payload has no plan day or timezone", () => {
    expect(formatPlanDay(undefined, undefined, "en")).toBeNull();
    expect(formatDueDateTime(null, undefined, "en")).toBeNull();
  });
});
