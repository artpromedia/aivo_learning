/**
 * Bounded query execution for the district overview read path (WS-B).
 *
 * Every aggregate statement runs through `boundedAttempt`, which enforces:
 *   - a JS-side timeout race (belt) on top of the dedicated pool's
 *     connection-level `statement_timeout` (braces — the server cancels the
 *     query even if this process dies or the request was abandoned);
 *   - request-abort checks BEFORE dispatch (an abandoned web request stops
 *     consuming database capacity at the next statement boundary; running
 *     statements are bounded by statement_timeout);
 *   - a concurrency semaphore so one overview request cannot monopolize the
 *     pool and a burst cannot stampede Postgres;
 *   - a shared circuit breaker: consecutive database failures open the
 *     circuit and subsequent reads fail fast (their envelopes degrade,
 *     last-known-good snapshots take over) instead of piling timeouts onto
 *     a struggling database;
 *   - sanitized failure logging: SQLSTATE class/code, source key, request
 *     id, latency. Never SQL text, never parameters (tenant filters and
 *     names stay out of logs).
 */
import { createCounter, createHistogram, type Logger } from "@aivo/observability";

// ---------------------------------------------------------------------------
// Semaphore
// ---------------------------------------------------------------------------

export interface Semaphore {
  acquire(): Promise<() => void>;
  /** Currently held permits (for tests/metrics). */
  inUse(): number;
}

export function createSemaphore(limit: number): Semaphore {
  let used = 0;
  const waiters: Array<() => void> = [];
  const release = () => {
    used -= 1;
    const next = waiters.shift();
    if (next) next();
  };
  return {
    async acquire() {
      if (used < limit) {
        used += 1;
        return release;
      }
      await new Promise<void>((resolve) => waiters.push(resolve));
      used += 1;
      return release;
    },
    inUse: () => used,
  };
}

// ---------------------------------------------------------------------------
// Circuit breaker
// ---------------------------------------------------------------------------

export interface CircuitBreaker {
  /** True when calls should fail fast without touching the dependency. */
  isOpen(): boolean;
  recordSuccess(): void;
  recordFailure(): void;
  state(): "closed" | "open" | "half_open";
}

export interface CircuitBreakerOptions {
  /** Consecutive failures that open the circuit. */
  failureThreshold?: number;
  /** How long the circuit stays open before allowing one probe. */
  cooldownMs?: number;
  now?: () => number;
}

export function createCircuitBreaker(options: CircuitBreakerOptions = {}): CircuitBreaker {
  const failureThreshold = options.failureThreshold ?? 5;
  const cooldownMs = options.cooldownMs ?? 15_000;
  const now = options.now ?? Date.now;
  let consecutiveFailures = 0;
  let openedAt: number | null = null;
  let probing = false;

  return {
    isOpen() {
      if (openedAt === null) return false;
      if (now() - openedAt >= cooldownMs) {
        // Half-open: admit exactly one probe; everyone else keeps failing
        // fast until the probe reports.
        if (!probing) {
          probing = true;
          return false;
        }
        return true;
      }
      return true;
    },
    recordSuccess() {
      consecutiveFailures = 0;
      openedAt = null;
      probing = false;
    },
    recordFailure() {
      consecutiveFailures += 1;
      probing = false;
      if (consecutiveFailures >= failureThreshold) {
        openedAt = now();
      }
    },
    state() {
      if (openedAt === null) return "closed";
      return now() - openedAt >= cooldownMs ? "half_open" : "open";
    },
  };
}

// ---------------------------------------------------------------------------
// Bounded attempt
// ---------------------------------------------------------------------------

export interface BoundedFailure {
  ok: false;
  /** Machine reason: statement_timeout | db_unreachable | circuit_open | request_aborted | query_failed. */
  reason: string;
  /** SQLSTATE code when Postgres produced one (e.g. 57014). Safe to log. */
  pgCode?: string;
  latencyMs: number;
}

