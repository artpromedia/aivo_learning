/**
 * P04 — the lesson COMPLETION's sync state: pure, dependency-free, shared by
 * the web shell and the native stage through `useLessonSession`.
 *
 * WHY: nightly 35815707186 (android shard 1 + tablet) ended on "We couldn't
 * save your lesson" after the final, server-verified step. The machine threw
 * the server's answer away (`setErrorCode("save")` only), so the surface
 * could not say WHICH failure it was — and it claimed "your work is saved on
 * this device" whether or not anything was. A completion is now described
 * by what is actually true:
 *
 *   saving   — the completion request is on the wire (no claim yet);
 *   retrying — not confirmed; a resend can succeed (the network dropped the
 *              response while the device is online, the server or its
 *              gateway was unavailable — 502/503/504 — or the server said
 *              the failure was transient) and the machine resends it by
 *              itself (bounded back-off; at once on reconnect). Nothing is
 *              claimed about the device or the network;
 *   queued   — the DEVICE is offline (the request itself could not be sent,
 *              or the connectivity signal reads offline) AND the completion
 *              intent was READ BACK from a durable device store (the native
 *              outbox), so it survives an app kill and replays on relaunch.
 *              Only here may the surface say "you're offline";
 *   deferred — the server answered that THIS failure cannot heal by
 *              resending (`retryable: false`: an integrity or internal
 *              failure). The device stops resending; nothing is dropped —
 *              every answer already has its server receipt and the server's
 *              unclaimed-completion sweeper finishes the claim once fixed —
 *              and the learner may leave;
 *   refused  — the server answered definitively about the REQUEST (403 /
 *              404 / 400 / a 409 that is not the retryable session_changed):
 *              it can never succeed, and the surface must say so.
 *
 * `confirmed` is not a phase: the summary the server returned IS the
 * confirmation (status "complete"); the celebration renders only from it.
 * Every resend is the SAME idempotent completion — the server claims the
 * session once and replays the summary to every later delivery.
 */

export type CompletionSyncPhase = "saving" | "retrying" | "queued" | "deferred" | "refused";

export interface CompletionSyncState {
  sessionId: string;
  phase: CompletionSyncPhase;
  /** Transport / server code of the last failure (NETWORK, SVC_500, SVC_409 …). */
  code: string | null;
  /** The server's typed reason, when it gave one (completion_not_saved, session_changed …). */
  reason: string | null;
  /** Server correlation id for support — never learner content. */
  correlationId: string | null;
  /** SQLSTATE the server reported for an aborted completion, when it reported one. */
  sqlstate: string | null;
  /** The server-side operation that failed (closed vocabulary: claim, engagement, …), when reported. */
  stage: string | null;
  /** Schema identity of what the database refused — relation / column NAMES only, never values. */
  relation: string | null;
  column: string | null;
  retryable: boolean;
  /** Completion requests sent for this session so far. */
  attempts: number;
  /** The completion intent is held by a durable device store (read back, never assumed). */
  savedOnDevice: boolean;
  /** A background retry is on the wire right now. */
  inFlight: boolean;
}

interface CompletionErrorLike {
  code?: string;
  message?: string;
  details?: unknown;
}

/** The request itself never reached the server: the only transport failure that says anything about the DEVICE. */
const NETWORK_CODE = "NETWORK";
/**
 * The server side (our API, its gateway / the BFF's upstream) did not answer
 * this time: a resend can succeed, but the DEVICE is not offline — these
 * must never read as "you're offline".
 */
const SERVER_UNAVAILABLE_CODES = new Set(["SERVICE_UNREACHABLE", "SVC_502", "SVC_503", "SVC_504", "SVC_408", "SVC_429"]);
/** Definitive answers — the same request will be refused the same way. */
const DEFINITIVE_CODES = new Set(["SVC_400", "SVC_403", "SVC_404", "SVC_410", "SVC_422", "NOT_FOUND", "FORBIDDEN", "BAD_REQUEST"]);

function details(error: CompletionErrorLike | null | undefined): Record<string, unknown> {
  const d = error?.details;
  return d && typeof d === "object" ? (d as Record<string, unknown>) : {};
}

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 && v.length <= 128 ? v : null);

