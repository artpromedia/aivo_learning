/**
 * Due-date reading (boards 1a/1b).
 *
 * Locks: no deadline means null (and null renders nothing), the answer is a
 * calendar-day relation rather than a countdown, and a passed deadline is
 * still just a deadline.
 */
import { describe, it, expect } from "vitest";
import { dueCopyKey, dueDescriptor } from "./due";

// Local noon, so adding or removing hours cannot roll the calendar day over
// in whichever timezone the test host happens to run in.
const NOW = new Date(2026, 4, 12, 12, 0, 0).getTime();
const at = (dayOffset: number, hour = 12) =>
  new Date(2026, 4, 12 + dayOffset, hour, 0, 0).toISOString();

describe("dueDescriptor", () => {
  it("answers null for everything that is not a real timestamp", () => {
    expect(dueDescriptor(null, NOW)).toBeNull();
    expect(dueDescriptor(undefined, NOW)).toBeNull();
    expect(dueDescriptor("", NOW)).toBeNull();
    expect(dueDescriptor("   ", NOW)).toBeNull();
    expect(dueDescriptor("soon", NOW)).toBeNull();
  });

  it("reads the calendar day, not the hours between now and then", () => {
    expect(dueDescriptor(at(0, 23), NOW)?.tone).toBe("today");
    expect(dueDescriptor(at(1, 1), NOW)?.tone).toBe("tomorrow");
    expect(dueDescriptor(at(4), NOW)?.tone).toBe("later");
  });

  it("keeps a passed deadline as a deadline", () => {
    const past = dueDescriptor(at(-2), NOW);
    expect(past?.tone).toBe("past");
    expect(past?.daysUntil).toBe(-2);
  });

  it("maps each tone to its own copy key, so colour never carries the meaning", () => {
    expect(dueCopyKey("today")).toBe("dueToday");
    expect(dueCopyKey("tomorrow")).toBe("dueTomorrow");
    expect(dueCopyKey("later")).toBe("dueOn");
    expect(dueCopyKey("past")).toBe("duePast");
  });
});
