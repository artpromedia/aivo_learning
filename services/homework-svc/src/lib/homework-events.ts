/**
 * Homework domain-event publishing for the `homework.session.completed` chain.
 *
 * CONTRACT SOURCE OF TRUTH: `@aivo/events`
 *   - packages/events/src/index.ts        → `HomeworkSessionCompletedPayload`
 *   - apps/web/src/server/events/types.ts → the runtime mirror the web spine consumes
 *
 * This service does NOT depend on `@aivo/events` at runtime, so we MIRROR the
 * payload shape locally (the established repo pattern — the web spine mirrors
 * the same contract too). Any field change to the canonical interface in
 * `@aivo/events` MUST be reflected here in lockstep, or producer/consumer drift.
 *
 * TRANSPORT / WIRING (prod):
 *   NATS subject : `aivo.events.homework.session.completed`
 *   (the event `type` carried in the envelope is `homework.session.completed`,
 *    per EVENTS.HOMEWORK_SESSION_COMPLETED)
 *   Enable a real publisher by injecting a NATS-backed `HomeworkEventPublisher`
 *   at route registration (see `registerHomeworkSessionRoutes`). Suggested env:
 *     - HOMEWORK_EVENTS_NATS_URL     (e.g. nats://nats:4222)
 *     - HOMEWORK_EVENTS_NATS_SUBJECT (default: aivo.events.homework.session.completed)
 *   Until a real transport is injected, the default in-memory publisher records
 *   published events so tests/dev can assert on them without a network.
 */

/** Canonical NATS subject for the homework completion event. */
export const HOMEWORK_SESSION_COMPLETED_SUBJECT =
  "aivo.events.homework.session.completed";

/** Event `type` string carried inside the spine envelope (EVENTS.HOMEWORK_SESSION_COMPLETED). */
export const HOMEWORK_SESSION_COMPLETED_TYPE = "homework.session.completed";

/**
 * Mirror of `HomeworkSessionCompletedPayload` from `@aivo/events`.
 * homework.session.completed — Socratic homework session closed; drives mastery
 * write-back + XP downstream. Keep field-for-field identical to the source.
 */
export interface HomeworkSessionCompletedPayload {
  sessionId: string;
  learnerId: string;
  subject: string;
  problemsAttempted: number;
  problemsCorrect: number;
  /** Per-skill mastery deltas/scores, keyed by skill id. */
  masteryUpdates: Record<string, number>;
  /** Quality in [0,1]: share of attempted problems answered correctly. */
  completionQuality: number;
  xpEarned: number;
  durationSeconds: number;
}

/**
 * Pluggable publisher seam. Prod injects a NATS-backed implementation that
 * publishes to {@link HOMEWORK_SESSION_COMPLETED_SUBJECT}; tests/dev use the
 * in-memory default so completion never requires a live broker.
 */
export interface HomeworkEventPublisher {
  publishSessionCompleted(payload: HomeworkSessionCompletedPayload): Promise<void>;
}

/**
 * Default, network-free publisher. Records every published payload in order so
 * tests can assert on emissions. This is the exact seam where a real NATS
 * publisher (publishing to `aivo.events.homework.session.completed`) is injected
 * in production via the route registration.
 */
export class InMemoryHomeworkEventPublisher implements HomeworkEventPublisher {
  public readonly published: HomeworkSessionCompletedPayload[] = [];

  async publishSessionCompleted(
    payload: HomeworkSessionCompletedPayload,
  ): Promise<void> {
    this.published.push(payload);
  }

  /** Convenience for tests/dev: the most recently published payload. */
  get last(): HomeworkSessionCompletedPayload | undefined {
    return this.published[this.published.length - 1];
  }

  clear(): void {
    this.published.length = 0;
  }
}

/** Process-wide default publisher. Replaced by injection at route registration. */
export const defaultHomeworkEventPublisher = new InMemoryHomeworkEventPublisher();

/**
 * The minimal, structural view of a homework session that
 * {@link summarizeCompletedSession} needs. It is a SUPERSET-tolerant subset of
 * `HomeworkSessionRecord` (src/lib/session-store.ts): we read only the fields we
 * derive the payload from, plus OPTIONAL per-problem attempt/correctness/skill
 * signals that a richer producer (or test) populates. Reading them structurally
 * keeps this function pure and lets the contract be computed from REAL session
 * state without coupling to the persisted row schema.
 */
export interface SummarizableProblem {
  id: string;
  prompt?: string;
  /** Skill/standard this problem maps to (drives masteryUpdates). */
  skill?: string;
  /**
   * Whether the learner attempted this problem. When omitted, a problem that
   * carries a `correct` verdict is treated as attempted; otherwise unattempted.
   */
  attempted?: boolean;
  /** Whether the learner's final answer for this problem was correct. */
  correct?: boolean;
}

