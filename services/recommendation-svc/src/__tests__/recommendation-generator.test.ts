import { describe, expect, it } from "vitest";
import { generateRecommendations } from "../services/recommendation-generator.js";
import { dedupeAgainstPending } from "../services/progression-candidates.js";
import { REGULATION_SUPPORT_VOCABULARY } from "../services/regulation-supports.js";
import { applyRecommendation } from "../services/recommendation-effect-handlers.js";
import {
  IMPLEMENTED_RECOMMENDATION_TYPES,
  INFORMATIONAL_RECOMMENDATION_TYPES,
} from "../services/types.js";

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

  it("creates single-signal informational cards with exact scopes, safe copy, and no apply effect", () => {
    const classSignals = ["objective-1", "objective-2"].map((objectiveId, index) => ({
      source: "lesson" as const,
      metric: "class_objective_status",
      value: index === 0 ? "taught" : "practice_only",
      summary: "Class objective status updated.",
      occurredAt: "2026-10-25T23:59:59.000Z",
      metadata: {
        subjectKey: "math",
        objectiveId,
        objectiveText: `Compare quantities ${index + 1}`,
        weekOf: "2026-10-19",
        coverageState: index === 0 ? "taught" : "practice_only",
        learningStatus: "secure",
        coverageSource: "weekly_plan",
      },
    }));
    const classCards = generateRecommendations({
      learnerId: "learner-1",
      signals: classSignals,
      currentProfile: {},
    }).filter((recommendation) => recommendation.type === "class_objective_update");
    expect(classCards).toHaveLength(2);
    expect(classCards[0]!.evidenceSufficiency).toBe("minimal");
    expect(classCards[0]!.dedupKey).toBe(
      "class_objective_update:learner-1:math:objective-1:2026-10-19",
    );
    expect(classCards[0]!.parentSummary).toContain("Compare quantities 1");
    expect(classCards[0]!.parentSummary).not.toMatch(/Another Child|Grade\s*\d/i);
    expect(classCards[0]!.requiredRecipients.map((recipient) => recipient.role).sort()).toEqual(["parent", "teacher"]);
    expect(classCards[0]!.requiredRecipients.some((recipient) => recipient.role === "learner")).toBe(false);
    expect(classCards[0]!.learnerSummary).toBeUndefined();
    expect(dedupeAgainstPending([classCards[0]!], [classCards[0]!])).toHaveLength(0);
    expect(dedupeAgainstPending([classCards[1]!], [classCards[0]!])).toHaveLength(1);

    const curriculumCards = generateRecommendations({
      learnerId: "learner-1",
      signals: [
        {
          source: "curriculum",
          metric: "curriculum_source_fallback",
          value: "unmapped_objectives",
          summary: "A confirmed curriculum source is needed.",
          occurredAt: "2026-10-25T23:59:59.000Z",
          metadata: {
            subjectKey: "math",
            fallbackKind: "unmapped_objectives",
            unmappedObjectiveCount: 2,
            schoolEnrolled: true,
          },
        },
        {
          source: "curriculum",
          metric: "curriculum_source_fallback",
          value: "unmapped_objectives",
          summary: "A confirmed curriculum source is needed.",
          occurredAt: "2026-10-25T23:59:59.000Z",
          metadata: {
            subjectKey: "reading",
            fallbackKind: "unmapped_objectives",
            unmappedObjectiveCount: 1,
            schoolEnrolled: false,
          },
        },
        {
          source: "curriculum",
          metric: "curriculum_source_fallback",
          value: "grade_level_fallback",
          summary: "A confirmed curriculum source is needed.",
          occurredAt: "2026-10-25T23:59:59.000Z",
          metadata: {
            subjectKey: "math",
            fallbackKind: "grade_level_fallback",
            unmappedObjectiveCount: null,
            schoolEnrolled: true,
          },
        },
        {
          source: "curriculum",
          metric: "curriculum_source_fallback",
          value: "grade_level_fallback",
          summary: "A confirmed curriculum source is needed.",
          occurredAt: "2026-10-25T23:59:59.000Z",
          metadata: {
            subjectKey: "science",
            fallbackKind: "grade_level_fallback",
            unmappedObjectiveCount: null,
            schoolEnrolled: false,
          },
        },
      ],
      currentProfile: {},
    }).filter((recommendation) => recommendation.type === "curriculum_setup_needed");
    expect(curriculumCards).toHaveLength(4);
    expect(curriculumCards.every((card) => card.evidenceSufficiency === "minimal")).toBe(true);
    const schoolCard = curriculumCards.find((recommendation) => recommendation.proposedValue &&
      (recommendation.proposedValue as { schoolEnrolled?: boolean }).schoolEnrolled &&
      (recommendation.proposedValue as { fallbackKind?: string }).fallbackKind === "unmapped_objectives");
    const homeUnmappedCard = curriculumCards.find((recommendation) =>
      recommendation.proposedValue &&
      !(recommendation.proposedValue as { schoolEnrolled?: boolean }).schoolEnrolled &&
      (recommendation.proposedValue as { fallbackKind?: string }).fallbackKind === "unmapped_objectives",
    );
    const homeCard = curriculumCards.find((recommendation) => recommendation.proposedValue &&
      !(recommendation.proposedValue as { schoolEnrolled?: boolean }).schoolEnrolled);
    expect(schoolCard?.parentSummary).toContain("Ask the teacher to map");
    expect(schoolCard?.parentSummary).toContain("2 math objectives");
    expect(schoolCard?.dedupKey).toBe(
      "curriculum_setup_needed:learner-1:math:unmapped_objectives:2026-10-25",
    );
    expect(schoolCard?.teacherSummary).toContain("confirm the objective mappings");
    expect(schoolCard?.requiredRecipients.map((recipient) => recipient.role).sort()).toEqual(["parent", "teacher"]);
    expect(homeCard?.parentSummary).toContain("Set up a home curriculum");
    expect(homeCard?.parentSummary).not.toMatch(/grade\s*\d/i);
    expect(homeCard?.requiredRecipients.map((recipient) => recipient.role)).toEqual(["parent"]);
    expect(homeUnmappedCard?.parentSummary).toContain("Set up a home curriculum");
    expect(homeUnmappedCard?.teacherSummary).toBeNull();
    expect(homeUnmappedCard?.requiredRecipients.map((recipient) => recipient.role)).toEqual(["parent"]);
    expect(dedupeAgainstPending([schoolCard!], [schoolCard!])).toHaveLength(0);
    expect(dedupeAgainstPending([curriculumCards[2]!], [schoolCard!])).toHaveLength(1);
    expect(curriculumCards.map((recommendation) => recommendation.dedupKey)).toContain(
      "curriculum_setup_needed:learner-1:math:grade_level_fallback:2026-10-25",
    );

    expect(INFORMATIONAL_RECOMMENDATION_TYPES.has("class_objective_update")).toBe(true);
    expect(INFORMATIONAL_RECOMMENDATION_TYPES.has("curriculum_setup_needed")).toBe(true);
    expect(IMPLEMENTED_RECOMMENDATION_TYPES).not.toContain("class_objective_update");
    expect(IMPLEMENTED_RECOMMENDATION_TYPES).not.toContain("curriculum_setup_needed");
    const informationalCards = [...classCards, ...curriculumCards];
    const cardCopy = informationalCards
      .flatMap((card) => [card.parentSummary, card.teacherSummary ?? ""])
      .join(" ");
    expect(cardCopy).not.toMatch(/Another Child|Grade\s*\d|\bIEP\b|diagnos(?:is|tic)/i);
    for (const card of informationalCards) {
      const profile = {};
      const applied = applyRecommendation({ ...card, status: "APPROVED" }, profile);
      expect(applied.status).toBe("FAILED");
      expect(profile).toEqual({});
    }
    const unrelatedSingleSignal = generateRecommendations({
      learnerId: "learner-1",
      signals: [{ source: "lesson", metric: "scratchpad_success_rate", value: 0.8, summary: "One signal." }],
      currentProfile: {},
    });
    expect(unrelatedSingleSignal).toHaveLength(0);
  });
});
