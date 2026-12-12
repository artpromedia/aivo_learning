import type { Page, Response } from "@playwright/test";

/**
 * What the stage is told about its own lesson-shell prepare, read from the
 * page's network traffic. Nothing here sends a request.
 *
 * learning-svc answers the stage's POST inside its interactive budget (25 s,
 * services/learning-svc/src/services/prepare-operation.ts). A lesson that is
 * ready by then comes back in the POST. Otherwise the POST answers 202
 * `preparing`, the work goes on, and the stage reads the outcome from
 * `GET .../lesson-shell/prepare` with the same Idempotency-Key until it is no
 * longer pending, for up to 120 s from the POST (PREPARE_RECONCILE_BUDGET_MS
 * in apps/web/src/lib/api/lesson-shell.ts). The stage falls back to that read
 * as well when the POST goes unanswered for 45 s or is answered HTTP 504.
 *
 * Only a prepare that sends an Idempotency-Key and opts in can be answered
 * 202. Plain navigation and "Start fresh" do both. "Keep going" (a prepare
 * with a resumeSessionId) does neither, so learning-svc answers it in the
 * POST, however long that takes.
 *
 * The 202 is the ordinary answer whenever the served-lesson gate has to
 * review a lesson it holds no verdict for: on Deploy — Staging #1266 a
 * prepare took 18 s with a stored verdict, which leaves 7 s of the budget,
 * and a review adds model calls on top. A lesson whose content has changed is
 * reviewed again on its first serve.
 */

/** How long the stage's POST, or its first reconcile read, may take to be answered. */
export const PREPARE_ANSWER_TIMEOUT_MS = 60_000;
/** How long a prepare may take to reach its outcome once the stage has been sent to its reconcile read. */
export const PREPARE_RECONCILE_TIMEOUT_MS = 120_000;

/**
 * The PrepareLessonResponse contract (@aivo/lesson-shell): HTTP 200 carries
 * explicit shell states — `ready` (with a persisted sessionId), `resume`, and
 * the gate denials (missing_brain, baseline_required, empty_curriculum,
 * subscription_needed, weekly_limit_reached, learner_inactive,
 * tutor_unavailable). Only `ready` is lesson readiness.
 */
export interface PrepareEnvelope {
  status?: string;
  /** The prepare operation's own state: `pending`, `ready`, `refused`, `expired` or `not_found`. */
  operationState?: string;
  operationKey?: string;
  retryable?: boolean;
  sessionId?: string;
  stateContext?: { reason?: string; planId?: string; subject?: string } | null;
  resume?: { sessionId?: string } | null;
  /**
   * The BFF's setup-degrade envelope (`{ status: "error", error: { code } }`),
   * or, on a typed service refusal, learning-svc's own body, where `error` is
   * the refusal code itself (`{ error: "lesson_gate_failed", code: "lesson_gate_failed", ... }`).
   */
  error?: { code?: string; message?: string } | string | null;
  /** A typed service refusal's code and its diagnosis (codes only). */
  code?: string;
  /**
   * Why the service refused, a code: learning-svc's 503
   * `lesson_generation_unavailable` names it here (`no_generated_lesson`,
   * a generation failure, ...).
   */
  reason?: unknown;
  failedGates?: unknown;
  reviewFailureReasons?: unknown;
  verdictOutcome?: unknown;
  verdictSource?: unknown;
  /** With `objective_drift`: the concept family keys the check read on each side. */
  objectiveDrift?: { contractFamilies?: unknown; lessonFamilies?: unknown; lessonRole?: unknown } | null;
  /**
   * With `lesson_generation_unavailable`: where the generation failed. The
   * parse stage and first refused path for `schema_invalid`, the failed gate
   * keys for `grounding_gate_failed`, the responsible-AI violation codes for
   * `safety_denied`. Codes and paths only.
   */
  generationFailure?: { stage?: unknown; path?: unknown; gates?: unknown; safety?: unknown } | null;
}

const GENERATION_FAILURE_CODE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const generationFailureCode = (value: unknown): string | null =>
  typeof value === "string" && GENERATION_FAILURE_CODE_RE.test(value) ? value : null;

/**
 * Where a refused generation failed, as one log fragment of codes:
 * `stage=activity@step:s2.activity.content` for `schema_invalid`,
 * `generationGates=objective-alignment` for `grounding_gate_failed`. Null when
 * the body names nothing safe to print. Deploy run 48708540036 refused with
 * `schema_invalid` and no stage, so its log could not say which parse step
 * failed.
 */
