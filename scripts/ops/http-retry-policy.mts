/**
 * http-retry-policy.mts — the bounded 429 / transient recovery policy the
 * staging fixture controller (and its lease transport) sends every request
 * through.
 *
 * Mobile E2E #595 (run 36032552911) died in seed-preflight on
 * "therapist caseload read failed: HTTP 429". The previous helper allowed four
 * attempts, waited 2/4/8 s without a Retry-After (14 s in total, against a
 * one-minute limiter window) and gave up on any Retry-After above 30 s. This
 * module replaces it with:
 *
 *   - a total ELAPSED budget and a maximum attempt count per request, and a
 *     per-attempt timeout (a hung request aborts instead of hanging the job);
 *   - Retry-After parsed in both RFC 9110 forms (delta-seconds and HTTP-date).
 *     A valid server delay is a MINIMUM wait: it is never clamped down. When
 *     the wait does not fit the remaining budget the request fails at once
 *     with `rate-limit-budget-exhausted` instead of sending early;
 *   - replay safety by request class. Reads replay. A write replays a 429 only
 *     when its call site declares idempotent semantics, or declares that the
 *     endpoint's 429s come from a pre-handler limiter AND the response carries
 *     that limiter's signature. A write is never replayed after a timeout, a
 *     network error or a 5xx;
 *   - cancellation (AbortSignal) that stops both an in-flight attempt and a
 *     pending wait;
 *   - sanitized diagnostics: endpoint template, status, attempt, elapsed and
 *     wait times, retry reason and a random correlation id. Never headers,
 *     bodies, cookies, tokens or query strings.
 *
 * Clock, sleep, random source and fetch are injectable so the tests run the
 * whole ladder (including 60 s Retry-After values) on a fake clock.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Policy
// ─────────────────────────────────────────────────────────────────────────────

export interface RetryPolicy {
  /** Total attempts including the first. */
  maxAttempts: number;
  /** Total elapsed budget for one logical request: every attempt plus every wait. */
  budgetMs: number;
  /** Per-attempt timeout; the attempt is aborted when it expires. */
  requestTimeoutMs: number;
  /** Backoff when the server gives no usable delay: base * 2^(attempt-1), capped. */
  backoffBaseMs: number;
  backoffCapMs: number;
}

/**
 * Defaults. family-svc's global limiter is 120 requests per one-minute window
 * (@fastify/rate-limit, in-memory per replica), so a 429's Retry-After is at
 * most ~60 s. The budget covers one full window plus a second partial one and
 * the attempts themselves; without any Retry-After the backoff floors alone
 * (5+10+20+30+30 = 95 s) outlast a whole window. Everything stays far inside
 * the seed-preflight step and the fixture-lease TTLs.
 */
export const DEFAULT_RETRY_POLICY: Readonly<RetryPolicy> = Object.freeze({
  maxAttempts: 6,
  budgetMs: 180_000,
  requestTimeoutMs: 30_000,
  backoffBaseMs: 5_000,
  backoffCapMs: 30_000,
});

/** Upper bound of the jitter added on top of a server-provided delay. */
const MAX_JITTER_MS = 1_000;

// ─────────────────────────────────────────────────────────────────────────────
// Retry-After
// ─────────────────────────────────────────────────────────────────────────────

export type RetryAfter =
  | { kind: "delay"; ms: number; form: "delta-seconds" | "http-date" }
  | { kind: "none"; reason: "absent" | "malformed" | "zero" | "expired" };

const DELTA_SECONDS = /^\d+$/;
// IMF-fixdate (the form servers MUST send) plus the two obsolete forms RFC 9110
// §5.6.7 still asks recipients to accept.
const HTTP_DATE = [
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), \d{2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4} \d{2}:\d{2}:\d{2} GMT$/,
  /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), \d{2}-(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{2} \d{2}:\d{2}:\d{2} GMT$/,
  /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [ \d]\d \d{2}:\d{2}:\d{2} \d{4}$/,
];

/**
 * Parse a Retry-After value (RFC 9110 §10.2.3).
 *   - delta-seconds: a non-negative integer. "0" means no server minimum.
 *     A value too large to represent exactly is an infinite delay, which no
 *     budget can hold, so the request fails as budget-exhausted.
 *   - HTTP-date: a delay until that instant; a date at or before `nowMs` is
 *     expired (no server minimum).
 *   - Anything else (negative, fractional, garbage) is malformed and ignored.
 */
