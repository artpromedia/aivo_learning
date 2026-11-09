/**
 * @aivo/rate-limit — the shared, distributed, multi-replica-safe rate limiter.
 *
 * A per-process `Map` gives no protection once a service runs more than one
 * replica (an attacker just spreads attempts across pods) and leaks memory
 * (one entry per distinct subject, never swept). This package replaces every
 * such Map with a single normalized Postgres token bucket
 * (`rate_limits`, one row per `(scope, subject)` window). The whole
 * check-and-increment is one atomic `INSERT … ON CONFLICT DO UPDATE …
 * RETURNING`, so concurrent requests cannot race past the limit, and the
 * limit holds cluster-wide.
 *
 * Every decision carries the data needed for a correct `Retry-After` header
 * and standard `X-RateLimit-*` headers, and the package ships a `cleanup`
 * sweep that deletes expired rows so the table cannot grow without bound.
 */
import { sql } from "drizzle-orm";

/** Minimal drizzle-compatible handle: anything with `.execute(sql)`. */
export interface RateLimitDb {
  execute: (q: ReturnType<typeof sql>) => Promise<unknown>;
}

export interface ConsumeOptions {
  /** Logical bucket, e.g. "ef:write" or "coupon:redeem". */
  scope: string;
  /** Per-subject key, e.g. the caller's user id or client IP. */
  subject: string;
  /** Max requests allowed per window. */
  burst: number;
  /** Window length in seconds. */
  windowSeconds: number;
}

export interface RateLimitDecision {
  /** Whether this request is within the burst allowance. */
  allowed: boolean;
  /** The request count in the current window (after this attempt). */
  count: number;
  /** Requests still allowed in this window (never negative). */
  remaining: number;
  /** Burst ceiling that was applied. */
  limit: number;
  /** Unix epoch seconds when the current window resets. */
  resetAtEpochSeconds: number;
  /** Seconds until the window resets — the `Retry-After` value when blocked. */
  retryAfterSeconds: number;
}

type Rows = { rows?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;

function toRows(result: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(result)) return result as Array<Record<string, unknown>>;
  const r = result as { rows?: Array<Record<string, unknown>> } | null;
  return r?.rows ?? [];
}

function epochSeconds(value: unknown): number {
  if (value instanceof Date) return Math.ceil(value.getTime() / 1000);
  if (typeof value === "number") return Math.ceil(value / 1000);
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? 0 : Math.ceil(parsed / 1000);
}

/**
 * Atomically record one request and report whether it is within the
 * allowance. When the stored window has expired the counter resets to 1;
 * otherwise it increments. The returned decision carries the Retry-After and
 * remaining-quota values callers need to emit correct headers.
 */
export async function consumeRateLimit(
  db: RateLimitDb,
  opts: ConsumeOptions,
): Promise<RateLimitDecision> {
  if (opts.burst <= 0) throw new Error("rate-limit burst must be > 0");
  if (opts.windowSeconds <= 0) throw new Error("rate-limit windowSeconds must be > 0");

  const result = (await db.execute(sql`
    INSERT INTO rate_limits AS rl (scope, subject, count, reset_at)
    VALUES (${opts.scope}, ${opts.subject}, 1, now() + make_interval(secs => ${opts.windowSeconds}))
    ON CONFLICT (scope, subject) DO UPDATE SET
      count = CASE WHEN rl.reset_at <= now() THEN 1 ELSE rl.count + 1 END,
      reset_at = CASE
        WHEN rl.reset_at <= now() THEN now() + make_interval(secs => ${opts.windowSeconds})
        ELSE rl.reset_at
      END
    RETURNING count, reset_at, extract(epoch from (reset_at - now()))::int AS retry_after
  `)) as Rows;

  const rows = toRows(result);
  const row = rows[0] ?? {};
  const count = Number(row.count ?? 1);
  const resetAtEpochSeconds = epochSeconds(row.reset_at);
  const retryAfterSeconds = Math.max(1, Number(row.retry_after ?? opts.windowSeconds));
  const allowed = count <= opts.burst;
  return {
    allowed,
    count,
    remaining: Math.max(0, opts.burst - count),
    limit: opts.burst,
    resetAtEpochSeconds,
    retryAfterSeconds,
  };
}

/**
 * Delete expired windows so the table cannot grow without bound. Call
 * periodically (e.g. a per-service interval or a scheduled job). Returns the
 * number of rows removed. Safe to run from any replica concurrently.
 */
export async function cleanupExpired(db: RateLimitDb): Promise<number> {
  // RETURNING makes the deleted-row count portable across drivers: drizzle +
  // postgres-js surfaces rows as an array (length = rows deleted), while
  // node-pg exposes rowCount — handle both.
  const result = (await db.execute(sql`
    DELETE FROM rate_limits WHERE reset_at <= now() - interval '1 hour' RETURNING scope
  `)) as { rowCount?: number; rows?: unknown[] } | Array<unknown>;
  if (Array.isArray(result)) return result.length;
  if (Array.isArray(result?.rows)) return result.rows.length;
  return Number((result as { rowCount?: number })?.rowCount ?? 0);
}

/**
 * Start a periodic sweep that removes expired windows so the table cannot grow
 * without bound. Returns a stop function. Errors are swallowed (a transient DB
 * blip must not crash the service); the next tick retries. Runs `unref`'d so it
 * never keeps the process alive on its own.
 */
export function startRateLimitCleanup(
  db: RateLimitDb,
  opts: { intervalMs?: number; onError?: (err: unknown) => void } = {},
): () => void {
  const intervalMs = opts.intervalMs ?? 10 * 60 * 1000; // every 10 minutes
  const timer = setInterval(() => {
    void cleanupExpired(db).catch((err) => opts.onError?.(err));
  }, intervalMs);
  if (typeof (timer as { unref?: () => void }).unref === "function") {
    (timer as { unref: () => void }).unref();
  }
  return () => clearInterval(timer);
}

