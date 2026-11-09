/**
 * Explicit-skip semantics (ADR 0009 §4): a skip is a self-regulation move,
 * never a wrong answer. It must carry ZERO measurement effect everywhere the
 * engine reads responses, while still consuming the serving.
 */
import { describe, expect, it } from "vitest";
import {
  assessFrustration,
  buildLearningProfile,
  estimateSubjectThetas,
  finalize,
  initBaseline,
  pickNextItem,
  pickRetestItems,
  recordResponse,
  recordSkip,
  replayThetaTrajectory,
  type BaselineItem,
  type BaselineState,
} from "../index";

const item = (id: string, difficulty = 0, subjectId = "math"): BaselineItem => ({
  id,
  skillId: `${subjectId}.${id}`,
  difficulty,
  modalities: ["visual"],
  lightReading: false,
  subjectId,
});

const BANK: BaselineItem[] = [
  item("m1", -1), item("m2", 0), item("m3", 1), item("m4", 0.5), item("m5", -0.5),
  item("r1", -1, "reading"), item("r2", 0, "reading"), item("r3", 1, "reading"), item("r4", 0.5, "reading"),
];

function answered(state: BaselineState, id: string, correct: boolean): BaselineState {
  return recordResponse({
    state,
    item: BANK.find((i) => i.id === id)!,
    response: { itemId: id, correct, responseTimeMs: 1000 },
  });
}

describe("recordSkip", () => {
  it("leaves θ, information, and skill coverage untouched", () => {
    let state = initBaseline();
    state = answered(state, "m1", true);
    const theta = state.theta;
    const info = state.infoSum;
    const covered = new Set(state.coveredSkills);

    state = recordSkip({ state, item: BANK.find((i) => i.id === "m2")! });
    expect(state.theta).toBe(theta);
    expect(state.infoSum).toBe(info);
    expect(state.coveredSkills).toEqual(covered);
    expect(state.administered.at(-1)).toMatchObject({ itemId: "m2", skipped: true });
  });

  it("consumes the serving — the selector never re-serves a skipped item", () => {
    let state = initBaseline();
    state = recordSkip({ state, item: BANK.find((i) => i.id === "m2")! });
    for (let i = 0; i < BANK.length; i++) {
      const next = pickNextItem(state, BANK);
      if (!next) break;
      expect(next.id).not.toBe("m2");
      state = recordSkip({ state, item: next });
    }
  });
});

describe("skip exclusion across consumers", () => {
  it("frustration streaks look past skips (a skip is not struggle)", () => {
    let state = initBaseline();
    state = answered(state, "m1", true);
    state = recordSkip({ state, item: BANK.find((i) => i.id === "m2")! });
    state = recordSkip({ state, item: BANK.find((i) => i.id === "m3")! });
    expect(assessFrustration(state).struggleStreak).toBe(0);
  });

  it("subject θs, retest pool, profile, finalize, and replay all exclude skips", () => {
    let state = initBaseline();
    state = answered(state, "m1", true);
    state = answered(state, "m2", true);
    state = answered(state, "m3", true);
    state = answered(state, "m4", true);
    state = recordSkip({ state, item: BANK.find((i) => i.id === "r1")! });
    state = recordSkip({ state, item: BANK.find((i) => i.id === "r2")! });

    // Subject θ: reading has only skips → no reading estimate is minted.
    const thetas = estimateSubjectThetas(state, BANK, { minItems: 1 });
    expect(thetas.math).toBeDefined();
    expect(thetas.reading).toBeUndefined();

    // Retest: skipped ≠ missed — nothing to re-serve with support.
    expect(pickRetestItems(state, BANK)).toEqual([]);

    // Profile accuracy/modality read scored responses only.
    const profile = buildLearningProfile(state, BANK);
    const visual = profile.modalityFit.find((m) => m.modality === "visual");
    expect(visual?.n).toBe(4);
    expect(visual?.accuracy).toBe(1);

    // Finalize separates scored volume from skips.
    const result = finalize(state, BANK);
    expect(result.itemsAdministered).toBe(4);
    expect(result.itemsSkipped).toBe(2);

    // Replay reconstructs the live trajectory — skips never moved θ.
    const replay = replayThetaTrajectory(state.administered, BANK);
    expect(replay).toHaveLength(4);
    expect(replay.map((r) => r.itemId)).toEqual(["m1", "m2", "m3", "m4"]);
  });
});