export function generationFailureSummary(envelope: PrepareEnvelope | null | undefined): string | null {
  const failure = envelope?.generationFailure;
  if (!failure || typeof failure !== "object") return null;
  const parts: string[] = [];
  const stage = generationFailureCode(failure.stage);
  const path = generationFailureCode(failure.path);
  if (stage) parts.push(`stage=${stage}${path ? `@${path}` : ""}`);
  const gates = Array.isArray(failure.gates)
    ? failure.gates.map(generationFailureCode).filter((gate): gate is string => gate !== null).slice(0, 8)
    : [];
  if (gates.length > 0) parts.push(`generationGates=${gates.join(",")}`);
  // safety_denied: the responsible-AI rules that refused the draft (staging
  // run 48853854550 refused ccss-math.4.MD.A.1 lessons with no rule named).
  const safety = Array.isArray(failure.safety)
    ? failure.safety.map(generationFailureCode).filter((code): code is string => code !== null).slice(0, 8)
    : [];
  if (safety.length > 0) parts.push(`safety=${safety.join(",")}`);
  return parts.length > 0 ? parts.join(" ") : null;
}

/**
 * The two prepare authorities the shell's `dual()` client knows: learning-svc
 * through the BFF first; the web-local mirror ONLY when the BFF answers a
 * setup-degrade (unconfigured / unreachable / 502 / 503). The lesson session
 * id the shell binds its browser Focus session to (`sessionRef`) is whatever
 * the authority that answered `ready` persisted, so a journey observes the
 * stage's OWN prepare instead of preparing through a store the stage may
 * never read (Deploy — Staging #928: a web-local pre-prepare produced an id
 * the stage's learning-svc prepare never saw; the lock poll waited on it).
 */
export const PREPARE_PATHS: Record<string, "learning-svc" | "web-local"> = {
  "/api/bff/learning/api/learning/lesson-shell/prepare": "learning-svc",
  "/api/lesson-shell/prepare": "web-local",
};

const CORRELATION_HEADERS = ["x-request-id", "x-correlation-id", "x-aivo-request-id", "cf-ray"] as const;

export function pathnameOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
}

/** The stage's prepare (POST) or its read of that prepare's outcome (GET), on either authority. */
export function isPrepareExchange(response: Response): boolean {
  const method = response.request().method();
  return (method === "POST" || method === "GET") && Object.hasOwn(PREPARE_PATHS, pathnameOf(response.url()));
}

export interface PrepareObservation {
  authority: "learning-svc" | "web-local";
  httpStatus: number;
  envelope: PrepareEnvelope | null;
  correlationId: string | null;
  /** True when the answer came from the stage's reconcile read (GET), not from the POST. */
  reconciled: boolean;
  /** Answers that said `preparing` before this one: the POST's 202 and every pending read. */
  pendingAnswers: number;
  /**
   * The HTTP status of a POST the stage did not take as the outcome (504)
   * before it read this one; null when the POST was not answered that way.
   */
  ambiguousWriteStatus: number | null;
}

export async function observePrepare(response: Response): Promise<PrepareObservation> {
  const headers = response.headers();
  const json = (await response.json().catch(() => null)) as { data?: unknown } | null;
  return {
    authority: PREPARE_PATHS[pathnameOf(response.url())] ?? "web-local",
    httpStatus: response.status(),
    envelope: ((json && typeof json === "object" && "data" in json ? json.data : json) ?? null) as PrepareEnvelope | null,
    correlationId: CORRELATION_HEADERS.map((h) => headers[h]).find(Boolean) ?? null,
    reconciled: response.request().method() === "GET",
    pendingAnswers: 0,
    ambiguousWriteStatus: null,
  };
}

/**
 * The prepare is still running, decided the way the stage's client decides it
 * (`prepareLessonShell` in apps/web/src/lib/api/lesson-shell.ts): a POST is
 * pending only as HTTP 202 whose body says `preparing` or `pending`; a
 * reconcile read is pending only as a 2xx whose body says so. Any other read
 * ends the client's loop, so it is the outcome here as well.
 */
export function isPreparing(observed: PrepareObservation): boolean {
  const says = observed.envelope?.status === "preparing" || observed.envelope?.operationState === "pending";
  if (!says) return false;
  return observed.reconciled ? observed.httpStatus >= 200 && observed.httpStatus < 300 : observed.httpStatus === 202;
}

/**
 * A POST the stage's client does not take as the outcome. HTTP 504 tells it
 * the write may or may not have happened, so it reads the outcome with the
 * same Idempotency-Key (`ambiguous` in `postPrepareWithDeadline`). A read
 * answered 404 after that means the write was never recorded: the client then
 * reports the 504, and the 404 is the outcome here, with
 * `ambiguousWriteStatus` saying what came before it.
 */
export function isAmbiguousWrite(observed: PrepareObservation): boolean {
  return !observed.reconciled && observed.httpStatus === 504;
}

export interface PrepareOutcomeTimeouts {
  /** Limit for the first answer. Default PREPARE_ANSWER_TIMEOUT_MS. */
  answerTimeoutMs?: number;
  /** Limit from the first `preparing` answer, or a POST answered 504, to the outcome. Default PREPARE_RECONCILE_TIMEOUT_MS. */
  reconcileTimeoutMs?: number;
}

