/**
 * Phase 1 engine guarantees:
 *  - subject balancing: reading + math always reach the per-subject item
 *    floor within the 20-item budget (previously nothing guaranteed ANY
 *    subject crossed it, and per-subject placement silently vanished);
 *  - reachable stopping: placement-band stability ends the run once more
 *    items cannot change the decision, and the SE threshold is attainable;
 *  - the early-stop rules hold while core-subject coverage is pending.
 */
import { describe, it, expect } from "vitest";
import {
  initBaseline,
  pickNextItem,
  recordResponse,
  shouldStop,
  coreSubjectsCovered,
  estimateSubjectThetas,
  placementOffset,
  SUBJECT_THETA_MIN_ITEMS,
  type BaselineItem,
  type BaselineState,
  type SubjectBalanceOptions,
} from "../index.js";

const BOUNDARIES = [0.4, -0.3, -1.0];

function makeBank(): BaselineItem[] {
  const subjects = ["reading", "math", "science", "writing", "sel", "speech", "executive_function"];
  const difficulties = [-2, -1.2, -0.5, 0, 0.6, 1.4];
  const bank: BaselineItem[] = [];
  for (const s of subjects) {
    difficulties.forEach((difficulty, i) => {
      bank.push({
        id: `${s}-${i}`,
        skillId: `${s}.skill.${i}`,
        difficulty,
        modalities: ["visual"],
        lightReading: true,
        subjectId: s,
      });
    });
  }
  return bank;
}

const CORE_SB: SubjectBalanceOptions = {
  minItems: SUBJECT_THETA_MIN_ITEMS,
  coreSubjects: ["reading", "math"],
};

/** Drive a full run exactly the way the assessment-svc runner does. */
function simulateRun(bank: BaselineItem[], answer: (it: BaselineItem) => boolean) {
  let state = initBaseline();
  for (;;) {
    const stop = shouldStop(state, {
      placementBoundaries: BOUNDARIES,
      holdForSubjectCoverage: !coreSubjectsCovered(state, bank, CORE_SB),
    });
    if (stop.stop) return { state, stop };
    const item = pickNextItem(state, bank, { applyFrustrationCeiling: true, subjectBalance: CORE_SB });
    if (!item) return { state, stop };
    state = recordResponse({
      state,
      item,
      response: { itemId: item.id, correct: answer(item), responseTimeMs: 1200 },
    });
  }
}

function countsBySubject(state: BaselineState, bank: BaselineItem[]): Record<string, number> {
  const byId = new Map(bank.map((it) => [it.id, it]));
  const counts: Record<string, number> = {};
  for (const r of state.administered) {
    const s = byId.get(r.itemId)?.subjectId ?? "?";
    counts[s] = (counts[s] ?? 0) + 1;
  }
  return counts;
}

describe("subject-balanced selection", () => {
  it("a full run always gives reading and math their per-subject floor", () => {
    for (const answer of [
      () => true, // strong learner
      () => false, // struggling learner
      (it: BaselineItem) => it.difficulty < -0.5, // the canonical 2-grades-behind kid
    ]) {
      const bank = makeBank();
      const { state } = simulateRun(bank, answer);
      const counts = countsBySubject(state, bank);
      expect(counts["reading"] ?? 0).toBeGreaterThanOrEqual(SUBJECT_THETA_MIN_ITEMS);
      expect(counts["math"] ?? 0).toBeGreaterThanOrEqual(SUBJECT_THETA_MIN_ITEMS);
    }
  });

  it("per-subject thetas therefore exist for the cores after every run", () => {
    const bank = makeBank();
    const { state } = simulateRun(bank, (it) => it.difficulty < -0.5);
    const thetas = estimateSubjectThetas(state, bank);
    expect(thetas).toHaveProperty("reading");
    expect(thetas).toHaveProperty("math");
  });

  it("hard-gates selection to needy cores when the remaining budget is exactly what they need", () => {
    const bank = makeBank();
    // Administer 16 non-core items directly: remaining budget (4) == reading's
    // outstanding need (4, math exhausted below) → next pick MUST be reading.
    let state = initBaseline();
    const nonCore = bank.filter((it) => it.subjectId !== "reading" && it.subjectId !== "math").slice(0, 16);
    for (const it of nonCore) {
      state = recordResponse({ state, item: it, response: { itemId: it.id, correct: true, responseTimeMs: 800 } });
    }
    const mathless = bank.filter((it) => it.subjectId !== "math");
    const pick = pickNextItem(state, mathless, {
      subjectBalance: { minItems: 4, coreSubjects: ["reading"], maxItems: 20 },
    });
    expect(pick?.subjectId).toBe("reading");
  });

  it("prefers under-covered cores even while the budget is loose", () => {
    const bank = makeBank();
    const state = initBaseline();
    // All subjects tie on difficulty distance at θ=0; the core bonus decides.
    const pick = pickNextItem(state, bank, { subjectBalance: CORE_SB });
    expect(["reading", "math"]).toContain(pick?.subjectId);
  });
});

