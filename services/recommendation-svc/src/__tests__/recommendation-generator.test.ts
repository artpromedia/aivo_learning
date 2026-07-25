import { describe, expect, it } from "vitest";
import { generateRecommendations } from "../services/recommendation-generator.js";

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
          metric: "no_scratchpad_success_rate",
          value: 0.3,
          summary: "Success drops without scratchpad.",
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
