/**
 * Adult-console ledger projection (design handoff §7).
 *
 * These pin the honesty rules the two lenses depend on:
 *   • the ADAPT/RETEACH ledger travels verbatim — diagnosis AND the
 *     three-valued re-check verdict (passed / needed support / not yet);
 *   • "attempts accepted" counts real submissions only — welcomes, check-ins,
 *     teach cards and reflections resolve as `accepted` too and must never
 *     inflate a gentle tutor's attempt count;
 *   • check-in chips are read back verbatim from the composed lesson, and an
 *     answer with no chip contributes nothing (never a guessed label);
 *   • `voice_fallback_used` is counted per session, other events ignored.
 */
import { describe, expect, it } from "vitest";
import type { Lesson, LessonShellState, StepOutcome } from "@aivo/lesson-shell";
import { countVoiceFallbacks, projectAdultLedgerSession } from "./adultLedger";

function outcome(partial: Partial<StepOutcome> & Pick<StepOutcome, "stepId" | "kind" | "result">): StepOutcome {
  return {
    stage: "practice",
    attempts: 1,
    hintsUsed: 0,
    masteryDelta: 0,
    starsDelta: 0,
    response: {},
    isCheck: false,
    skillCode: "SPEECH.S1",
    answeredAt: "2026-08-01T10:00:00.000Z",
    ...partial,
  } as StepOutcome;
}

const lesson = {
  title: "Saying /s/ at the start",
  objective: "Say /s/ in the first sound of a word.",
  why: "",
  already: [],
  byEnd: "",
  skillCode: "SPEECH.S1",
  nextUp: "Sentence level",
  homeworkTie: null,
  steps: [
    { id: "checkin-1", stage: "ready", kind: "checkin", prompt: "", hints: [], choices: [{ t: "A little nervous" }, { t: "Just right" }] },
    { id: "speak-1", stage: "practice", kind: "speak", prompt: "", hints: [] },
    { id: "speak-2", stage: "practice", kind: "speak", prompt: "", hints: [] },
    { id: "teach-1", stage: "learn", kind: "teach", prompt: "", hints: [] },
    { id: "exit-1", stage: "reflect", kind: "exit", prompt: "", hints: [], choices: [{ t: "Sunny" }, { t: "Cloudy" }] },
  ],
} as unknown as Lesson;

function state(partial: Partial<LessonShellState>): LessonShellState {
  return {
    version: 1,
    mode: "lesson",
    stepIndex: 5,
    phase: "idle",
    attempts: 0,
    hintLevel: 0,
    hintsUsed: 0,
    stars: 3,
    masteryStart: 40,
    masteryEst: 46,
    breaks: 0,
    paused: false,
    pausedAt: null,
    activeMs: 540000,
    clockAt: "2026-08-01T10:09:00.000Z",
    confidenceStart: "A little nervous",
    confidenceEnd: "Just right",
    outcomes: [],
    applied: {},
    startedAt: "2026-08-01T10:00:00.000Z",
    completedAt: "2026-08-01T10:09:00.000Z",
    ...partial,
  } as LessonShellState;
}

function row(shellState: LessonShellState, tutorSlug = "echo") {
  return {
    id: "sess-1",
    tutorSlug,
    subject: "Speech",
    mode: "lesson",
    status: "completed",
    sessionData: { lesson, state: shellState } as unknown,
    startedAt: new Date("2026-08-01T10:00:00.000Z"),
    completedAt: new Date("2026-08-01T10:09:00.000Z"),
  };
}

