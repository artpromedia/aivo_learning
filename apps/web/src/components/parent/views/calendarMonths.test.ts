/**
 * D2 (owner accepted the recommended default on 2026-11-15): the parent
 * calendar reads the UTC month(s) it shows.
 */
import { describe, expect, it, vi } from "vitest";
import { calendarMonthsShown, monthKey, readCalendarMonths } from "./calendarMonths";

describe("calendarMonthsShown", () => {
  it("month and agenda views show the cursor month", () => {
    const week = new Date(Date.UTC(2026, 0, 25));
    expect(calendarMonthsShown("month", { y: 2026, m: 0 }, week)).toEqual(["2026-01"]);
    expect(calendarMonthsShown("agenda", { y: 2026, m: 11 }, week)).toEqual(["2026-12"]);
  });

  it("a week inside one UTC month reads that month once", () => {
    expect(calendarMonthsShown("week", { y: 2026, m: 0 }, new Date(Date.UTC(2026, 2, 8)))).toEqual(["2026-03"]);
  });

  it("a week across a UTC month (and year) boundary reads both months", () => {
    expect(calendarMonthsShown("week", { y: 2026, m: 0 }, new Date(Date.UTC(2026, 2, 29)))).toEqual(["2026-03", "2026-04"]);
    expect(calendarMonthsShown("week", { y: 2026, m: 0 }, new Date(Date.UTC(2026, 11, 27)))).toEqual(["2026-12", "2027-01"]);
  });

  it("monthKey zero-pads and rolls over", () => {
    expect(monthKey(2026, 8)).toBe("2026-09");
    expect(monthKey(2026, 12)).toBe("2027-01");
  });
});

describe("readCalendarMonths", () => {
  const ev = (id: string) => ({ id, learnerId: "l", title: id, kind: "ai_lesson", startsAt: "2026-03-01T00:00:00Z", endsAt: null, color: "#000" }) as any;

  it("joins each month's events, without repeats", async () => {
    const read = vi.fn(async (m: string) => ({ status: "success" as const, data: m === "2026-03" ? [ev("a"), ev("b")] : [ev("b"), ev("c")] }));
    const r = await readCalendarMonths(["2026-03", "2026-04"], read);
    expect(read.mock.calls.map((c) => c[0])).toEqual(["2026-03", "2026-04"]);
    expect(r.status).toBe("success");
    expect(r.data?.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("a failed month is the result, never a partial calendar", async () => {
    const r = await readCalendarMonths(["2026-03", "2026-04"], async (m) =>
      m === "2026-04" ? { status: "error", error: { code: "UPSTREAM", message: "down" } } : { status: "success", data: [ev("a")] },
    );
    expect(r.status).toBe("error");
  });
});
