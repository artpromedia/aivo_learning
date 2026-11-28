/**
 * LJ WS5 (HW-04): the prose layer and the keyless word-problem keys. The
 * thresholds, word lists, stems and keys are pinned to fixtures/prose-rules.json,
 * which the Python twin's suite reads too. Behaviour on whole replies is in
 * fixtures/cases.json (the `lj-ws5-*` cases).
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CODE_PROSE_ANSWER,
  PROSE_COACHING_OPENERS,
  PROSE_RULES,
  PROSE_STOPWORDS,
  checkReply,
  deriveExpectedAnswer,
  ladderStep,
  proseStem,
  wordProblemKeys,
} from "../index.js";

const here = dirname(fileURLToPath(import.meta.url));
const shared = JSON.parse(readFileSync(resolve(here, "../../fixtures/prose-rules.json"), "utf8")) as {
  thresholds: Record<string, number>;
  stopwords: string[];
  coachingOpeners: string[];
  stems: Record<string, string>;
  wordProblemKeys: Array<{ problem: string; keys: string[] }>;
};

describe("prose layer parity fixture", () => {
  it("uses the shared thresholds and word lists", () => {
    expect(PROSE_RULES).toEqual(shared.thresholds);
    expect([...PROSE_STOPWORDS].sort()).toEqual(shared.stopwords);
    expect([...PROSE_COACHING_OPENERS].sort()).toEqual(shared.coachingOpeners);
  });

  it("stems as the shared fixture says", () => {
    for (const [word, stem] of Object.entries(shared.stems)) expect(proseStem(word)).toBe(stem);
  });

  it("derives the shared word-problem keys", () => {
    for (const { problem, keys } of shared.wordProblemKeys) expect(wordProblemKeys(problem)).toEqual(keys);
  });
});

describe("keyless word problems", () => {
  const TRAIN = "A train travels 240 miles in 4 hours. How fast does it go in miles per hour?";

  it("are never a key for checking an answer", () => {
    expect(deriveExpectedAnswer(TRAIN)).toBeNull();
    expect(wordProblemKeys(TRAIN)).toEqual(["60"]);
  });

  it("every ladder line still passes on a word problem and a prose item", () => {
    for (const problemText of [TRAIN, "Write one paragraph explaining why the seasons change.", "What is the main idea of the passage about bees?"]) {
      for (const rung of ["reread", "prompt", "scaffold", "review_chat"]) {
        for (const locale of ["en", "es"]) {
          const line = ladderStep(rung, { problemText, locale });
          expect(checkReply(line, { problemText, rung }).outcome, `${rung}/${locale}: ${line}`).toBe("pass");
        }
      }
    }
  });
});

describe("prose answers", () => {
  it("a learner's own answer restated back is not a leak", () => {
    const verdict = checkReply("Yes: the main idea is that bees help plants grow by carrying pollen.", {
      problemText: "What is the main idea of the passage about bees?",
      learnerText: "I think the main idea is that bees help plants grow by carrying pollen",
    });
    expect(verdict.codes).not.toContain(CODE_PROSE_ANSWER);
  });

  it("a one-sentence reason for a why item is the answer", () => {
    const verdict = checkReply("Ice floats because it is less dense than water.", { problemText: "Why does ice float on water?" });
    expect(verdict.codes).toContain(CODE_PROSE_ANSWER);
  });
});
