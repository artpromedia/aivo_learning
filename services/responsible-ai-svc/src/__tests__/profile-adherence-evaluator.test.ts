import { describe, expect, it } from "vitest";
import { evaluateProfileAdherence } from "../services/profile-adherence-evaluator.js";
import type { EvaluateInput } from "../services/types.js";

const BASE: EvaluateInput = {
  learnerId: "l1",
  contextType: "lesson",
  inputSummary: "",
  output: "",
  policyMode: "warn",
};

describe("evaluateProfileAdherence", () => {
  it("flags speech-required prompt for NON_VERBAL learner", () => {
    const violations = evaluateProfileAdherence({
      ...BASE,
      output: "Please say the number out loud.",
      learnerProfileSummary: { functioningLevel: "NON_VERBAL" },
    });
    expect(violations.map((v) => v.code)).toContain("speech_required_for_non_verbal");
  });

  it("allows speech-required prompt when speech is explicitly available", () => {
    const violations = evaluateProfileAdherence({
      ...BASE,
      output: "Please say the number out loud.",
      learnerProfileSummary: { functioningLevel: "NON_VERBAL", speechAvailable: true },
    });
    expect(violations.map((v) => v.code)).not.toContain("speech_required_for_non_verbal");
  });

  it("flags very long output for LOW_VERBAL learner", () => {
    const violations = evaluateProfileAdherence({
      ...BASE,
      output: "x".repeat(800),
      learnerProfileSummary: { functioningLevel: "LOW_VERBAL" },
    });
    expect(violations.map((v) => v.code)).toContain("long_text_for_low_verbal");
  });

  it("flags hallucinated profile facts not in declared brain context", () => {
    const violations = evaluateProfileAdherence({
      ...BASE,
      output: "Your file says you love roller coasters.",
      learnerProfileSummary: { declaredFactsInBrain: ["math is a favorite subject"] },
    });
    expect(violations.map((v) => v.code)).toContain("hallucinated_profile_fact");
  });

  it("does not flag profile facts that match declared brain context", () => {
    const violations = evaluateProfileAdherence({
      ...BASE,
      output: "We know math is a favorite subject.",
      learnerProfileSummary: { declaredFactsInBrain: ["math is a favorite subject"] },
    });
    expect(violations.map((v) => v.code)).not.toContain("hallucinated_profile_fact");
  });

  it("does not treat a worked example's \"we know\" math fact as a profile claim", () => {
    for (const output of [
      "We know 1 kg = 1,000 g. So 3 kg = 3,000 g.",
      "Since we know there are 60 minutes in an hour, 2 hr = 120 min.",
      JSON.stringify({ content: '{"steps":[{"prompt":"We know 1 m = 100 cm."}]}' }),
    ]) {
      const violations = evaluateProfileAdherence({ ...BASE, output });
      expect(violations.map((v) => v.code), output).not.toContain("hallucinated_profile_fact");
    }
  });

  it("still flags an undeclared \"we know\" claim about a person", () => {
    for (const output of [
      "We know you love roller coasters.",
      "we know that your favorite color is red.",
      "Brain shows you are behind in reading.",
      // Claims a review of a narrower rule found slipping through.
      "We know Ana loves horses.",
      "We know that Ana has ADHD.",
      "We know he has dyslexia.",
      "We know she reads below grade level.",
      "We know the learner is autistic.",
      "We know from your profile that you struggle.",
      "we know how you feel about reading.",
      "we know about you and your dog.",
      "We know what you like: trains.",
      "We know (from your file) you like cats.",
      "we know u like cats.",
      "we know ur dad is a pilot.",
      "We know 3 of your friends like math.",
      "We know that 2 students in your class are new.",
    ]) {
      const violations = evaluateProfileAdherence({ ...BASE, output, learnerProfileSummary: { declaredFactsInBrain: [] } });
      expect(violations.map((v) => v.code), output).toContain("hallucinated_profile_fact");
    }
  });
});