describe("stop rules", () => {
  const stableState = (theta: number, infoSum: number, n: number): BaselineState => ({
    theta,
    infoSum,
    administered: Array.from({ length: n }, (_, i) => ({
      itemId: `x${i}`,
      correct: false,
      responseTimeMs: 900,
    })),
    coveredSkills: new Set(),
    readingDifficulty: false,
  });

  it("stops on placement stability once θ±SE sits inside one band", () => {
    // θ=-2.0, SE=0.7 → [-2.7, -1.3] entirely below -1.0 → offset 3 both ends.
    const s = stableState(-2.0, 1 / (0.7 * 0.7), 8);
    const d = shouldStop(s, { placementBoundaries: BOUNDARIES });
    expect(d).toMatchObject({ stop: true, reason: "placement_stable" });
  });

  it("keeps asking while the interval straddles a boundary", () => {
    // θ=-0.9, SE=0.6 → [-1.5, -0.3] spans the -1.0 boundary.
    const s = stableState(-0.9, 1 / (0.6 * 0.6), 8);
    const d = shouldStop(s, { placementBoundaries: BOUNDARIES });
    expect(d.stop).toBe(false);
  });

  it("the SE threshold is reachable (info 4.1 → SE ≈ 0.494)", () => {
    const s = stableState(0.35, 4.1, 12);
    const d = shouldStop(s, { placementBoundaries: BOUNDARIES });
    expect(d).toMatchObject({ stop: true, reason: "se_below_threshold" });
  });

  it("early-stop is suppressed while core coverage is pending; the hard cap is not", () => {
    const held = shouldStop(stableState(-2.0, 4.0, 8), {
      placementBoundaries: BOUNDARIES,
      holdForSubjectCoverage: true,
    });
    expect(held.stop).toBe(false);
    const capped = shouldStop(stableState(-2.0, 4.0, 20), {
      placementBoundaries: BOUNDARIES,
      holdForSubjectCoverage: true,
    });
    expect(capped).toMatchObject({ stop: true, reason: "max_items" });
  });

  it("placementOffset matches the delivery-level tiers", () => {
    expect(placementOffset(0.5, BOUNDARIES)).toBe(0);
    expect(placementOffset(0.0, BOUNDARIES)).toBe(1);
    expect(placementOffset(-0.6, BOUNDARIES)).toBe(2);
    expect(placementOffset(-1.4, BOUNDARIES)).toBe(3);
  });
});

describe("coreSubjectsCovered", () => {
  it("treats an exhausted core subject as covered so it cannot burn the budget", () => {
    const tiny: BaselineItem[] = [
      { id: "r0", skillId: "r.0", difficulty: 0, modalities: ["visual"], lightReading: true, subjectId: "reading" },
      { id: "r1", skillId: "r.1", difficulty: 0.2, modalities: ["visual"], lightReading: true, subjectId: "reading" },
    ];
    let state = initBaseline();
    for (const it of tiny) {
      state = recordResponse({ state, item: it, response: { itemId: it.id, correct: true, responseTimeMs: 700 } });
    }
    expect(coreSubjectsCovered(state, tiny, { minItems: 4, coreSubjects: ["reading"] })).toBe(true);
  });
});
