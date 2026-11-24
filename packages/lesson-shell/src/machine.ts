/**
 * Durable lesson-shell state machine.
 *
 * The runtime persists `LessonShellState` (inside lesson_sessions.session_data)
 * and applies transitions through these pure functions, so retried requests
 * are idempotent and web/service backends behave identically.
 *
 * Clock model: `activeMs` accumulates only while not paused; `clockAt` marks
 * the wall-clock the timer last advanced from. Breaks pause the clock and are
 * count-only logged (no break durations reach adults) — see specs/04 state 13.
 */
import type { AnswerResult, Lesson, LessonShellState, PracticeGuidedReason, Step, StepOutcome } from "./types.js";
import { isScoredKind } from "./types.js";
import { settleRecheck } from "./reteach.js";

export const RESUME_WINDOW_DAYS = 7;

export function initShellState(input: {
  now: Date;
  mode: "lesson" | "homework";
  masteryStart: number;
}): LessonShellState {
  const iso = input.now.toISOString();
  return {
    version: 1,
    mode: input.mode,
    stepIndex: 0,
    phase: "idle",
    attempts: 0,
    hintLevel: 0,
    hintsUsed: 0,
    stars: 0,
    masteryStart: clampPct(input.masteryStart),
    masteryEst: clampPct(input.masteryStart),
    breaks: 0,
    paused: false,
    pausedAt: null,
    activeMs: 0,
    clockAt: iso,
    confidenceStart: null,
    confidenceEnd: null,
    outcomes: [],
    applied: {},
    startedAt: iso,
    completedAt: null,
  };
}

