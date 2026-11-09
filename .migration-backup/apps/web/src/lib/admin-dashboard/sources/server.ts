import "server-only";

/**
 * Server-side source transport for the customer-admin dashboards
 * (2026-08 /admin outage repair, P0-D).
 *
 * Server components call the owning service DIRECTLY (no HTTP hop through
 * the BFF route in the same process) using the same primitives the BFF
 * uses: the verified session's identity token (re-minted when expired) and
 * the service registry's base URL. Readers NEVER throw — every outcome is
 * encoded in the AdminSourceResult state so the orchestrator can Promise.all
 * without a rejection path and one failed source degrades one card.
 *
 * Classification is the whole point (the outage lesson: a 404 from an
 * unregistered capability was reported as a retryable generic outage).
 * Every failure resolves to exactly one AdminTransportFailureClass from
 * @aivo/admin-contracts with fixed retryability and read-state projection:
 *
 *   service_url_unset / capability_missing (404) / feature_disabled (typed
 *   503) → not_configured (deployment lacks the capability; retry is wrong)
 *   http_401 / http_403                   → permission_limited (data null)
 *   dns_failure / connection_refused / timeout / network_error /
 *   upstream_429 / upstream_5xx / invalid_content_type / invalid_json /
 *   contract_mismatch / request_aborted   → unavailable, with the class as
 *   reasonCode so triage never conflates them again
 *
 * Retry doctrine: at most ONE server-side retry per dashboard read, only
 * for bounded transient classes (network, 429-with-Retry-After, 502/503
 * [not feature-disabled]/504), exponential backoff with full jitter, under
 * a strict total time budget. 401/403 never retry; 404 never retries; a
 * typed feature-disable never retries.
 *
 * Correlation: one x-request-id + one W3C traceparent per LOGICAL read
 * (both attempts share them — one root incident identity), echoed into the
 * result with duration, HTTP status, retryability and retry-after metadata,
 * plus a customer-safe support reference derived from the request id.
 * Telemetry: a span per read and a per-class failure counter
 * (@aivo/observability). Logs and results never carry credentials, JWTs,
 * SQL, or PII — and district administrators never see raw diagnostics,
 * only machine codes and the support reference.
 */
import { randomUUID } from "node:crypto";
import {
  failedResult,
  isTransportClassRetryable,
  supportReferenceFromRequestId,
  transportClassToReadState,
  type AdminSourceResult,
  type AdminTransportFailureClass,
} from "@aivo/admin-contracts";
import { createCounter, createHistogram, createLogger, withSpan } from "@aivo/observability";
import type { SessionData } from "@/lib/auth/session";
import { serviceBaseUrl } from "@/lib/services/registry";
import { mintServiceToken } from "@/lib/services/auth";

/** Total wall-clock budget for one logical read (all attempts + backoff). */
const TOTAL_BUDGET_MS = 15_000;
/** Per-attempt cap; the effective cap also never exceeds remaining budget. */
const ATTEMPT_TIMEOUT_MS = 10_000;
/** At most ONE server-side retry for this dashboard read (P0-D rule 5). */
const MAX_RETRIES = 1;
/** Backoff base for the single retry; full jitter is applied on top. */
const BACKOFF_BASE_MS = 250;
const BACKOFF_CAP_MS = 2_000;

const log = createLogger("admin-dashboard-transport");
const failureCounter = createCounter("admin_source_transport_failures_total", ["svc", "class"]);
const readDuration = createHistogram("admin_source_transport_read_seconds", undefined, [
  "svc",
  "outcome",
]);

function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return true;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { exp?: unknown };
    if (typeof payload.exp !== "number") return true;
    return Date.now() / 1000 >= payload.exp - 30;
  } catch {
    return true;
  }
}

export interface ServiceReadOk<T> {
  kind: "ok";
  body: T;
  status: number;
  /** Correlation id this read carried on every attempt. */
  requestId: string;
  /** W3C trace id (32 hex) the read propagated via traceparent. */
  traceId: string;
  durationMs: number;
  /** Contract version header from the service, when it sent one. */
  contractVersion?: string;
}

export interface ServiceReadFailed {
  kind: "failed";
  state: "not_configured" | "permission_limited" | "unavailable";
  reasonCode: AdminTransportFailureClass | "no_identity_token";
  retryable: boolean;
  requestId?: string;
  traceId?: string;
  supportReference?: string;
  status?: number;
  durationMs?: number;
  /** Upstream Retry-After, when a 429/503 carried a parseable one. */
  retryAfterMs?: number;
  /** True when the failing attempt was the bounded retry. */
  retried?: boolean;
  /**
   * Shared-incident grouping key: every read of one owning service fails
   * together when that service is down, so the dashboard shows ONE parent
   * incident (design handoff failureDomain).
   */
  failureDomain?: string;
}

