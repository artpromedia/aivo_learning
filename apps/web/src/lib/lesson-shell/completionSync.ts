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
 *   retrying — not confirmed; the request is retryable and the machine
 *              retries it by itself (bounded back-off; at once on
 *              reconnect). Nothing is claimed to be stored on the device;
 *   queued   — the network is down AND the completion intent was READ BACK
 *              from a durable device store (the native outbox), so it
 *              survives an app kill and replays on relaunch;
 *   refused  — the server answered definitively (403 / 404 / 400 / a 409
 *              that is not the retryable session_changed): retrying cannot
 *              help, and the surface must say so.
 *
 * `confirmed` is not a phase: the summary the server returned IS the
 * confirmation (status "complete"); the celebration renders only from it.
 * Every retry is the SAME idempotent completion — the server claims the
 * session once and replays the summary to every later delivery.
 */

export type CompletionSyncPhase = "saving" | "retrying" | "queued" | "refused";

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

/** Transport failures: the request (or its response) never reached us. */
const NETWORK_CODES = new Set(["NETWORK", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503", "SVC_504", "SVC_408"]);
/** Definitive answers — the same request will be refused the same way. */
const DEFINITIVE_CODES = new Set(["SVC_400", "SVC_403", "SVC_404", "SVC_410", "SVC_422", "NOT_FOUND", "FORBIDDEN", "BAD_REQUEST"]);

function details(error: CompletionErrorLike | null | undefined): Record<string, unknown> {
  const d = error?.details;
  return d && typeof d === "object" ? (d as Record<string, unknown>) : {};
}

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 && v.length <= 128 ? v : null);

/** The server's typed reason (bare-body `error` string), if any. */
export function completionFailureReason(error: CompletionErrorLike | null | undefined): string | null {
  const d = details(error);
  return str(d.error) ?? (typeof error?.message === "string" && /^[a-z_]{3,64}$/.test(error.message) ? error.message : null);
}

/** Whether resending the SAME completion can succeed. */
export function completionFailureRetryable(error: CompletionErrorLike | null | undefined): boolean {
  const code = error?.code ?? "NETWORK";
  if (NETWORK_CODES.has(code)) return true;
  if (code === "SVC_409") {
    // Only the documented race (an answer committed while the summary was
    // being built) is retryable; any other 409 is a definitive refusal.
    return details(error).retryable === true || completionFailureReason(error) === "session_changed";
  }
  if (DEFINITIVE_CODES.has(code)) return false;
  // 5xx (a typed completion_not_saved or an older server's bare 500), 401
  // (the auth layer refreshes the token before the next attempt), 429 and
  // anything unknown: the completion is idempotent, so a retry is safe.
  return true;
}

/** True for failures where the request never reached the server (offline-like). */
export function completionFailureIsNetwork(error: CompletionErrorLike | null | undefined): boolean {
  return NETWORK_CODES.has(error?.code ?? "NETWORK");
}

export function completionSyncFromFailure(
  error: CompletionErrorLike | null | undefined,
  ctx: { sessionId: string; attempts: number; savedOnDevice: boolean; online: boolean },
): CompletionSyncState {
  const retryable = completionFailureRetryable(error);
  const offlineLike = completionFailureIsNetwork(error) || !ctx.online;
  const d = details(error);
  return {
    sessionId: ctx.sessionId,
    phase: !retryable ? "refused" : offlineLike && ctx.savedOnDevice ? "queued" : "retrying",
    code: error?.code ?? "NETWORK",
    reason: completionFailureReason(error),
    correlationId: str(d.correlationId),
    sqlstate: typeof d.sqlstate === "string" && /^[0-9A-Z]{5}$/.test(d.sqlstate) ? d.sqlstate : null,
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

/** A testID-safe token (the native stage stamps code / correlation id as invisible ids). */
export function completionDiagnosticToken(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value.length === 0) return null;
  const t = value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  return t.length > 0 ? t : null;
}