/** A SQL identifier the server sent as schema identity (table / column name), or null. */
const identifier = (v: unknown): string | null =>
  typeof v === "string" && /^[a-z_][a-z0-9_$]{0,62}$/i.test(v) ? v : null;

/** The server's typed reason (bare-body `error` string), if any. */
export function completionFailureReason(error: CompletionErrorLike | null | undefined): string | null {
  const d = details(error);
  return str(d.error) ?? (typeof error?.message === "string" && /^[a-z_]{3,64}$/.test(error.message) ? error.message : null);
}

/** True when the server itself said this completion failure cannot heal by resending. */
function serverSaidNotRetryable(error: CompletionErrorLike | null | undefined): boolean {
  const code = error?.code ?? NETWORK_CODE;
  return /^SVC_5\d\d$/.test(code) && details(error).retryable === false;
}

/** Whether resending the SAME completion can succeed. */
export function completionFailureRetryable(error: CompletionErrorLike | null | undefined): boolean {
  const code = error?.code ?? NETWORK_CODE;
  if (code === NETWORK_CODE || SERVER_UNAVAILABLE_CODES.has(code)) return true;
  if (code === "SVC_409") {
    // Only the documented race (an answer committed while the summary was
    // being built) is retryable; any other 409 is a definitive refusal.
    return details(error).retryable === true || completionFailureReason(error) === "session_changed";
  }
  if (DEFINITIVE_CODES.has(code)) return false;
  // The server classified its own failure (P04 learning-svc): integrity /
  // internal failures fail the same way on every resend.
  if (serverSaidNotRetryable(error)) return false;
  // A transient-typed 5xx, an older server's bare 500, 401 (the auth layer
  // refreshes the token before the next attempt) and anything unknown: the
  // completion is idempotent, so a resend is safe and can succeed.
  return true;
}

/** True ONLY when the request itself could not be sent (fetch threw): the device is cut off. */
export function completionFailureIsNetwork(error: CompletionErrorLike | null | undefined): boolean {
  return (error?.code ?? NETWORK_CODE) === NETWORK_CODE;
}

export function completionSyncFromFailure(
  error: CompletionErrorLike | null | undefined,
  ctx: { sessionId: string; attempts: number; savedOnDevice: boolean; online: boolean },
): CompletionSyncState {
  const retryable = completionFailureRetryable(error);
  // "Offline" is a fact about the DEVICE: the request could not be sent, or
  // the connectivity signal reads offline. A 502/503/504 from our side of
  // the wire is the server being unavailable, never "you're offline".
  const deviceOffline = completionFailureIsNetwork(error) || !ctx.online;
  const d = details(error);
  const phase: CompletionSyncPhase = retryable
    ? deviceOffline && ctx.savedOnDevice
      ? "queued"
      : "retrying"
    : serverSaidNotRetryable(error)
      ? "deferred"
      : "refused";
  return {
    sessionId: ctx.sessionId,
    phase,
    code: error?.code ?? NETWORK_CODE,
    reason: completionFailureReason(error),
    correlationId: str(d.correlationId),
    sqlstate: typeof d.sqlstate === "string" && /^[0-9A-Z]{5}$/.test(d.sqlstate) ? d.sqlstate : null,
    stage: typeof d.stage === "string" && /^[a-z_]{1,40}$/.test(d.stage) ? d.stage : null,
    relation: identifier(d.relation),
    column: identifier(d.column),
    retryable,
    attempts: ctx.attempts,
    savedOnDevice: ctx.savedOnDevice,
    inFlight: false,
  };
}

/** Back-off before the machine's own next attempt: 2 s, 5 s, 15 s, 30 s, then every 60 s. */
export function completionRetryDelayMs(attempts: number): number {
  const ladder = [2_000, 5_000, 15_000, 30_000];
  return ladder[Math.max(0, attempts - 1)] ?? 60_000;
}

/**
 * The machine's own resends stop after this many attempts (≈ 9 minutes of
 * back-off): past it only an explicit "Try again", a reconnect or the
 * durable outbox resends — and the learner is offered the way out.
 */
export const COMPLETION_AUTO_RETRY_LIMIT = 12;

/** A testID-safe token (the native stage stamps code / correlation id as invisible ids). */
export function completionDiagnosticToken(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value.length === 0) return null;
  const t = value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  return t.length > 0 ? t : null;
}
