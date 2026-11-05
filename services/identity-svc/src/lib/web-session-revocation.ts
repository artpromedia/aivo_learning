/**
 * Tell the web app to refuse a user's existing sessions.
 *
 * identity-svc deleting a user's `sessions` rows kills their refresh tokens,
 * but the web app (apps/web) seals its own session cookie, which outlives
 * that until its next refresh. The web app therefore exposes
 *
 *   POST ${WEB_INTERNAL_URL}/api/internal/sessions/revoke
 *   x-service-token: <internal service secret>
 *   { "userId": "<users.id>", "reason": "<WebSessionRevocationReason>" }
 *
 * after which every web session of that user issued at or before the call is
 * refused (200 { revoked: true }; 400 / 401 / 503 otherwise).
 *
 * Call this AFTER the database change has committed and outside any
 * transaction: whenever identity-svc revokes all of a user's sessions,
 * deactivates or erases them, changes their role, or resets their password.
 *
 * Contract of `notifyWebSessionsRevoked`:
 *   - never throws; the caller's response does not depend on it;
 *   - 3 s timeout per attempt, one retry on a network error, a timeout or a 5xx;
 *   - a failure is logged as `web_session_revoke_failed` with the reason, the
 *     user id and the cause (never the user's email);
 *   - WEB_INTERNAL_URL unset: nothing is sent. In production one structured
 *     warning is logged per process; elsewhere it is silent.
 */
import { createLogger } from "@aivo/observability";
import { internalServiceToken } from "@aivo/security";

export const WEB_SESSION_REVOCATION_REASONS = [
  "deactivated",
  "role_changed",
  "password_reset",
  "sessions_revoked",
] as const;

export type WebSessionRevocationReason = (typeof WEB_SESSION_REVOCATION_REASONS)[number];

export const WEB_SESSION_REVOKE_PATH = "/api/internal/sessions/revoke";
const DEFAULT_TIMEOUT_MS = 3_000;
const DEFAULT_RETRY_DELAY_MS = 200;
const MAX_ATTEMPTS = 2;

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface WebSessionRevocationLogger {
  warn(data: Record<string, unknown>, message: string): void;
  error(data: Record<string, unknown>, message: string): void;
}

export interface NotifyWebSessionsRevokedOptions {
  /** HTTP client; defaults to the global fetch, resolved per call. */
  fetchImpl?: FetchLike;
  /** Web app base URL; defaults to process.env.WEB_INTERNAL_URL. */
  baseUrl?: string;
  /** Per-attempt timeout (default 3000 ms). */
  timeoutMs?: number;
  /** Pause before the single retry (default 200 ms). */
  retryDelayMs?: number;
  logger?: WebSessionRevocationLogger;
}

export type WebSessionRevocationOutcome =
  | { status: "revoked"; attempts: number }
  | { status: "skipped"; cause: "unconfigured" }
  | { status: "failed"; cause: string; httpStatus?: number; attempts: number };

const defaultLogger = createLogger("identity-svc.web-session-revocation");

let testFetch: FetchLike | null = null;
let testLogger: WebSessionRevocationLogger | null = null;
let warnedUnconfigured = false;

/**
 * Tests only: replace the HTTP client and/or logger used when a call passes
 * none, and reset the once-per-process "unconfigured" warning. `null` restores
 * the defaults.
 */
export function configureWebSessionRevocationForTests(
  overrides: { fetchImpl?: FetchLike | null; logger?: WebSessionRevocationLogger | null } | null,
): void {
  testFetch = overrides?.fetchImpl ?? null;
  testLogger = overrides?.logger ?? null;
  warnedUnconfigured = false;
}

function isWebSessionRevocationReason(value: unknown): value is WebSessionRevocationReason {
  return (WEB_SESSION_REVOCATION_REASONS as readonly unknown[]).includes(value);
}

function errorCause(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") return "timeout";
    return `network_error: ${err.message}`.slice(0, 200);
  }
  return "network_error";
}

/**
 * POST the revocation to the web app. Resolves with what happened; never
 * rejects.
 */
