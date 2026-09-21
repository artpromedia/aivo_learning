/**
 * The chat observation bridge: "Ask my tutor" turns must reflect what actually
 * happened in the lesson, not a canned per-signal table. These tests pin the
 * pure derivation from durable LessonShellState — real attempts, real hint
 * ladder, real miss streak, clamped time-on-step — with the per-signal mapping
 * as the no-session fallback.
 */
import { describe, expect, it } from "vitest";
import type { LessonShellState, StepOutcome } from "@aivo/lesson-shell";
import { observationFromShellState, observationFromSignal } from "../turn";

const NOW = new Date("2026-07-05T12:00:00Z");

function outcome(result: StepOutcome["result"], id: string): StepOutcome {
  return {
    stepId: id,
    kind: "mcq",
    stage: "practice",
    result,
    attempts: 1,
    hintsUsed: 0,
    masteryDelta: 0,
    starsDelta: 0,
    response: { choiceIndex: 0 },
    isCheck: false,
    skillCode: "3.NF.d",
    answeredAt: NOW.toISOString(),
  };
}

function shellState(partial: Partial<LessonShellState>): LessonShellState {
  return {
    version: 1,
    mode: "lesson",
    stepIndex: 3,
    phase: "idle",
    attempts: 0,
    hintLevel: 0,
    hintsUsed: 0,
    stars: 2,
    masteryStart: 40,
    masteryEst: 48,
    breaks: 0,
    paused: false,
    pausedAt: null,
    activeMs: 120_000,
    clockAt: new Date(NOW.getTime() - 45_000).toISOString(),
    confidenceStart: null,
    confidenceEnd: null,
    outcomes: [],
    applied: {},
    startedAt: new Date(NOW.getTime() - 300_000).toISOString(),
    completedAt: null,
    ...partial,
  };
}

describe("observationFromShellState", () => {
  it("derives attempts, hints and time-on-step from the durable state", () => {
    const obs = observationFromShellState(
      shellState({ attempts: 2, hintLevel: 1, phase: "wrong" }),
      "explain",
      NOW,
    );
    expect(obs.attemptsOnBeat).toBe(2);
    expect(obs.hintsUsed).toBe(1);
    expect(obs.secondsOnBeat).toBe(45);
    expect(obs.isCorrect).toBe(false);
  });

  it("walks the trailing miss streak over graded outcomes", () => {
    const state = shellState({
      phase: "wrong",
      outcomes: [outcome("correct", "a"), outcome("incorrect", "b"), outcome("support", "c")],
    });
    const obs = observationFromShellState(state, "explain", NOW);
    // two trailing misses + the live wrong-#1 (no outcome appended yet)
    expect(obs.recentMissStreak).toBe(3);
    expect(obs.frustration).toBe(true);
  });

  it("a support advance is counted once, not twice", () => {
    // The machine appends the support outcome AND sets phase: "support" —
    // the realistic state right after a solve-together advance. One support
    // step must read as a streak of 1.
    const state = shellState({
      phase: "support",
      outcomes: [outcome("correct", "a"), outcome("support", "b")],
    });
    const obs = observationFromShellState(state, "explain", NOW);
    expect(obs.recentMissStreak).toBe(1);
    expect(obs.frustration).toBe(true);
  });

  it("a correct streak reads calm", () => {
    const state = shellState({
      phase: "right",
      outcomes: [outcome("correct", "a"), outcome("correct", "b")],
    });
    const obs = observationFromShellState(state, "explain", NOW);
    expect(obs.recentMissStreak).toBe(0);
    expect(obs.isCorrect).toBe(true);
    expect(obs.frustration).toBe(false);
  });

  it("clamps time-on-step like the usage heartbeat (idle tab is not 8 hours)", () => {
    const state = shellState({ clockAt: new Date(NOW.getTime() - 8 * 3600_000).toISOString() });
    expect(observationFromShellState(state, "explain", NOW).secondsOnBeat).toBe(300);
  });

  it("a paused session contributes no time-on-step", () => {
    const state = shellState({ paused: true, pausedAt: NOW.toISOString() });
    expect(observationFromShellState(state, "explain", NOW).secondsOnBeat).toBe(0);
  });

  it("the support phase counts as a hint and reads frustrated", () => {
    const obs = observationFromShellState(
      shellState({ phase: "support", hintLevel: 0, outcomes: [outcome("support", "a")] }),
      "explain",
      NOW,
    );
    expect(obs.hintsUsed).toBe(1);
    expect(obs.frustration).toBe(true);
  });

  it("an explicit stuck signal is frustration regardless of state, and never a verdict", () => {
    const obs = observationFromShellState(shellState({ phase: "right" }), "stuck", NOW);
    expect(obs.frustration).toBe(true);
    // The server's phase is the verdict: a stuck tap after a right answer
    // asks for help, it does not un-answer the step.
    expect(obs.isCorrect).toBe(true);
  });

  it("the client's signal can neither mark a step right nor wrong (A06)", () => {
    // No verdict yet on this step: a "correct" chip is not a correct answer.
    expect(observationFromShellState(shellState({ phase: "idle" }), "correct", NOW).isCorrect).toBe(false);
    expect(observationFromShellState(shellState({ phase: "wrong" }), "correct", NOW).isCorrect).toBe(false);
    // A right answer the server graded stays right whatever the chip says.
    expect(observationFromShellState(shellState({ phase: "right" }), "incorrect", NOW).isCorrect).toBe(true);
    expect(observationFromShellState(shellState({ phase: "support" }), "correct", NOW).isCorrect).toBe(false);
  });
});

describe("observationFromSignal (no-session fallback)", () => {
  it("keeps the deterministic per-signal table", () => {
    expect(observationFromSignal("correct").isCorrect).toBe(true);
    expect(observationFromSignal("stuck")).toMatchObject({ frustration: true, recentMissStreak: 2 });
  });
});
