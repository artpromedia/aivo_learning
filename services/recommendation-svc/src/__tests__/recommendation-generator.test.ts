import { describe, expect, it } from "vitest";
import { generateRecommendations } from "../services/recommendation-generator.js";
import { REGULATION_SUPPORT_VOCABULARY } from "../services/regulation-supports.js";

describe("generateRecommendations", () => {
  it("emits scratchpad recommendation from two supporting signals", () => {
    const recommendations = generateRecommendations({
      learnerId: "l1",
      signals: [
        {
          source: "lesson",
          metric: "scratchpad_success_rate",
          value: 0.85,
          summary: "Scratchpad success rate is high.",
        },
        {
          source: "lesson",
          metric: "scratchpad_success_rate",
          value: 0.9,
          summary: "Scratchpad success rate is high in homework.",
        },
      ],
      currentProfile: {},
    });
    expect(recommendations).toHaveLength(1);
    expect(recommendations[0].type).toBe("preferred_surface_change");
    expect(recommendations[0].status).toBe("PENDING");
    expect(recommendations[0].safety.requiresParentApproval).toBe(true);
  });

  it("does not emit a recommendation from a single weak signal", () => {
    const recommendations = generateRecommendations({
      learnerId: "l1",
      signals: [
        {
          source: "lesson",
          metric: "scratchpad_success_rate",
          value: 0.75,
          summary: "One signal only.",
        },
      ],
      currentProfile: {},
    });
    expect(recommendations).toHaveLength(0);
  });

  it("ignores signals without producers", () => {
    const recommendations = generateRecommendations({
      learnerId: "l1",
      signals: [
        {
          source: "lesson",
          metric: "no_scratchpad_success_rate",
          value: 0.3,
          summary: "Success drops without scratchpad.",
        },
        {
          source: "lesson",
          metric: "geometry_with_diagram_success_lift",
          value: 0.4,
          summary: "Geometry success improves with a diagram.",
        },
      ],
      currentProfile: {},
    });
    expect(recommendations).toHaveLength(0);
  });

  it("emits self-regulation recommendation when frustration signals appear", () => {
    const recommendations = generateRecommendations({
      learnerId: "l1",
      signals: [
        {
          source: "homework",
          metric: "homework_frustration_count",
          value: 3,
          summary: "Repeated frustration signals.",
        },
        {
          source: "homework",
          metric: "homework_high_eraser",
          value: 4,
          summary: "High eraser count.",
        },
      ],
      currentProfile: {},
    });
    expect(recommendations.some((r) => r.type === "self_regulation_support_add")).toBe(true);
  });

  it("self-regulation candidates propose concrete regulation supports from the synthesizer's vocabulary, never a placeholder (D-F)", () => {
    const homework = generateRecommendations({
      learnerId: "l1",
      signals: [
        { source: "homework", metric: "homework_frustration_count", value: 3, summary: "Repeated frustration." },
        { source: "homework", metric: "homework_high_eraser", value: 4, summary: "High eraser count." },
      ],
      currentProfile: {},
    }).find((r) => r.type === "self_regulation_support_add");
    const careTeam = generateRecommendations({
      learnerId: "l1",
      signals: [
        { source: "teacher", metric: "teacher_reports_focus_drop", value: 1, summary: "Focus drops after 10 minutes." },
        { source: "caregiver", metric: "caregiver_reports_regulation_difficulty", value: 1, summary: "Hard to settle." },
      ],
      currentProfile: {},
    }).find((r) => r.type === "self_regulation_support_add");
    for (const rec of [homework, careTeam]) {
      expect(rec).toBeDefined();
      expect(rec!.proposedValue).not.toBe("on");
      expect(rec!.currentValue).not.toBe("off");
      const supports = rec!.proposedValue as string[];
      expect(Array.isArray(supports) && supports.length > 0).toBe(true);
      // Every proposed support is a label the profile synthesizer itself
      // writes into synthesisProfile.regulationSupports (REG-01/REG-02 options).
      for (const s of supports) expect(REGULATION_SUPPORT_VOCABULARY).toContain(s);
    }
    expect(homework!.proposedValue).toEqual(["Breaks before hard tasks", "Doing it together first"]);
    expect(careTeam!.proposedValue).toEqual(["Movement breaks", "Visual timer"]);
  });

  it("emits an applicable mastery_adjustment from a structured baseline signal", () => {
    const recommendations = generateRecommendations({
      learnerId: "l1",
      signals: [
        {
          source: "baseline",
          metric: "mastery_signal",
          value: 0.8,
          summary: "Baseline shows mastery gap.",
          metadata: { subjectKey: "math" },
        },
      ],
      currentProfile: {},
    });
    const adjustment = recommendations.find((r) => r.type === "mastery_adjustment");
    expect(adjustment).toBeDefined();
    // The proposal is the structured object the apply layer requires — the
    // historic string "adjusted" could never apply and is banned.
    expect(adjustment!.proposedValue).toMatchObject({ subjectKey: "math" });
    expect(typeof (adjustment!.proposedValue as { delta: number }).delta).toBe("number");
  });

  it("skips mastery_adjustment when no structured subject is available (unapplicable proposals are never created)", () => {
    const recommendations = generateRecommendations({
      learnerId: "l1",
      signals: [
        {
          source: "baseline",
          metric: "mastery_signal",
          value: 0.8,
          summary: "Baseline shows mastery gap.",
        },
      ],
      currentProfile: {},
    });
    expect(recommendations.some((r) => r.type === "mastery_adjustment")).toBe(false);
  });

  it("emits a mastery_adjustment from a brain-svc regression signal", () => {
    const recommendations = generateRecommendations({
      learnerId: "l1",
      signals: [
        {
          source: "regression_check",
          metric: "mastery_signal",
          value: -0.3,
          summary: "Sustained decline in math.",
          metadata: { subjectKey: "math", drop: 0.2 },
        },
        {
          source: "regression_check",
          metric: "mastery_signal",
          value: -0.25,
          summary: "Decline corroborated in a later session.",
          metadata: { subjectKey: "math", drop: 0.18 },
        },
      ],
      currentProfile: {},
    });
    const adjustment = recommendations.find((r) => r.type === "mastery_adjustment");
    expect(adjustment).toBeDefined();
    const proposal = adjustment!.proposedValue as { subjectKey: string; delta: number };
    expect(proposal.subjectKey).toBe("math");
    expect(proposal.delta).toBeLessThan(0); // regression proposes a downward nudge
    expect(Math.abs(proposal.delta)).toBeLessThanOrEqual(0.1); // clamped
  });
});
