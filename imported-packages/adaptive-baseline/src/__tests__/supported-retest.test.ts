/**
 * Dynamic assessment — supported retest primitives.
 *
 *  - `pickRetestItems` selects ONLY items the learner missed, ordered by
 *    proximity to the final θ, capped at `max` (default 4), deterministic;
 *  - `summarizeSupportedRetest` implements the ≥60% "the prompt helped"
 *    boost rule, including the empty / boundary cases;
 *  - neither primitive touches θ or the administered ledger (purity).
 */
import { describe, it, expect } from "vitest";
import {
  initBaseline,
  pickRetestItems,
  recordResponse,
  summarizeSupportedRetest,
  SUPPORTED_RETEST_MAX,
  type BaselineItem,
  type BaselineState,
  type SupportedRetestRecord,
} from "../index.js";

function mkItem(id: string, difficulty: number): BaselineItem {
  return {
    id,
    skillId: `skill.${id}`,
    difficulty,
    modalities: ["visual"],
    lightReading: true,
    subjectId: "math",
  };
}

/** State with a fixed θ and a scripted answer history (no engine updates). */
function stateWith(theta: number, answers: Array<{ id: string; correct: boolean }>): BaselineState {
  return {
    theta,
    infoSum: 4,
    administered: answers.map((a) => ({ itemId: a.id, correct: a.correct, responseTimeMs: 900 })),
    coveredSkills: new Set(answers.map((a) => `skill.${a.id}`)),
    readingDifficulty: false,
  };
}

describe("pickRetestItems", () => {
  const bank = [
    mkItem("a", -1.5),
    mkItem("b", -0.5),
    mkItem("c", 0.0),
    mkItem("d", 0.4),
    mkItem("e", 1.0),
    mkItem("f", 2.0),
  ];

  it("picks only missed items, nearest to the final θ first", () => {
    const state = stateWith(0.1, [
      { id: "a", correct: true },
      { id: "b", correct: false }, // gap 0.6
      { id: "c", correct: false }, // gap 0.1  ← nearest miss
      { id: "d", correct: true },
      { id: "e", correct: false }, // gap 0.9
      { id: "f", correct: false }, // gap 1.9
    ]);
    const picked = pickRetestItems(state, bank);
    expect(picked.map((it) => it.id)).toEqual(["c", "b", "e", "f"]);
    // Correctly-answered items never appear.
    expect(picked.some((it) => it.id === "a" || it.id === "d")).toBe(false);
  });

  it("caps at max (default 4) and honours an explicit max", () => {
    const state = stateWith(0, [
      { id: "a", correct: false },
      { id: "b", correct: false },
      { id: "c", correct: false },
      { id: "d", correct: false },
      { id: "e", correct: false },
      { id: "f", correct: false },
    ]);
    expect(pickRetestItems(state, bank)).toHaveLength(SUPPORTED_RETEST_MAX);
    expect(pickRetestItems(state, bank, 2).map((it) => it.id)).toEqual(["c", "d"]);
    expect(pickRetestItems(state, bank, 0)).toEqual([]);
  });

  it("returns [] when nothing was missed or nothing was administered", () => {
    expect(pickRetestItems(stateWith(0, []), bank)).toEqual([]);
    const allCorrect = stateWith(0, [
      { id: "a", correct: true },
      { id: "c", correct: true },
    ]);
    expect(pickRetestItems(allCorrect, bank)).toEqual([]);
  });

  it("skips missed responses whose item no longer exists in the bank", () => {
    const state = stateWith(0, [
      { id: "ghost", correct: false },
      { id: "c", correct: false },
    ]);
    expect(pickRetestItems(state, bank).map((it) => it.id)).toEqual(["c"]);
  });

  it("breaks equal-distance ties by bank order (deterministic)", () => {
    // Symmetric pair around θ=0.5 with binary-exact gaps of 0.25 each.
    const symBank = [mkItem("hi", 0.75), mkItem("lo", 0.25)];
    const state = stateWith(0.5, [
      { id: "lo", correct: false },
      { id: "hi", correct: false },
    ]);
    // |0.75-0.5| = |0.25-0.5| = 0.25 → bank order wins: "hi" first.
    expect(pickRetestItems(state, symBank).map((it) => it.id)).toEqual(["hi", "lo"]);
  });

  it("does not mutate the state (θ, ledger untouched)", () => {
    const state = stateWith(0.1, [
      { id: "b", correct: false },
      { id: "c", correct: false },
    ]);
    const thetaBefore = state.theta;
    const nBefore = state.administered.length;
    pickRetestItems(state, bank);
    expect(state.theta).toBe(thetaBefore);
    expect(state.administered).toHaveLength(nBefore);
  });

  it("retest candidacy reflects the θ produced by real engine updates", () => {
    // Drive the actual engine so θ moves, then confirm ordering tracks it.
    let state = initBaseline();
    const script: Array<{ id: string; correct: boolean }> = [
      { id: "a", correct: true },
      { id: "b", correct: true },
      { id: "c", correct: true },
      { id: "d", correct: false },
      { id: "e", correct: false },
      { id: "f", correct: false },
    ];
    for (const s of script) {
      const item = bank.find((it) => it.id === s.id)!;
      state = recordResponse({
        state,
        item,
        response: { itemId: s.id, correct: s.correct, responseTimeMs: 800 },
      });
    }
    const picked = pickRetestItems(state, bank, 3);
    expect(picked.map((it) => it.id)).toEqual(["d", "e", "f"]); // nearest→farthest above θ
  });
});

describe("summarizeSupportedRetest", () => {
  const rec = (itemId: string, ok: boolean): SupportedRetestRecord => ({
    itemId,
    correctWithSupport: ok,
    promptType: "hint",
  });

  it("computes attempted / helped and fires the boost at ≥60%", () => {
    // 3 of 4 = 75% → boost.
    const s = summarizeSupportedRetest([rec("a", true), rec("b", true), rec("c", true), rec("d", false)]);
    expect(s).toEqual({ attempted: 4, helped: 3, supportBoost: true });
  });

  it("boundary: exactly 60% boosts, below does not", () => {
    // 3/5 = 60% → boost.
    expect(
      summarizeSupportedRetest([rec("a", true), rec("b", true), rec("c", true), rec("d", false), rec("e", false)])
        .supportBoost,
    ).toBe(true);
    // 2/4 = 50% → no boost.
    expect(
      summarizeSupportedRetest([rec("a", true), rec("b", true), rec("c", false), rec("d", false)]).supportBoost,
    ).toBe(false);
  });

  it("empty retest pass never boosts", () => {
    expect(summarizeSupportedRetest([])).toEqual({ attempted: 0, helped: 0, supportBoost: false });
  });

  it("all-helped single item boosts (1/1 = 100%)", () => {
    expect(summarizeSupportedRetest([rec("a", true)]).supportBoost).toBe(true);
    expect(summarizeSupportedRetest([rec("a", false)]).supportBoost).toBe(false);
  });
});
