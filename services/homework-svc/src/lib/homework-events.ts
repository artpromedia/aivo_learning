/**
 * Homework domain-event publishing for the `homework.session.completed` chain.
 *
 * CONTRACT SOURCE OF TRUTH: `@aivo/events`
 *   - packages/events/src/index.ts        → `HomeworkSessionCompletedPayload`
 *   - apps/web/src/server/events/types.ts → the runtime mirror the web spine consumes
 *
 * GL-X-2: this service now depends on `@aivo/events` at RUNTIME — the event
 * name, the NATS subject rule (`subjectFor`) and the payload TYPE all come
 * from the package. Nothing about the contract is restated locally, so a
 * change to the canonical interface is a COMPILE ERROR here rather than a
 * silent producer/consumer divergence.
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

import { EVENTS, subjectFor, type HomeworkSessionCompletedPayload } from "@aivo/events";

/**
 * Event `type` and NATS subject, taken from `@aivo/events` at RUNTIME
 * (GL-X-2) rather than restated as string literals here. The registry owns
 * the name and `subjectFor` owns the subject rule, so this service can no
 * longer drift from the spine by editing a local constant.
 */
export const HOMEWORK_SESSION_COMPLETED_TYPE = EVENTS.HOMEWORK_SESSION_COMPLETED;

/** Canonical NATS subject for the homework completion event. */
export const HOMEWORK_SESSION_COMPLETED_SUBJECT = subjectFor(
  HOMEWORK_SESSION_COMPLETED_TYPE,
);

/**
 * GL-X-2: the payload type is the CANONICAL one, re-exported from
 * `@aivo/events` — not a hand-kept mirror. A field change in the contract
 * is now a compile error here instead of a silent divergence.
 */
export type { HomeworkSessionCompletedPayload };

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
  /** Server-bound skill/standard id. */
  skill?: string;
  /**
   * Whether the learner attempted this problem. When omitted, a problem that
   * carries a `correct` or `selfReportedCorrect` verdict is treated as attempted.
   */
  attempted?: boolean;
  /** Server-verified correctness verdict. */
  correct?: boolean;
  /** Advisory caller self-report (never counted as verified correctness or mastery). */
  selfReportedCorrect?: boolean;
  /** True only when verified by a server-owned scorer/answer key. */
  serverVerified?: boolean;
  /** True only for fresh independently qualified checks (not guided homework). */
  independentEvidenceEligible?: boolean;
  evidenceRole?: "participation_only" | "practice_only" | "independent_target";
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
  return (
    typeof problem.correct === "boolean" ||
    typeof problem.selfReportedCorrect === "boolean"
  );
}

/**
 * BH05: only server-verified answers count as verified `problemsCorrect`.
 * Unflagged legacy caller booleans (`serverVerified !== true`) are advisory
 * participation signals, never authoritative correctness.
 */
function isServerVerifiedCorrect(problem: SummarizableProblem): boolean {
  return problem.serverVerified === true && problem.correct === true;
}

function isIndependentMasteryEligible(problem: SummarizableProblem): boolean {
  return (
    problem.serverVerified === true &&
    problem.independentEvidenceEligible === true &&
    problem.evidenceRole !== "participation_only" &&
    problem.evidenceRole !== "practice_only"
  );
}

/**
 * XP rule (documented + simple): 10 XP per server-verified correct problem,
 * plus a 5 XP completion bonus for finishing the session, plus a 20 XP
 * "perfect run" bonus when every attempted problem was server-verified correct.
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
 * BH05 / HW-04: Build per-skill mastery updates ONLY from problems that are both
 * `serverVerified === true` AND `independentEvidenceEligible === true` with an
 * explicit server-bound `skill` (never folding unverified or skill-less homework
 * into a subject aggregate). Guided homework (`practice_only`) and caller
 * self-reports (`participation_only`) always produce `{}`.
 */
function computeMasteryUpdates(
  problems: SummarizableProblem[],
): Record<string, number> {
  const tally = new Map<string, { attempted: number; correct: number }>();
  for (const problem of problems) {
    if (!wasAttempted(problem) || !isIndependentMasteryEligible(problem)) continue;
    const skill = problem.skill?.trim();
    if (!skill) continue;
    const entry = tally.get(skill) ?? { attempted: 0, correct: 0 };
    entry.attempted += 1;
    if (isServerVerifiedCorrect(problem)) entry.correct += 1;
    tally.set(skill, entry);
  }
  const updates: Record<string, number> = {};
  for (const [skill, { attempted, correct }] of tally) {
    updates[skill] = attempted > 0 ? correct / attempted : 0;
  }
  return updates;
}

/**
 * Compute the `homework.session.completed` payload from a session record.
 * Enforces BH05 / HW-04 so caller self-reports and guided homework never emit
 * authoritative mastery updates.
 */
export function summarizeCompletedSession(
  session: SummarizableSession,
  now: Date = new Date(),
): HomeworkSessionCompletedPayload {
  const problems = session.problems ?? [];
  const attemptedProblems = problems.filter(wasAttempted);
  const problemsAttempted = attemptedProblems.length;
  const problemsCorrect = attemptedProblems.filter(isServerVerifiedCorrect).length;
  const completionQuality =
    problemsAttempted > 0 ? problemsCorrect / problemsAttempted : 0;
  const masteryUpdates = computeMasteryUpdates(problems);
  const hasVerifiedIndependent =
    Object.keys(masteryUpdates).length > 0 &&
    attemptedProblems.some(isIndependentMasteryEligible);
  const hasServerVerified = attemptedProblems.some((p) => p.serverVerified === true);

  return {
    sessionId: session.id,
    learnerId: session.learnerId,
    subject: session.subject,
    problemsAttempted,
    problemsCorrect,
    masteryUpdates,
    completionQuality,
    xpEarned: computeXpEarned(problemsAttempted, problemsCorrect),
    durationSeconds: computeDurationSeconds(session, now),
    evidenceAuthority: hasVerifiedIndependent
      ? "verified_independent"
      : hasServerVerified
        ? "practice_only"
        : "participation_only",
  };
}
