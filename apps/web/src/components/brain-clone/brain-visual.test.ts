/** J4: the brain's look comes from brain-svc visual_identity, not the learner id. */
import { describe, it, expect } from "vitest";
import { signatureForBrain, signatureForLearner } from "./brain-visual";

describe("signatureForBrain", () => {
  it("uses brain-svc visual_identity hues and pulse", () => {
    const sig = signatureForBrain("learner-1", {
      primaryHue: "#10B981",
      secondaryHues: ["#7C3AED", "#F59E0B"],
      pulseRate: 1.0,
    });
    expect(sig.primaryHue).toBe(160);
    expect(sig.accentHues).toEqual([262, 38]);
    expect(sig.pulseMs).toBe(3400);
  });
  it("two learners with the same evidence look the same; the id no longer decides", () => {
    const vi = { primaryHue: "#7C3AED", secondaryHues: [], pulseRate: 1.2 };
    expect(signatureForBrain("a", vi).primaryHue).toBe(signatureForBrain("b", vi).primaryHue);
  });
  it("falls back to the learner signature before a brain exists", () => {
    expect(signatureForBrain("learner-1", undefined)).toEqual(signatureForLearner("learner-1"));
    expect(signatureForBrain("learner-1", { primaryHue: "bad", secondaryHues: [], pulseRate: null })).toEqual(
      signatureForLearner("learner-1"),
    );
  });
});
