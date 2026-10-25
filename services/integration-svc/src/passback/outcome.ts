/**
 * IX04 — how one LMS write outcome moves a passback ledger row (contract §F1).
 * Pure; no I/O.
 *
 *   2xx                                → posted
 *   network / timeout / 408 / 429 / 5xx → failed (retry with backoff)
 *   any other 4xx                      → dead (non-retryable)
 *   retryable but attempts ≥ max        → dead (same code)
 *
 * Backoff: min(30 s × 2^(attempts-1), 6 h) plus ≤ 10 % jitter; a provider
 * Retry-After (capped at 6 h) is honoured when it asks for longer.
 */
import type { LmsHttpOutcome } from "../instructional/lms-write.js";

export const BASE_BACKOFF_MS = 30_000;
export const MAX_BACKOFF_MS = 6 * 60 * 60 * 1000;

/** What a writer reports for one attempt. Codes are machine codes only. */
export type WriteOutcome =
  | { kind: "posted"; status: number }
  | { kind: "retry"; code: string; status?: number; retryAfterSeconds?: number }
  | { kind: "dead"; code: string; status?: number }
  | { kind: "skipped"; code: string };

export function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

/** Map a raw HTTP outcome to a writer outcome. */
export function classifyHttpOutcome(outcome: LmsHttpOutcome): WriteOutcome {
  switch (outcome.kind) {
    case "ok":
      return { kind: "posted", status: outcome.status };
    case "network":
      return { kind: "retry", code: "network" };
    case "timeout":
      return { kind: "retry", code: "timeout" };
    case "unsafe_url":
      return { kind: "dead", code: "outbound_url_unsafe" };
    case "http":
      return isRetryableStatus(outcome.status)
        ? { kind: "retry", code: `http_${outcome.status}`, status: outcome.status, retryAfterSeconds: outcome.retryAfterSeconds }
        : { kind: "dead", code: `http_${outcome.status}`, status: outcome.status };
  }
}

/** Delay before the next try after `attempts` tries (attempts ≥ 1). */
export function backoffDelayMs(attempts: number, retryAfterSeconds?: number, random: () => number = Math.random): number {
  const exp = Math.min(BASE_BACKOFF_MS * 2 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS);
  const jittered = exp + Math.floor(exp * 0.1 * Math.min(1, Math.max(0, random())));
  if (typeof retryAfterSeconds === "number" && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    const asked = Math.min(retryAfterSeconds * 1000, MAX_BACKOFF_MS);
    return Math.max(jittered, asked);
  }
  return jittered;
}

/** The ledger patch an outcome produces. */
export interface AttemptPatch {
  status: "posted" | "failed" | "dead" | "skipped";
  attempts: number;
  lastStatusCode: number | null;
  lastError: string | null;
  nextAttemptAt?: Date;
  postedAt?: Date;
}

export function attemptPatchFor(
  outcome: WriteOutcome,
  ctx: { attempts: number; maxAttempts: number; now: Date; random?: () => number },
): AttemptPatch {
  switch (outcome.kind) {
    case "posted":
      return {
        status: "posted",
        attempts: ctx.attempts,
        lastStatusCode: outcome.status,
        lastError: null,
        postedAt: ctx.now,
      };
    case "skipped":
      return { status: "skipped", attempts: ctx.attempts, lastStatusCode: null, lastError: outcome.code };
    case "dead":
      return { status: "dead", attempts: ctx.attempts, lastStatusCode: outcome.status ?? null, lastError: outcome.code };
    case "retry":
      if (ctx.attempts >= ctx.maxAttempts) {
        return { status: "dead", attempts: ctx.attempts, lastStatusCode: outcome.status ?? null, lastError: outcome.code };
      }
      return {
        status: "failed",
        attempts: ctx.attempts,
        lastStatusCode: outcome.status ?? null,
        lastError: outcome.code,
        nextAttemptAt: new Date(
          ctx.now.getTime() + backoffDelayMs(ctx.attempts, outcome.retryAfterSeconds, ctx.random),
        ),
      };
  }
}
