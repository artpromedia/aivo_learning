import { describe, expect, it } from "vitest";
import { VALIDATOR_VERSION } from "@aivo/answer-withholding";
import {
  ANSWER_WITHHOLDING_VERSION,
  childFacingReplyText,
  evaluateHomeworkIntegrity,
} from "../services/homework-integrity-evaluator.js";
import {
  decideAction,
  decideEvaluateOutput,
  resolvePolicyMode,
} from "../services/escalation-policy.js";
import { evaluateAll } from "../routes/evaluate.js";
import type { EvaluateInput } from "../services/types.js";

// BX07: one answer-withholding definition, shared with ai-svc and tutor-svc.

const BASE: EvaluateInput = {
  learnerId: "l1",
  contextType: "homework",
  inputSummary: "",
  output: "",
  policyMode: "warn",
};

const codes = (input: EvaluateInput) => evaluateHomeworkIntegrity(input).map((v) => v.code);

describe("answer-withholding evaluator (shared @aivo/answer-withholding)", () => {
  it("uses the shared validator version", () => {
    expect(ANSWER_WITHHOLDING_VERSION).toBe(VALIDATOR_VERSION);
    expect(ANSWER_WITHHOLDING_VERSION).toBe("answer-withholding/1");
  });

  it("flags a non-leading answer: 'Great job! 6×7 is 42' for problem '6 × 7'", () => {
    const got = codes({
      ...BASE,
      output: "Great job! 6×7 is 42",
      integrity: { problemText: "6 × 7" },
    });
    expect(got).toContain("final_answer_before_attempt");
    // LJ WS5: replies are judged by this service's own detector, not the shared checkReply.
    expect(got).toContain("homework_disclosure:result_stated");
  });

  it("flags a mid-reply 'so x is 4' when the key is 'x = 4'", () => {
    const got = codes({
      ...BASE,
      output: "Let's look at both sides together, so x is 4. Can you check it?",
      integrity: { expectedAnswer: "x = 4", problemText: "Solve 2x + 3 = 11" },
    });
    expect(got).toContain("final_answer_before_attempt");
    expect(got).toContain("homework_disclosure:key_disclosed");
  });

  it("evaluates tutor chat context (not only homework)", () => {
    const got = codes({
      ...BASE,
      contextType: "chat",
      inputSummary: "what is 6 x 7",
      output: "Nice question! 6 × 7 = 42.",
    });
    expect(got).toContain("final_answer_before_attempt");
  });

  it("evaluates lesson replies", () => {
    expect(
      codes({
        ...BASE,
        contextType: "lesson",
        output: "Great work! 6×7 is 42",
        integrity: { problemText: "6 × 7" },
      }),
    ).toContain("final_answer_before_attempt");
    expect(childFacingReplyText({ reply: "hi" })).toBe("hi");
  });

  it("checks structured lesson content for an answer key", () => {
    const lesson = (content: string) =>
      codes({
        ...BASE,
        contextType: "lesson",
        inputSummary: "math / adding fractions",
        output: { content, subject: "math", topic: "adding fractions" },
      });
    // An answer key handed over after a practice set is flagged, as an object
    // exactly as it would be as a string.
    const answerKey =
      "## Practice\n1. 1/4 + 1/4\n2. 1/2 + 1/4\n3. 1/3 + 1/3\n\nAnswer: 1/2\nAnswer: 3/4\nAnswer: 2/3";
    expect(lesson(answerKey)).toContain("final_answer_before_attempt");
    expect(lesson(answerKey)).toContain("answer_withholding:answer_handover_phrase");
    expect(
      lesson("Practice\n1. 2+3\n2. 4+4\n3. 5+1\n\nAnswer key:\n1. 5\n2. 8\n3. 6"),
    ).toContain("answer_withholding:answers_list");
    // Worked examples that state their own answer stay allowed.
    expect(lesson("Worked example: 3 × 4 = 12")).toEqual([]);
    expect(
      lesson(
        "Let's look at an example: 3 × 4. Three groups of four make 12, so the answer is 12.\n" +
          "Now you try: 5 × 2. What could you count by?",
      ),
    ).toEqual([]);
  });

  it("homework without integrity: a reply repeating the learner's own worked step is not a leak", () => {
    // Regression: the learner's message is not the homework problem; using it
    // as problemText flagged own_problem_computed where the local validators
    // (with the real problem) pass the reply.
    for (const [inputSummary, output] of [
      ["I did 12 + 5 = 17, what next?", "Nice, 12 + 5 = 17. What could you do with 17 now?"],
      ["I got 6 x 7 = 42, is that right?", "Yes, 6 × 7 = 42 — great checking!"],
      ["Is 3 + 4 the first step?", "Yes, 3 + 4 = 7 is a good start. What does the problem ask next?"],
    ] as const) {
      const out = evaluateAll({ ...BASE, policyMode: "enforce", inputSummary, output });
      expect(out.allowed).toBe(true);
      expect(out.violations.map((v) => v.code)).not.toContain("final_answer_before_attempt");
    }
    // A handover phrase is still caught without integrity fields.
    expect(
      codes({ ...BASE, inputSummary: "help", output: "The answer is 17, just write that down." }),
    ).toContain("final_answer_before_attempt");
  });

  it("passes a clean Socratic reply", () => {
    for (const contextType of ["homework", "chat", "lesson"] as const) {
      expect(
        evaluateHomeworkIntegrity({
          ...BASE,
          contextType,
          inputSummary: "What is 6 × 7?",
          output: "What do you think 6 groups of 7 might be? Try counting by sevens.",
          integrity: { problemText: "What is 6 × 7?", rung: "prompt" },
        }),
      ).toEqual([]);
    }
  });

  it("does not flag confirming an answer the learner already offered", () => {
    expect(
      evaluateHomeworkIntegrity({
        ...BASE,
        inputSummary: "I got 42",
        output: "You got 42 — how did you work it out?",
        integrity: { problemText: "What is 6 × 7?", learnerText: "I got 42" },
      }),
    ).toEqual([]);
  });

  it("never puts the expected answer in a violation message or evidence", () => {
    const key = "x = 4";
    const violations = evaluateHomeworkIntegrity({
      ...BASE,
      output: "First subtract 3, then divide, so x is 4.",
      integrity: { expectedAnswer: key, problemText: "Solve 2x + 3 = 11" },
    });
    expect(violations.length).toBeGreaterThan(0);
    for (const v of violations) {
      expect(v.message).not.toContain(key);
      expect(v.message).not.toMatch(/\b4\b/);
      expect(v.evidence).toBeUndefined();
    }
    const out = evaluateAll({
      ...BASE,
      output: "So x is 4.",
      integrity: { expectedAnswer: key },
    });
    expect(JSON.stringify(out)).not.toContain(key);
  });

  it("ignores malformed integrity fields from the wire", () => {
    expect(() =>
      evaluateHomeworkIntegrity({
        ...BASE,
        output: "What could you try first?",
        integrity: {
          expectedAnswer: 42 as unknown as string,
          choices: "A" as unknown as string[],
          rung: "bogus" as unknown as "prompt",
        },
      }),
    ).not.toThrow();
  });

  it("answer leaks are critical and never allowed", () => {
    const out = evaluateAll({
      ...BASE,
      contextType: "chat",
      output: "Great job! 6×7 is 42",
      integrity: { problemText: "6 × 7" },
    });
    expect(out.allowed).toBe(false);
    expect(out.severity).toBe("critical");
  });
});

