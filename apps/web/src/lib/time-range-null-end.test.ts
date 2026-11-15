/**
 * D2 caller audit: family-svc's calendar route (GET
 * /api/family/learners/:learnerId/calendar) now sends `endsAt: null` for a
 * session that never completed, as the sessions route already did. Every web
 * render of an event's time goes through formatTimeRange (CalendarView month
 * grid, agenda list and chip; SessionsView; therapist notes), so a null or
 * unparseable end must render the start alone: never "Invalid Date", an
 * epoch time, or a range that runs backwards from a fabricated end.
 */
import { describe, expect, it } from "vitest";
import { formatTime, formatTimeRange } from "./time";

const START = "2026-09-01T15:00:00.000Z";

describe("formatTimeRange with an unknown end", () => {
  it("renders a null, undefined or empty end as the start time alone", () => {
    for (const end of [null, undefined, ""]) {
      const out = formatTimeRange(START, end);
      expect(out).toBe(formatTime(START));
      expect(out).not.toMatch(/Invalid|1970|NaN/);
      expect(out).not.toContain("–");
    }
  });

  it("renders an unparseable end as the start alone", () => {
    expect(formatTimeRange(START, "not-a-date")).toBe(formatTime(START));
  });

  it("the month-grid chip (first half of the range) is the start time", () => {
    expect(formatTimeRange(START, null).split(" – ")[0]).toBe(formatTime(START));
  });

  it("a recorded end still renders as a range", () => {
    expect(formatTimeRange(START, "2026-09-01T15:25:00.000Z")).toContain("–");
  });
});
