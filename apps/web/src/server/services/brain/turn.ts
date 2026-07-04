/**
 * Stage turn driver — the HTTP-reachable entry to the agentic tutor loop.
 *
 * Bridges a learner-facing signal (a tapped chip / surface answer on the Stage)
 * to ONE orchestrator turn, which is delivered in the learner's stored language.
 * Authorizes scope here (not via a coarse permission) because a learner may act
 * only on themselves, while guardians/staff are learner-scoped.
 *
 * The goal/observation mapping is a deterministic bridge until the full lesson +
 * telemetry pipeline lands (the Stage page's "PHASE-3 … from the tutoring service").
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learners } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { runTutorTurn, type TurnDecision } from "../../brain/orchestrator";
import { TUTORS, type TutorKey } from "../../brain/tutors";
import type { Observation, SessionGoal } from "../../brain/planner";

export type TurnSignal = "correct" | "incorrect" | "unsure" | "explain" | "retry" | "stuck";

/**
 * Map a learner-facing signal to an Observation the planner understands. Pure and
 * deterministic — the bridge between Stage interactions and the agent loop.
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
  /** Chat context from the lesson shell — the learner's own words plus the step they are on. */
  context?: {
    stepId?: string | null;
    prompt?: string | null;
    message?: string | null;
  };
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

  return runTutorTurn(db, {
    tenantId: actor.tenantId,
    learnerId,
    learnerName,
    goal,
    observation: observationFromSignal(input.signal),
    locale: input.locale,
    learnerMessage: input.context?.message ?? undefined,
    stepPrompt: input.context?.prompt ?? undefined,
  });
}