export async function notifyWebSessionsRevoked(
  userId: string,
  reason: WebSessionRevocationReason,
  opts: NotifyWebSessionsRevokedOptions = {},
): Promise<WebSessionRevocationOutcome> {
  const logger = opts.logger ?? testLogger ?? defaultLogger;
  // Only an opaque id is ever logged: anything shaped like an address is not.
  const loggedUserId = typeof userId === "string" && !userId.includes("@") ? userId.slice(0, 128) : "[invalid]";
  const fail = (cause: string, attempts: number, httpStatus?: number): WebSessionRevocationOutcome => {
    try {
      logger.error(
        {
          event: "web_session_revoke_failed",
          reason,
          userId: loggedUserId,
          cause,
          attempts,
          ...(httpStatus !== undefined ? { httpStatus } : {}),
        },
        "web_session_revoke_failed",
      );
    } catch {
      /* logging must never throw into the caller */
    }
    return { status: "failed", cause, attempts, ...(httpStatus !== undefined ? { httpStatus } : {}) };
  };

  try {
    const base = (opts.baseUrl ?? process.env.WEB_INTERNAL_URL ?? "").trim();
    if (!base) {
      if (process.env.NODE_ENV === "production" && !warnedUnconfigured) {
        warnedUnconfigured = true;
        logger.warn(
          {
            event: "web_session_revoke_unconfigured",
            reason,
            detail: "WEB_INTERNAL_URL is unset; web sessions are not revoked when identity-svc revokes access",
          },
          "web_session_revoke_unconfigured",
        );
      }
      return { status: "skipped", cause: "unconfigured" };
    }
    if (typeof userId !== "string" || userId.trim() === "" || userId.length > 128 || userId.includes("@")) {
      return fail("invalid_user_id", 0);
    }
    if (!isWebSessionRevocationReason(reason)) return fail("invalid_reason", 0);

    let url: string;
    try {
      url = new URL(`${base.replace(/\/+$/, "")}${WEB_SESSION_REVOKE_PATH}`).toString();
    } catch {
      return fail("invalid_web_internal_url", 0);
    }

    const token = internalServiceToken();
    if (!token) return fail("internal_secret_unconfigured", 0);

    const doFetch: FetchLike = opts.fetchImpl ?? testFetch ?? ((input, init) => globalThis.fetch(input, init));
    const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const retryDelayMs = opts.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
    const body = JSON.stringify({ userId, reason });

    let lastCause = "network_error";
    let lastStatus: number | undefined;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (attempt > 1 && retryDelayMs > 0) await new Promise((r) => setTimeout(r, retryDelayMs));
      let res: Response;
      try {
        res = await doFetch(url, {
          method: "POST",
          headers: { "content-type": "application/json", "x-service-token": token },
          body,
          // Never follow a redirect: it would carry the internal secret elsewhere.
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        lastCause = errorCause(err);
        lastStatus = undefined;
        continue;
      }
      // Drain the body so the connection is released; its content is not needed.
      await res.text().catch(() => undefined);
      if (res.ok) return { status: "revoked", attempts: attempt };
      lastStatus = res.status;
      lastCause = `http_${res.status}`;
      // 4xx is a contract or configuration error: retrying cannot help.
      if (res.status < 500) return fail(lastCause, attempt, lastStatus);
    }
    return fail(lastCause, MAX_ATTEMPTS, lastStatus);
  } catch (err) {
    return fail(`unexpected: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200), 0);
  }
}

interface AccessState {
  role?: string | null;
  tenantId?: string | null;
  deactivatedAt?: Date | string | null;
}

/**
 * The revocation reason a user-row change calls for: newly deactivated →
 * "deactivated"; role or home tenant changed → "role_changed"; otherwise null
 * (renames, email edits, reactivation and the like keep existing sessions).
 */
export function webRevocationReasonForChange(
  before: AccessState | null | undefined,
  after: AccessState | null | undefined,
): WebSessionRevocationReason | null {
  if (!before || !after) return null;
  if (!before.deactivatedAt && after.deactivatedAt) return "deactivated";
  if (before.role !== after.role) return "role_changed";
  if ((before.tenantId ?? null) !== (after.tenantId ?? null)) return "role_changed";
  return null;
}

/** Notify the web app when a user-row change narrows or changes access. */
export async function notifyWebSessionsIfAccessChanged(
  userId: string,
  before: AccessState | null | undefined,
  after: AccessState | null | undefined,
  opts?: NotifyWebSessionsRevokedOptions,
): Promise<WebSessionRevocationOutcome | null> {
  const reason = webRevocationReasonForChange(before, after);
  return reason ? notifyWebSessionsRevoked(userId, reason, opts) : null;
}