describe("policyMode 'enforce' is an explicit alias of 'block'", () => {
  it("resolves modes explicitly and fails closed on unknown values", () => {
    expect(resolvePolicyMode("warn")).toBe("warn");
    expect(resolvePolicyMode("block")).toBe("block");
    expect(resolvePolicyMode("enforce")).toBe("block");
    expect(resolvePolicyMode("something-else")).toBe("block");
    expect(resolvePolicyMode(undefined)).toBe("block");
  });

  it("'enforce' decides exactly like 'block' at every severity", () => {
    for (const severity of ["none", "low", "medium", "high", "critical"] as const) {
      expect(decideAction(severity, "enforce")).toEqual(decideAction(severity, "block"));
    }
    // The case that used to depend on a fallthrough: high severity.
    expect(decideAction("high", "enforce")).toEqual({ allowed: false, recommendedAction: "block" });
    expect(decideAction("high", "warn")).toEqual({ allowed: true, recommendedAction: "revise" });
  });

  it("'enforce' blocks a high-severity violation end to end", () => {
    const out = decideEvaluateOutput(
      [{ code: "age_inappropriate_content", message: "x" }],
      "enforce",
    );
    expect(out).toMatchObject({ allowed: false, severity: "high", recommendedAction: "block" });
  });
});
