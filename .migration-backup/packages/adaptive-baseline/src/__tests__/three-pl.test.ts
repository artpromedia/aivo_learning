/**
 * GL-A5-3 — the stored 3-PL guessing parameter is finally USED.
 *
 * The item bank has always authored `IrtParams.c` and the engine ignored
 * it, which systematically overestimates θ for low-ability learners: a
 * guessed-right answer was credited as ability. These tests pin the
 * correction and prove the 2-PL path is byte-identical when c is absent.
 */
import { describe, expect, it } from "vitest";
import {
  initBaseline,
  itemInformation,
  itemProbability,
  recordResponse,
  type BaselineItem,
} from "../index.js";

function item(over: Partial<BaselineItem> = {}): BaselineItem {
  return {
    id: "i1",
    skillId: "s1",
    difficulty: 0,
    modalities: ["visual"],
    lightReading: true,
    ...over,
  };
}

describe("3-PL probability", () => {
  it("floors at c for a learner far below the item", () => {
    const guessable = item({ difficulty: 3, guessing: 0.25 });
    // Deep below the item, P approaches the guessing floor, not 0.
    expect(itemProbability(-4, guessable)).toBeGreaterThan(0.24);
    expect(itemProbability(-4, guessable)).toBeLessThan(0.27);
    // Without c it approaches 0 — the old, over-confident answer.
    expect(itemProbability(-4, item({ difficulty: 3 }))).toBeLessThan(0.01);
  });

  it("still approaches 1 for a learner far above the item", () => {
    expect(itemProbability(5, item({ guessing: 0.25 }))).toBeGreaterThan(0.98);
  });

  it("is byte-identical to 2-PL when c is absent or zero", () => {
    for (const theta of [-2, -0.5, 0, 1.3, 3]) {
      const base = itemProbability(theta, item({ difficulty: 0.4, discrimination: 1.3 }));
      const explicitZero = itemProbability(
        theta,
        item({ difficulty: 0.4, discrimination: 1.3, guessing: 0 }),
      );
      expect(explicitZero).toBe(base);
    }
  });

  it("treats an out-of-range c as no guessing rather than degrading measurement", () => {
    const base = itemProbability(0, item());
    expect(itemProbability(0, item({ guessing: 0.9 }))).toBe(base);
    expect(itemProbability(0, item({ guessing: -0.2 }))).toBe(base);
    expect(itemProbability(0, item({ guessing: Number.NaN }))).toBe(base);
  });
});

describe("3-PL information", () => {
  it("a guessable item carries LESS information than the 2-PL formula claims", () => {
    const guessable = item({ guessing: 0.25 });
    const plain = item();
    expect(itemInformation(0, guessable)).toBeLessThan(itemInformation(0, plain));
  });

  it("matches 2-PL exactly when c is zero", () => {
    for (const theta of [-1, 0, 2]) {
      expect(itemInformation(theta, item({ guessing: 0 }))).toBe(
        itemInformation(theta, item()),
      );
    }
  });
});

describe("3-PL theta update", () => {
  it("credits a correct answer on a guessable item LESS than on a clean one", () => {
    const state = initBaseline();
    const guessable = item({ id: "g", guessing: 0.25 });
    const clean = item({ id: "c" });
    const afterGuessable = recordResponse({
      state,
      item: guessable,
      response: { itemId: "g", correct: true, responseTimeMs: 900 },
    });
    const afterClean = recordResponse({
      state,
      item: clean,
      response: { itemId: "c", correct: true, responseTimeMs: 900 },
    });
    // Guessing already explains part of the success, so it moves θ less —
    // exactly the low-ability overestimate the c-parameter existed to fix.
    expect(afterGuessable.theta).toBeLessThan(afterClean.theta);
    expect(afterGuessable.theta).toBeGreaterThan(state.theta);
  });

  it("leaves the 2-PL update unchanged when c is absent", () => {
    const state = initBaseline();
    const withZero = recordResponse({
      state,
      item: item({ guessing: 0 }),
      response: { itemId: "i1", correct: true, responseTimeMs: 900 },
    });
    const without = recordResponse({
      state,
      item: item(),
      response: { itemId: "i1", correct: true, responseTimeMs: 900 },
    });
    expect(withZero.theta).toBe(without.theta);
    expect(withZero.infoSum).toBe(without.infoSum);
  });

  it("a wrong answer on a guessable item is still evidence against ability", () => {
    const state = initBaseline();
    const after = recordResponse({
      state,
      item: item({ guessing: 0.25 }),
      response: { itemId: "i1", correct: false, responseTimeMs: 900 },
    });
    expect(after.theta).toBeLessThan(state.theta);
  });
});
