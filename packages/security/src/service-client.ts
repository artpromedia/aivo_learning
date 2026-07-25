/**
 * Canonical internal service-to-service HTTP contract (Main Brain Phase 1).
 *
 * One supported way for a service to call another service:
 *
 *   const result = await callInternalService({
 *     serviceName: "learning-svc",
 *     audience: "recommendation-svc",
 *     method: "POST",
 *     url: `${RECOMMENDATION_SVC_URL}/api/recommendations/candidates`,
 *     tenantId,
 *     correlationId,
 *     idempotencyKey,
 *     body: payload,
 *     parse: parseCandidateResponse,
 *   });
 *   if (!result.ok) { …persist for retry, log, meter — never swallow… }
 *
 * Every request carries:
 *   - the shared internal service secret (`x-service-token`),
 *   - the calling service's name (`x-internal-service`),
 *   - the intended audience (`x-aivo-audience`) so a token replayed against
 *     a different service is rejected,
 *   - tenant scope (`x-tenant-id`),
 *   - correlation + causation ids, and an idempotency key,
 *   - a request timeout and a bounded retry policy (network + 5xx/429 only),
 *   - typed response validation via the caller-supplied `parse`.
 *
 * The client NEVER throws: it returns a discriminated result so callers are
 * forced to look at failures. State-changing callers must persist failures
 * for retry (transactional outbox) — fire-and-forget is banned for anything
 * that changes state.
 *
 * Receivers resolve the counterpart with `resolveServiceIdentity()`, which
 * compares the presented secret in constant time and yields a first-class
 * SERVICE identity — never `platform_admin`. A shared service secret must
 * not grant human platform-admin authority.
 */

import { createHash, timingSafeEqual } from "node:crypto";
import { internalServiceToken, internalServiceTokenCandidates } from "./internal-service-token.js";

export const SERVICE_TOKEN_HEADER = "x-service-token";
export const SERVICE_NAME_HEADER = "x-internal-service";
export const SERVICE_AUDIENCE_HEADER = "x-aivo-audience";
export const SERVICE_TENANT_HEADER = "x-tenant-id";
export const CORRELATION_ID_HEADER = "x-correlation-id";
export const CAUSATION_ID_HEADER = "x-causation-id";
export const IDEMPOTENCY_KEY_HEADER = "x-idempotency-key";

/** Constant-time comparison over fixed-length digests of the two values. */
function tokenMatchesTimingSafe(presented: string): boolean {
  const presentedDigest = createHash("sha256").update(presented).digest();
  let matched = false;
  for (const candidate of internalServiceTokenCandidates()) {
    const candidateDigest = createHash("sha256").update(candidate).digest();
    if (timingSafeEqual(presentedDigest, candidateDigest)) matched = true;
  }
  return matched;
}

export interface ServiceIdentity {
  /** Always the literal role "service" — never a human role. */
  role: "service";
  /** Verified calling service name (e.g. "learning-svc"). */
  serviceName: string;
  /** Stable actor id for audit rows: `service:<name>`. */
  actorId: string;
  tenantId?: string;
  correlationId?: string;
  causationId?: string;
  idempotencyKey?: string;
}

export type ServiceIdentityResult =
  | { kind: "none" }
  | { kind: "invalid"; reason: string }
  | { kind: "service"; identity: ServiceIdentity };

function headerValue(headers: Record<string, unknown>, name: string): string | undefined {
  const raw = headers[name];
  if (typeof raw === "string" && raw.length > 0) return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string" && raw[0].length > 0) return raw[0];
  return undefined;
}

/**
 * Receiver-side resolution of an internal service caller.
 *
 * - `kind: "none"` — no service token presented; proceed with user auth.
 * - `kind: "invalid"` — a token WAS presented but failed verification (bad
 *   secret, missing service name, or audience mismatch). Receivers must
 *   reject with 401 — never fall through to a weaker path.
 * - `kind: "service"` — verified SERVICE identity with the caller's name,
 *   tenant scope, and correlation metadata.
 */
export function resolveServiceIdentity(
  headers: Record<string, unknown>,
  options: { audience: string },
): ServiceIdentityResult {
  const presented = headerValue(headers, SERVICE_TOKEN_HEADER);
  if (!presented) return { kind: "none" };
  if (!tokenMatchesTimingSafe(presented)) {
    return { kind: "invalid", reason: "service_token_mismatch" };
  }
  const serviceName = headerValue(headers, SERVICE_NAME_HEADER);
  if (!serviceName) {
    return { kind: "invalid", reason: "service_name_missing" };
  }
  const audience = headerValue(headers, SERVICE_AUDIENCE_HEADER);
  if (audience && audience !== options.audience) {
    return { kind: "invalid", reason: "service_audience_mismatch" };
  }
  return {
    kind: "service",
    identity: {
      role: "service",
      serviceName,
      actorId: `service:${serviceName}`,
      tenantId: headerValue(headers, SERVICE_TENANT_HEADER),
      correlationId: headerValue(headers, CORRELATION_ID_HEADER),
      causationId: headerValue(headers, CAUSATION_ID_HEADER),
      idempotencyKey: headerValue(headers, IDEMPOTENCY_KEY_HEADER),
    },
  };
}

