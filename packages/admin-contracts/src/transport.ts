/**
 * Shared transport failure taxonomy for the admin dashboard source reads
 * (2026-08 /admin outage repair, P0-D).
 *
 * The outage's web-side failure was CLASSIFICATION: admin-svc answered 404
 * (routes unregistered) and the transport reported a generic retryable
 * "unavailable", indistinguishable from a network outage — 11 widgets spun
 * on a condition retries could never fix. Every transport outcome now maps
 * to exactly one machine class with fixed retryability and one read-state
 * projection, shared by the web transport, telemetry, and the tests, so a
 * failure's identity is decided once.
 */

/** Every way one authenticated service read can fail, as machine codes. */
export type AdminTransportFailureClass =
  /** The service registry has no base URL for this service. */
  | "service_url_unset"
  /** DNS resolution failed (ENOTFOUND / EAI_AGAIN). */
  | "dns_failure"
  /** TCP connect refused (ECONNREFUSED). */
  | "connection_refused"
  /** The attempt exceeded its time budget (AbortSignal.timeout). */
  | "timeout"
  /** The CALLER aborted the read (incoming request torn down). */
  | "request_aborted"
  /** Other socket-level failure (ECONNRESET, EPIPE, TLS...). */
  | "network_error"
  /** Upstream said 401 — the caller's identity was not accepted. */
  | "http_401"
  /** Upstream said 403 — identity accepted, permission refused. */
  | "http_403"
  /** Upstream said 404: the capability's route is ABSENT from the deployment. */
  | "capability_missing"
  /** Typed 503 kill-switch envelope ({code:"feature_disabled"}). */
  | "feature_disabled"
  /** Upstream said 429. Retry only with an honored Retry-After. */
  | "upstream_429"
  /** Upstream 5xx (the retryable subset is 502/503/504). */
  | "upstream_5xx"
  /** 2xx whose Content-Type is not JSON. */
  | "invalid_content_type"
  /** 2xx JSON that failed to parse. */
  | "invalid_json"
  /** 2xx JSON that failed the response-contract schema. */
  | "contract_mismatch";

export const ADMIN_TRANSPORT_FAILURE_CLASSES: readonly AdminTransportFailureClass[] = [
  "service_url_unset",
  "dns_failure",
  "connection_refused",
  "timeout",
  "request_aborted",
  "network_error",
  "http_401",
  "http_403",
  "capability_missing",
  "feature_disabled",
  "upstream_429",
  "upstream_5xx",
  "invalid_content_type",
  "invalid_json",
  "contract_mismatch",
] as const;

/**
 * Retryability doctrine (P0-D rules 1-4). Only bounded transient failures
 * retry: network-level classes, 429 (with Retry-After), and 502/503/504
 * when the 503 is not a typed feature-disable. Everything else retrying
 * cannot fix: auth (401/403), an absent capability (404), a deliberate kill
 * switch, malformed payloads, and contract mismatches.
 *
 * `upstream_5xx` carries a status-dependent answer, so callers pass the
 * status; with no status the class alone answers.
 */
export function isTransportClassRetryable(
  cls: AdminTransportFailureClass,
  status?: number,
): boolean {
  switch (cls) {
    case "dns_failure":
    case "connection_refused":
    case "timeout":
    case "network_error":
      return true;
    case "upstream_429":
      return true; // bounded by Retry-After fitting the read's budget
    case "upstream_5xx":
      return status === 502 || status === 503 || status === 504;
    case "request_aborted": // the caller is gone — nothing to serve a retry to
    case "service_url_unset":
    case "http_401":
    case "http_403":
    case "capability_missing":
    case "feature_disabled":
    case "invalid_content_type":
    case "invalid_json":
    case "contract_mismatch":
      return false;
  }
}

/**
 * Project a transport class onto the AdminReadState vocabulary the cards
 * render:
 *   - service_url_unset / capability_missing / feature_disabled →
 *     `not_configured` — the deployment identifiably lacks the capability
 *     (deliberately or not); retries and "try again" affordances are wrong.
 *   - http_401 / http_403 → `permission_limited` — data must stay null.
 *   - everything else → `unavailable`, with the class as reasonCode so a
 *     contract mismatch is never conflated with a network outage.
 */
export function transportClassToReadState(
  cls: AdminTransportFailureClass,
): "not_configured" | "permission_limited" | "unavailable" {
  switch (cls) {
    case "service_url_unset":
    case "capability_missing":
    case "feature_disabled":
      return "not_configured";
    case "http_401":
    case "http_403":
      return "permission_limited";
    default:
      return "unavailable";
  }
}

/**
 * Customer-safe support reference derived from the read's request id: the
 * first 8 hex characters, uppercased, under a stable prefix. Operators can
 * grep logs/traces by the full request id from the reference; district
 * administrators see an opaque token with no internal diagnostics.
 */
export function supportReferenceFromRequestId(requestId: string): string {
  const compact = requestId.replace(/-/g, "").toUpperCase();
  return `AIVO-${(compact || "UNKNOWN").slice(0, 8)}`;
}
