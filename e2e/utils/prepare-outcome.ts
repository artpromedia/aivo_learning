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
 * in apps/web/src/lib/api/lesson-shell.ts). The stage also falls back to that
 * read when the POST itself goes unanswered for 45 s.
 *
 * The 202 is the ordinary answer whenever the served-lesson gate has to
 * review a lesson it holds no verdict for: on Deploy — Staging #1266 a
 * prepare took 18 s with a stored verdict, which leaves 7 s of the budget,
 * and a review adds model calls on top. A lesson whose content has changed is
 * reviewed again on its first serve.
 */

/** How long the stage's POST, or its first reconcile read, may take to be answered. */
export const PREPARE_ANSWER_TIMEOUT_MS = 60_000;
/** How long a prepare that answered `preparing` may take to reach its outcome. */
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
  failedGates?: unknown;
  reviewFailureReasons?: unknown;
  verdictOutcome?: unknown;
  verdictSource?: unknown;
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
  };
}

/**
 * The prepare is still running, decided the way the stage's client decides it
 * (`prepareLessonShell` in apps/web/src/lib/api/lesson-shell.ts): a POST is
 * pending only as HTTP 202 whose body says `preparing` or `pending`; a
 * reconcile read is pending whenever its body says so.
 */
export function isPreparing(observed: PrepareObservation): boolean {
  const says = observed.envelope?.status === "preparing" || observed.envelope?.operationState === "pending";
  return observed.reconciled ? says : observed.httpStatus === 202 && says;
}

export interface PrepareOutcomeTimeouts {
  /** Limit for the first answer. Default PREPARE_ANSWER_TIMEOUT_MS. */
  answerTimeoutMs?: number;
  /** Limit from the first `preparing` answer to the outcome. Default PREPARE_RECONCILE_TIMEOUT_MS. */
  reconcileTimeoutMs?: number;
}

/**
 * The outcome of the stage's NEXT prepare. Call it BEFORE the action that
 * sends the request (navigation, reload, a resume choice): it listens from
 * that moment, so no answer is missed.
 *
 * The POST's answer is the outcome unless it says `preparing`; then the
 * outcome is the first reconcile read that no longer does. A reconcile read
 * with no observed POST answer (the stage gave up on a silent POST) counts
 * the same way. Rejects, naming how far the prepare got, when no outcome
 * arrives in time or the page closes first.
 */
export function nextPrepareOutcome(page: Page, timeouts: PrepareOutcomeTimeouts = {}): Promise<PrepareObservation> {
  const answerTimeoutMs = timeouts.answerTimeoutMs ?? PREPARE_ANSWER_TIMEOUT_MS;
  const reconcileTimeoutMs = timeouts.reconcileTimeoutMs ?? PREPARE_RECONCILE_TIMEOUT_MS;
  const outcome = new Promise<PrepareObservation>((resolve, reject) => {
    let pendingAnswers = 0;
    let lastPending: PrepareObservation | null = null;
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
    const handle = async (response: Response) => {
      if (done) return;
      const observed = await observePrepare(response);
      if (done) return;
      if (!isPreparing(observed)) {
        finish(() => resolve({ ...observed, pendingAnswers }));
        return;
      }
      pendingAnswers += 1;
      lastPending = observed;
      // The first `preparing` starts the stage's reconcile budget; later ones do not extend it.
      if (pendingAnswers === 1) {
        deadline(
          reconcileTimeoutMs,
          () =>
            `the stage's lesson-shell prepare (${observed.authority}) answered \`preparing\` and reached no outcome within ` +
            `${reconcileTimeoutMs} ms: ${pendingAnswers} answer(s) said it was still running ` +
            `(correlation ${lastPending?.correlationId ?? "n/a"})`,
        );
      }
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
