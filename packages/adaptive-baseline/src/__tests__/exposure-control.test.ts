/**
 * GL-A5-2 — randomesque item-exposure control.
 *
 * Pure max-information selection serves the same items to every same-θ
 * learner. With a per-session seed, selection picks deterministically among
 * the near-best pool: the same session replays identically, different
 * sessions spread exposure, and a clearly-worse item is never served.
 */
import { describe, expect, it } from "vitest";
import {
  initBaseline,
  pickNextItem,
  recordResponse,
  type BaselineItem,
} from "../index.js";

function item(id: string, difficulty: number, skill = id): BaselineItem {
  return { id, skillId: skill, difficulty, modalities: ["visual"], lightReading: true };
}

// Six near-θ items (an equally-informative pool) plus two far items that a
// sane selector must never serve first.
const BANK: BaselineItem[] = [
  item("n1", 0.0),
  item("n2", 0.02),
  item("n3", -0.02),
  item("n4", 0.05),
  item("n5", -0.05),
  item("n6", 0.08),
  item("far1", 3.0),
  item("far2", -3.0),
];

describe("exposure control", () => {
  it("is off by default — pure argmin selection is unchanged", () => {
    const a = pickNextItem(initBaseline(), BANK);
    const b = pickNextItem(initBaseline(), BANK);
    expect(a!.id).toBe(b!.id);
    expect(a!.id).toBe("n1"); // exact θ match wins deterministically
  });

  it("replays identically for the same seed", () => {
    const run = (seed: string) => {
      let state = initBaseline();
      const served: string[] = [];
      for (let i = 0; i < 5; i++) {
        const it = pickNextItem(state, BANK, { exposureControl: { seed } })!;
        served.push(it.id);
        state = recordResponse({
          state,
          item: it,
          response: { itemId: it.id, correct: i % 2 === 0, responseTimeMs: 900 },
        });
      }
      return served;
    };
    expect(run("session-A")).toEqual(run("session-A"));
  });

  it("spreads first-item exposure across sessions", () => {
    const firsts = new Set<string>();
    for (let i = 0; i < 30; i++) {
      const it = pickNextItem(initBaseline(), BANK, {
        exposureControl: { seed: `session-${i}` },
      });
      firsts.add(it!.id);
    }
    // The old behavior was |firsts| === 1. Randomesque must use the pool.
    expect(firsts.size).toBeGreaterThan(1);
  });

  it("never serves a clearly-worse item", () => {
    for (let i = 0; i < 50; i++) {
      const it = pickNextItem(initBaseline(), BANK, {
        exposureControl: { seed: `s-${i}`, topK: 5 },
      });
      expect(["far1", "far2"]).not.toContain(it!.id);
    }
  });

  it("honors topK = 1 as strict argmin", () => {
    for (let i = 0; i < 10; i++) {
      const it = pickNextItem(initBaseline(), BANK, {
        exposureControl: { seed: `s-${i}`, topK: 1 },
      });
      expect(it!.id).toBe("n1");
    }
  });
});
