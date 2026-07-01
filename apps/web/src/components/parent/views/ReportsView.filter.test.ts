import { describe, it, expect } from "vitest";
import { filterReports, type ReportTypeFilter, type ReportRangeFilter } from "./ReportsView";
import type { Report } from "@/lib/contracts/types";

const NOW = Date.parse("2026-07-01T00:00:00.000Z");
const daysAgo = (n: number) => new Date(NOW - n * 24 * 60 * 60 * 1000).toISOString();

const reports: Report[] = [
  { id: "r1", learnerId: "l1", title: "March Progress Summary", type: "progress", generatedAt: daysAgo(10) },
  { id: "r2", learnerId: "l1", title: "IEP Goals Q1", type: "iep", generatedAt: daysAgo(45) },
  { id: "r3", learnerId: "l1", title: "Reading Deep Dive", type: "subject", generatedAt: daysAgo(200) },
  { id: "r4", learnerId: "l1", title: "Speech Therapy Notes", type: "therapy", generatedAt: daysAgo(400) },
  { id: "r5", learnerId: "l1", title: "Initial Assessment", type: "assessment", generatedAt: daysAgo(5) },
];

const label = (r: Report) => `${r.title} ${r.type}`;

function run(opts: Partial<{ tab: "all" | "progress" | "iep" | "custom"; typeFilter: ReportTypeFilter; rangeFilter: ReportRangeFilter; search: string }>) {
  return filterReports(reports, {
    tab: opts.tab ?? "all",
    typeFilter: opts.typeFilter ?? "all",
    rangeFilter: opts.rangeFilter ?? "all",
    search: opts.search ?? "",
    label,
    now: NOW,
  }).map((r) => r.id);
}

describe("filterReports", () => {
  it("returns all reports with no filters applied", () => {
    expect(run({})).toEqual(["r1", "r2", "r3", "r4", "r5"]);
  });

  it("filters by report type", () => {
    expect(run({ typeFilter: "iep" })).toEqual(["r2"]);
    expect(run({ typeFilter: "therapy" })).toEqual(["r4"]);
  });

  it("respects the active tab (custom groups subject/therapy/assessment)", () => {
    expect(run({ tab: "progress" })).toEqual(["r1"]);
    expect(run({ tab: "iep" })).toEqual(["r2"]);
    expect(run({ tab: "custom" })).toEqual(["r3", "r4", "r5"]);
  });

  it("filters by date range using the injected now", () => {
    expect(run({ rangeFilter: "30" })).toEqual(["r1", "r5"]);
    expect(run({ rangeFilter: "90" })).toEqual(["r1", "r2", "r5"]);
    expect(run({ rangeFilter: "365" })).toEqual(["r1", "r2", "r3", "r5"]);
    expect(run({ rangeFilter: "all" })).toHaveLength(5);
  });

  it("searches title and localized label, case-insensitively and trimmed", () => {
    expect(run({ search: "reading" })).toEqual(["r3"]);
    expect(run({ search: "  THERAPY  " })).toEqual(["r4"]);
    expect(run({ search: "progress" })).toEqual(["r1"]);
    expect(run({ search: "zzz" })).toEqual([]);
  });

  it("combines type, range, and tab filters", () => {
    // custom tab + assessment type + last 30 days → only r5
    expect(run({ tab: "custom", typeFilter: "assessment", rangeFilter: "30" })).toEqual(["r5"]);
    // type that does not belong to the tab yields nothing
    expect(run({ tab: "progress", typeFilter: "iep" })).toEqual([]);
  });
});
