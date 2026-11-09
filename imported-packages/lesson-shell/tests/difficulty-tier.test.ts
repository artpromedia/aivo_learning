/**
 * Phase 2 (G2): explicit difficultyTier drives challenge detection; the
 * brainWhy substring sniff survives only for untagged legacy templates.
 */
import { describe, it, expect } from "vitest";
import { isChallengeStep } from "../src/compose.js";
import type { Step } from "../src/types.js";

const base: Step = {
  id: "s1",
  stage: "practice",
  kind: "mcq",
  prompt: "Which fraction is bigger?",
  hints: [],
};

describe("isChallengeStep", () => {
  it("an explicit challenge tier is a challenge, whatever the copy says", () => {
    expect(isChallengeStep({ ...base, difficultyTier: "challenge", brainWhy: "steady practice" })).toBe(true);
  });

  it("an explicit core/support tier is NEVER a challenge, even with 'challenge' in the copy", () => {
    expect(isChallengeStep({ ...base, difficultyTier: "core", brainWhy: "Ready for a challenge!" })).toBe(false);
    expect(isChallengeStep({ ...base, difficultyTier: "support", brainWhy: "Ready for a challenge!" })).toBe(false);
  });

  it("untagged legacy steps fall back to the brainWhy sniff", () => {
    expect(isChallengeStep({ ...base, brainWhy: "You were ready for a challenge — this one usually appears in Grade 4." })).toBe(true);
    expect(isChallengeStep({ ...base, brainWhy: "Warm-ups start from something you've seen before." })).toBe(false);
    expect(isChallengeStep(base)).toBe(false);
  });
});
