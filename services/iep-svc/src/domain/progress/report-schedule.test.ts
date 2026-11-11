import { describe, expect, it } from "vitest";
import { computeReportSchedule, reportPeriodsNeedingAction, type CalendarTerm } from "./report-schedule.js";

const TERMS: CalendarTerm[] = [
  { start: "2026-08-17", end: "2026-10-16", label: "Term 1" },
  { start: "2026-10-19", end: "2026-12-18", label: "Term 2" },
  { start: "2027-01-04", end: "2027-03-12", label: "Term 3" },
];

describe("computeReportSchedule", () => {
  it("yields one period per term the plan is in force for, clipped to the plan's effective window", () => {
    const schedule = computeReportSchedule({ terms: TERMS, effectiveStart: "2026-09-01", effectiveEnd: "2027-01-31", reports: [], today: "2026-09-02" });
    expect(schedule.map((p) => [p.label, p.periodStart, p.periodEnd, p.dueOn])).toEqual([
      ["Term 1", "2026-09-01", "2026-10-16", "2026-10-16"],
      ["Term 2", "2026-10-19", "2026-12-18", "2026-12-18"],
      ["Term 3", "2027-01-04", "2027-01-31", "2027-01-31"],
    ]);
  });

  it("skips terms entirely outside the effective window and treats an open end as still in force", () => {
    const schedule = computeReportSchedule({ terms: TERMS, effectiveStart: "2026-11-01", effectiveEnd: null, reports: [], today: "2026-11-02" });
    expect(schedule.map((p) => p.label)).toEqual(["Term 2", "Term 3"]);
  });

  it("classifies each period from the supplied date: overdue, due soon, open, upcoming", () => {
    const at = (today: string) => computeReportSchedule({ terms: TERMS, effectiveStart: "2026-08-17", effectiveEnd: null, reports: [], today }).map((p) => p.status);
    expect(at("2026-08-20")).toEqual(["open", "upcoming", "upcoming"]);
    expect(at("2026-10-05")).toEqual(["due_soon", "upcoming", "upcoming"]);
    expect(at("2026-10-17")).toEqual(["overdue", "upcoming", "upcoming"]);
    expect(at("2026-12-10")).toEqual(["overdue", "due_soon", "upcoming"]);
  });

  it("a released report settles its period — even late; a draft does not stop it becoming overdue", () => {
    const reports = [
      { id: "r1", periodStart: "2026-08-17", periodEnd: "2026-10-16", releasedAt: "2026-10-20T10:00:00Z" },
      { id: "r2", periodStart: "2026-10-19", periodEnd: "2026-12-18", releasedAt: null },
    ];
    const before = computeReportSchedule({ terms: TERMS, effectiveStart: "2026-08-17", effectiveEnd: null, reports, today: "2026-11-01" });
    expect(before.map((p) => [p.status, p.reportId])).toEqual([["released", "r1"], ["drafted", "r2"], ["upcoming", null]]);
    const after = computeReportSchedule({ terms: TERMS, effectiveStart: "2026-08-17", effectiveEnd: null, reports, today: "2026-12-19" });
    expect(after[1]).toMatchObject({ status: "overdue", reportId: "r2" });
  });

  it("matches a report to the period its reporting-period end falls in", () => {
    const schedule = computeReportSchedule({
      terms: TERMS,
      effectiveStart: "2026-08-17",
      effectiveEnd: null,
      reports: [{ id: "mid", periodStart: "2026-08-17", periodEnd: "2026-11-30", releasedAt: "2026-12-01T00:00:00Z" }],
      today: "2026-12-02",
    });
    expect(schedule.map((p) => p.status)).toEqual(["overdue", "released", "upcoming"]);
  });

  it("ignores malformed terms and returns nothing without a calendar", () => {
    expect(computeReportSchedule({ terms: [], effectiveStart: null, effectiveEnd: null, reports: [], today: "2026-10-01" })).toEqual([]);
    expect(computeReportSchedule({ terms: [{ start: "2026-10-16", end: "2026-08-17", label: "bad" }], effectiveStart: null, effectiveEnd: null, reports: [], today: "2026-10-01" })).toEqual([]);
  });

  it("reportPeriodsNeedingAction keeps overdue, due-soon and drafted periods only", () => {
    const schedule = computeReportSchedule({ terms: TERMS, effectiveStart: "2026-08-17", effectiveEnd: null, reports: [], today: "2026-12-10" });
    expect(reportPeriodsNeedingAction(schedule).map((p) => p.label)).toEqual(["Term 1", "Term 2"]);
  });
});