export type BoundedResult<T> = { ok: true; value: T; latencyMs: number } | BoundedFailure;

export interface BoundedAttemptContext {
  /** Source key for logs/metrics — never SQL. */
  source: string;
  requestId?: string;
  timeoutMs: number;
  signal?: AbortSignal;
  semaphore: Semaphore;
  breaker: CircuitBreaker;
  log: Logger;
}

const readLatency = createHistogram("district_overview_source_read_seconds", undefined, [
  "source",
  "outcome",
]);
const readFailures = createCounter("district_overview_source_read_failures_total", [
  "source",
  "reason",
]);

/** Classify a thrown driver error into a sanitized machine reason. */
export function classifyDbError(err: unknown): { reason: string; pgCode?: string } {
  // Drizzle wraps driver errors (DrizzleQueryError.cause = PostgresError);
  // the SQLSTATE lives on the cause.
  const e = err as { code?: unknown; cause?: { code?: unknown } } | undefined;
  const code = String(e?.cause?.code ?? e?.code ?? "");
  if (code === "57014") return { reason: "statement_timeout", pgCode: code };
  // Class 08 = connection exceptions; postgres-js also surfaces
  // ECONNREFUSED / CONNECT_TIMEOUT / CONNECTION_* codes for socket loss.
  if (
    code.startsWith("08") ||
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code.startsWith("CONNECT")
  ) {
    return { reason: "db_unreachable", pgCode: code || undefined };
  }
  return { reason: "query_failed", pgCode: code || undefined };
}

/**
 * Run one bounded read. NEVER throws — the outcome is encoded so every
 * source resolves to its own envelope regardless of what its statement did.
 */
export async function boundedAttempt<T>(
  ctx: BoundedAttemptContext,
  run: () => Promise<T>,
): Promise<BoundedResult<T>> {
  const started = Date.now();
  const fail = (reason: string, pgCode?: string): BoundedFailure => {
    const latencyMs = Date.now() - started;
    readFailures.increment(1, { source: ctx.source, reason });
    readLatency.record(latencyMs / 1000, { source: ctx.source, outcome: reason });
    ctx.log.warn("district_overview_read_failed", {
      source: ctx.source,
      reason,
      pg_class: pgCode ? pgCode.slice(0, 2) : null,
      pg_code: pgCode ?? null,
      request_id: ctx.requestId ?? null,
      latency_ms: latencyMs,
    });
    return { ok: false, reason, pgCode, latencyMs };
  };

  if (ctx.signal?.aborted) return fail("request_aborted");
  if (ctx.breaker.isOpen()) return fail("circuit_open");

  const release = await ctx.semaphore.acquire();
  try {
    // Re-check after waiting on the semaphore: the caller may be gone.
    if (ctx.signal?.aborted) return fail("request_aborted");

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new TimeoutSentinel()), ctx.timeoutMs);
    });
    try {
      const value = await Promise.race([run(), timeout]);
      const latencyMs = Date.now() - started;
      ctx.breaker.recordSuccess();
      readLatency.record(latencyMs / 1000, { source: ctx.source, outcome: "ok" });
      return { ok: true, value, latencyMs };
    } catch (err) {
      if (err instanceof TimeoutSentinel) {
        ctx.breaker.recordFailure();
        return fail("statement_timeout");
      }
      const { reason, pgCode } = classifyDbError(err);
      // Only dependency-health failures count toward the breaker; a bad
      // query (e.g. 42xxx) is a bug, not database sickness.
      if (reason === "statement_timeout" || reason === "db_unreachable") {
        ctx.breaker.recordFailure();
      } else {
        ctx.breaker.recordSuccess();
      }
      return fail(reason, pgCode);
    } finally {
      if (timer) clearTimeout(timer);
    }
  } finally {
    release();
  }
}

class TimeoutSentinel extends Error {
  constructor() {
    super("bounded read timed out");
    this.name = "BoundedReadTimeout";
  }
}
