import { describe, expect, it } from "vitest";
import {
  applyAnswer,
  endBreak,
  initShellState,
  isResumable,
  pauseForExit,
  recordHint,
  resumeShell,
  startBreak,
  tickClock,
} from "../src/machine.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import type { LessonShellState } from "../src/types.js";

const lesson = NOVA_TEMPLATES[0].lesson;
const T0 = new Date("2026-07-01T10:00:00.000Z");

function at(minutes: number): Date {
  return new Date(T0.getTime() + minutes * 60_000);
}

function freshState(): LessonShellState {
  return initShellState({ now: T0, mode: "lesson", masteryStart: 64 });
}

describe("shell state machine", () => {
  it("initializes at step 0 with the mastery baseline", () => {
    const s = freshState();
    expect(s.stepIndex).toBe(0);
    expect(s.masteryStart).toBe(64);
    expect(s.masteryEst).toBe(64);
    expect(s.paused).toBe(false);
  });

  it("advances on an accepted answer and records the outcome", () => {
    const s = freshState();
    const res = applyAnswer({
      state: s, lesson, step: lesson.steps[0], clientEventId: "e1", now: at(1),
      outcome: { result: "accepted", masteryDelta: 0, starsDelta: 0, advance: true },
      response: { acknowledged: true }, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
    });
    expect(res.duplicate).toBe(false);
    expect(res.state.stepIndex).toBe(1);
    expect(res.state.outcomes).toHaveLength(1);
  });

  it("is idempotent per (stepId, clientEventId)", () => {
    const s = freshState();
    const first = applyAnswer({
      state: s, lesson, step: lesson.steps[0], clientEventId: "e1", now: at(1),
      outcome: { result: "accepted", masteryDelta: 0, starsDelta: 0, advance: true },
      response: {}, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
    });
    const replay = applyAnswer({
      state: first.state, lesson, step: lesson.steps[0], clientEventId: "e1", now: at(2),
      outcome: { result: "accepted", masteryDelta: 0, starsDelta: 0, advance: true },
      response: {}, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
    });
    expect(replay.duplicate).toBe(true);
    expect(replay.state.stepIndex).toBe(first.state.stepIndex);
    expect(replay.state.outcomes).toHaveLength(1);
  });

  it("wrong #1 stays on the step and counts a hint", () => {
    const s = { ...freshState(), stepIndex: 2 };
    const res = applyAnswer({
      state: s, lesson, step: lesson.steps[2], clientEventId: "e2", now: at(1),
      outcome: { result: "incorrect", masteryDelta: 0, starsDelta: 0, advance: false },
      response: { choiceIndex: 1 }, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
    });
    expect(res.state.stepIndex).toBe(2);
    expect(res.state.attempts).toBe(1);
    expect(res.state.hintsUsed).toBe(1);
    expect(res.state.phase).toBe("wrong");
    // Not recorded as applied — the retry with the same step must score fresh.
    expect(res.state.applied[lesson.steps[2].id]).toBeUndefined();
  });

  it("captures confidence from ready check-in and reflect exit", () => {
    let state = freshState();
    // step n2 is the ready-stage check-in
    state = { ...state, stepIndex: 1 };
    state = applyAnswer({
      state, lesson, step: lesson.steps[1], clientEventId: "c1", now: at(1),
      outcome: { result: "accepted", masteryDelta: 0, starsDelta: 0, advance: true },
      response: { choiceIndex: 1 }, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
    }).state;
    expect(state.confidenceStart).toBe("Sort of");

    const exitIdx = lesson.steps.length - 1;
    state = { ...state, stepIndex: exitIdx };
    state = applyAnswer({
      state, lesson, step: lesson.steps[exitIdx], clientEventId: "x1", now: at(9),
      outcome: { result: "correct", masteryDelta: 6, starsDelta: 1, advance: true },
      response: { choiceIndex: 1 }, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
    }).state;
    expect(state.confidenceEnd).toBe("1/4 < 1/3");
    expect(state.completedAt).not.toBeNull();
  });

  it("break pauses the active clock; resume restarts it without counting the pause", () => {
    let s = freshState();
    s = tickClock(s, at(2)); // 2 active minutes
    s = startBreak(s, at(2));
    expect(s.breaks).toBe(1);
    expect(s.paused).toBe(true);
    // 10-minute break…
    s = endBreak(s, at(12));
    s = tickClock(s, at(14)); // +2 active minutes after break
    expect(Math.round(s.activeMs / 60_000)).toBe(4);
  });

  it("clamps unattended gaps to 5 minutes", () => {
    let s = freshState();
    s = tickClock(s, at(60)); // tab left open an hour
    expect(s.activeMs).toBe(5 * 60_000);
  });

  it("exit saves a resumable session inside the 7-day window", () => {
    let s = freshState();
    s = { ...s, stepIndex: 4 };
    s = pauseForExit(s, at(5));
    expect(isResumable(s, lesson, at(60 * 24 * 3))).toBe(true); // 3 days later
    expect(isResumable(s, lesson, new Date(T0.getTime() + 8 * 24 * 60 * 60 * 1000))).toBe(false); // 8 days
    const resumed = resumeShell(s, at(10));
    expect(resumed.paused).toBe(false);
  });

  it("recordHint escalates the ladder monotonically", () => {
    let s = freshState();
    s = recordHint(s, at(1), 1);
    s = recordHint(s, at(2), 2);
    s = recordHint(s, at(3), 1); // stale level cannot regress
    expect(s.hintLevel).toBe(2);
    expect(s.hintsUsed).toBe(3);
  });

  it("caps the lesson mastery movement in the authored band (~15 pts)", () => {
    let s = freshState();
    for (let i = 0; i < lesson.steps.length; i++) {
      const step = lesson.steps[i];
      s = { ...s, stepIndex: i };
      s = applyAnswer({
        state: s, lesson, step, clientEventId: `full-${i}`, now: at(i + 1),
        outcome: { result: "correct", masteryDelta: step.masteryDelta ?? 0, starsDelta: 1, advance: true },
        response: { choiceIndex: 0 }, hintsUsedThisStep: 0, skillCode: lesson.skillCode,
      }).state;
    }
    expect(s.masteryEst - s.masteryStart).toBeGreaterThan(5);
    expect(s.masteryEst - s.masteryStart).toBeLessThanOrEqual(16);
    expect(s.completedAt).not.toBeNull();
  });
});