describe("projectAdultLedgerSession", () => {
  it("carries every reteach entry with its diagnosis and three-valued verdict", () => {
    const projected = projectAdultLedgerSession(
      row(
        state({
          reteach: {
            entries: [
              { stepId: "show-1", skillCode: "K.CC.2", diagnosis: "concept_gap", at: "2026-08-01T10:06:00.000Z", recheckStepId: "show-1~recheck", passed: true },
              { stepId: "show-2", skillCode: "K.CC.3", diagnosis: "hint_dependent", at: "2026-08-01T10:07:00.000Z", recheckStepId: "show-2~recheck", passed: false },
              { stepId: "show-3", skillCode: "K.CC.4", diagnosis: "modality_mismatch", at: "2026-08-01T10:08:00.000Z", recheckStepId: "show-3~recheck", passed: null },
            ],
          },
        }),
        "nova",
      ),
      0,
    );
    expect(projected?.reteach).toEqual([
      { skillCode: "K.CC.2", diagnosis: "concept_gap", at: "2026-08-01T10:06:00.000Z", passed: true },
      { skillCode: "K.CC.3", diagnosis: "hint_dependent", at: "2026-08-01T10:07:00.000Z", passed: false },
      { skillCode: "K.CC.4", diagnosis: "modality_mismatch", at: "2026-08-01T10:08:00.000Z", passed: null },
    ]);
  });

  it("sessions without a reteach ledger project an empty list, never a placeholder", () => {
    expect(projectAdultLedgerSession(row(state({})), 0)?.reteach).toEqual([]);
  });

  it("counts accepted practice submissions but not accepted check-ins/teach/exit steps", () => {
    const projected = projectAdultLedgerSession(
      row(
        state({
          outcomes: [
            outcome({ stepId: "checkin-1", kind: "checkin", stage: "ready", result: "accepted", response: { choiceIndex: 0 } }),
            outcome({ stepId: "speak-1", kind: "speak", result: "accepted" }),
            outcome({ stepId: "speak-2", kind: "speak", result: "accepted" }),
            outcome({ stepId: "teach-1", kind: "teach", stage: "learn", result: "accepted" }),
            outcome({ stepId: "exit-1", kind: "exit", stage: "reflect", result: "accepted", response: { choiceIndex: 1 } }),
          ],
        }),
      ),
      0,
    );
    expect(projected?.acceptedAttempts).toBe(2);
  });

  it("reads check-in chips verbatim and skips answers that carry no chip", () => {
    const projected = projectAdultLedgerSession(
      row(
        state({
          outcomes: [
            outcome({ stepId: "checkin-1", kind: "checkin", stage: "ready", result: "accepted", response: { choiceIndex: 0 } }),
            outcome({ stepId: "exit-1", kind: "exit", stage: "reflect", result: "accepted", response: { choiceIndex: 1 } }),
            outcome({ stepId: "exit-1", kind: "exit", stage: "reflect", result: "accepted", response: { transcript: "great" } }),
          ],
        }),
      ),
      0,
    );
    expect(projected?.checkins).toEqual(["A little nervous", "Cloudy"]);
  });

  it("labels the tutor's scoring mode from the registry and passes the fallback count through", () => {
    const projected = projectAdultLedgerSession(row(state({})), 3);
    expect(projected?.scoringMode).toBe("gentle");
    expect(projected?.tutorName).toBe("Echo");
    expect(projected?.voiceFallbacks).toBe(3);
    expect(projected?.confidence).toEqual({ start: "A little nervous", end: "Just right" });
  });

  it("returns null for a row whose session_data is not a shell payload", () => {
    expect(projectAdultLedgerSession({ ...row(state({})), sessionData: {} }, 0)).toBeNull();
  });
});

describe("countVoiceFallbacks", () => {
  it("counts only voice_fallback_used, per session", () => {
    const counts = countVoiceFallbacks([
      { sessionId: "a", eventType: "voice_fallback_used" },
      { sessionId: "a", eventType: "voice_fallback_used" },
      { sessionId: "b", eventType: "voice_fallback_used" },
      { sessionId: "b", eventType: "hint_requested" },
    ]);
    expect(counts.get("a")).toBe(2);
    expect(counts.get("b")).toBe(1);
  });
});