/**
 * Standard rate-limit response headers for a decision. Always includes the
 * `X-RateLimit-*` trio; includes `Retry-After` only when the request was
 * blocked (per RFC 6585 §4 / RFC 9110 §10.2.3).
 */
export function rateLimitHeaders(decision: RateLimitDecision): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(decision.remaining),
    "X-RateLimit-Reset": String(decision.resetAtEpochSeconds),
  };
  if (!decision.allowed) headers["Retry-After"] = String(decision.retryAfterSeconds);
  return headers;
}

/**
 * Convenience: consume one request and, if blocked, write the standard 429
 * response (with Retry-After) onto a Fastify-style reply. Returns `true` when
 * the caller may proceed, `false` when a 429 was already sent.
 */
export async function enforceRateLimit(
  db: RateLimitDb,
  opts: ConsumeOptions,
  reply: {
    header: (k: string, v: string) => unknown;
    code: (n: number) => { send: (body: unknown) => unknown };
  },
): Promise<boolean> {
  const decision = await consumeRateLimit(db, opts);
  for (const [k, v] of Object.entries(rateLimitHeaders(decision))) reply.header(k, v);
  if (decision.allowed) return true;
  reply.code(429).send({
    error: "too_many_requests",
    message: "Rate limit exceeded. Retry after the indicated interval.",
    retryAfterSeconds: decision.retryAfterSeconds,
  });
  return false;
}

// ---------------------------------------------------------------------------
// Process-local FALLBACK limiter.
//
// The Postgres bucket is the primary, cluster-wide limiter. When it is
// TRANSIENTLY unavailable (a DB blip), a write must STILL be rate-limited — a
// fail-open "allow everything" lets a retry storm or an attacker straight
// through the instant the DB hiccups. This per-process token bucket is the
// degraded backstop: it holds only within one replica (so the effective
// ceiling during a DB outage is burst × replicaCount, NOT unlimited), sweeps
// its own expired entries so it cannot grow without bound, and emits the same
// decision/headers. It is NEVER the primary — only the fallback path uses it.
// ---------------------------------------------------------------------------
interface LocalBucketEntry {
  count: number;
  resetAtMs: number;
}
const _localBuckets = new Map<string, LocalBucketEntry>();
let _localSweepAtMs = 0;

/**
 * In-process token-bucket consume with the SAME window semantics as the
 * Postgres limiter. Synchronous and dependency-free — safe to call when the
 * database is unreachable. `nowMs` is injectable for tests.
 */
export function consumeLocalRateLimit(opts: ConsumeOptions, nowMs: number = Date.now()): RateLimitDecision {
  if (opts.burst <= 0) throw new Error("rate-limit burst must be > 0");
  if (opts.windowSeconds <= 0) throw new Error("rate-limit windowSeconds must be > 0");
  const windowMs = opts.windowSeconds * 1000;
  const key = `${opts.scope} ${opts.subject}`;
  // Opportunistic sweep (bounded: at most once per window) so a sustained
  // fallback under many distinct subjects cannot leak memory.
  if (nowMs - _localSweepAtMs > windowMs) {
    for (const [k, e] of _localBuckets) if (e.resetAtMs <= nowMs) _localBuckets.delete(k);
    _localSweepAtMs = nowMs;
  }
  let entry = _localBuckets.get(key);
  if (!entry || entry.resetAtMs <= nowMs) {
    entry = { count: 0, resetAtMs: nowMs + windowMs };
    _localBuckets.set(key, entry);
  }
  entry.count += 1;
  const limit = opts.burst;
  const allowed = entry.count <= limit;
  const remaining = Math.max(0, limit - entry.count);
  return {
    allowed,
    count: entry.count,
    remaining,
    limit,
    resetAtEpochSeconds: Math.ceil(entry.resetAtMs / 1000),
    retryAfterSeconds: Math.max(0, Math.ceil((entry.resetAtMs - nowMs) / 1000)),
  };
}

/** Clear the process-local buckets. Test seam only. */
export function _resetLocalRateLimitBuckets(): void {
  _localBuckets.clear();
  _localSweepAtMs = 0;
}

/**
 * enforceRateLimit that FAILS CLOSED via a per-replica fallback when the
 * distributed limiter throws (DB unavailable). No request bypasses rate
 * limiting: on a distributed-limiter error the request is instead metered by
 * the process-local bucket (still 429s once exhausted), and `onDegraded` is
 * invoked so the outage is observable. Returns true when the caller may
 * proceed, false when a 429 was already written to `reply`.
 */
export async function enforceRateLimitResilient(
  db: RateLimitDb,
  opts: ConsumeOptions,
  reply: {
    header: (k: string, v: string) => unknown;
    code: (n: number) => { send: (body: unknown) => unknown };
  },
  hooks: { onDegraded?: (err: unknown) => void } = {},
): Promise<boolean> {
  let decision: RateLimitDecision;
  let degraded = false;
  try {
    decision = await consumeRateLimit(db, opts);
  } catch (err) {
    degraded = true;
    hooks.onDegraded?.(err);
    // Fail CLOSED to a per-replica bucket — never fail open.
    decision = consumeLocalRateLimit(opts);
  }
  for (const [k, v] of Object.entries(rateLimitHeaders(decision))) reply.header(k, v);
  if (degraded) reply.header("X-RateLimit-Degraded", "1");
  if (decision.allowed) return true;
  reply.code(429).send({
    error: "too_many_requests",
    message: "Rate limit exceeded. Retry after the indicated interval.",
    retryAfterSeconds: decision.retryAfterSeconds,
  });
  return false;
}