export function parseRetryAfter(value: string | null | undefined, nowMs: number): RetryAfter {
  const v = (value ?? "").trim();
  if (v === "") return { kind: "none", reason: "absent" };
  if (DELTA_SECONDS.test(v)) {
    const seconds = Number(v);
    if (seconds === 0) return { kind: "none", reason: "zero" };
    const ms = Number.isSafeInteger(seconds) && Number.isSafeInteger(seconds * 1000) ? seconds * 1000 : Number.POSITIVE_INFINITY;
    return { kind: "delay", ms, form: "delta-seconds" };
  }
  if (HTTP_DATE.some((re) => re.test(v))) {
    const at = Date.parse(v.endsWith("GMT") ? v : `${v} GMT`);
    if (!Number.isFinite(at)) return { kind: "none", reason: "malformed" };
    const ms = at - nowMs;
    return ms > 0 ? { kind: "delay", ms, form: "http-date" } : { kind: "none", reason: "expired" };
  }
  return { kind: "none", reason: "malformed" };
}

/** Bounded exponential backoff with additive jitter: the floor is never undercut. */
export function backoffMs(attempt: number, policy: RetryPolicy, random: () => number): number {
  const floor = Math.min(policy.backoffCapMs, policy.backoffBaseMs * 2 ** Math.max(0, attempt - 1));
  return Math.round(floor + clampUnit(random()) * floor * 0.25);
}

/** A server delay is a minimum: jitter only ever adds (at most 10 %, at most 1 s). */
export function serverDelayWithJitterMs(delayMs: number, random: () => number): number {
  if (!Number.isFinite(delayMs)) return delayMs;
  return Math.ceil(delayMs + clampUnit(random()) * Math.min(MAX_JITTER_MS, delayMs * 0.1));
}

