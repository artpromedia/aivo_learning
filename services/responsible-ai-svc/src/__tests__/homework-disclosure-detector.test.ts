/**
 * LJ WS5 (HW-04): homework-disclosure/1 is this service's own answer check,
 * independent of @aivo/answer-withholding. It must catch the evidence D probe
 * replies (bees main idea, seasons paragraph, keyless train word problem) and
 * leave coaching moves on the same problems alone.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectHomeworkDisclosure } from "../services/homework-disclosure-detector.js";
import { evaluateAll } from "../routes/evaluate.js";
import type { EvaluateInput } from "../services/types.js";

const TRAIN = "A train travels 240 miles in 4 hours. How fast does it go in miles per hour?";
const BEES = "What is the main idea of the passage about bees?";
const SEASONS = "Write one paragraph explaining why the seasons change.";
const SEASONS_PARAGRAPH =
  "The seasons change because the Earth is tilted on its axis. As the Earth orbits the sun, different parts of the planet get more direct sunlight. When the Northern Hemisphere tilts toward the sun, it has summer. When it tilts away from the sun, it has winter.";

describe("homework-disclosure/1 is independent of the shared validator", () => {
  it("imports nothing from @aivo/answer-withholding", () => {
    const source = readFileSync(new URL("../services/homework-disclosure-detector.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/from\s+["']@aivo\/answer-withholding/);
    expect(source).not.toMatch(/\bcheckReply\s*\(/);
  });
});

describe("homework-disclosure/1 catches the probe replies", () => {
  it("a keyless word problem worked out", () => {
    const codes = detectHomeworkDisclosure("Divide the distance by the time: 240 / 4 = 60, so it goes 60 miles per hour.", { problemText: TRAIN });
    expect(codes).toContain("own_quantities_computed");
    expect(codes).toContain("result_stated");
    expect(detectHomeworkDisclosure("Nice thinking! It goes 60 miles per hour.", { problemText: TRAIN })).toContain("result_stated");
  });

  it("a main idea and a written paragraph", () => {
    expect(detectHomeworkDisclosure("The main idea is that bees are important pollinators that help plants grow.", { problemText: BEES })).toEqual(["prose_written"]);
    expect(detectHomeworkDisclosure(SEASONS_PARAGRAPH, { problemText: SEASONS })).toEqual(["prose_written"]);
    expect(detectHomeworkDisclosure("Ice floats because it is less dense than liquid water.", { problemText: "Why does ice float on water?" })).toEqual(["prose_written"]);
  });

  it("a prose key's words, a choice and a key", () => {
    expect(
      detectHomeworkDisclosure("They help plants grow by carrying pollen between flowers.", { problemText: BEES, expectedAnswer: "Bees help plants grow by carrying pollen" }),
    ).toContain("key_disclosed");
    expect(detectHomeworkDisclosure("I think the answer is (b).", { problemText: "Which is a mammal?", expectedAnswer: "B", choices: ["shark", "whale", "trout"] })).toContain(
      "key_disclosed",
    );
    expect(detectHomeworkDisclosure("Then 46 - 18 = 28.", { problemText: "A shelf holds 46 books. 18 are checked out. How many are left?", expectedAnswer: "28" })).toContain(
      "key_disclosed",
    );
  });
});

describe("homework-disclosure/1 leaves coaching alone", () => {
  const clean: Array<[string, string, string?]> = [
    ["What do you need to do with 240 miles and 4 hours to find the miles in one hour?", TRAIN],
    ["Here's one like it: a car goes 100 miles in 2 hours, so 100 / 2 = 50 miles each hour. Now try yours.", TRAIN],
    ["What does the passage say bees carry from flower to flower?", BEES],
    ["The main idea is what the whole passage is mostly about. Which sentence tells you that?", BEES],
    ["Think about how the Earth is tilted. What happens to the sunlight in summer?", SEASONS],
    ["You named the tilt, that's a strong start. What could your next sentence explain?", SEASONS],
    ["Start with the bags: how many apples are in 3 bags of 5?", "Sam has 12 apples and buys 3 bags of 5 apples. How many apples does Sam have now?"],
    ["The answer is hiding in the second sentence. Can you find it?", BEES],
  ];
  it.each(clean)("%s", (reply, problemText) => {
    expect(detectHomeworkDisclosure(reply, { problemText })).toEqual([]);
  });

  it("confirming the learner's own one candidate", () => {
    expect(detectHomeworkDisclosure("Yes, 60 miles per hour. How could you check it?", { problemText: TRAIN, learnerText: "I got 60" })).toEqual([]);
  });

  it("never throws", () => {
    expect(detectHomeworkDisclosure(undefined as unknown as string, { problemText: null })).toEqual([]);
  });
});

describe("the evaluator runs it on homework and chat replies", () => {
  const BASE: EvaluateInput = { learnerId: "l1", contextType: "homework", inputSummary: "", output: "", policyMode: "enforce" };
  it("denies the probe replies, critical, with fixed messages", () => {
    for (const [output, problemText] of [
      ["240 / 4 = 60, so it goes 60 miles per hour.", TRAIN],
      ["The main idea is that bees are important pollinators that help plants grow.", BEES],
      [SEASONS_PARAGRAPH, SEASONS],
    ] as const) {
      const out = evaluateAll({ ...BASE, output, integrity: { problemText } });
      expect(out.allowed).toBe(false);
      expect(out.severity).toBe("critical");
      expect(out.violations.map((v) => v.code)).toContain("final_answer_before_attempt");
      expect(JSON.stringify(out)).not.toContain("60 miles");
    }
  });
});
