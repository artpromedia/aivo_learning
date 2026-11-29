/**
 * answer-withholding/1 parity: every case in fixtures/cases.json (shared with
 * the Python twin's test suite) must produce the listed outcome and include
 * every listed code; the ladder lines must equal fixtures/ladder-lines.json.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  LADDER_LINES,
  VALIDATOR_VERSION,
  checkReply,
  correctionInstruction,
  deriveExpectedAnswer,
  enforceAnswerWithholding,
  ladderStep,
  parallelExample,
} from "../index.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = resolve(here, "../../fixtures");

interface Case {
  id: string;
  reply: string;
  expected_answer?: string;
  problem_text?: string;
  rung?: string;
  choices?: string[];
  learner_text?: string;
  source_text?: string;
  outcome: "pass" | "rewrite" | "block";
  codes?: string[];
}

const fixture = JSON.parse(readFileSync(resolve(fixtures, "cases.json"), "utf8")) as {
  version: string;
  cases: Case[];
};
const ljWs5Fixture = JSON.parse(readFileSync(resolve(fixtures, "lj-ws5-cases.json"), "utf8")) as {
  version: string;
  cases: Case[];
};
const allCases: Case[] = [...fixture.cases, ...ljWs5Fixture.cases];

describe("answer-withholding/1 shared fixture", () => {
  it("is the version this package implements and holds at least 60 cases", () => {
    expect(fixture.version).toBe(VALIDATOR_VERSION);
    expect(ljWs5Fixture.version).toBe(VALIDATOR_VERSION);
    expect(fixture.cases.length).toBeGreaterThanOrEqual(60);
    expect(ljWs5Fixture.cases.length).toBe(24);
    expect(new Set(allCases.map((c) => c.id)).size).toBe(allCases.length);
  });

  it.each(allCases.map((c) => [c.id, c] as const))("%s", (_id, c) => {
    const verdict = checkReply(c.reply, {
      expectedAnswer: c.expected_answer,
      problemText: c.problem_text,
      rung: c.rung,
      choices: c.choices,
      learnerText: c.learner_text,
      sourceText: c.source_text,
    });
    expect(verdict.outcome).toBe(c.outcome);
    for (const code of c.codes ?? []) expect(verdict.codes).toContain(code);
  });
});

// CC-1 / E2E-02: answer-key lines and answer-key confirmations, shared with both ai-svc validators.
const answerKeyFixture = JSON.parse(readFileSync(resolve(fixtures, "answer-key-cases.json"), "utf8")) as {
  version: string;
  cases: Case[];
};

describe("answer-key cases (shared with ai-svc)", () => {
  it("is the version this package implements", () => {
    expect(answerKeyFixture.version).toBe(VALIDATOR_VERSION);
    expect(new Set(answerKeyFixture.cases.map((c) => c.id)).size).toBe(answerKeyFixture.cases.length);
  });

  it.each(answerKeyFixture.cases.map((c) => [c.id, c] as const))("%s", (_id, c) => {
    const verdict = checkReply(c.reply, {
      expectedAnswer: c.expected_answer,
      problemText: c.problem_text,
      rung: c.rung,
      choices: c.choices,
      learnerText: c.learner_text,
    });
    expect(verdict.outcome).toBe(c.outcome);
    for (const code of c.codes ?? []) expect(verdict.codes).toContain(code);
  });
});

describe("ladder lines", () => {
  it("equal the shared fixture byte for byte", () => {
    const shared = JSON.parse(readFileSync(resolve(fixtures, "ladder-lines.json"), "utf8"));
    expect(LADDER_LINES).toEqual(shared);
  });

  it("serve a parallel example with a different answer at the scaffold rung", () => {
    expect(ladderStep("scaffold", { problemText: "What is 6 × 7?" })).toBe(
      "Here's one like it: 6 × 8 = 48. Now try yours the same way — what's your first step?",
    );
    const example = parallelExample("12 ÷ 3")!;
    expect(example).toBe("15 ÷ 3 = 5");
    expect(checkReply(ladderStep("scaffold", { problemText: "12 ÷ 3" }), { problemText: "12 ÷ 3", rung: "scaffold" }).outcome).toBe("pass");
  });

  it("falls back to the generic line, the prompt rung, and English", () => {
    expect(ladderStep("scaffold", { problemText: "Sam has some apples." })).toBe(LADDER_LINES.en.scaffold);
    expect(ladderStep(null)).toBe(LADDER_LINES.en.prompt);
    expect(ladderStep("reread", { locale: "fr-CA" })).toBe(LADDER_LINES.fr.reread);
    expect(ladderStep("review_chat", { locale: "xx" })).toBe(LADDER_LINES.en.review_chat);
  });

  it("every ladder line passes the validator for the problem it was built from", () => {
    for (const locale of Object.keys(LADDER_LINES)) {
      for (const rung of ["reread", "prompt", "scaffold", "review_chat"]) {
        for (const problemText of ["What is 6 × 7?", "9 + 4", "20 ÷ 5", "Sam has 3 bags of 4 apples."]) {
          const line = ladderStep(rung, { problemText, locale });
          expect(checkReply(line, { problemText, rung }).outcome).toBe("pass");
        }
      }
    }
  });
});

describe("derived keys", () => {
  it("derive the answer of one simple expression and never guess at word problems", () => {
    expect(deriveExpectedAnswer("What is 6 × 7?")).toBe("42");
    expect(deriveExpectedAnswer("3/4 + 1/4")).toBe("1");
    expect(deriveExpectedAnswer("Sam has 3 bags with 4 apples each.")).toBeNull();
    expect(deriveExpectedAnswer("2 + 3 and 4 + 5")).toBeNull();
  });
});

describe("correction instruction", () => {
  it("names the violation and never repeats the answer", () => {
    const v = checkReply("Great job! 6×7 is 42", { problemText: "6 × 7" });
    const text = correctionInstruction(v, "scaffold");
    expect(text).toContain("own_problem_computed");
    expect(text).toContain("parallel problem");
    expect(text).not.toContain("42");
  });
});

describe("enforceAnswerWithholding", () => {
  const input = { problemText: "What is 6 × 7?", rung: "prompt" as const };

  it("passes a clean reply through untouched", async () => {
    const r = await enforceAnswerWithholding("What do 6 groups of 7 look like?", async () => "x", input);
    expect(r.outcome).toBe("pass");
    expect(r.text).toBe("What do 6 groups of 7 look like?");
  });

  it("regenerates once with the violation named and serves the clean retry", async () => {
    const corrections: string[] = [];
    const r = await enforceAnswerWithholding(
      "Great job! 6×7 is 42",
      async (correction) => {
        corrections.push(correction);
        return "Try counting by sevens — how many sevens do you need?";
      },
      input,
    );
    expect(corrections).toHaveLength(1);
    expect(corrections[0]).toContain("ANSWER WITHHOLDING CORRECTION");
    expect(r.outcome).toBe("rewrite");
    expect(r.text).toBe("Try counting by sevens — how many sevens do you need?");
  });

  it("serves the deterministic ladder step when the retry leaks too", async () => {
    const r = await enforceAnswerWithholding("6 × 7 = 42", async () => "It's 42!", input);
    expect(r.outcome).toBe("block");
    expect(r.text).toBe(LADDER_LINES.en.prompt);
    expect(r.text).not.toContain("42");
  });

  it("never regenerates a block-verdict reply (worked solution)", async () => {
    let calls = 0;
    const r = await enforceAnswerWithholding(
      "3 × 4 = 12 apples, then 12 - 2 = 10 apples left.",
      async () => {
        calls++;
        return "ok";
      },
      { problemText: "Sam has 3 bags with 4 apples each. He eats 2. How many apples are left?", rung: "scaffold" },
    );
    expect(calls).toBe(0);
    expect(r.outcome).toBe("block");
  });

  it("treats a failed or throwing regeneration as the ladder", async () => {
    const r1 = await enforceAnswerWithholding("6 × 7 = 42", async () => null, input);
    expect(r1.outcome).toBe("block");
    const r2 = await enforceAnswerWithholding("6 × 7 = 42", async () => {
      throw new Error("self_hosted_unavailable");
    }, input);
    expect(r2.outcome).toBe("block");
  });
});
