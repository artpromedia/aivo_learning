/**
 * C04 — durable answer persistence for the web-local lesson-shell runtime:
 * the PGlite mirror of services/learning-svc/src/lib/lesson-shell-answer-
 * persistence.ts + the replay helpers of its answer route.
 *
 * One attempt = ONE transaction: shell state + attempt row + verdict receipt
 * row + the sibling scaffold/stage/adjust rows, or nothing. The verdict row
 * (`<attemptKey>:verdict`) is the canonical receipt the answer response
 * carries on the original AND every replay; a lost HTTP response is
 * recovered by resending the SAME attempt key, which replays the committed
 * verdict verbatim and never re-scores. Nothing here swallows an insert
 * error (`logShellEvent` in ./store stays best-effort for the engagement
 * events that are observability only).
 *
 * Fault injection: `injectAnswerPersistenceFault` arms a process-local fault
 * at a named point between the writes (tests only; refuses in production).
 */
import { enterpriseFeatureFlags } from "@aivo/feature-flags";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  ANSWER_KEY_REUSED,
  ATTEMPT_EVENT_SUFFIXES,
  canonicalAnswerInput,
  learnerProjectors,
  revealFor,
  verdictClientEventId,
  type AnswerReceipt,
  type AnswerRequest,
  type AnswerResponse,
  type AnswerResult,
  type LessonShellState,
  type Step,
} from "@aivo/lesson-shell/server";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { duplicateAnswerResponse, type ShellSessionData } from "./store";

/** A drizzle transaction handle of the web-local database. */
export type ShellTx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type DbLike = Db | ShellTx;

export type AnswerFaultPoint = "after_state_write" | "after_attempt_event" | "after_verdict_event" | "before_commit";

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
  if (process.env.NODE_ENV === "production") throw new Error("answer persistence faults cannot be armed in production");
  armed = { point, remaining: Math.max(1, times) };
}

export function clearAnswerPersistenceFaults(): void {
  armed = null;
}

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

export function verdictEventTypeFor(result: AnswerResult): string {
  return result === "correct"
    ? "answer_correct"
    : result === "support"
      ? "scaffold_applied"
      : result === "incorrect"
        ? "answer_incorrect"
        : "response_submitted";
}

/**
 * The event types a `<attemptKey>:verdict` row can carry (one per scoring
 * result; `response_submitted` is the "accepted" verdict of an unscored
 * step). Any other row under a verdict slot — or any row other than a
 * `response_submitted` attempt under the attempt key itself — is NOT a
 * committed attempt: the replay lookup refuses it as a client defect (409
 * attempt_key_collision), never a retryable 500 no retry of the same key
 * can satisfy (C04 fix 2; mirrors learning-svc).
 */
export const VERDICT_EVENT_TYPES: ReadonlySet<string> = new Set(["answer_correct", "answer_incorrect", "scaffold_applied", "response_submitted"]);
export const ATTEMPT_EVENT_TYPE = "response_submitted";
/** The only event the runtime writes under `<attemptKey>:adjust` (a planned continuation). */
export const ADJUST_EVENT_TYPE = "difficulty_adjusted";

export function isVerdictEventType(eventType: string): boolean {
  return VERDICT_EVENT_TYPES.has(eventType);
}

