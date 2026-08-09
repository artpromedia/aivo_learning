/**
 * Two-skips early stop (design `Baseline Warm-up.dc.html`, stop rules):
 *
 *   "Stop rules: bank exhausted, or two skips in a row = we have what we need
 *    at this level."
 *
 * The rule exists because ADR 0009 §4 forbids reading a skip as a wrong
 * answer. If a skip cannot lower θ, then continuing to serve items after two
 * consecutive skips only burns the learner's patience for no measurement — so
 * the run ends, and it ends with a DISTINCT `earlyDone` completion state
 * ("That's plenty — thank you!") rather than the ordinary "that's all we
 * need" copy.
 */
import { describe, expect, it } from "vitest";
import {
  SKIP_STREAK_STOP,
  initBaseline,
  recordResponse,
  recordSkip,
  shouldStop,
  trailingSkipStreak,
  type BaselineItem,
  type BaselineState,
} from "../index";

const item = (id: string, difficulty = 0): BaselineItem => ({
  id,
  skillId: `math.${id}`,
  difficulty,
  modalities: ["visual"],
  lightReading: true,
  subjectId: "math",
});

const BANK: BaselineItem[] = [
  item("m1"), item("m2"), item("m3"), item("m4"), item("m5"), item("m6"), item("m7"),
];

const byId = (id: string) => BANK.find((i) => i.id === id)!;

function skip(state: BaselineState, id: string): BaselineState {
  return recordSkip({ state, item: byId(id) });
}
function answer(state: BaselineState, id: string, correct = true): BaselineState {
  return recordResponse({
    state,
    item: byId(id),
    response: { itemId: id, correct, responseTimeMs: 1200 },
  });
}

describe("trailingSkipStreak", () => {
  it("counts only the trailing run of skips", () => {
    let s = initBaseline();
    expect(trailingSkipStreak(s)).toBe(0);
    s = skip(s, "m1");
    expect(trailingSkipStreak(s)).toBe(1);
    s = skip(s, "m2");
    expect(trailingSkipStreak(s)).toBe(2);
    // An answer breaks the streak — unlike the frustration read, which looks
    // past skips, this one is about the skips themselves.
    s = answer(s, "m3");
    expect(trailingSkipStreak(s)).toBe(0);
  });
});

describe("two-skips early stop", () => {
  it("stops on two skips in a row, before the MIN_ITEMS floor", () => {
    let s = initBaseline();
    s = skip(s, "m1");
    const afterOne = shouldStop(s);
    expect(afterOne.stop).toBe(false);
    expect(afterOne.skipStreak).toBe(1);
    expect(afterOne.earlyDone).toBe(false);

    s = skip(s, "m2");
    const afterTwo = shouldStop(s);
    expect(afterTwo.stop).toBe(true);
    expect(afterTwo.reason).toBe("skip_streak");
    expect(afterTwo.skipStreak).toBe(SKIP_STREAK_STOP);
    // The distinct completion state the runner renders as
    // "That's plenty — thank you!".
    expect(afterTwo.earlyDone).toBe(true);
  });

  it("does NOT stop on skip → answer → skip (the streak is broken)", () => {
    let s = initBaseline();
    s = skip(s, "m1");
    s = answer(s, "m2");
    s = skip(s, "m3");
    const d = shouldStop(s);
    expect(d.stop).toBe(false);
    expect(d.reason).toBe("min_items_pending");
    expect(d.skipStreak).toBe(1);
    expect(d.earlyDone).toBe(false);
  });

  it("keeps skipping non-consecutively out of the early stop entirely", () => {
    let s = initBaseline();
    s = skip(s, "m1");
    s = answer(s, "m2");
    s = skip(s, "m3");
    s = answer(s, "m4");
    s = skip(s, "m5");
    expect(shouldStop(s).stop).toBe(false);
    expect(shouldStop(s).earlyDone).toBe(false);
  });
});

describe("bank exhaustion", () => {
  it("stops when the level has nothing left to serve, before MIN_ITEMS", () => {
    let s = initBaseline();
    s = answer(s, "m1");
    s = answer(s, "m2");
    const d = shouldStop(s, { bankExhausted: true });
    expect(d.stop).toBe(true);
    expect(d.reason).toBe("bank_exhausted");
    // Exhaustion is the ORDINARY end of the run — the learner did not opt
    // out, so it must not borrow the "that's plenty" copy.
    expect(d.earlyDone).toBe(false);
  });

  it("is not early-done and does not fire while items remain", () => {
    let s = initBaseline();
    s = answer(s, "m1");
    expect(shouldStop(s, { bankExhausted: false }).reason).toBe("min_items_pending");
  });
});

describe("existing stop reasons stay non-early", () => {
  it("MAX_ITEMS and SE stops report earlyDone false", () => {
    let maxed = initBaseline();
    for (let i = 0; i < 20; i++) {
      maxed = {
        ...maxed,
        administered: [...maxed.administered, { itemId: `x${i}`, correct: true, responseTimeMs: 900 }],
      };
    }
    const capped = shouldStop(maxed);
    expect(capped.reason).toBe("max_items");
    expect(capped.earlyDone).toBe(false);

    let converged = initBaseline();
    for (let i = 0; i < 6; i++) {
      converged = {
        ...converged,
        administered: [
          ...converged.administered,
          { itemId: `y${i}`, correct: true, responseTimeMs: 900 },
        ],
      };
    }
    converged = { ...converged, infoSum: 10 };
    const done = shouldStop(converged);
    expect(done.reason).toBe("se_below_threshold");
    expect(done.earlyDone).toBe(false);
  });

  it("MAX_ITEMS still wins over a trailing skip streak (the run is over either way)", () => {
    let s = initBaseline();
    for (let i = 0; i < 18; i++) {
      s = {
        ...s,
        administered: [...s.administered, { itemId: `z${i}`, correct: true, responseTimeMs: 900 }],
      };
    }
    s = skip(s, "m1");
    s = skip(s, "m2");
    expect(shouldStop(s).reason).toBe("max_items");
  });
});
