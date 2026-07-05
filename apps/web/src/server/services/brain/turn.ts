/**
 * Stage turn driver — the HTTP-reachable entry to the agentic tutor loop.
 *
 * Bridges a learner-facing signal (a tapped chip / surface answer on the Stage,
 * or an "Ask my tutor" chat message inside the lesson shell) to ONE
 * orchestrator turn, delivered in the learner's stored language. Authorizes
 * scope here (not via a coarse permission) because a learner may act only on
 * themselves, while guardians/staff are learner-scoped.
 *
 * When the caller is inside a lesson-shell session (`context.sessionId`), the
 * Observation is derived from the DURABLE shell state — real attempts, real
 * hint-ladder position, real miss streak, real time-on-step — so the planner
 * reacts to what actually happened. The per-signal deterministic mapping
 * remains as the no-session fallback (legacy Stage chips, mobile).
 */
import { and, eq } from "drizzle-orm";
import type { LessonShellState } from "@aivo/lesson-shell";
import type { Db } from "../../db/client";
import { learners, webLessonShellSessions } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { runTutorTurn, type TurnDecision } from "../../brain/orchestrator";
import { TUTORS, type TutorKey } from "../../brain/tutors";
import type { Observation, SessionGoal } from "../../brain/planner";
import { shellOf } from "../lesson-shell/store";

export type TurnSignal = "correct" | "incorrect" | "unsure" | "explain" | "retry" | "stuck";

/**
 * Map a learner-facing signal to an Observation the planner understands. Pure
 * and deterministic — the no-session fallback between Stage interactions and
 * the agent loop.
 */
export function observationFromSignal(signal: TurnSignal): Observation {
  switch (signal) {
    case "correct":   return { isCorrect: true,  attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 12, frustration: false };
    case "incorrect": return { isCorrect: false, attemptsOnBeat: 2, recentMissStreak: 1, hintsUsed: 0, secondsOnBeat: 24, frustration: false };
    case "unsure":    return { isCorrect: false, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 1, secondsOnBeat: 28, frustration: false };
    case "explain":   return { isCorrect: false, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 1, secondsOnBeat: 20, frustration: false };
    case "retry":     return { isCorrect: false, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 16, frustration: false };
    case "stuck":     return { isCorrect: false, attemptsOnBeat: 3, recentMissStreak: 2, hintsUsed: 1, secondsOnBeat: 40, frustration: true };
  }
}

/** Heartbeat-style clamp: a tab left open overnight is not 8 hours on-step. */
const MAX_SECONDS_ON_STEP = 300;

/**
 * Derive a REAL Observation from durable lesson-shell state. Pure — the bridge
 * the canned per-signal mapping was a placeholder for. Attempts and hint level
 * are per-current-step (reset on advance); the miss streak walks trailing
 * graded outcomes; time-on-step is measured from the last persisted clock
 * advance, clamped like the usage heartbeat.
 */
export function observationFromShellState(
  state: LessonShellState,
  signal: TurnSignal,
  now: Date,
): Observation {
  let missStreak = 0;
  for (let i = state.outcomes.length - 1; i >= 0; i--) {
    const result = state.outcomes[i]!.result;
    if (result === "correct" || result === "accepted") break;
    missStreak++;
  }
  // Wrong-#1 sets phase without appending an outcome (the learner retries the
  // step), so the live miss needs counting here. A "support" advance appends
  // its outcome — the loop above already saw it; counting the phase too would
  // double-count that step.
  if (state.phase === "wrong") missStreak++;

  const isCorrect = signal === "correct" || (signal !== "incorrect" && signal !== "stuck" && state.phase === "right");
  const sinceClock = Math.round((now.getTime() - Date.parse(state.clockAt)) / 1000);
  const secondsOnBeat = state.paused
    ? 0
    : Math.min(MAX_SECONDS_ON_STEP, Math.max(0, Number.isFinite(sinceClock) ? sinceClock : 0));

  return {
    isCorrect,
    attemptsOnBeat: Math.max(1, state.attempts),
    recentMissStreak: missStreak,
    hintsUsed: Math.max(state.hintLevel, state.phase === "support" ? 1 : 0),
    secondsOnBeat,
    frustration: signal === "stuck" || state.phase === "support" || missStreak >= 2,
  };
}

const SUBJECTS = new Set(Object.values(TUTORS).map((t) => t.subject));

/** Resolve the subject for a turn from an explicit subject or a tutor key. */
function resolveSubject(opts: { subject?: string; tutorId?: string }): string {
  if (opts.subject && SUBJECTS.has(opts.subject)) return opts.subject;
  if (opts.tutorId && opts.tutorId in TUTORS) return TUTORS[opts.tutorId as TutorKey].subject;
  return opts.subject ?? "math";
}

export interface TakeTurnInput {
  signal: TurnSignal;
  subject?: string;
  tutorId?: string;
  /** Explicit in-session UI language override (otherwise the stored language wins). */
  locale?: string;
  /** Chat context from the lesson shell — the learner's own words, the step they are on, and their live session. */
  context?: {
    sessionId?: string | null;
    stepId?: string | null;
    prompt?: string | null;
    message?: string | null;
  };
}

/**
 * Load the caller's own lesson-shell session (tenant + learner scoped — a
 * session id belonging to another learner resolves to null, never to their
 * telemetry) and derive the real Observation from its durable state.
 */
async function observationFromSession(
  db: Db,
  actor: Actor,
  learnerId: string,
  sessionId: string,
  signal: TurnSignal,
): Promise<Observation | null> {
  const [row] = await db
    .select({ sessionData: webLessonShellSessions.sessionData })
    .from(webLessonShellSessions)
    .where(
      and(
        eq(webLessonShellSessions.id, sessionId),
        eq(webLessonShellSessions.tenantId, actor.tenantId),
        eq(webLessonShellSessions.learnerId, learnerId),
      ),
    );
  if (!row) return null;
  const shell = shellOf(row);
  if (!shell) return null;
  return observationFromShellState(shell.state, signal, new Date());
}

/**
 * Drive ONE agentic tutor turn for a learner. Throws "forbidden" on a scope
 * violation; the orchestrator's teach/COPPA gates surface their own errors.
 */
export async function takeTurn(db: Db, actor: Actor, learnerId: string, input: TakeTurnInput): Promise<TurnDecision> {
  if (actor.role === "learner") {
    if (actor.id !== learnerId) throw new Error("forbidden");
  } else if (!(await assertCanReadLearner(db, actor, learnerId))) {
    throw new Error("forbidden");
  }

  const [learner] = await db
    .select({ firstName: learners.firstName })
    .from(learners)
    .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));
  const learnerName = learner?.firstName ?? "Learner";

  const subject = resolveSubject(input);
  const goal: SessionGoal = { skillId: `${subject}.current`, subject, targetMastery: 0.8 };

  const sessionId = input.context?.sessionId ?? null;
  const observation =
    (sessionId ? await observationFromSession(db, actor, learnerId, sessionId, input.signal) : null) ??
    observationFromSignal(input.signal);

  return runTutorTurn(db, {
    tenantId: actor.tenantId,
    learnerId,
    learnerName,
    goal,
    observation,
    locale: input.locale,
    learnerMessage: input.context?.message ?? undefined,
    stepPrompt: input.context?.prompt ?? undefined,
  });
}