function clampUnit(x: number): number {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// Replay safety
// ─────────────────────────────────────────────────────────────────────────────

/**
 * How a request may be replayed.
 *   - "read": GET/HEAD. Replays a 429 and a timed-out or network-failed attempt.
 *   - "idempotent": a write that is safe to repeat EVEN WHILE an earlier
 *     attempt may still be running (compare-and-set, set-to-value PUT/PATCH,
 *     DELETE that treats "already gone" as done, sign-ins, derived reads over
 *     POST). Same replays as a read.
 *   - "sequential-idempotent": a check-then-insert converge route. Repeating it
 *     AFTER the earlier attempt finished reaches the same state, but two runs
 *     overlapping could both insert. Replays a 429 (a response came back, so
 *     the earlier attempt is over); never replays after a timeout or network
 *     error, where it may still be running.
 *   - "pre-handler-429": a non-idempotent write whose endpoint only answers 429
 *     from a limiter that runs BEFORE the handler (verified in the service
 *     code). Replays a 429 only when the response carries that limiter's
 *     signature (see isPreHandlerLimiterRejection); never replays after a
 *     timeout, network error or 5xx.
 *   - "unsafe": any other write. Never replayed; a 429 fails explicitly.
 */
export type ReplayClass = "read" | "idempotent" | "sequential-idempotent" | "pre-handler-429" | "unsafe";

export function defaultReplayClass(method: string): ReplayClass {
  const m = method.toUpperCase();
  return m === "GET" || m === "HEAD" ? "read" : "unsafe";
}

/**
 * The @fastify/rate-limit rejection signature. The plugin's onRequest hook
 * answers 429 before the body is parsed or any handler runs. Its 429 always has:
 *   - x-ratelimit-limit (numeric) and x-ratelimit-remaining FORCED TO 0
 *     (draft-spec mode: ratelimit-limit / ratelimit-remaining), and
 *   - its own error body: Fastify's default
 *     {"statusCode":429,"error":"Too Many Requests","message":"Rate limit exceeded, retry in …"},
 *     or identity-svc's reshaped {"error":"Rate limit exceeded, retry in …"}.
 * Headers alone are NOT proof: the plugin also stamps x-ratelimit-* on every
 * response it lets through, so a handler's own 429 (family-svc's invite limiter,
 * @aivo/rate-limit, the web app's authorize()) carries them too, and may have
 * written something first. The web BFF relays these headers on a 429 (see
 * apps/web/src/app/api/bff/[svc]/[...path]/route.ts).
 */
export async function isPreHandlerLimiterRejection(res: Response): Promise<boolean> {
  if (res.status !== 429) return false;
  const h = res.headers;
  const limit = (h.get("x-ratelimit-limit") ?? h.get("ratelimit-limit"))?.trim();
  const remaining = (h.get("x-ratelimit-remaining") ?? h.get("ratelimit-remaining"))?.trim();
  if (!limit || !/^\d+$/.test(limit) || remaining !== "0") return false;
  let body: unknown;
  try {
    body = JSON.parse(await res.clone().text());
  } catch {
    return false;
  }
  if (!body || typeof body !== "object") return false;
  const o = body as Record<string, unknown>;
  const limiterMessage = (v: unknown) => typeof v === "string" && /^Rate limit exceeded, retry in /.test(v);
  return (o.statusCode === 429 && o.error === "Too Many Requests" && limiterMessage(o.message)) || limiterMessage(o.error);
}

// ─────────────────────────────────────────────────────────────────────────────
// Errors
// ─────────────────────────────────────────────────────────────────────────────

export type RetryFailureCode =
  | "rate-limit-budget-exhausted"
  | "rate-limited-write-not-replayed"
  | "request-timeout"
  | "request-failed"
  | "cancelled";

export class HttpRetryError extends Error {
  readonly code: RetryFailureCode;
  readonly endpoint: string;
  readonly attempts: number;
  readonly elapsedMs: number;
  readonly status: number | null;
  readonly correlationId?: string;
  constructor(
    code: RetryFailureCode,
    endpoint: string,
    detail: string,
    info: { attempts: number; elapsedMs: number; status: number | null; correlationId?: string },
  ) {
    super(`${code}: ${endpoint} — ${detail}`);
    this.name = "HttpRetryError";
    this.code = code;
    this.endpoint = endpoint;
    this.attempts = info.attempts;
    this.elapsedMs = info.elapsedMs;
    this.status = info.status;
    if (info.correlationId) this.correlationId = info.correlationId;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Diagnostics
// ─────────────────────────────────────────────────────────────────────────────

export interface RetryEvent {
  event: "http-retry";
  /** Method + sanitized path template, e.g. "GET /api/bff/family/api/family/therapist/caseload". */
  endpoint: string;
  /** The fixture alias being converged, when the caller knows it. */
  alias?: string;
  status: number | null;
  attempt: number;
  elapsedMs: number;
  waitMs: number;
  reason: "rate-limited" | "timeout" | "network-error";
  /** The parsed Retry-After, e.g. "60 s (delta-seconds)", "absent", "malformed", "n/a". */
  retryAfter: string;
  /** Random per-attempt id sent as x-request-id; family-svc echoes it and logs it. */
  correlationId: string;
  /** Upstream x-request-id echoed on the response, when present and well-formed. */
  upstreamRequestId?: string;
}

const ID_SEGMENT = [
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, // uuid
  /^\d+$/, // numeric id
  /^[0-9a-f]{16,}$/i, // hex id / hash
  /%/, // anything url-encoded (emails, tokens)
  /^(?=.*[A-Z0-9])[A-Za-z0-9_-]{20,}$/, // opaque token / base64url id (a lowercase route word like "language-preferences" is not)
  /@/, // an email in a path
];

/**
 * Method + path with every id-like segment replaced by ":id" and the query
 * dropped. Only this template ever reaches a log line or an error message.
 */
export function endpointTemplate(method: string, url: string): string {
  let pathname: string;
  try {
    pathname = new URL(url, "http://template.invalid").pathname;
  } catch {
    pathname = "/<unparseable>";
  }
  const segs = pathname.split("/").map((s) => (s !== "" && ID_SEGMENT.some((re) => re.test(s)) ? ":id" : s));
  return `${method.toUpperCase()} ${segs.join("/")}`;
}

/**
 * Release a response body we will not read. Fire-and-forget: cancelling one
 * branch of a tee()d body (a cloned Response) only settles once the other
 * branch is cancelled too, so awaiting it can hang forever.
 */
function discardBody(res: Response): void {
  res.body?.cancel().catch(() => {});
}

function safeUpstreamRequestId(res: Response): string | undefined {
  const v = res.headers.get("x-request-id");
  return v && /^[A-Za-z0-9._:-]{1,128}$/.test(v) ? v : undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// The retrying fetch
// ─────────────────────────────────────────────────────────────────────────────

export interface RetryDeps {
  fetch: typeof fetch;
  now: () => number;
  /** Must reject (with any error) when the signal aborts before the wait ends. */
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  random: () => number;
  /** Per-attempt correlation id; default is random and carries nothing secret. */
  correlationId: () => string;
  onEvent: (e: RetryEvent) => void;
}

export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new Error("aborted"));
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(signal?.reason ?? new Error("aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

let correlationSeq = 0;
function defaultCorrelationId(): string {
  correlationSeq += 1;
  return `fxc-${Math.random().toString(36).slice(2, 10)}-${correlationSeq}`;
}

export const DEFAULT_RETRY_DEPS: RetryDeps = {
  fetch: (...args) => fetch(...args),
  now: () => Date.now(),
  sleep: abortableSleep,
  random: Math.random,
  correlationId: defaultCorrelationId,
  onEvent: () => {},
};

export interface RetryRequest {
  url: string;
  init: RequestInit;
  /** Defaults from the method: GET/HEAD are reads, every other method is unsafe. */
  replay?: ReplayClass;
  /** For diagnostics only. */
  alias?: string;
  /** Caller cancellation; aborts the in-flight attempt and any pending wait. */
  signal?: AbortSignal;
  policy?: Partial<RetryPolicy>;
  /** Optional caller-assigned x-request-id for the first attempt (safe correlation token). */
  requestId?: string;
}

/**
 * Send one logical request under the retry policy. Returns the first response
 * that is not a replayable 429 (including 4xx/5xx: the caller's own error path
 * decides what those mean). Throws HttpRetryError when the budget runs out,
 * a write's 429 must not be replayed, an attempt times out or fails and may
 * not be replayed, or the caller cancels.
 */
export async function fetchWithRetryPolicy(request: RetryRequest, deps: Partial<RetryDeps> = {}): Promise<Response> {
  const d: RetryDeps = { ...DEFAULT_RETRY_DEPS, ...deps };
  const policy: RetryPolicy = { ...DEFAULT_RETRY_POLICY, ...request.policy };
  const method = (request.init.method ?? "GET").toUpperCase();
  const replay = request.replay ?? defaultReplayClass(method);
  const endpoint = endpointTemplate(method, request.url);
  const start = d.now();
  const elapsed = () => d.now() - start;
  let lastCorrelationId: string | undefined;
  const fail = (code: RetryFailureCode, detail: string, attempts: number, status: number | null): never => {
    throw new HttpRetryError(code, endpoint, detail, {
      attempts,
      elapsedMs: elapsed(),
      status,
      ...(lastCorrelationId ? { correlationId: lastCorrelationId } : {}),
    });
  };
  const cancelled = (attempt: number, status: number | null) => fail("cancelled", `cancelled after ${attempt} attempt(s)`, attempt, status);
  /** A wait is only worth taking when a full attempt still fits the budget after it. */
  const fitsAnotherAttempt = (waitMs: number) =>
    elapsed() + waitMs + Math.min(policy.requestTimeoutMs, policy.budgetMs) <= policy.budgetMs;

  for (let attempt = 1; ; attempt++) {
    if (request.signal?.aborted) cancelled(attempt - 1, null);
    const correlationId = attempt === 1 && request.requestId ? request.requestId : d.correlationId();
    lastCorrelationId = correlationId;
    // A plain object (callers and tests read init.headers by key), plus this
    // attempt's correlation id.
    const headers: Record<string, string> = {};
    new Headers(request.init.headers).forEach((value, name) => {
      headers[name] = value;
    });
    headers["x-request-id"] = correlationId;
    const perAttempt = new AbortController();
    const onCallerAbort = () => perAttempt.abort(request.signal?.reason);
    request.signal?.addEventListener("abort", onCallerAbort, { once: true });
    let timedOut = false;
    // Never shortened by the budget: every wait below is only taken when a
    // FULL attempt still fits after it, so a write never goes out with a
    // sub-second timeout it then reports as "ambiguous".
    const attemptTimeoutMs = Math.max(1, Math.min(policy.requestTimeoutMs, policy.budgetMs));
    const timer = setTimeout(() => {
      timedOut = true;
      perAttempt.abort(new Error("request timeout"));
    }, attemptTimeoutMs);

    let res: Response | null = null;
    let failure: "timeout" | "network-error" | null = null;
    try {
      res = await d.fetch(request.url, { ...request.init, headers, signal: perAttempt.signal });
    } catch {
      if (request.signal?.aborted) cancelled(attempt, null);
      failure = timedOut ? "timeout" : "network-error";
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener("abort", onCallerAbort);
    }

    // ── a failed attempt (no response) ──────────────────────────────────────
    if (res === null) {
      const code: RetryFailureCode = failure === "timeout" ? "request-timeout" : "request-failed";
      const what = failure === "timeout" ? `no response within ${attemptTimeoutMs} ms` : "network error before any response";
      if (replay !== "read" && replay !== "idempotent") {
        fail(
          code,
          replay === "sequential-idempotent"
            ? `${what}; the earlier attempt may still be running, so this check-then-insert route is not replayed`
            : `${what}; a write is never replayed on an ambiguous outcome`,
          attempt,
          null,
        );
      }
      const wait = backoffMs(attempt, policy, d.random);
      if (attempt >= policy.maxAttempts || !fitsAnotherAttempt(wait)) {
        fail(code, `${what} (attempt ${attempt}/${policy.maxAttempts}, ${elapsed()} ms of ${policy.budgetMs} ms)`, attempt, null);
      }
      d.onEvent({ event: "http-retry", endpoint, ...(request.alias ? { alias: request.alias } : {}), status: null, attempt, elapsedMs: elapsed(), waitMs: wait, reason: failure ?? "network-error", retryAfter: "n/a", correlationId });
      try {
        await d.sleep(wait, request.signal);
      } catch {
        cancelled(attempt, null);
      }
      continue;
    }

    // ── a response ──────────────────────────────────────────────────────────
    if (res.status !== 429) return res;

    const upstreamRequestId = safeUpstreamRequestId(res);
    const ra = parseRetryAfter(res.headers.get("retry-after"), d.now());
    const raText = ra.kind === "delay" ? `${Number.isFinite(ra.ms) ? Math.ceil(ra.ms / 1000) : "∞"} s (${ra.form})` : ra.reason;
    const replayable =
      replay === "read" ||
      replay === "idempotent" ||
      replay === "sequential-idempotent" ||
      (replay === "pre-handler-429" && (await isPreHandlerLimiterRejection(res)));
    if (!replayable) {
      discardBody(res);
      fail(
        "rate-limited-write-not-replayed",
        replay === "pre-handler-429"
          ? "429 without the pre-handler limiter signature (x-ratelimit-remaining 0 + the limiter's own body); the write may have run, so it is not replayed"
          : "429 on a write with no verified idempotency or pre-handler rejection contract; not replayed",
        attempt,
        429,
      );
    }
    const wait = ra.kind === "delay" ? serverDelayWithJitterMs(ra.ms, d.random) : backoffMs(attempt, policy, d.random);
    if (attempt >= policy.maxAttempts) {
      discardBody(res);
      fail(
        "rate-limit-budget-exhausted",
        `still 429 after ${attempt}/${policy.maxAttempts} attempts, ${elapsed()} ms elapsed (last Retry-After ${raText})${upstreamRequestId ? `, upstream x-request-id ${upstreamRequestId}` : ""}`,
        attempt,
        429,
      );
    }
    if (!Number.isFinite(wait) || !fitsAnotherAttempt(wait)) {
      discardBody(res);
      fail(
        "rate-limit-budget-exhausted",
        `429 asks for a ${raText} wait but only ${Math.max(0, policy.budgetMs - elapsed())} ms of the ${policy.budgetMs} ms budget remain, too few for the wait plus a full ${attemptTimeoutMs} ms attempt (attempt ${attempt}/${policy.maxAttempts})${upstreamRequestId ? `, upstream x-request-id ${upstreamRequestId}` : ""}`,
        attempt,
        429,
      );
    }
    discardBody(res);
    d.onEvent({
      event: "http-retry",
      endpoint,
      ...(request.alias ? { alias: request.alias } : {}),
      status: 429,
      attempt,
      elapsedMs: elapsed(),
      waitMs: wait,
      reason: "rate-limited",
      retryAfter: raText,
      correlationId,
      ...(upstreamRequestId ? { upstreamRequestId } : {}),
    });
    try {
      await d.sleep(wait, request.signal);
    } catch {
      cancelled(attempt, 429);
    }
  }
}