export interface SummarizableSession {
  id: string;
  learnerId: string;
  subject: string;
  /** ISO timestamp when the session started, when known. */
  startedAt?: string;
  /** Ordered session events; the earliest `at` bounds the duration when no startedAt. */
  events?: Array<{ at: string; eventType: string }>;
  problems?: SummarizableProblem[];
}

/** Whether a problem counts as "attempted" for the completion summary. */
function wasAttempted(problem: SummarizableProblem): boolean {
  if (typeof problem.attempted === "boolean") return problem.attempted;
  // A recorded correctness verdict implies the learner attempted it.
  return typeof problem.correct === "boolean";
}

/**
 * XP rule (documented + simple): 10 XP per correct problem, plus a 5 XP
 * completion bonus for finishing the session, plus a 20 XP "perfect run" bonus
 * when every attempted problem was correct (and at least one was attempted).
 * Deterministic and integer-valued so downstream engagement aggregation is stable.
 */
function computeXpEarned(problemsAttempted: number, problemsCorrect: number): number {
  const PER_CORRECT = 10;
  const COMPLETION_BONUS = 5;
  const PERFECT_BONUS = 20;
  let xp = problemsCorrect * PER_CORRECT + COMPLETION_BONUS;
  if (problemsAttempted > 0 && problemsCorrect === problemsAttempted) {
    xp += PERFECT_BONUS;
  }
  return xp;
}

/**
 * Derive `durationSeconds` from the session timeline. Prefers an explicit
 * `startedAt`; otherwise falls back to the earliest event timestamp. Clamped to
 * a non-negative integer; returns 0 when no start anchor is available.
 */
function computeDurationSeconds(session: SummarizableSession, now: Date): number {
  const startIso =
    session.startedAt ??
    session.events
      ?.map((e) => e.at)
      .filter((at): at is string => typeof at === "string")
      .sort()[0];
  if (!startIso) return 0;
  const startMs = Date.parse(startIso);
  if (Number.isNaN(startMs)) return 0;
  const seconds = Math.round((now.getTime() - startMs) / 1000);
  return seconds > 0 ? seconds : 0;
}

/**
 * Build per-skill mastery updates from per-problem correctness. For each skill
 * the learner attempted, the update is that skill's correctness ratio in [0,1]
 * — the signal brain-svc uses to write back mastery. Problems with no `skill`
 * are folded under the session `subject` so a skill-less producer still emits a
 * subject-level signal. Skills with zero attempts are omitted.
 */
function computeMasteryUpdates(
  problems: SummarizableProblem[],
  subject: string,
): Record<string, number> {
  const tally = new Map<string, { attempted: number; correct: number }>();
  for (const problem of problems) {
    if (!wasAttempted(problem)) continue;
    const skill = problem.skill && problem.skill.length > 0 ? problem.skill : subject;
    const entry = tally.get(skill) ?? { attempted: 0, correct: 0 };
    entry.attempted += 1;
    if (problem.correct === true) entry.correct += 1;
    tally.set(skill, entry);
  }
  const updates: Record<string, number> = {};
  for (const [skill, { attempted, correct }] of tally) {
    updates[skill] = attempted > 0 ? correct / attempted : 0;
  }
  return updates;
}

/**
 * Compute the REAL `homework.session.completed` payload from a session record.
 *
 * Pure and deterministic given `(session, now)`:
 *   - problemsAttempted / problemsCorrect: counted from per-problem state.
 *   - completionQuality: problemsCorrect / problemsAttempted, with an empty-guard
 *     (0 when nothing was attempted) so we never divide by zero.
 *   - masteryUpdates: per-skill correctness ratios (see computeMasteryUpdates).
 *   - durationSeconds: startedAt (or earliest event) → now.
 *   - xpEarned: see computeXpEarned.
 *
 * @param now injectable clock for deterministic tests; defaults to wall time.
 */
export function summarizeCompletedSession(
  session: SummarizableSession,
  now: Date = new Date(),
): HomeworkSessionCompletedPayload {
  const problems = session.problems ?? [];
  const attemptedProblems = problems.filter(wasAttempted);
  const problemsAttempted = attemptedProblems.length;
  const problemsCorrect = attemptedProblems.filter((p) => p.correct === true).length;
  const completionQuality =
    problemsAttempted > 0 ? problemsCorrect / problemsAttempted : 0;

  return {
    sessionId: session.id,
    learnerId: session.learnerId,
    subject: session.subject,
    problemsAttempted,
    problemsCorrect,
    masteryUpdates: computeMasteryUpdates(problems, session.subject),
    completionQuality,
    xpEarned: computeXpEarned(problemsAttempted, problemsCorrect),
    durationSeconds: computeDurationSeconds(session, now),
  };
}
