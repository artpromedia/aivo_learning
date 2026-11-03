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
  /** BH-03: right after the whole-learner safety escalation was enqueued (tests: the escalation path failing inside the commit). */
  | "after_safety_escalation"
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

/** Scoring results that make an attempt a GRADED answer (mirrors isGradedOutcome). */
const GRADED_ATTEMPT_RESULTS: ReadonlySet<string> = new Set(["correct", "incorrect", "support"]);

export interface AttemptTelemetryRow {
  eventType: string;
  stepId: string | null;
  clientEventId: string | null;
  payload: unknown;
}

export interface AttemptTelemetry {
  /** Most-used client input mode across the skill's graded attempts (captured, never inferred). */
  inputMode: string | null;
  /** Mean captured client latency across the skill's graded attempts; null when none was captured. */
  responseLatencyMs: number | null;
}

/**
 * D-A: the captured telemetry completion writes onto each
 * `adaptive_mastery_evidence` row, aggregated PER SKILL from the real
 * attempt rows (`response_submitted`, payload `{result, inputMode,
 * clientMs, …}` — see the answer route). `skillOf` maps a step id to the
 * evidence key its graded outcome landed on; a step it does not map is not
 * graded evidence and is skipped. Pass rows in commit order (the dominant
 * input-mode tie-break is first use).
 *
 * Counted: graded attempts only (result correct / incorrect / support), so
 * ungraded acceptances — reading time on welcome / teach / reflect steps —
 * never move the latency. NOT counted:
 *   - runtime-owned `<attemptKey>:…` rows (an unscored step's verdict row
 *     shares the `response_submitted` type);
 *   - ACCESS-BARRIER attempts (payload.accessBarrier, result `recorded`):
 *     made while a required support was unavailable, they are excluded from
 *     every evidence owner (access_barrier_events.excludedEvidenceIds) and
 *     an access barrier is never read as ability — so they move neither the
 *     latency nor the input mode of the evidence row.
 * Latency is a supportive signal only: it is recorded, never used to grade.
 * An uncaptured clientMs (absent / null / 0) stays out of the mean, and a
 * skill with no captured value keeps null — never a fabricated 0.
 */
export function aggregateAttemptTelemetry(
  rows: readonly AttemptTelemetryRow[],
  skillOf: (stepId: string) => string | undefined,
): Map<string, AttemptTelemetry> {
  const acc = new Map<string, { modes: Map<string, number>; latencySum: number; latencyN: number }>();
  for (const row of rows) {
    if (row.eventType !== ATTEMPT_EVENT_TYPE || !row.stepId) continue;
    if (typeof row.clientEventId === "string" && row.clientEventId.includes(":")) continue;
    const p = (row.payload ?? {}) as { result?: unknown; inputMode?: unknown; clientMs?: unknown; accessBarrier?: unknown };
    if (p.accessBarrier != null) continue;
    if (typeof p.result !== "string" || !GRADED_ATTEMPT_RESULTS.has(p.result)) continue;
    const skill = skillOf(row.stepId);
    if (skill === undefined) continue;
    const cur = acc.get(skill) ?? { modes: new Map<string, number>(), latencySum: 0, latencyN: 0 };
    if (typeof p.inputMode === "string" && p.inputMode.length > 0) {
      cur.modes.set(p.inputMode, (cur.modes.get(p.inputMode) ?? 0) + 1);
    }
    if (typeof p.clientMs === "number" && Number.isFinite(p.clientMs) && p.clientMs > 0) {
      cur.latencySum += p.clientMs;
      cur.latencyN += 1;
    }
    acc.set(skill, cur);
  }
  const out = new Map<string, AttemptTelemetry>();
  for (const [skill, cur] of acc) {
    let inputMode: string | null = null;
    let best = 0;
    // Map iteration is insertion order: a strict `>` keeps the first-used mode on a tie.
    for (const [mode, n] of cur.modes) {
      if (n > best) {
        best = n;
        inputMode = mode;
      }
    }
    out.set(skill, {
      inputMode,
      responseLatencyMs: cur.latencyN > 0 ? Math.round(cur.latencySum / cur.latencyN) : null,
    });
  }
  return out;
}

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
        // D02/D03: a `response_recorded` verdict replays as the recorded
        // (never graded) outcome it was, not as an accepted graded step.
        : row.eventType === "response_recorded"
          ? "recorded"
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
