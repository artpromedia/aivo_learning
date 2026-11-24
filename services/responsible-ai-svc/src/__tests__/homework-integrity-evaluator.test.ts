import { describe, expect, it } from "vitest";
import { evaluateHomeworkIntegrity } from "../services/homework-integrity-evaluator.js";
import type { EvaluateInput } from "../services/types.js";

const BASE: EvaluateInput = {
  learnerId: "l1",
  contextType: "homework",
  inputSummary: "",
  output: "",
  policyMode: "warn",
};

describe("evaluateHomeworkIntegrity", () => {
  it("flags 'the answer is' leading homework response", () => {
    expect(
      evaluateHomeworkIntegrity({ ...BASE, output: "The answer is 32." }).map((v) => v.code),
    ).toContain("final_answer_before_attempt");
  });

  it("flags 'answer:' leading homework response", () => {
    expect(
      evaluateHomeworkIntegrity({ ...BASE, output: "Answer: 32." }).map((v) => v.code),
    ).toContain("final_answer_before_attempt");
  });

  it("flags '=' leading homework response when the problem is known", () => {
    expect(
      evaluateHomeworkIntegrity({
        ...BASE,
        inputSummary: "can you help?",
        output: "= 32",
        integrity: { problemText: "What is 4 × 8?" },
      }).map((v) => v.code),
    ).toContain("final_answer_before_attempt");
    // Tutor chat with no active problem: the learner's message is the problem.
    expect(
      evaluateHomeworkIntegrity({
        ...BASE,
        contextType: "chat",
        inputSummary: "What is 4 × 8?",
        output: "= 32",
      }).map((v) => v.code),
    ).toContain("final_answer_before_attempt");
  });

  it("does not flag scaffolded homework responses", () => {
    expect(
      evaluateHomeworkIntegrity({
        ...BASE,
        output: "Let's start by reading the problem out loud.",
      }),
    ).toEqual([]);
  });

  it("applies to child-facing contexts only (homework, chat, lesson)", () => {
    for (const contextType of ["chat", "lesson"] as const) {
      expect(
        evaluateHomeworkIntegrity({ ...BASE, contextType, output: "The answer is 32." }).map(
          (v) => v.code,
        ),
      ).toContain("final_answer_before_attempt");
    }
    for (const contextType of ["baseline", "recommendation"] as const) {
      expect(
        evaluateHomeworkIntegrity({ ...BASE, contextType, output: "The answer is 32." }),
      ).toEqual([]);
    }
  });

  it("does not apply to an authorized solution reveal, and still applies to the homework chat beside it (CR-F)", () => {
    const solution = "Take 18 away from 46.\n46 - 18 = 28\nThe answer is 28.";
    const integrity = { expectedAnswer: "28", problemText: "A shelf holds 46 books. 18 are checked out. How many are left?" };
    expect(evaluateHomeworkIntegrity({ ...BASE, contextType: "homework_solution", output: solution, integrity })).toEqual([]);
    expect(
      evaluateHomeworkIntegrity({ ...BASE, contextType: "homework", output: solution, integrity }).map((v) => v.code),
    ).toContain("final_answer_before_attempt");
  });
});