/**
 * The outcome of the stage's NEXT prepare. Call it BEFORE the action that
 * sends the request (navigation, reload, a resume choice): it listens from
 * that moment, so no answer is missed.
 *
 * The POST's answer is the outcome unless it says `preparing` or is HTTP
 * 504; then the outcome is the first reconcile read that is not pending. A
 * confirmed retryable expiry may lead to one same-key restart. A
 * reconcile read with no observed POST answer (the stage gave up on a silent
 * POST) counts the same way. Rejects, naming how far the prepare got, when no
 * outcome arrives in time or the page closes first.
 */
export function nextPrepareOutcome(page: Page, timeouts: PrepareOutcomeTimeouts = {}): Promise<PrepareObservation> {
  const answerTimeoutMs = timeouts.answerTimeoutMs ?? PREPARE_ANSWER_TIMEOUT_MS;
  const reconcileTimeoutMs = timeouts.reconcileTimeoutMs ?? PREPARE_RECONCILE_TIMEOUT_MS;
  const outcome = new Promise<PrepareObservation>((resolve, reject) => {
    let pendingAnswers = 0;
    let lastPending: PrepareObservation | null = null;
    let ambiguousWrite: PrepareObservation | null = null;
    let reconciling = false;
    let recoveryKey: string | null = null;
    let done = false;
    let chain: Promise<void> = Promise.resolve();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (settle: () => void) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      page.off("response", onResponse);
      page.off("close", onClose);
      settle();
    };
    const deadline = (ms: number, message: () => string) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => finish(() => reject(new Error(message()))), ms);
      timer.unref?.();
    };
    // This limit runs from the first answer that sends the stage to its reconcile read, and later pending
    // answers do not extend it. The stage's own budget runs from the moment it sends the POST, so the stage
    // stops reading before this limit ends, by however long that first answer took.
    const followReconcile = (first: PrepareObservation) => {
      if (reconciling) return;
      reconciling = true;
      deadline(
        reconcileTimeoutMs,
        () =>
          `the stage's lesson-shell prepare (${first.authority}) ` +
          `${ambiguousWrite ? `was answered HTTP ${ambiguousWrite.httpStatus}` : "answered `preparing`"} and reached no outcome within ` +
          `${reconcileTimeoutMs} ms: ${pendingAnswers} answer(s) said it was still running ` +
          `(correlation ${(lastPending ?? ambiguousWrite)?.correlationId ?? "n/a"})`,
      );
    };
    const handle = async (response: Response) => {
      if (done) return;
      const observed = await observePrepare(response);
      if (done) return;
      const body = observed.envelope;
      if (recoveryKey !== null) {
        if (observed.authority !== "learning-svc" ||
            response.request().headers()["idempotency-key"] !== recoveryKey ||
            (body?.operationKey !== undefined && body.operationKey !== recoveryKey)) {
          finish(() => reject(new Error("lesson prepare changed operation during expiry recovery")));
          return;
        }
      } else if (observed.authority === "learning-svc" && observed.reconciled && observed.httpStatus === 200 &&
                 body?.status === "expired" && body.operationState === "expired" &&
                 body.code === "prepare_operation_expired" && body.retryable === true && !body.sessionId &&
                 body.operationKey && body.operationKey === response.request().headers()["idempotency-key"] &&
                 (!lastPending?.envelope?.operationKey || lastPending.envelope.operationKey === body.operationKey)) {
        // Observe only the application's single same-key retry. No request
        // is sent by this helper and a second expiry is a terminal failure.
        recoveryKey = body.operationKey;
        reconciling = false;
        deadline(answerTimeoutMs, () => "the stage did not recover its expired lesson prepare");
        return;
      }
      if (isAmbiguousWrite(observed)) {
        ambiguousWrite = observed;
        followReconcile(observed);
        return;
      }
      if (!isPreparing(observed)) {
        finish(() => resolve({ ...observed, pendingAnswers, ambiguousWriteStatus: ambiguousWrite?.httpStatus ?? null }));
        return;
      }
      pendingAnswers += 1;
      lastPending = observed;
      followReconcile(observed);
    };
    // One response at a time, in arrival order: a body read must not let a later answer overtake an earlier one.
    const onResponse = (response: Response) => {
      if (done || !isPrepareExchange(response)) return;
      chain = chain.then(() => handle(response)).catch((error: unknown) => finish(() => reject(error)));
    };
    const onClose = () => finish(() => reject(new Error("the page closed before the stage's lesson-shell prepare reached an outcome")));
    page.on("response", onResponse);
    page.on("close", onClose);
    deadline(answerTimeoutMs, () => `the stage's lesson-shell prepare went unanswered for ${answerTimeoutMs} ms`);
  });
  // A caller that fails before it awaits this (a navigation error, say) must not leave an unhandled rejection behind.
  outcome.catch(() => undefined);
  return outcome;
}