export function resultForVerdictRow(row: { eventType: string; payload: unknown }): AnswerResult {
  const snap = (row.payload ?? {}) as { result?: unknown };
  if (snap.result === "correct" || snap.result === "incorrect" || snap.result === "support" || snap.result === "accepted") {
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

export interface AnswerScope {
  sessionId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug: string;
}

export interface ShellEventInsert extends AnswerScope {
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
 * Insert one REQUIRED event row in the caller's transaction. A conflict on
 * (session, client_event_id) is the same attempt landing twice ONLY when the
 * existing row is the same event (type + step) — then it is returned; a
 * different event under that key is a namespace collision (thrown). Any
 * other failure propagates and rolls the attempt back. Never catches.
 */
export async function recordShellEventStrict(tx: DbLike, args: ShellEventInsert): Promise<RecordedShellEvent> {
  const [inserted] = await tx
    .insert(s.webLessonShellEvents)
    .values({
      tenantId: args.tenantId,
      sessionId: args.sessionId,
      learnerId: args.learnerId,
      tutorSlug: args.tutorSlug,
      eventType: args.eventType,
      stepId: args.stepId,
      payload: args.payload,
      clientEventId: args.clientEventId,
    })
    .onConflictDoNothing()
    .returning({
      id: s.webLessonShellEvents.id,
      createdAt: s.webLessonShellEvents.createdAt,
      eventType: s.webLessonShellEvents.eventType,
      stepId: s.webLessonShellEvents.stepId,
      payload: s.webLessonShellEvents.payload,
    });
  if (inserted) return { ...inserted, created: true };
  const existing = await findShellEvent(tx, args.sessionId, args.clientEventId);
  if (!existing) throw new Error(`lesson_shell_event_not_recorded:${args.eventType}:${args.clientEventId}`);
  if (existing.eventType !== args.eventType || (existing.stepId ?? null) !== (args.stepId ?? null)) {
    throw new ShellEventCollision({ eventType: args.eventType, stepId: args.stepId, clientEventId: args.clientEventId }, existing);
  }
  return { ...existing, created: false };
}

export async function findShellEvent(db: DbLike, sessionId: string, clientEventId: string): Promise<ShellEventRow | null> {
  const [row] = await db
    .select({
      id: s.webLessonShellEvents.id,
      createdAt: s.webLessonShellEvents.createdAt,
      eventType: s.webLessonShellEvents.eventType,
      stepId: s.webLessonShellEvents.stepId,
      payload: s.webLessonShellEvents.payload,
    })
    .from(s.webLessonShellEvents)
    .where(and(eq(s.webLessonShellEvents.sessionId, sessionId), eq(s.webLessonShellEvents.clientEventId, clientEventId)))
    .limit(1);
  return row ?? null;
}

/** The verdict fields snapshotted on the receipt row so a replay is verbatim. */
export type VerdictSnapshot = Pick<
  AnswerResponse,
  | "result"
  | "scoringVersion"
  | "responseInterpretation"
  | "validity"
  | "reasonCode"
  | "countsTowardMastery"
  | "feedback"
  | "revealHint"
  | "revealAnotherWay"
  | "masteryDelta"
  | "starsDelta"
  | "masteryEst"
  | "stars"
  | "advance"
  | "nextStepIndex"
  | "completed"
  | "practice"
>;

export interface AnswerCommit {
  /** True when this request scored and committed a new attempt. */
  fresh: boolean;
  state: LessonShellState | null;
  response: AnswerResponse;
}

/** A typed non-2xx answer the transaction aborts with (rolled back, never a 500). */
export class AnswerReject extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly detail: string,
  ) {
    super(`answer_rejected:${status}:${code}`);
    this.name = "AnswerReject";
  }
}

/**
 * BH-10 (fail closed): the web-local runtime has NO domain scorer — the
 * banked and whole-learner scorer registries, the task-support evaluators
 * and their district-approval checks exist only in learning-svc. An answer
 * that carries a domain response, or that lands on a domain-task step, is
 * therefore REFUSED here with this typed 409 (`retryable: false`): scored
 * from nothing, persisted as nothing. Before this, the route ignored
 * `domainResponse` and graded `body.response` — which every domain surface
 * sends as `{}` — so a P8 answer that reached the fallback read as WRONG.
 * The client renders the code as a neutral "not checked here" status and
 * keeps the learner's work (lib/lesson-shell/attemptSync.ts); learning-svc
 * never emits it.
 */
export const DOMAIN_TASK_REQUIRES_LEARNING_SVC = "domain_task_requires_learning_svc" as const;

/** Whether an answer is a domain-task answer this runtime must never score or record. */
export function isDomainTaskAnswer(step: Pick<Step, "domainTask">, body: Pick<AnswerRequest, "domainResponse">): boolean {
  return body.domainResponse != null || step.domainTask != null;
}

const isoOf = (v: unknown): string => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());

export function answerReceiptFor(
  sessionId: string,
  stepId: string,
  attemptKey: string,
  row: { id: string; createdAt: unknown; eventType: string },
): AnswerReceipt {
  return {
    kind: "lesson_shell_step",
    receiptId: row.id,
    lessonSessionId: sessionId,
    stepId,
    attemptKey,
    clientEventId: verdictClientEventId(attemptKey),
    eventType: row.eventType,
    recordedAt: isoOf(row.createdAt),
  };
}