export function clampPct(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

/** Advance the pause-aware clock up to `now`. */
export function tickClock(state: LessonShellState, now: Date): LessonShellState {
  if (state.paused || state.completedAt) return state;
  const last = Date.parse(state.clockAt);
  const delta = Math.max(0, now.getTime() - last);
  // A single unattended gap is clamped to 5 minutes (anti-idle, mirrors the
  // usage-ledger heartbeat window) so an open tab can't inflate time-on-task.
  const clamped = Math.min(delta, 5 * 60 * 1000);
  return { ...state, activeMs: state.activeMs + clamped, clockAt: now.toISOString() };
}

export function isResumable(state: LessonShellState, lesson: Lesson, now: Date): boolean {
  if (state.completedAt) return false;
  if (state.stepIndex <= 0) return false;
  if (state.stepIndex >= lesson.steps.length) return false;
  // The 7-day window anchors to the pause (design §3 resume: lesson_paused
  // persists for 7 days); un-paused states (crash/tab close) fall back to
  // the last clock advance so a long-lived session isn't penalized for its
  // start date.
  const anchor = Date.parse(state.pausedAt ?? state.clockAt ?? state.startedAt);
  return now.getTime() - anchor <= RESUME_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

export interface ApplyAnswerInput {
  state: LessonShellState;
  lesson: Lesson;
  step: Step;
  clientEventId: string;
  now: Date;
  outcome: {
    scoringVersion?: "response-validity/v1";
    responseInterpretation?: import("./score.js").ResponseInterpretation;
    result: AnswerResult;
    masteryDelta: number;
    starsDelta: number;
    advance: boolean;
    /** Banked-item evidence (item bank scored this attempt). */
    banked?: { itemId: string; itemVersion: number; scorerVersion: string };
    /** task-support@v1 per-dimension evidence summary for this attempt. */
    taskEvidence?: import("./types.js").StepTaskEvidence;
  };
  /**
   * CR-A: the step is being passed, not answered (the explicit unscored
   * alternative). The outcome is recorded as skipped and no attempt is
   * counted. The caller passes an advancing `recorded` outcome with zero
   * deltas; anything else is ignored here.
   */
  skipped?: { reason: string } | null;
  response: unknown;
  hintsUsedThisStep: number;
  skillCode: string;
  /**
   * Practice-evidence classification for THIS attempt (C03): the runtime
   * passes `{ mode: "guided", reason }` when the step's keyed answer was
   * narrated to the learner before the activity (`classifyPracticeEvidence`).
   * Absent = independent; recorded on the outcome for the summary split and
   * the mastery observation, never a change to the score itself.
   */
  practice?: { mode: "guided"; reason: PracticeGuidedReason } | null;
}

export interface ApplyAnswerResult {
  state: LessonShellState;
  /** True when this exact (stepId, clientEventId) was already applied — caller replays stored verdict. */
  duplicate: boolean;
  completedLesson: boolean;
  nextStepIndex: number | null;
}

export function applyAnswer(input: ApplyAnswerInput): ApplyAnswerResult {
  const { state, lesson, step, clientEventId, now, outcome, response, hintsUsedThisStep, skillCode, practice } = input;
  const skipped = input.skipped && outcome.advance && outcome.result === "recorded" && outcome.masteryDelta === 0 && outcome.starsDelta === 0 ? input.skipped : null;

  if (state.applied[step.id] === clientEventId) {
    return {
      state,
      duplicate: true,
      completedLesson: Boolean(state.completedAt),
      nextStepIndex: state.completedAt ? null : state.stepIndex,
    };
  }

  let next = tickClock(state, now);

  // Confidence capture: the first ready-stage check-in seeds confidenceStart,
  // the reflect/exit check-in seeds confidenceEnd. Verbatim chip text only.
  const chipText = extractChipText(step, response);
  if (step.kind === "checkin" && step.stage === "ready" && chipText && !next.confidenceStart) {
    next = { ...next, confidenceStart: chipText };
  }
  if ((step.stage === "reflect" || step.kind === "exit") && chipText) {
    next = { ...next, confidenceEnd: chipText };
  }

  // N1: notation clarification is not a knowledge attempt and reveals no answer.
  if (!outcome.advance && outcome.responseInterpretation && outcome.responseInterpretation.status !== "valid") {
    return { state: { ...next, phase: "idle" }, duplicate: false, completedLesson: false, nextStepIndex: next.stepIndex };
  }
  // A pass is not an attempt: the step keeps the count it had.
  const attempts = skipped ? next.attempts : next.attempts + 1;

  if (!outcome.advance) {
    // Wrong #1: stay on the step, record the attempt + auto-revealed hint.
    return {
      state: {
        ...next,
        phase: "wrong",
        attempts,
        hintLevel: Math.max(next.hintLevel, 1),
        hintsUsed: next.hintsUsed + 1,
      },
      duplicate: false,
      completedLesson: false,
      nextStepIndex: next.stepIndex,
    };
  }

  const stepOutcome: StepOutcome = {
    stepId: step.id,
    kind: step.kind,
    stage: step.stage,
    result: outcome.result,
    attempts,
    hintsUsed: hintsUsedThisStep,
    masteryDelta: outcome.masteryDelta,
    starsDelta: outcome.starsDelta,
    response,
    isCheck: Boolean(step.isCheck),
    skillCode,
    answeredAt: now.toISOString(),
    scoringVersion: outcome.scoringVersion,
    responseInterpretation: outcome.responseInterpretation,
    ...(practice ? { practice: practice.mode, practiceReason: practice.reason } : {}),
    ...(outcome.banked ? { bankedItem: outcome.banked } : {}),
    ...(outcome.taskEvidence ? { taskEvidence: outcome.taskEvidence } : {}),
    ...(skipped ? { skipped: { reason: skipped.reason } } : {}),
  };

  const atLast = next.stepIndex >= lesson.steps.length - 1;
  const completedAt = atLast ? now.toISOString() : null;

  // ADAPT/RETEACH: an advancing answer on a pending re-check closes its
  // ledger entry with the independent-pass verdict (see reteach.ts).
  next = settleRecheck(next, step.id, outcome.result, practice?.mode ?? null);

  return {
    state: {
      ...next,
      phase: outcome.result === "correct" ? "right" : outcome.result === "support" ? "support" : "idle",
      stepIndex: atLast ? next.stepIndex : next.stepIndex + 1,
      attempts: 0,
      hintLevel: 0,
      stars: next.stars + outcome.starsDelta,
      masteryEst: clampPct(next.masteryEst + outcome.masteryDelta * masteryScale(lesson)),
      outcomes: [...next.outcomes, stepOutcome],
      applied: { ...next.applied, [step.id]: clientEventId },
      completedAt,
    },
    duplicate: false,
    completedLesson: Boolean(completedAt),
    nextStepIndex: completedAt ? null : next.stepIndex + 1,
  };
}

/**
 * Mastery deltas in scripts are authored on a 0–100-ish scale where a clean
 * full lesson moves the estimate ~10–15 points. Scale so a lesson's total
 * possible delta lands in that band regardless of step count.
 */
export function masteryScale(lesson: Lesson): number {
  const total = lesson.steps.reduce((sum, s) => sum + (s.masteryDelta ?? (isScoredKind(s.kind) ? 8 : 0)), 0);
  if (total <= 0) return 0;
  return Math.min(1, 15 / total);
}

function extractChipText(step: Step, response: unknown): string | null {
  if (!response || typeof response !== "object") return null;
  const idx = (response as { choiceIndex?: unknown }).choiceIndex;
  if (typeof idx === "number" && step.choices?.[idx]) return step.choices[idx].t;
  return null;
}

export function recordHint(state: LessonShellState, now: Date, nextHintLevel: number): LessonShellState {
  const ticked = tickClock(state, now);
  return {
    ...ticked,
    hintLevel: Math.max(ticked.hintLevel, nextHintLevel),
    hintsUsed: ticked.hintsUsed + 1,
  };
}

export function startBreak(state: LessonShellState, now: Date): LessonShellState {
  if (state.paused) return state;
  const ticked = tickClock(state, now);
  return { ...ticked, paused: true, pausedAt: now.toISOString(), breaks: ticked.breaks + 1 };
}

export function endBreak(state: LessonShellState, now: Date): LessonShellState {
  if (!state.paused) return state;
  // The paused interval is NOT added to activeMs — reset the clock anchor.
  return { ...state, paused: false, pausedAt: null, clockAt: now.toISOString() };
}

/** Exit mid-lesson: persist as paused so prepare can offer resume for 7 days. */
export function pauseForExit(state: LessonShellState, now: Date): LessonShellState {
  return startBreakless(state, now);
}

function startBreakless(state: LessonShellState, now: Date): LessonShellState {
  if (state.paused) return state;
  const ticked = tickClock(state, now);
  return { ...ticked, paused: true, pausedAt: now.toISOString() };
}

export function resumeShell(state: LessonShellState, now: Date): LessonShellState {
  return endBreak(state, now);
}

export function activeMinutes(state: LessonShellState, now: Date): number {
  const ticked = tickClock(state, now);
  return Math.max(1, Math.round(ticked.activeMs / 60_000));
}

