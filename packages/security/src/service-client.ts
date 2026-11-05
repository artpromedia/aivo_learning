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
 *   - a signed service token (`x-aivo-service-token`, ./service-token.ts)
 *     when this service has `SERVICE_SIGNING_KEY`: a short-lived Ed25519 JWT
 *     naming the caller, the callee and the tenant,
 *   - the legacy shared internal service secret (`x-service-token`) while
 *     `AIVO_SERVICE_AUTH_MODE` is "accept" (or no signing key is configured),
 *     so receivers that do not verify signed tokens yet keep working,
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
 * verifies a signed token first (caller and tenant then come ONLY from its
 * verified claims), otherwise compares the legacy secret in constant time
 * (accept mode only), and yields a first-class SERVICE identity — never
 * `platform_admin`. A service credential must not grant human
 * platform-admin authority.
 */

import { internalServiceToken, matchesInternalServiceToken } from "./internal-service-token.js";
import {
  SIGNED_SERVICE_TOKEN_HEADER,
  ServiceTokenError,
  hasServiceSigningKey,
  serviceAuthMode,
  signServiceToken,
  signingServiceName,
  verifyServiceToken,
} from "./service-token.js";

export { SIGNED_SERVICE_TOKEN_HEADER };
export const SERVICE_TOKEN_HEADER = "x-service-token";
export const SERVICE_NAME_HEADER = "x-internal-service";
export const SERVICE_AUDIENCE_HEADER = "x-aivo-audience";
export const SERVICE_TENANT_HEADER = "x-tenant-id";
export const CORRELATION_ID_HEADER = "x-correlation-id";
export const CAUSATION_ID_HEADER = "x-causation-id";
export const IDEMPOTENCY_KEY_HEADER = "x-idempotency-key";

export interface ServiceIdentity {
  /** Always the literal role "service" — never a human role. */
  role: "service";
  /** Calling service name (e.g. "learning-svc"): verified when `credential` is "signed_token". */
  serviceName: string;
  /** Stable actor id for audit rows: `service:<name>`. */
  actorId: string;
  /**
   * Tenant scope. From the signed token's verified `tenantId` claim when
   * `credential` is "signed_token"; from the caller-stated `x-tenant-id`
   * header only on the legacy-secret path (`tenantVerified: false`).
   */
  tenantId?: string;
  /** Which credential authenticated the caller. */
  credential: "signed_token" | "legacy_secret";
  /** True only when `tenantId` (and `serviceName`) come from verified claims. */
  tenantVerified: boolean;
  /**
   * Set when a signed token was presented but this receiver could not verify
   * it yet (no published key for the caller, or an unreadable key map) and
   * accept mode fell back to the legacy secret. Receivers should log it.
   */
  signedTokenUnverifiable?: string;
  correlationId?: string;
  causationId?: string;
  idempotencyKey?: string;
}

export type ServiceIdentityResult =
  | { kind: "none" }
  | { kind: "invalid"; reason: string }
  | { kind: "service"; identity: ServiceIdentity };

/** Structured log event for a signed token this receiver cannot verify yet. */
export const SERVICE_TOKEN_UNVERIFIABLE_EVENT = "service_token_unverifiable";

const ROLLOUT_GAP_REASONS = new Set(["service_token_unknown_issuer", "service_token_public_keys_invalid"]);

/**
 * True for a signed-token refusal that means "this receiver cannot verify
 * signed tokens from that caller YET" (its key is not in
 * SERVICE_PUBLIC_KEYS_JSON, or that map is unreadable) rather than "this
 * token is bad". Only these may fall back to the legacy secret, and only in
 * accept mode: a bad signature, wrong audience, expiry, or a header that
 * disagrees with the claims never does.
 */
export function isSignedTokenRolloutGap(reason: string): boolean {
  return ROLLOUT_GAP_REASONS.has(reason);
}

