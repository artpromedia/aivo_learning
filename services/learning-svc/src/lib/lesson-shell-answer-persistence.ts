/**
 * C04 — durable answer persistence for the lesson-shell answer route.
 *
 * The verdict event row is CORRECTNESS data now: the tutor agent's decision
 * record keys on it (`resolveLessonShellVerdict` in tutor-svc resolves the
 * observation receipt to `lesson_shell_events` row `<attemptKey>:verdict`),
 * mastery observations derive from the stored outcome, and a lost HTTP
 * response is recovered by replaying the committed attempt. So an attempt is
 * committed as ONE transaction — state + attempt row + verdict row + the
 * sibling scaffold/stage/adjust rows — or not at all; nothing here swallows
 * an insert error. (`logShellEvent` in routes/lesson-shell.ts stays
 * best-effort for the engagement events that are observability only.)
 *
 * Fault injection: `injectAnswerPersistenceFault` arms an in-process fault
 * at one of the named points between the writes so a test can prove that a
 * failure after the state write rolls back the state, that the client's
 * retry with the same attempt key then commits exactly once, and that a
 * partially written attempt never becomes a verdict without a receipt. The
 * seam is process-local (never an env var) and refuses to arm in production.
 */
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { lessonShellEvents } from "@aivo/db";
import { canonicalAnswerInput, type AnswerResult } from "@aivo/lesson-shell";

export type AnswerFaultPoint =
  | "after_state_write"
  | "after_attempt_event"
  | "after_verdict_event"
  | "before_commit";

export class AnswerPersistenceFault extends Error {
  readonly point: AnswerFaultPoint;
  constructor(point: AnswerFaultPoint) {
    super(`injected lesson-shell answer persistence fault at ${point}`);
    this.name = "AnswerPersistenceFault";
    this.point = point;
  }
}

let armed: { point: AnswerFaultPoint; remaining: number } | null = null;

/** Arm a fault at `point` for the next `times` answer commits (tests only). */
export function injectAnswerPersistenceFault(point: AnswerFaultPoint, times = 1): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error("answer persistence faults cannot be armed in production");
  }
  armed = { point, remaining: Math.max(1, times) };
}

export function clearAnswerPersistenceFaults(): void {
  armed = null;
}

/** Throw the armed fault when the commit reaches `point`; otherwise a no-op. */
export async function answerFaultPoint(point: AnswerFaultPoint): Promise<void> {
  if (!armed || armed.point !== point || armed.remaining <= 0) return;
  armed.remaining -= 1;
  if (armed.remaining <= 0) armed = null;
  throw new AnswerPersistenceFault(point);
}

/** `sha256:<hex>` over the canonical scoped input (stepId + response). */
export function answerInputDigest(stepId: string, response: unknown): string {
  return `sha256:${createHash("sha256").update(canonicalAnswerInput({ stepId, response })).digest("hex")}`;
}

/** The verdict row's event type for a scoring result (the `:verdict` row). */
export function verdictEventTypeFor(result: AnswerResult): string {
  return result === "correct"
    ? "answer_correct"
    : result === "support"
      ? "scaffold_applied"
      : result === "incorrect"
        ? "answer_incorrect"
        : result === "recorded"
          ? "response_recorded"
          : "response_submitted";
}

/**
 * The event types a `<attemptKey>:verdict` row can carry (one per scoring
 * result; `response_submitted` is the "accepted" verdict of an unscored
 * step). Any other row under a verdict slot — or any row other than a
 * `response_submitted` attempt under the attempt key itself — is NOT a
 * committed attempt: the replay lookup must refuse it as a client defect
 * (409 attempt_key_collision), never answer a retryable 500 that no retry
 * of the same key can satisfy (C04 fix 2).
 */
export const VERDICT_EVENT_TYPES: ReadonlySet<string> = new Set(["answer_correct", "answer_incorrect", "scaffold_applied", "response_submitted", "response_recorded"]);
export const ATTEMPT_EVENT_TYPE = "response_submitted";
/** The only event the runtime writes under `<attemptKey>:adjust` (a planned continuation). */
export const ADJUST_EVENT_TYPE = "difficulty_adjusted";

export function isVerdictEventType(eventType: string): boolean {
  return VERDICT_EVENT_TYPES.has(eventType);
}

