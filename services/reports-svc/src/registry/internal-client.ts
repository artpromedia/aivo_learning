/**
 * Internal-service HTTP client for the production report data source.
 *
 * The repo has no shared service-to-service client package, so this module is
 * the reports-svc client for the owning services' /api/internal/reports/*
 * endpoints. It follows the repo's caller conventions (bare fetch +
 * AbortSignal.timeout — see services/tutor-svc/src/lib/brain.ts) and adds the
 * guarantees the wiring spec requires:
 *
 *   - per-call deadline        (AbortSignal.timeout)
 *   - bounded retries          (network / 5xx / timeout only, with backoff)
 *   - circuit breaking         (consecutive-failure latch per origin)
 *   - response validation      (caller-supplied `validate` that throws on a
 *                               shape mismatch — invalid payloads are treated
 *                               as source failures, never returned as data)
 *
 * Every failure path throws; nothing here fabricates a fallback value. The
 * data source turns these throws into ReportSourceUnavailableError so a run
 * fails loudly instead of serving invented rows.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";

export interface FetchLike {
  (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }): Promise<Response>;
}

/** Service token used for Authorization: Bearer on internal endpoints. */
export function serviceToken(): string {
  return (
    internalSenderSecret("INTERNAL_SERVICE_TOKEN")
  );
}

export interface InternalClientOptions {
  fetchImpl?: FetchLike;
  token?: string;
  /** Per-request deadline in ms (default 5000). */
  deadlineMs?: number;
  /** Retries after the first attempt (default 2). */
  retries?: number;
  /** Consecutive failures per origin before the circuit opens (default 5). */
  circuitThreshold?: number;
  /** How long an open circuit rejects immediately, in ms (default 30s). */
  circuitCooldownMs?: number;
  /** Test seam — deterministic clock. */
  now?: () => number;
  /** Test seam — skip inter-retry backoff sleeps. */
  backoffMs?: (attempt: number) => number;
}

interface CircuitState {
  consecutiveFailures: number;
  openedAt: number | null;
}

export class InternalServiceError extends Error {
  constructor(
    public readonly url: string,
    message: string,
  ) {
    super(`internal call failed: ${url} — ${message}`);
    this.name = "InternalServiceError";
  }
}

export class InternalClient {
  private readonly fetchImpl: FetchLike;
  private readonly token: string;
  private readonly deadlineMs: number;
  private readonly retries: number;
  private readonly circuitThreshold: number;
  private readonly circuitCooldownMs: number;
  private readonly now: () => number;
  private readonly backoffMs: (attempt: number) => number;
  private readonly circuits = new Map<string, CircuitState>();

  constructor(opts: InternalClientOptions = {}) {
    this.fetchImpl = opts.fetchImpl ?? ((url, init) => fetch(url, init));
    this.token = opts.token ?? serviceToken();
    this.deadlineMs = opts.deadlineMs ?? 5000;
    this.retries = opts.retries ?? 2;
    this.circuitThreshold = opts.circuitThreshold ?? 5;
    this.circuitCooldownMs = opts.circuitCooldownMs ?? 30_000;
    this.now = opts.now ?? Date.now;
    this.backoffMs = opts.backoffMs ?? ((attempt) => 150 * 2 ** attempt);
  }

  private circuitFor(origin: string): CircuitState {
    let c = this.circuits.get(origin);
    if (!c) {
      c = { consecutiveFailures: 0, openedAt: null };
      this.circuits.set(origin, c);
    }
    return c;
  }

  /**
   * GET `url` and return the payload after `validate` accepts it.
   * Throws InternalServiceError on deadline, non-2xx, network failure,
   * validation failure, or an open circuit. Retries transient failures
   * (network / 5xx / timeout); a 4xx is a contract bug and is not retried.
   */
  async getJson<T>(url: string, validate: (payload: unknown) => T): Promise<T> {
    const origin = new URL(url).origin;
    const circuit = this.circuitFor(origin);
    if (circuit.openedAt !== null) {
      if (this.now() - circuit.openedAt < this.circuitCooldownMs) {
        throw new InternalServiceError(url, `circuit open for ${origin} (fails=${circuit.consecutiveFailures})`);
      }
      // Half-open: allow one probe through.
      circuit.openedAt = null;
    }

    let lastError: unknown;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      if (attempt > 0) await sleep(this.backoffMs(attempt - 1));
      try {
        const res = await this.fetchImpl(url, {
          headers: { authorization: `Bearer ${this.token}` },
          signal: AbortSignal.timeout(this.deadlineMs),
        });
        if (!res.ok) {
          const retriable = res.status >= 500;
          const err = new InternalServiceError(url, `HTTP ${res.status}`);
          if (!retriable) {
            this.recordFailure(circuit);
            throw err;
          }
          lastError = err;
          continue;
        }
        let payload: unknown;
        try {
          payload = await res.json();
        } catch {
          this.recordFailure(circuit);
          throw new InternalServiceError(url, "response was not JSON");
        }
        let validated: T;
        try {
          validated = validate(payload);
        } catch (e) {
          // A malformed payload is a source defect — fail, never coerce.
          this.recordFailure(circuit);
          throw new InternalServiceError(url, `invalid response shape: ${(e as Error).message}`);
        }
        circuit.consecutiveFailures = 0;
        circuit.openedAt = null;
        return validated;
      } catch (e) {
        if (e instanceof InternalServiceError && !isTransientMessage(e.message)) throw e;
        lastError = e;
      }
    }
    this.recordFailure(circuit);
    throw lastError instanceof Error
      ? new InternalServiceError(url, lastError.message)
      : new InternalServiceError(url, String(lastError));
  }

  private recordFailure(circuit: CircuitState): void {
    circuit.consecutiveFailures += 1;
    if (circuit.consecutiveFailures >= this.circuitThreshold) {
      circuit.openedAt = this.now();
    }
  }
}

function isTransientMessage(message: string): boolean {
  // InternalServiceError instances we throw eagerly (4xx, bad JSON, bad shape,
  // open circuit) must not be retried; everything else (network, timeout, 5xx
  // captured as lastError) flows through the retry loop.
  return !/HTTP 4\d\d|not JSON|invalid response shape|circuit open/.test(message);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Validation helpers (zod is not a reports-svc dependency; these tiny
// combinators keep response validation explicit and dependency-free).
// ---------------------------------------------------------------------------

export function asRecord(u: unknown, ctx: string): Record<string, unknown> {
  if (typeof u !== "object" || u === null || Array.isArray(u)) {
    throw new Error(`${ctx}: expected object`);
  }
  return u as Record<string, unknown>;
}

export function asArray(u: unknown, ctx: string): unknown[] {
  if (!Array.isArray(u)) throw new Error(`${ctx}: expected array`);
  return u;
}

export function reqString(o: Record<string, unknown>, key: string, ctx: string): string {
  const v = o[key];
  if (typeof v !== "string" || v.length === 0) throw new Error(`${ctx}.${key}: expected non-empty string`);
  return v;
}

export function reqNumber(o: Record<string, unknown>, key: string, ctx: string): number {
  const v = o[key];
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${ctx}.${key}: expected finite number`);
  return v;
}

export function optString(o: Record<string, unknown>, key: string, ctx: string): string | null {
  const v = o[key];
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") throw new Error(`${ctx}.${key}: expected string or null`);
  return v;
}

/** Bounded-concurrency map — the fan-out helper for per-tenant source calls. */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}