function headerValue(headers: Record<string, unknown>, name: string): string | undefined {
  const raw = headers[name];
  if (typeof raw === "string" && raw.length > 0) return raw;
  if (Array.isArray(raw) && typeof raw[0] === "string" && raw[0].length > 0) return raw[0];
  return undefined;
}

/** True when the request carries any internal service credential (signed or legacy). */
export function hasServiceCredential(headers: Record<string, unknown>): boolean {
  return !!(headerValue(headers, SIGNED_SERVICE_TOKEN_HEADER) || headerValue(headers, SERVICE_TOKEN_HEADER));
}

/**
 * Receiver-side resolution of an internal service caller.
 *
 * - `kind: "none"` — no service credential presented; proceed with user auth.
 * - `kind: "invalid"` — a credential WAS presented but failed verification
 *   (bad signature, unknown caller, wrong audience, expired, a header that
 *   disagrees with the signed claims, a bad legacy secret, or the legacy
 *   secret in enforce mode). Receivers must reject with 401 — never fall
 *   through to a weaker path.
 * - `kind: "service"` — SERVICE identity with the caller's name, tenant
 *   scope, and correlation metadata.
 *
 * A signed token (`x-aivo-service-token`) is verified first. When one is
 * present, the caller and tenant come ONLY from its verified claims: a
 * `x-internal-service`, `x-aivo-audience` or `x-tenant-id` header that
 * disagrees with them makes the request invalid, and a legacy secret sent
 * alongside is ignored. Without a signed token, the legacy secret is
 * accepted only in accept mode, compared in constant time, and the tenant is
 * the caller-stated header (`tenantVerified: false`).
 *
 * Key distribution (accept mode only): a signed token this receiver cannot
 * verify YET (isSignedTokenRolloutGap: its caller's key is not published
 * here) falls back to the legacy secret sent alongside it, flagged
 * `signedTokenUnverifiable`. Pass `legacyFallback: false` to get the refusal
 * instead (receivers with their own legacy check handle the gap themselves).
 */