export type ServiceRead<T> = ServiceReadOk<T> | ServiceReadFailed;

/** Injectable knobs for tests; production callers pass nothing. */
export interface ServiceReadOptions {
  sleep?: (ms: number) => Promise<void>;
  totalBudgetMs?: number;
  attemptTimeoutMs?: number;
  /** Caller teardown signal (aborts the read as request_aborted). */
  signal?: AbortSignal;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function parseRetryAfterMs(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
  const date = Date.parse(value);
  if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  return undefined;
}

/** Classify a fetch() rejection into a transport class. */
function classifyFetchError(err: unknown): AdminTransportFailureClass {
  const name = err instanceof Error ? err.name : "";
  if (name === "TimeoutError") return "timeout";
  if (name === "AbortError") return "request_aborted";
  const code = String(
    (err as { cause?: { code?: unknown } } | undefined)?.cause?.code ??
      (err as { code?: unknown } | undefined)?.code ??
      "",
  );
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns_failure";
  if (code === "ECONNREFUSED") return "connection_refused";
  return "network_error";
}

interface AttemptFailure {
  cls: AdminTransportFailureClass;
  status?: number;
  retryAfterMs?: number;
}

/**
 * One authenticated GET against a registered service. Never throws.
 * The Authorization token derives from the VERIFIED session (its identity
 * token, or a re-minted stand-in) — request-supplied credentials are never
 * forwarded from here.
 */
export async function readService<T>(
  svc: string,
  path: string,
  session: SessionData,
  opts: ServiceReadOptions = {},
): Promise<ServiceRead<T>> {
  const sleep = opts.sleep ?? realSleep;
  const totalBudgetMs = opts.totalBudgetMs ?? TOTAL_BUDGET_MS;
  const attemptCapMs = opts.attemptTimeoutMs ?? ATTEMPT_TIMEOUT_MS;

  const requestId = randomUUID();
  const traceId = randomUUID().replace(/-/g, "");
  const spanId = randomUUID().replace(/-/g, "").slice(0, 16);
  const supportReference = supportReferenceFromRequestId(requestId);
  const startedAt = Date.now();

  const fail = (partial: AttemptFailure & { retried?: boolean }): ServiceReadFailed => {
    const retryable = isTransportClassRetryable(partial.cls, partial.status);
    const durationMs = Date.now() - startedAt;
    failureCounter.increment(1, { svc, class: partial.cls });
    readDuration.record(durationMs / 1000, { svc, outcome: partial.cls });
    // Machine facts only: no tokens, no SQL, no payloads, no PII.
    log.warn("admin_source_read_failed", {
      svc,
      class: partial.cls,
      status: partial.status ?? null,
      retryable,
      retried: partial.retried ?? false,
      duration_ms: durationMs,
      request_id: requestId,
      trace_id: traceId,
      support_reference: supportReference,
    });
    return {
      kind: "failed",
      state: transportClassToReadState(partial.cls),
      reasonCode: partial.cls,
      retryable,
      requestId,
      traceId,
      supportReference,
      failureDomain: `service:${svc}`,
      ...(partial.status !== undefined ? { status: partial.status } : {}),
      durationMs,
      ...(partial.retryAfterMs !== undefined ? { retryAfterMs: partial.retryAfterMs } : {}),
      ...(partial.retried !== undefined ? { retried: partial.retried } : {}),
    };
  };

  const base = serviceBaseUrl(svc);
  if (!base) {
    return fail({ cls: "service_url_unset" });
  }

  let token = session.accessToken;
  if (!token || isJwtExpired(token)) {
    token = (await mintServiceToken(session)) ?? undefined;
  }
  if (!token) {
    // Not a transport class: the session could not be represented downstream.
    failureCounter.increment(1, { svc, class: "no_identity_token" });
    return {
      kind: "failed",
      state: "permission_limited",
      reasonCode: "no_identity_token",
      retryable: false,
      requestId,
      traceId,
      supportReference,
      durationMs: Date.now() - startedAt,
    };
  }
  const bearer = token;

  return withSpan(
    "admin_source_read",
    async () => {
      // One attempt; returns ok, or a failure the retry loop inspects.
      const attempt = async (): Promise<ServiceReadOk<T> | AttemptFailure> => {
        const remaining = totalBudgetMs - (Date.now() - startedAt);
        if (remaining <= 0) return { cls: "timeout" };
        const signals = [AbortSignal.timeout(Math.min(attemptCapMs, remaining))];
        if (opts.signal) signals.push(opts.signal);
        let res: Response;
        try {
          res = await fetch(`${base}${path}`, {
            headers: {
              accept: "application/json",
              authorization: `Bearer ${bearer}`,
              "x-request-id": requestId,
              traceparent: `00-${traceId}-${spanId}-01`,
            },
            cache: "no-store",
            signal: AbortSignal.any(signals),
          });
        } catch (err) {
          return { cls: classifyFetchError(err) };
        }

        if (res.status === 401) return { cls: "http_401", status: 401 };
        if (res.status === 403) return { cls: "http_403", status: 403 };
        // 404 is NOT generically retryable and is NOT a generic outage: the
        // deployment answered and the capability's route is absent.
        if (res.status === 404) return { cls: "capability_missing", status: 404 };
        if (res.status === 429) {
          return {
            cls: "upstream_429",
            status: 429,
            retryAfterMs: parseRetryAfterMs(res.headers.get("retry-after")),
          };
        }
        if (!res.ok) {
          // A typed kill-switch envelope is a deliberate state, never retried.
          if (res.status === 503) {
            try {
              const body = (await res.clone().json()) as { code?: unknown; error?: unknown };
              if (body?.code === "feature_disabled" || body?.error === "feature_disabled") {
                return { cls: "feature_disabled", status: 503 };
              }
            } catch {
              /* not JSON — plain 503 below */
            }
          }
          if (res.status >= 500) {
            return {
              cls: "upstream_5xx",
              status: res.status,
              retryAfterMs: parseRetryAfterMs(res.headers.get("retry-after")),
            };
          }
          // Remaining 4xx: the request was not acceptable — a contract-level
          // disagreement between web and service, never transient.
          return { cls: "contract_mismatch", status: res.status };
        }

        const contentType = res.headers.get("content-type") ?? "";
        if (!contentType.toLowerCase().includes("json")) {
          return { cls: "invalid_content_type", status: res.status };
        }
        let body: T;
        try {
          body = (await res.json()) as T;
        } catch {
          return { cls: "invalid_json", status: res.status };
        }
        const durationMs = Date.now() - startedAt;
        readDuration.record(durationMs / 1000, { svc, outcome: "ok" });
        return {
          kind: "ok",
          body,
          status: res.status,
          requestId,
          traceId,
          durationMs,
          ...(res.headers.get("x-aivo-contract")
            ? { contractVersion: res.headers.get("x-aivo-contract")! }
            : {}),
        };
      };

      let lastFailure: AttemptFailure | null = null;
      let attemptsMade = 0;
      for (let attemptIndex = 0; attemptIndex <= MAX_RETRIES; attemptIndex++) {
        attemptsMade++;
        const outcome = await attempt();
        if ("kind" in outcome) return outcome;
        lastFailure = outcome;

        const wantRetry =
          attemptIndex < MAX_RETRIES && isTransportClassRetryable(outcome.cls, outcome.status);
        if (!wantRetry) break;

        // Backoff: honor Retry-After when present, else exponential + full
        // jitter — always inside the remaining total budget or don't retry.
        const exp = Math.min(BACKOFF_BASE_MS * 2 ** attemptIndex, BACKOFF_CAP_MS);
        const jittered = Math.round(exp * (0.5 + Math.random() / 2));
        const delay = outcome.retryAfterMs !== undefined ? outcome.retryAfterMs : jittered;
        const remaining = totalBudgetMs - (Date.now() - startedAt);
        if (delay + 100 > remaining) break; // no room for the delay plus a useful attempt
        await sleep(delay);
      }
      return fail({ ...lastFailure!, retried: attemptsMade > 1 });
    },
    { svc, request_id: requestId, trace_id: traceId },
  );
}

/**
 * Transport classes that mean the DEPLOYMENT lacks the capability (absent
 * route, kill switch, unset URL) — the 2026-08 outage class. To a district
 * administrator that is an outage, not a setup task: the card presents
 * `unavailable` (still never retryable — the incident banner explains and
 * carries the support reference), while `reasonCode` keeps the machine
 * truth for telemetry. Genuine tenant setup states (not_configured from
 * the backend's own envelopes, e.g. compliance-not-started) keep their
 * setup treatment.
 */
const DEPLOYMENT_DEFECT_REASONS = new Set(["capability_missing", "feature_disabled", "service_url_unset"]);

/** Project a failed transport read into a typed AdminSourceResult. */
export function failedSource<T>(
  failed: ServiceReadFailed,
  meta: {
    source: string;
    readAt: string;
    scope?: AdminSourceResult<T>["scope"];
    customerSafeCategory?: string;
  },
): AdminSourceResult<T> {
  const state =
    failed.state === "not_configured" && DEPLOYMENT_DEFECT_REASONS.has(failed.reasonCode)
      ? "unavailable"
      : failed.state;
  return failedResult<T>(state, {
    source: meta.source,
    readAt: meta.readAt,
    reasonCode: failed.reasonCode,
    retryable: failed.retryable,
    scope: meta.scope,
    requestId: failed.requestId,
    supportReference: failed.supportReference,
    failureDomain: failed.failureDomain,
    retryAfterMs: failed.retryAfterMs,
    customerSafeCategory: meta.customerSafeCategory,
  });
}