export interface InternalServiceHeaderInput {
  /** Calling service name (e.g. "learning-svc"). */
  serviceName: string;
  /** Target service name (e.g. "recommendation-svc"). */
  audience: string;
  tenantId?: string;
  correlationId?: string;
  causationId?: string;
  idempotencyKey?: string;
}

/** Headers every internal service-to-service request must carry. */
export function internalServiceHeaders(input: InternalServiceHeaderInput): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    [SERVICE_TOKEN_HEADER]: internalServiceToken(),
    [SERVICE_NAME_HEADER]: input.serviceName,
    [SERVICE_AUDIENCE_HEADER]: input.audience,
  };
  if (input.tenantId) headers[SERVICE_TENANT_HEADER] = input.tenantId;
  if (input.correlationId) headers[CORRELATION_ID_HEADER] = input.correlationId;
  if (input.causationId) headers[CAUSATION_ID_HEADER] = input.causationId;
  if (input.idempotencyKey) headers[IDEMPOTENCY_KEY_HEADER] = input.idempotencyKey;
  return headers;
}

export interface ServiceCallOptions<T> extends InternalServiceHeaderInput {
  url: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Per-attempt timeout. Default 5000 ms. */
  timeoutMs?: number;
  /** Additional attempts after the first (network/5xx/429 only). Default 2. */
  retries?: number;
  /** Exponential backoff base. Default 250 ms (250, 500, 1000…). */
  retryBaseMs?: number;
  /**
   * Typed response validation. Receives the parsed JSON body; throw to mark
   * the response malformed. Omit for calls whose body is irrelevant.
   */
  parse?: (json: unknown) => T;
  /** Injection point for tests. */
  fetchImpl?: typeof fetch;
  /** Injection point for tests / deterministic retries. */
  sleep?: (ms: number) => Promise<void>;
}

export type ServiceCallResult<T> =
  | { ok: true; status: number; data: T }
  | {
      ok: false;
      /** HTTP status when a response arrived; null on network failure. */
      status: number | null;
      error: string;
      /** Whether the failure class is safe to retry later (outbox). */
      retryable: boolean;
      /** Response body excerpt for diagnostics (never re-thrown). */
      bodyExcerpt?: string;
    };

const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Perform an authenticated internal service call with timeout, bounded
 * retry, and typed response validation. Never throws.
 */
export async function callInternalService<T = unknown>(
  options: ServiceCallOptions<T>,
): Promise<ServiceCallResult<T>> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const timeoutMs = options.timeoutMs ?? 5_000;
  const retries = Math.max(0, options.retries ?? 2);
  const retryBaseMs = options.retryBaseMs ?? 250;
  const headers = internalServiceHeaders(options);

  let lastFailure: ServiceCallResult<T> & { ok: false } = {
    ok: false,
    status: null,
    error: "not_attempted",
    retryable: true,
  };

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) await sleep(retryBaseMs * 2 ** (attempt - 1));
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(options.url, {
        method: options.method ?? "POST",
        headers,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: controller.signal,
      });
      if (!response.ok) {
        let bodyExcerpt: string | undefined;
        try {
          bodyExcerpt = (await response.text()).slice(0, 512);
        } catch {
          bodyExcerpt = undefined;
        }
        const retryable = RETRYABLE_STATUS.has(response.status);
        lastFailure = {
          ok: false,
          status: response.status,
          error: `http_${response.status}`,
          retryable,
          bodyExcerpt,
        };
        if (!retryable) return lastFailure;
        continue;
      }
      let json: unknown = undefined;
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType.includes("application/json")) {
        try {
          json = await response.json();
        } catch (err) {
          return {
            ok: false,
            status: response.status,
            error: `response_json_invalid: ${err instanceof Error ? err.message : String(err)}`,
            retryable: false,
          };
        }
      }
      if (options.parse) {
        try {
          return { ok: true, status: response.status, data: options.parse(json) };
        } catch (err) {
          return {
            ok: false,
            status: response.status,
            error: `response_schema_invalid: ${err instanceof Error ? err.message : String(err)}`,
            retryable: false,
          };
        }
      }
      return { ok: true, status: response.status, data: json as T };
    } catch (err) {
      lastFailure = {
        ok: false,
        status: null,
        error: err instanceof Error ? err.message : String(err),
        retryable: true,
      };
    } finally {
      clearTimeout(timer);
    }
  }
  return lastFailure;
}
