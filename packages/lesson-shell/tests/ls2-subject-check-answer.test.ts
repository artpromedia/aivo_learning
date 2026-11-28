import { describe, expect, it } from "vitest";

import { projectStepForClient } from "../src/answer-key.js";
import { scoreAnswer } from "../src/score.js";
import type { Step } from "../src/types.js";

const step = {
  id: "s-frac",
  stage: "practice",
  kind: "guided",
  prompt: "What is 1/2 + 1/4?",
  hints: ["Use fourths."],
  subjectCheck: { kind: "math_equivalence", accept: ["3/4"], operands: ["1/2", "1/4"], operation: "add" },
} as unknown as Step;
const shell = { scoringMode: "standard" } as never;

describe("LS2 subject-native checker on /answer", () => {
  it("credits an equivalent typed answer", () => {
    const out = scoreAnswer({ step, shell, answer: { text: "0.75" }, priorAttempts: 0, hintsUsed: 0 });
    expect(out.result).toBe("correct");
    expect(out.masteryDelta).toBeGreaterThan(0);
  });

  it("names the misconception, lets the learner revise, and credits the revision", () => {
    const wrong = scoreAnswer({ step, shell, answer: { text: "2/6" }, priorAttempts: 0, hintsUsed: 0 });
    expect(wrong).toMatchObject({ result: "incorrect", advance: false, misconceptionId: "added_denominators" });
    expect(wrong.feedback).toMatch(/denominators/);
    expect(wrong.subjectCheck).toMatchObject({ outcome: "not_met", misconceptionCode: "added_denominators", revisable: true });
    expect(wrong.subjectCheck!.revisionPrompt).toMatch(/common denominator/);
    const revised = scoreAnswer({ step, shell, answer: { text: "3/4" }, priorAttempts: 1, hintsUsed: 0 });
    expect(revised.result).toBe("correct");
  });

  it("keeps the checker spec off the wire", () => {
    const client = projectStepForClient(step);
    expect(client.subjectResponseKind).toBe("math_equivalence");
    expect(client).not.toHaveProperty("subjectCheck");
    expect(JSON.stringify(client)).not.toContain("3/4");
  });
});
