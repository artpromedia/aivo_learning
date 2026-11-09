/**
 * Access-barrier semantics (shared invariant 4): a barrier is never an
 * incorrect answer AND never an ability signal. Barrier records must carry
 * zero measurement effect everywhere the engine reads responses, must not
 * masquerade as the learner's own skip signal, and must be tallied
 * separately in the final result.
 */
import { describe, expect, it } from "vitest";
import {
  estimateSubjectThetas,
  finalize,
  initBaseline,
  pickNextItem,
  pickRetestItems,
  recordAccessBarrier,
  recordResponse,
  recordSkip,
  replayThetaTrajectory,
  trailingSkipStreak,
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
  item("r1", -1, "reading"), item("r2", 0, "reading"), item("r3", 1, "reading"),
];

function answered(state: BaselineState, id: string, correct: boolean): BaselineState {
  return recordResponse({
    state,
    item: BANK.find((i) => i.id === id)!,
    response: { itemId: id, correct, responseTimeMs: 1000 },
  });
}

function barrier(state: BaselineState, id: string): BaselineState {
  return recordAccessBarrier({
    state,
    item: BANK.find((i) => i.id === id)!,
    barrierKind: "device-failure",
    responseTimeMs: 500,
  });
}

describe("recordAccessBarrier", () => {
  it("leaves θ, information, and skill coverage untouched", () => {
    let state = initBaseline();
    state = answered(state, "m1", true);
    const theta = state.theta;
    const info = state.infoSum;
    const covered = new Set(state.coveredSkills);
    state = barrier(state, "m2");
    expect(state.theta).toBe(theta);
    expect(state.infoSum).toBe(info);
    expect(state.coveredSkills).toEqual(covered);
  });

  it("consumes the serving (never re-served) and is flagged distinctly", () => {
    let state = initBaseline();
    state = barrier(state, "m2");
    const record = state.administered.at(-1)!;
    expect(record.skipped).toBe(true);
    expect(record.accessBarrier).toBe(true);
    expect(record.barrierKind).toBe("device-failure");
    const next = pickNextItem(state, BANK);
    expect(next?.id).not.toBe("m2");
  });

  it("is excluded from θ replay and subject θs like a skip", () => {
    let state = initBaseline();
    state = answered(state, "m1", true);
    state = barrier(state, "m2");
    state = answered(state, "m3", false);
    const withBarrier = replayThetaTrajectory(state.administered, BANK);
    const clean = replayThetaTrajectory(
      state.administered.filter((r) => !r.accessBarrier),
      BANK,
    );
    expect(withBarrier).toStrictEqual(clean);
    const thetas = estimateSubjectThetas(state, BANK);
    expect(Object.keys(thetas)).not.toContain("__barrier__");
  });

  it("never enters the supported-retest miss pool", () => {
    let state = initBaseline();
    state = answered(state, "m1", false);
    state = barrier(state, "m2");
    const retest = pickRetestItems(state, BANK);
    expect(retest.map((i) => i.id)).not.toContain("m2");
  });

  it("does not extend the learner's skip streak", () => {
    let state = initBaseline();
    state = recordSkip({ state, item: BANK.find((i) => i.id === "m1")! });
    state = barrier(state, "m2");
    // One learner skip + one barrier: the streak is still 1, not 2 — a
    // device failure must never trip the two-skips early stop.
    expect(trailingSkipStreak(state)).toBe(1);
  });

  it("does not reset the learner's skip streak either", () => {
    let state = initBaseline();
    state = recordSkip({ state, item: BANK.find((i) => i.id === "m1")! });
    state = barrier(state, "m2");
    state = recordSkip({ state, item: BANK.find((i) => i.id === "m3")! });
    // skip, barrier, skip → the learner's own signal is 2 consecutive skips.
    expect(trailingSkipStreak(state)).toBe(2);
  });

  it("is tallied as itemsBarrier, not itemsSkipped or itemsAdministered", () => {
    let state = initBaseline();
    state = answered(state, "m1", true);
    state = recordSkip({ state, item: BANK.find((i) => i.id === "m2")! });
    state = barrier(state, "m3");
    const result = finalize(state, BANK);
    expect(result.itemsAdministered).toBe(1);
    expect(result.itemsSkipped).toBe(1);
    expect(result.itemsBarrier).toBe(1);
  });
});