/** Project stored steps with the same learner contract for fresh answers and retries. */
export function projectAnswerReplacements(
  steps: Step[],
  renderProfile: ShellSessionData["renderProfile"],
  experienceV2: boolean = enterpriseFeatureFlags.learnerExperienceV2,
) {
  return learnerProjectors(experienceV2).steps(steps, renderProfile);
}

/**
 * Replay an attempt this session already accepted under `attemptKey`: the
 * stored verdict and its canonical receipt, never a re-score. Missing
 * receipt rows (a pre-C04 commit whose best-effort inserts were lost) are
 * repaired from the server-owned stored outcome inside the caller's
 * transaction. A reused key whose input differs from the committed attempt
 * is refused.
 */
export async function replayCommittedAttempt(
  tx: DbLike,
  scope: AnswerScope,
  current: ShellSessionData,
  step: Step,
  attemptKey: string,
  inputDigest: string | null,
): Promise<AnswerCommit> {
  const { lesson, state } = current;
  const appliedHere = state.applied[step.id] === attemptKey;
  const storedOutcome = appliedHere ? ([...state.outcomes].reverse().find((o) => o.stepId === step.id) ?? null) : null;
  if (inputDigest && storedOutcome && answerInputDigest(step.id, storedOutcome.response) !== inputDigest) {
    throw new AnswerReject(409, ANSWER_KEY_REUSED, `attempt key ${attemptKey} was already used for a different response on ${step.id}`);
  }

  let attemptRow = await findShellEvent(tx, scope.sessionId, attemptKey);
  let verdictRow = await findShellEvent(tx, scope.sessionId, verdictClientEventId(attemptKey));
  // C04 fix 2: a row under the attempt key that is not an attempt, or under
  // the verdict slot that is not a verdict, is a namespace collision — never
  // something to replay or "repair" from. Refused as a client defect.
  if (attemptRow && attemptRow.eventType !== ATTEMPT_EVENT_TYPE) {
    throw new ShellEventCollision({ eventType: ATTEMPT_EVENT_TYPE, stepId: step.id, clientEventId: attemptKey }, attemptRow);
  }
  // C04 fix 4: an attempt row is a COMMITTED attempt only when this runtime
  // wrote it — every row the answer transaction records carries the
  // server's inputDigest — or when the state names the key as applied (a
  // pre-C04 best-effort row). Any other `response_submitted` row under the
  // key (a client-posted event that reached the log, a direct write) is a
  // namespace collision: never replayed, never "repaired" into a verdict.
  const serverWrittenAttempt = attemptRow ? typeof (attemptRow.payload as { inputDigest?: unknown } | null)?.inputDigest === "string" : false;
  if (attemptRow && !serverWrittenAttempt && !appliedHere) {
    throw new ShellEventCollision({ eventType: ATTEMPT_EVENT_TYPE, stepId: step.id, clientEventId: attemptKey }, attemptRow);
  }
  if (verdictRow && !isVerdictEventType(verdictRow.eventType)) {
    throw new ShellEventCollision({ eventType: "verdict", stepId: step.id, clientEventId: verdictClientEventId(attemptKey) }, verdictRow);
  }
  if (!attemptRow || !verdictRow) {
    // The repaired verdict comes from the server-owned stored outcome; an
    // attempt row's own `result` is trusted only when the server wrote it.
    const attemptResult = serverWrittenAttempt ? (attemptRow?.payload as { result?: unknown } | null)?.result : undefined;
    const known: AnswerResult | null =
      storedOutcome?.result ??
      (attemptResult === "correct" || attemptResult === "incorrect" || attemptResult === "support" || attemptResult === "accepted"
        ? attemptResult
        : null) ??
      (appliedHere ? "accepted" : null);
    if (!known) throw new Error(`replay_without_committed_verdict:${attemptKey}`);
    const result: AnswerResult = known;
    const repairedDigest = inputDigest ?? (storedOutcome ? answerInputDigest(step.id, storedOutcome.response) : null);
    if (!attemptRow) {
      attemptRow = await recordShellEventStrict(tx, {
        ...scope,
        eventType: "response_submitted",
        stepId: step.id,
        clientEventId: attemptKey,
        payload: { result, inputDigest: repairedDigest, repaired: true },
      });
    }
    if (!verdictRow) {
      const snapshot: VerdictSnapshot = {
        result,
        feedback: "Already saved — nice work!",
        revealHint: null,
        revealAnotherWay: null,
        masteryDelta: storedOutcome?.masteryDelta ?? 0,
        starsDelta: storedOutcome?.starsDelta ?? 0,
        masteryEst: state.masteryEst,
        stars: state.stars,
        advance: result !== "incorrect",
        nextStepIndex: state.completedAt ? null : state.stepIndex,
        completed: Boolean(state.completedAt),
        // D01 §1 / C03: the durable outcome's own classification, never re-derived.
        practice: storedOutcome?.practice ?? null,
      };
      verdictRow = await recordShellEventStrict(tx, {
        ...scope,
        eventType: verdictEventTypeFor(result),
        stepId: step.id,
        clientEventId: verdictClientEventId(attemptKey),
        payload: { masteryDelta: snapshot.masteryDelta, starsDelta: snapshot.starsDelta, inputDigest: repairedDigest, repaired: true, verdict: snapshot },
      });
    }
  }

  const snap = ((verdictRow.payload as { verdict?: VerdictSnapshot } | null)?.verdict ?? null) as VerdictSnapshot | null;
  const result = resultForVerdictRow(verdictRow);
  const stepIndex = lesson.steps.findIndex((st) => st.id === step.id);
  const adjustRow = await findShellEvent(tx, scope.sessionId, `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.adjust}`);
  // C04 fix 3: only the continuation row THIS attempt's commit wrote may
  // feed the replay — a foreign row under the `:adjust` slot is a namespace
  // collision (409 attempt_key_collision), exactly like the verdict slot;
  // never a continuation the original verdict did not carry.
  if (adjustRow && adjustRow.eventType !== ADJUST_EVENT_TYPE) {
    throw new ShellEventCollision(
      { eventType: ADJUST_EVENT_TYPE, stepId: step.id, clientEventId: `${attemptKey}${ATTEMPT_EVENT_SUFFIXES.adjust}` },
      adjustRow,
    );
  }
  // Projected exactly like the original response (and learning-svc's
  // replay): with the learner's render profile, so a reducedChoices
  // continuation replays with the same `reduced` subsets it was served with.
  const replacementSteps =
    adjustRow && stepIndex >= 0 && result !== "incorrect"
      ? projectAnswerReplacements(lesson.steps.slice(stepIndex + 1), current.renderProfile)
      : null;
  return {
    fresh: false,
    state: null,
    response: {
      result,
      feedback: snap?.feedback ?? "Already saved — nice work!",
      revealHint: snap?.revealHint ?? null,
      revealAnotherWay: snap?.revealAnotherWay ?? null,
      reveal: result === "support" ? revealFor(step) : null,
      masteryDelta: snap?.masteryDelta ?? (Number((verdictRow.payload as { masteryDelta?: unknown } | null)?.masteryDelta ?? 0) || 0),
      starsDelta: snap?.starsDelta ?? 0,
      masteryEst: state.masteryEst,
      stars: state.stars,
      advance: result !== "incorrect",
      nextStepIndex: state.completedAt ? null : result === "incorrect" ? Math.max(0, stepIndex) : state.stepIndex,
      ...(snap?.responseInterpretation?.version === "gentle-attempt/v1" ? {
        scoringVersion: snap.scoringVersion, responseInterpretation: snap.responseInterpretation,
        validity: snap.validity, reasonCode: snap.reasonCode, countsTowardMastery: snap.countsTowardMastery,
        advance: snap.advance, nextStepIndex: state.completedAt ? null : snap.advance ? state.stepIndex : Math.max(0, stepIndex),
      } : {}),
      replacementSteps,
      completed: Boolean(state.completedAt),
      usage: null,
      receipt: answerReceiptFor(scope.sessionId, step.id, attemptKey, verdictRow),
      replayed: true,
      // D01 §1 / C03: the classification snapshotted with the verdict; for a
      // pre-D01 row the durable outcome still carries it. Never re-derived.
      practice: snap?.practice ?? storedOutcome?.practice ?? null,
    },
  };
}

/** A step answered under ANOTHER key (stale cursor, completed session). */
export async function legacyReplay(tx: DbLike, scope: AnswerScope, current: ShellSessionData, step: Step): Promise<AnswerCommit> {
  const appliedKey = current.state.applied[step.id];
  if (appliedKey) return replayCommittedAttempt(tx, scope, current, step, appliedKey, null);
  return { fresh: false, state: null, response: { ...duplicateAnswerResponse(current, step.id), receipt: null, replayed: true } };
}