/** The scoring result a verdict row's type + snapshot encodes. */
export function resultForVerdictRow(row: { eventType: string; payload: unknown }): AnswerResult {
  const snap = (row.payload ?? {}) as { result?: unknown };
  if (snap.result === "correct" || snap.result === "incorrect" || snap.result === "support" || snap.result === "accepted" || snap.result === "recorded") {
    return snap.result;
  }
  return row.eventType === "answer_correct"
    ? "correct"
    : row.eventType === "answer_incorrect"
      ? "incorrect"
      : row.eventType === "scaffold_applied"
        ? "support"
        : "accepted";
}

export interface ShellEventInsert {
  sessionId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
  eventType: string;
  stepId: string | null;
  payload: Record<string, unknown>;
  clientEventId: string;
}

export interface ShellEventRow {
  id: string;
  createdAt: Date;
  eventType: string;
  stepId: string | null;
  payload: unknown;
}

export interface RecordedShellEvent extends ShellEventRow {
  /** false when the (session, clientEventId) row already existed (a replay). */
  created: boolean;
}

/**
 * The (session, client_event_id) slot a required row needs already holds a
 * DIFFERENT event (another type or step): the attempt-key namespace was
 * pre-empted. The transaction aborts and the route answers 409
 * `attempt_key_collision` — never a retryable 500, because no retry of the
 * same key can ever land. Defence in depth behind the wire schema's
 * namespace rule (`isValidAttemptKey`).
 */
export class ShellEventCollision extends Error {
  constructor(
    readonly requested: { eventType: string; stepId: string | null; clientEventId: string },
    readonly existing: ShellEventRow,
  ) {
    super(`lesson_shell_event_collision:${requested.clientEventId}:${requested.eventType}!=${existing.eventType}`);
    this.name = "ShellEventCollision";
  }
}

/**
 * Insert one REQUIRED event row inside the caller's transaction. A conflict
 * on (session, client_event_id) is the same attempt landing twice ONLY when
 * the existing row is the same event (type + step) — then it is returned; a
 * different event under that key is a namespace collision (thrown). Any
 * other failure propagates and rolls the whole attempt back. Never catches.
 */
export async function recordShellEventStrict(tx: any, args: ShellEventInsert): Promise<RecordedShellEvent> {
  const [inserted] = await tx
    .insert(lessonShellEvents)
    .values({
      lessonSessionId: args.sessionId,
      tenantId: args.tenantId,
      learnerId: args.learnerId,
      tutorSlug: args.tutorSlug,
      eventType: args.eventType,
      stepId: args.stepId,
      payload: args.payload,
      clientEventId: args.clientEventId,
    })
    .onConflictDoNothing()
    .returning({
      id: lessonShellEvents.id,
      createdAt: lessonShellEvents.createdAt,
      eventType: lessonShellEvents.eventType,
      stepId: lessonShellEvents.stepId,
      payload: lessonShellEvents.payload,
    });
  if (inserted) return { ...inserted, id: String(inserted.id), created: true };
  const existing = await findShellEvent(tx, args.sessionId, args.clientEventId);
  if (!existing) {
    throw new Error(`lesson_shell_event_not_recorded:${args.eventType}:${args.clientEventId}`);
  }
  if (existing.eventType !== args.eventType || (existing.stepId ?? null) !== (args.stepId ?? null)) {
    throw new ShellEventCollision({ eventType: args.eventType, stepId: args.stepId, clientEventId: args.clientEventId }, existing);
  }
  return { ...existing, created: false };
}

export async function findShellEvent(
  db: any,
  sessionId: string,
  clientEventId: string,
): Promise<ShellEventRow | null> {
  const [row] = await db
    .select({
      id: lessonShellEvents.id,
      createdAt: lessonShellEvents.createdAt,
      eventType: lessonShellEvents.eventType,
      payload: lessonShellEvents.payload,
      stepId: lessonShellEvents.stepId,
    })
    .from(lessonShellEvents)
    .where(and(eq(lessonShellEvents.lessonSessionId, sessionId), eq(lessonShellEvents.clientEventId, clientEventId)))
    .limit(1);
  return row ? { ...row, id: String(row.id) } : null;
}