export function resolveServiceIdentity(
  headers: Record<string, unknown>,
  options: { audience: string; legacyFallback?: boolean },
): ServiceIdentityResult {
  const metadata = {
    correlationId: headerValue(headers, CORRELATION_ID_HEADER),
    causationId: headerValue(headers, CAUSATION_ID_HEADER),
    idempotencyKey: headerValue(headers, IDEMPOTENCY_KEY_HEADER),
  };
  const statedAudience = headerValue(headers, SERVICE_AUDIENCE_HEADER);
  const audienceMismatch = !!statedAudience && statedAudience !== options.audience;

  const signed = headerValue(headers, SIGNED_SERVICE_TOKEN_HEADER);
  let signedTokenUnverifiable: string | undefined;
  if (signed) {
    let verified: ReturnType<typeof verifyServiceToken> | null = null;
    try {
      verified = verifyServiceToken(signed, { expectedAudience: options.audience });
    } catch (err) {
      const reason = `service_token_${err instanceof ServiceTokenError ? err.code : "invalid"}`;
      const canFallBack =
        options.legacyFallback !== false &&
        isSignedTokenRolloutGap(reason) &&
        serviceAuthMode() === "accept" &&
        !!headerValue(headers, SERVICE_TOKEN_HEADER);
      if (!canFallBack) return { kind: "invalid", reason };
      signedTokenUnverifiable = reason;
    }
    if (verified) {
      const statedName = headerValue(headers, SERVICE_NAME_HEADER);
      if (statedName && statedName !== verified.serviceName) {
        return { kind: "invalid", reason: "service_name_mismatch" };
      }
      if (audienceMismatch) return { kind: "invalid", reason: "service_audience_mismatch" };
      // The tenant is the signed claim. A caller-stated x-tenant-id must agree
      // with it exactly; one the token does not vouch for is refused.
      const statedTenant = headerValue(headers, SERVICE_TENANT_HEADER);
      if (statedTenant !== undefined && statedTenant !== verified.tenantId) {
        return { kind: "invalid", reason: "service_tenant_mismatch" };
      }
      return {
        kind: "service",
        identity: {
          role: "service",
          serviceName: verified.serviceName,
          actorId: `service:${verified.serviceName}`,
          tenantId: verified.tenantId,
          credential: "signed_token",
          tenantVerified: true,
          ...metadata,
        },
      };
    }
  }

  const presented = headerValue(headers, SERVICE_TOKEN_HEADER);
  if (!presented) return { kind: "none" };
  if (serviceAuthMode() === "enforce") {
    return { kind: "invalid", reason: "legacy_service_token_refused" };
  }
  if (!matchesInternalServiceToken(presented)) {
    return { kind: "invalid", reason: "service_token_mismatch" };
  }
  const serviceName = headerValue(headers, SERVICE_NAME_HEADER);
  if (!serviceName) {
    return { kind: "invalid", reason: "service_name_missing" };
  }
  if (audienceMismatch) return { kind: "invalid", reason: "service_audience_mismatch" };
  return {
    kind: "service",
    identity: {
      role: "service",
      serviceName,
      actorId: `service:${serviceName}`,
      tenantId: headerValue(headers, SERVICE_TENANT_HEADER),
      credential: "legacy_secret",
      tenantVerified: false,
      ...(signedTokenUnverifiable ? { signedTokenUnverifiable } : {}),
      ...metadata,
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

let signFailureWarned = false;

/**
 * The signed service token for one call, or null when this service has no
 * signing key. A misconfigured key throws in enforce mode (there is no other
 * credential to send); in accept mode it is reported once and the call goes
 * out with the legacy secret only, so a bad key never takes calls down
 * during rollout.
 */
function signedServiceTokenFor(input: InternalServiceHeaderInput): string | null {
  if (!hasServiceSigningKey()) return null;
  try {
    return signServiceToken({
      caller: signingServiceName(input.serviceName) ?? input.serviceName,
      audience: input.audience,
      tenantId: input.tenantId || undefined,
    });
  } catch (err) {
    if (serviceAuthMode() === "enforce") throw err;
    if (!signFailureWarned) {
      signFailureWarned = true;
      console.warn(
        JSON.stringify({
          level: "warn",
          event: "service_token_sign_failed",
          reason: err instanceof ServiceTokenError ? err.code : "unknown",
          msg: "SERVICE_SIGNING_KEY is set but a service token could not be signed; sending the legacy secret only",
        }),
      );
    }
    return null;
  }
}

/**
 * Headers every internal service-to-service request must carry. Sign per
 * request: the signed token is short-lived (60 s).
 */
export function internalServiceHeaders(input: InternalServiceHeaderInput): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    [SERVICE_NAME_HEADER]: input.serviceName,
    [SERVICE_AUDIENCE_HEADER]: input.audience,
  };
  const signed = signedServiceTokenFor(input);
  if (signed) headers[SIGNED_SERVICE_TOKEN_HEADER] = signed;
  // The legacy secret keeps receivers that do not verify signed tokens yet
  // working. In enforce mode it is no longer sent once a signed token is.
  if (!signed || serviceAuthMode() !== "enforce") {
    headers[SERVICE_TOKEN_HEADER] = internalServiceToken();
  }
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

  let lastFailure: ServiceCallResult<T> & { ok: false } = {
    ok: false,
    status: null,
    error: "not_attempted",
    retryable: true,
  };

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) await sleep(retryBaseMs * 2 ** (attempt - 1));
    // Fresh headers per attempt: each carries its own short-lived signed token.
    let headers: Record<string, string>;
    try {
      headers = internalServiceHeaders(options);
    } catch (err) {
      return {
        ok: false,
        status: null,
        error: `service_token_unavailable: ${err instanceof ServiceTokenError ? err.code : "unknown"}`,
        retryable: false,
      };
    }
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
