/**
 * Adaptive action policy (A06 / B5 / J4 / J5): help changes instruction,
 * access is never a hint, an uncertain cause never reads as low ability,
 * and repeated help is bounded.
 */
import { describe, it, expect } from "vitest";
import {
  ADAPTIVE_ACTION_LIMITS,
  decideAdaptiveAction,
  type ItemStrategyHistory,
  type StepAffordances,
} from "../adaptive/adaptive-action-policy.js";

const STEP: StepAffordances = {
  hasAlternateExplanation: true,
  hasConcreteExample: true,
  hasDiagram: true,
  hasChunks: true,
  hasWorkedExample: true,
  canGuide: true,
  canReadAloud: true,
  glossaryTerms: ["membrane"],
  alternateResponseMethods: ["tap", "keyboard"],
  hasFreshIndependentItem: true,
  isCheck: false,
};
const FRESH: ItemStrategyHistory = {
  representationsTried: [],
  representationsNotHelpful: [],
  reteachesOnItem: 0,
  reteachesInSession: 0,
  consecutiveIncorrect: 0,
  answerExposed: false,
};

describe("decideAdaptiveAction", () => {
  it("J4: first 'another way' may use the reviewed alternate; asking again is structural and different", () => {
    const first = decideAdaptiveAction({ signal: "explain_another_way", step: STEP, history: FRESH, prerequisiteAvailable: false });
    expect(first.action).toBe("alternate_explanation");
    expect(first.structural).toBe(false);

    const second = decideAdaptiveAction({
      signal: "explain_another_way",
      step: STEP,
      history: { ...FRESH, representationsTried: ["alternate_explanation"], representationsNotHelpful: ["alternate_explanation"] },
      prerequisiteAvailable: false,
    });
    expect(second.structural).toBe(true);
    expect(second.action).not.toBe("alternate_explanation");
    expect(second.action).toBe("concrete_example");
    expect(second.reasonCodes).toContain("previous-explanation-not-helpful");
  });

  it("explain_again is not a clock tick: it escalates like another-way", () => {
    const d = decideAdaptiveAction({
      signal: "explain_again",
      step: { ...STEP, hasAlternateExplanation: false },
      history: FRESH,
      prerequisiteAvailable: false,
    });
    expect(d.structural).toBe(true);
    expect(d.action).toBe("concrete_example");
  });

  it("exhausted representations branch to the prerequisite frontier, then to adult help", () => {
    const tried = ["alternate_explanation", "concrete_example", "diagram_model", "smaller_chunks", "worked_example"] as const;
    const exhausted = { ...FRESH, representationsTried: [...tried] };
    const withPrereq = decideAdaptiveAction({ signal: "explain_another_way", step: STEP, history: exhausted, prerequisiteAvailable: true });
    expect(withPrereq.action).toBe("targeted_prerequisite");
    expect(withPrereq.structural).toBe(true);
    const without = decideAdaptiveAction({ signal: "explain_another_way", step: STEP, history: exhausted, prerequisiteAvailable: false });
    expect(without.action).toBe("adult_help");
  });

  it("bounded work: the per-item reteach bound offers adult help instead of another reteach", () => {
    const d = decideAdaptiveAction({
      signal: "break_it_down",
      step: STEP,
      history: { ...FRESH, reteachesOnItem: ADAPTIVE_ACTION_LIMITS.maxReteachesPerItem },
      prerequisiteAvailable: true,
    });
    expect(d.action).toBe("adult_help");
    expect(d.reasonCodes).toContain("item-reteach-bound");
  });

  it("read-aloud is access: no hint charge, independence preserved", () => {
    const d = decideAdaptiveAction({ signal: "read_aloud", step: STEP, history: FRESH, prerequisiteAvailable: false });
    expect(d.action).toBe("access_read_aloud");
    expect(d.supportClass).toBe("access");
    expect(d.chargesHint).toBe(false);
    expect(d.structural).toBe(false);
    expect(d.evidenceEffect).toBe("access_only");
  });

  it("J5: a microphone failure or a timeout is uncertain, never a miss", () => {
    for (const signal of ["input_failure", "no_response_timeout"] as const) {
      const d = decideAdaptiveAction({ signal, step: STEP, history: FRESH, prerequisiteAvailable: false });
      expect(d.action).toBe("response_mode_change");
      expect(d.evidenceEffect).toBe("uncertain");
      expect(d.supportClass).toBe("access");
    }
  });

  it("J1d: an unclear word is explained, not treated as a concept gap", () => {
    const d = decideAdaptiveAction({ signal: "term_unclear", term: "boundary", step: STEP, history: FRESH, prerequisiteAvailable: true });
    expect(d.action).toBe("clarify_term");
    expect(d.adultExplanation).toMatch(/not a concept gap/);
  });

  it("a worked example on a check item exposes the answer; try-with-me always counts as supported", () => {
    const check = { ...STEP, isCheck: true, hasAlternateExplanation: false, hasConcreteExample: false, hasDiagram: false, hasChunks: false };
    const worked = decideAdaptiveAction({ signal: "explain_again", step: check, history: FRESH, prerequisiteAvailable: false });
    expect(worked.action).toBe("worked_example");
    expect(worked.exposesAnswer).toBe(true);
    const guided = decideAdaptiveAction({ signal: "try_with_me", step: check, history: FRESH, prerequisiteAvailable: false });
    expect(guided.action).toBe("guided_practice");
    expect(guided.evidenceEffect).toBe("supported");
    expect(guided.exposesAnswer).toBe(true);
  });

  it("J9: 'I understand' requests a fresh check, never mastery; an exposed item is not reused", () => {
    const d = decideAdaptiveAction({ signal: "says_understands", step: STEP, history: FRESH, prerequisiteAvailable: false });
    expect(d.action).toBe("independent_check");
    expect(d.reasonCodes).toContain("self-report-is-not-evidence");
    const exposed = decideAdaptiveAction({
      signal: "ready_to_try",
      step: STEP,
      history: { ...FRESH, answerExposed: true },
      prerequisiteAvailable: false,
    });
    expect(exposed.action).toBe("independent_check");
    expect(exposed.structural).toBe(true);
    expect(exposed.reasonCodes).toContain("item-answer-exposed");
  });

  it("a first miss is a retry; a repeated miss with a misconception changes representation", () => {
    const first = decideAdaptiveAction({ signal: "incorrect_attempt", step: STEP, history: FRESH, prerequisiteAvailable: false });
    expect(first.action).toBe("continue");
    const second = decideAdaptiveAction({
      signal: "incorrect_attempt",
      misconceptionId: "membrane_wall_confusion",
      step: STEP,
      history: { ...FRESH, consecutiveIncorrect: 1 },
      prerequisiteAvailable: false,
    });
    expect(second.action).toBe("diagram_model");
    expect(second.reasonCodes).toContain("misconception:membrane_wall_confusion");
  });

  it("required accommodations are carried through every decision", () => {
    const d = decideAdaptiveAction({
      signal: "break_it_down",
      step: STEP,
      history: FRESH,
      prerequisiteAvailable: false,
      requiredAccommodations: ["read_aloud", "extended_time"],
    });
    expect(d.preservedAccommodations).toEqual(["extended_time", "read_aloud"]);
  });
});
