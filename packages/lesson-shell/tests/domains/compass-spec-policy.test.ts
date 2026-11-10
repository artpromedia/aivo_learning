import { describe, expect, it } from "vitest";
import { chooseCompassWorkedExample, COMPASS_FOCUS_FALLBACKS } from "../../src/teaching/domains/compass-spec-policy.js";
import { compassCoverageSummary } from "../../src/teaching/domains/compass-dump.js";
import { generateSafeModel } from "../../src/teaching/domains/compass-safe.js";

describe("compass skill-specific spec policy", () => {
  const cases = [
    ["COM-L04", "Compare prices per unit", "best_value"], ["COM-L04", "Plan a budget", "remaining"],
    ["COM-L04", "Save for a goal", "remaining"], ["COM-L04", "Pay at a counter", "total"],
    ["COM-L04", "Check the change", "change"], ["COM-E07", "Estimate how long a task takes", "finish_time"],
    ["COM-E07", "Meet the deadline", "latest_start"], ["COM-E07", "Include a rest break", "buffer"],
    ["COM-E08", "Find a missing check", "first_unmet"], ["COM-E09", "Compare prediction with observation", "prediction_gap"],
    ["COM-E09", "Choose a useful strategy", "meets_all"], ["COM-E02", "Keep a list in mind", "next_after_pause"],
    ["COM-E02", "Find the missing earlier step", "blocked_step"], ["COM-L09", "Check what a link shares", "reject_reason"],
  ] as const;
  for (const [family, label, focus] of cases) it(`${family}: ${label}`, () => {
    const input = { skillId: "stable-skill", family, label, summary: "", gradeBand: "68" as const };
    const selected = chooseCompassWorkedExample(input);
    expect(selected).toEqual(chooseCompassWorkedExample(input));
    expect(selected.spec.focus).toBe(focus);
    expect(selected.focusBasis.source).toBe("label");
    expect(selected.focusBasis.matched.length).toBeGreaterThan(0);
  });
  it("uses summary keywords only after label keywords, with documented empty-copy fallbacks", () => {
    const input = { skillId: "stable-skill", family: "COM-L04" as const, label: "", summary: "Compare unit prices", gradeBand: "35" as const };
    expect(chooseCompassWorkedExample(input).focusBasis.source).toBe("summary");
    expect(chooseCompassWorkedExample({ ...input, label: "Save for a goal" }).spec.focus).toBe("remaining");
    for (const [family, fallback] of Object.entries(COMPASS_FOCUS_FALLBACKS)) {
      const selected = chooseCompassWorkedExample({ ...input, family: family as keyof typeof COMPASS_FOCUS_FALLBACKS, summary: "" });
      expect(selected.spec.focus).toBe(fallback.focus);
      expect(selected.focusBasis).toEqual({ source: "fallback", matched: [], rule: fallback.reason });
      expect(fallback.reason.length).toBeGreaterThan(10);
    }
  });
  it("keeps advanced phone contexts out of young bands and preserves adult band identity", () => {
    const input = { skillId: "stable-skill", family: "COM-L04" as const, label: "Compare phone data plans", summary: "", gradeBand: "prek2" as const };
    expect(chooseCompassWorkedExample(input).spec.scenario).not.toBe("phone-plans");
    expect(chooseCompassWorkedExample({ ...input, gradeBand: "912" }).spec.scenario).toBe("phone-plans");
    expect(chooseCompassWorkedExample({ ...input, gradeBand: "ADULT" }).spec).toMatchObject({ gradeBand: "ADULT", contentBand: "912" });
  });
  it("uses forms for administration and applications, and timelines for visits", () => {
    const input = { skillId: "stable-skill", family: "COM-L05" as const, label: "Check a library record", summary: "", gradeBand: "35" as const };
    expect(chooseCompassWorkedExample(input)).toMatchObject({ kind: "compass_check_revise", spec: { scenario: "library-card-form" } });
    expect(chooseCompassWorkedExample({ ...input, family: "COM-L12", label: "Complete a job application" })).toMatchObject({ kind: "compass_check_revise", spec: { scenario: "job-application" } });
    expect(chooseCompassWorkedExample({ ...input, family: "COM-L12", label: "Explore a workplace visit" })).toMatchObject({ kind: "compass_plan_timeline", spec: { scenario: "work-visit" } });
  });
  it("rejects missing IDs and unsupported families or bands", () => {
    const input = { skillId: "valid", family: "COM-L04" as const, label: "", summary: "", gradeBand: "35" as const };
    expect(() => chooseCompassWorkedExample({ ...input, skillId: "" })).toThrow("Unsupported Compass binding input");
    expect(() => chooseCompassWorkedExample({ ...input, family: "unknown" as never })).toThrow("Unsupported Compass binding input");
    expect(() => chooseCompassWorkedExample({ ...input, gradeBand: "unknown" as never })).toThrow("Unsupported Compass binding input");
  });
  it("reports the ready but canonically unbound E03 generator", () => {
    const summary = compassCoverageSummary();
    expect(summary.families).toHaveLength(23);
    expect(summary.perFamily["COM-E03"]).toBe(0);
    expect(summary.families.find(f => f.family === "COM-E03")).toMatchObject({ rows: 0, generatorReady: true, reason: expect.stringContaining("no canonical rows bound") });
    expect(generateSafeModel({ focus: "safest", scenario: "angry-reply", gradeBand: "35" }, "ready").family).toBe("COM-E03");
  }, 30000);
});
