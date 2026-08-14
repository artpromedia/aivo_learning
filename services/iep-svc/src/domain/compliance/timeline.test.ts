import { describe, expect, it } from "vitest";
import type { IdeaEvent } from "@aivo/iep-contracts";
import { computeDueDate, evaluateTimeline, type TimelineRule } from "./timeline.js";

function event(id: string, eventType: IdeaEvent["eventType"], occurredAt: string): IdeaEvent {
  return {
    id,
    tenantId: "t1",
    districtId: "d1",
    schoolId: "s1",
    learnerId: "l1",
    eventType,
    occurredAt,
    dataClassification: "iep_legal_record",
    retentionClass: "legal_record_retention",
    createdAt: occurredAt,
    createdBy: "u1",
    source: "human_entry",
  };
}

const EVAL_60: TimelineRule = {
  ruleId: "FB-TL-EVAL-60",
  layer: "federal_baseline",
  description: "Initial evaluation within 60 days of consent",
  startEvent: "consent_received",
  dueEvent: "evaluation_completed",
  days: 60,
  calendar: "calendar",
  severity: "blocking",
};

describe("computeDueDate", () => {
  it("adds calendar days", () => {
    expect(computeDueDate("2026-09-01T12:00:00Z", 60, "calendar")).toBe("2026-10-31");
  });

  it("counts only school days against a school calendar", () => {
    const weekdaysOnly = {
      isSchoolDay: (d: string) => {
        const day = new Date(`${d}T12:00:00Z`).getUTCDay();
        return day !== 0 && day !== 6;
      },
    };
    // 10 school days from Fri 2026-09-04 lands Fri 2026-09-18 (skips 2 weekends).
    expect(computeDueDate("2026-09-04T12:00:00Z", 10, "school", weekdaysOnly)).toBe("2026-09-18");
  });
});

describe("evaluateTimeline", () => {
  it("opens a deadline on the start event and satisfies it FIFO", () => {
    const events = [
      event("e1", "consent_received", "2026-09-01T12:00:00Z"),
      event("e2", "evaluation_completed", "2026-10-15T12:00:00Z"),
    ];
    const r = evaluateTimeline([EVAL_60], events, "2026-11-01T00:00:00Z");
    expect(r.open).toHaveLength(0);
    expect(r.satisfied).toHaveLength(1);
    expect(r.satisfied[0].onTime).toBe(true);
  });

  it("marks overdue open deadlines", () => {
    const events = [event("e1", "consent_received", "2026-09-01T12:00:00Z")];
    const r = evaluateTimeline([EVAL_60], events, "2026-12-01T00:00:00Z");
    expect(r.open).toHaveLength(1);
    expect(r.open[0].overdue).toBe(true);
    expect(r.open[0].dueDate).toBe("2026-10-31");
  });

  it("flags late satisfaction as not on time", () => {
    const events = [
      event("e1", "consent_received", "2026-09-01T12:00:00Z"),
      event("e2", "evaluation_completed", "2026-11-20T12:00:00Z"),
    ];
    const r = evaluateTimeline([EVAL_60], events, "2026-12-01T00:00:00Z");
    expect(r.satisfied[0].onTime).toBe(false);
  });

  it("a due event before the start never satisfies it", () => {
    const events = [
      event("e0", "evaluation_completed", "2026-08-01T12:00:00Z"),
      event("e1", "consent_received", "2026-09-01T12:00:00Z"),
    ];
    const r = evaluateTimeline([EVAL_60], events, "2026-09-15T00:00:00Z");
    expect(r.open).toHaveLength(1);
  });

  it("pause windows extend the deadline", () => {
    const rule: TimelineRule = {
      ...EVAL_60,
      pausedBy: [{ start: "consent_declined", end: "consent_received" }],
    };
    // 10 paused days between decline and re-consent extend the due date.
    const events = [
      event("e1", "consent_received", "2026-09-01T12:00:00Z"),
      event("e2", "consent_declined", "2026-09-10T12:00:00Z"),
      event("e3", "consent_received", "2026-09-20T12:00:00Z"),
    ];
    const r = evaluateTimeline([rule], events, "2026-10-01T00:00:00Z");
    const first = r.open.find((o) => o.startedByEventId === "e1");
    expect(first).toBeDefined();
    expect(first!.dueDate > "2026-10-31").toBe(true);
  });
});
