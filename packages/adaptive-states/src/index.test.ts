import { describe, expect, it } from "vitest";
import {
  chipToneClasses,
  dataStateLabelKey,
  dataStateTone,
  isTodayPlanServable,
  nextReviewLabelKey,
  planProgress,
  skillStateTone,
  type TodayPlanItemVM,
} from "./index";

const item = (itemState: TodayPlanItemVM["itemState"]): TodayPlanItemVM => ({
  id: "x",
  kind: "review",
  tutor: {
    id: "spark",
    name: "Spark",
    emoji: "🔬",
    color: "#F59E0B",
    tint: "#FEF3C7",
    subjectLabel: "Science",
  },
  title: "t",
  estMinutes: 3,
  modes: ["type"],
  required: false,
  itemState,
  whyThis: null,
  href: null,
});

describe("planProgress", () => {
  it("counts completed over total", () => {
    expect(planProgress([item("completed"), item("ready"), item("unavailable")])).toEqual({
      done: 1,
      total: 3,
    });
  });
  it("handles empty plans without dividing by zero", () => {
    expect(planProgress([])).toEqual({ done: 0, total: 0 });
  });
});

describe("isTodayPlanServable", () => {
  it("accepts live, partial, and degraded envelopes with valid items", () => {
    for (const state of ["live", "partial", "degraded"] as const) {
      expect(
        isTodayPlanServable({
          state,
          data: { greetingName: "", ageBand: "older", estMinutesTotal: 3, items: [item("ready")], planId: "p1", sourceState: state },
        }),
      ).toBe(true);
    }
  });

  it("returns false without throwing on null, undefined, absent items, empty items, or malformed payloads", () => {
    expect(isTodayPlanServable(null)).toBe(false);
    expect(isTodayPlanServable(undefined)).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: null })).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: {} })).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: { items: undefined } })).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: { items: null } })).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: { items: "not-an-array" } })).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: { items: {} } })).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: { items: [] } })).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: { items: [null] } })).toBe(false);
    expect(isTodayPlanServable({ state: "live", data: { items: ["bad"] } })).toBe(false);
  });

  it("rejects non-servable data states even when items are populated", () => {
    for (const state of ["unavailable", "not-run", "stale", "unsupported", "not-enough-evidence"] as const) {
      expect(
        isTodayPlanServable({
          state,
          data: { greetingName: "", ageBand: "older", estMinutesTotal: 3, items: [item("ready")], planId: "p1", sourceState: state },
        }),
      ).toBe(false);
    }
  });
});

describe("state tones (doc 03 rules)", () => {
  it("unknown-ish states never render as blocked red", () => {
    for (const s of ["not-enough-evidence", "not-run", "unsupported"] as const) {
      expect(dataStateTone(s)).toBe("unknown");
    }
  });
  it("fragile is checking, not blocked — red never marks learner performance", () => {
    expect(skillStateTone("fragile")).toBe("checking");
    expect(skillStateTone("lapsed-restored")).not.toBe("blocked");
  });
  it("every tone resolves to classes", () => {
    expect(chipToneClasses[dataStateTone("live")]).toContain("emerald");
    expect(chipToneClasses[dataStateTone("unavailable")]).toContain("red");
  });
  it("label keys are catalog keys, not English", () => {
    expect(dataStateLabelKey("not-enough-evidence")).toBe("states.data.not-enough-evidence");
  });
});

describe("nextReviewLabelKey", () => {
  it("buckets spacing into learner-safe ranges, never false precision", () => {
    expect(nextReviewLabelKey(3)).toBe("nextDays");
    expect(nextReviewLabelKey(7)).toBe("nextDays");
    expect(nextReviewLabelKey(21)).toBe("nextWeeks");
  });
});
