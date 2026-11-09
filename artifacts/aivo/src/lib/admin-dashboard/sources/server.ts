/** Browser entry: service reads run on the API server (POST /api/server-loaders/readService, identity from the session cookie). */
import { failedResult, type AdminSourceResult, type AdminTransportFailureClass } from "@aivo/admin-contracts";
import type { SessionData } from "@/lib/auth/session";
import { callServerLoader } from "@/next-compat/server-action";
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

export async function readService<T>(
  svc: string,
  path: string,
  _session: SessionData,
  _opts: ServiceReadOptions = {},
): Promise<ServiceRead<T>> {
  try {
    return await callServerLoader<ServiceRead<T>>("readService", { svc, path });
  } catch {
    return { kind: "failed", state: "unavailable", reasonCode: "network" as ServiceReadFailed["reasonCode"], retryable: true };
  }
}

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
