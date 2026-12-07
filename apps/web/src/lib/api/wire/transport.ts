/**
 * Service transport. Calls a migrated service through the BFF and adapts its native response into
 * the frontend Result<T> envelope. Fixture fallback is opt-in only for local demo/dev runs via
 * NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK or EXPO_PUBLIC_ALLOW_FIXTURE_FALLBACK.
 */
import { supportReasonHeader } from "../support-reason";
import type { Result } from "@/lib/contracts/types";
import { apiUrl, authHeaders, currentUnauthorizedHandler } from "./base";
import { fetchWithDeadline, READ_TIMEOUT_MS, timeoutError, WRITE_TIMEOUT_MS } from "./timeout";

/**
 * RT-27: one refresh + one retry on a 401 when an unauthorized handler is installed.
 * The request object stays written out at each call site so the BFF allowlist
 * extractor (apps/web/scripts/extract-bff-calls.mjs) can read its method; only
 * the headers are rebuilt for the retry, because the refresh changed the token.
 */
async function fetchWithAuthRetry(
  url: string,
  init: RequestInit,
  rebuildHeaders: () => HeadersInit,
  options: Parameters<typeof fetchWithDeadline>[2],
): ReturnType<typeof fetchWithDeadline> {
  const outcome = await fetchWithDeadline(url, init, options);
  const handler = currentUnauthorizedHandler();
  if (!handler || outcome.kind !== "response" || outcome.res.status !== 401) return outcome;
  const refreshed = await handler().catch(() => false);
  if (!refreshed) return outcome;
  init.headers = rebuildHeaders();
  return fetchWithDeadline(url, init, options);
}

export function fixtureFallbackEnabled(): boolean {
  try {
    // HARD GATE: fixtures must be IMPOSSIBLE to activate in a production
    // build, even through a mis-set public env var (they are NEXT_PUBLIC_/
    // EXPO_PUBLIC_ and therefore user-controllable at build config time).
    // NODE_ENV is compiled into the bundle by both Next and Metro, so a
    // release build short-circuits here no matter what the flag says.
    if (typeof process !== "undefined" && process.env.NODE_ENV === "production") return false;
    const next = typeof process !== "undefined" && process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;
    const expo = typeof process !== "undefined" && process.env.EXPO_PUBLIC_ALLOW_FIXTURE_FALLBACK;
    return ["1", "true", "yes"].includes(String(next || expo || "").toLowerCase());
  } catch {
    return false;
  }
}

/**
 * B03: learning-svc answers every learner-access denial with
 * `404 {"error":"not_found"}` (existence never leaks). That is a verdict on
 * access, not "nothing here yet", so it gets a stable code callers can branch
 * on instead of reading a bare SVC_404 as an empty state.
 */
export const LEARNER_ACCESS_DENIED = "learner_access_denied";

function learnerAccessDenied(svc: string, status: number, body: Record<string, unknown> | null): boolean {
  return svc === "learning" && status === 404 && body?.error === "not_found";
}

function serviceError<T>(
  svc: string,
  status: number,
  code: string,
  message?: string,
  details?: Record<string, unknown>,
): Result<T> {
  return {
    status: "error",
    error: {
      code,
      message: message || `${svc} request failed`,
      ref: `AIVO-SVC-${status}`,
      ...(details ? { details } : {}),
    },
  };
}

/** A request that produced no response: the deadline passed, the network failed, or the caller aborted. */
async function transportFailure<T>(
  svc: string,
  kind: "timeout" | "network" | "aborted",
  fallback: () => Promise<Result<T>>,
): Promise<Result<T>> {
  if (fixtureFallbackEnabled()) return fallback();
  if (kind === "timeout") return { status: "error", error: timeoutError() };
  return serviceError<T>(svc, 502, "SERVICE_UNREACHABLE", `Could not reach "${svc}"`, { retryable: true });
}

function learningExperienceError(body: Record<string, unknown>): { code: string; details: Record<string, unknown> } | null {
  const error = body.error;
  if (!error || typeof error !== "object" || typeof (error as Record<string, unknown>).code !== "string") return null;
  const envelope = error as Record<string, unknown>;
  return {
    code: envelope.code as string,
    details: {
      retryable: envelope.retryable,
      currentVersion: envelope.currentVersion,
      recovery: envelope.recovery,
      body,
    },
  };
}

export async function viaService<W, T>(
  svc: string,
  path: string,
  adapt: (wire: W) => T,
  fallback: () => Promise<Result<T>>,
  options?: { contractErrors?: boolean; timeoutMs?: number; signal?: AbortSignal; supportReason?: string },
): Promise<Result<T>> {
  const readHeaders = () => ({ accept: "application/json", ...supportReasonHeader(options?.supportReason), ...authHeaders() });
  const outcome = await fetchWithAuthRetry(
    apiUrl(`/api/bff/${svc}${path}`),
    {
      headers: readHeaders(),
      signal: options?.signal,
    },
    readHeaders,
    { timeoutMs: options?.timeoutMs ?? READ_TIMEOUT_MS, retry: true },
  );
  if (outcome.kind !== "response") return transportFailure<T>(svc, outcome.kind, fallback);
  const res = outcome.res;
  let earlyBody: Record<string, unknown> | null = null;
  let earlyBodyRead = false;
  if (res.status === 502 || res.status === 503) {
    earlyBody = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    earlyBodyRead = true;
    const envelope = earlyBody?.error as { code?: string; message?: string } | undefined;
    const code = envelope && typeof envelope === "object" ? envelope.code : undefined;
    if (fixtureFallbackEnabled() && (code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE")) return fallback();
    if (code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE") {
      return serviceError<T>(svc, res.status, code, envelope?.message);
    }
  }
  if (!res.ok) {
    // C01: a learner-read denial from family-svc carries a stable policy
    // reason (`policy.denied_status_expired`, `policy.denied_sensitivity`,
    // …). Keep it on the Result (`details.policy`) so callers can tell an
    // authoritative "access expired / not granted for this category" apart
    // from a setup-state 403; the SVC_<status> code is unchanged.
    // `authorization_unavailable` (the relationship lookup itself failed —
    // family-svc fails closed) is carried the same way: it must never read
    // as "nothing here yet".
    const body = earlyBodyRead
      ? earlyBody
      : ((await res.json().catch(() => null)) as Record<string, unknown> | null);
    if (body && typeof body === "object") {
      const contractError = options?.contractErrors ? learningExperienceError(body) : null;
      if (contractError) return serviceError<T>(svc, res.status, contractError.code, undefined, contractError.details);
    }
    const policy =
      typeof body?.code === "string" && (body.code.startsWith("policy.") || body.code === "authorization_unavailable")
        ? body.code
        : undefined;
    const message = typeof body?.error === "string" ? body.error : undefined;
    // D04: an ended/absent relationship is a verdict on ACCESS, not a setup
    // state — callers (AccessEndedGate) branch on the stable code.
    const isCapDenied =
      body?.code === "assessment_capability_denied" || body?.error === "assessment_capability_denied";
    const code =
      isCapDenied
        ? "assessment_capability_denied"
        : body?.code === "access_revoked" ||
            body?.code === "relationship_not_found" ||
            body?.code === "learner_not_permitted"
          ? body.code
          : learnerAccessDenied(svc, res.status, body)
            ? LEARNER_ACCESS_DENIED
            : `SVC_${res.status}`;
    const readDetails =
      body && isCapDenied
        ? (policy ? { ...body, policy } : body)
        : policy
          ? { policy }
          : undefined;
    return serviceError<T>(svc, res.status, code, message, readDetails);
  }
  if (res.status === 204) return { status: "success", data: adapt(null as W) };
  try {
    const wire = (await res.json()) as W;
    return { status: "success", data: adapt(wire) };
  } catch {
    return { status: "error", error: { code: "SVC_PARSE", message: `${svc} returned a bad response`, ref: "AIVO-SVC-PARSE" } };
  }
}

export async function viaServiceWrite<W, T>(
  svc: string,
  path: string,
  // `headers` is additive (e.g. x-step-up-token on gated mutations); the
  // base accept/content-type/auth headers cannot be overridden away.
  init: {
    method: "POST" | "PATCH" | "PUT" | "DELETE";
    body?: unknown;
    headers?: Record<string, string>;
    contentType?: string;
    contractErrors?: boolean;
    accessMutation?: boolean;
    timeoutMs?: number;
    signal?: AbortSignal;
    /** B03: sent as `x-support-reason` for admin access to child-level data. */
    supportReason?: string;
  },
  adapt: (wire: W) => T,
  fallback: () => Promise<Result<T>>,
): Promise<Result<T>> {
  const writeHeaders = () => ({
    ...init.headers,
    ...supportReasonHeader(init.supportReason),
    accept: "application/json",
    ...(init.body !== undefined ? { "content-type": init.contentType ?? "application/json" } : {}),
    ...authHeaders(),
  });
  const outcome = await fetchWithAuthRetry(
    apiUrl(`/api/bff/${svc}${path}`),
    {
      method: init.method,
      signal: init.signal,
      headers: writeHeaders(),
      body:
        init.body === undefined
          ? undefined
          : init.contentType
            ? (init.body as BodyInit)
            : JSON.stringify(init.body),
    },
    writeHeaders,
    { timeoutMs: init.timeoutMs ?? WRITE_TIMEOUT_MS, retry: false },
  );
  if (outcome.kind !== "response") return transportFailure<T>(svc, outcome.kind, fallback);
  const res = outcome.res;
  // A 502/503 body is parsed ONCE and reused by the generic error path below.
  // `res.json()` a second time throws (the body stream is already consumed),
  // so re-reading it there used to yield `null` and flatten every TYPED 503
  // envelope — e.g. ADR 0014's resumable
  // `baseline_item_generation_unavailable` — down to a bare SVC_503 with no
  // details, leaving the caller unable to tell a typed pause from an outage.
  let earlyBody: Record<string, unknown> | null = null;
  let earlyBodyRead = false;
  if (res.status === 502 || res.status === 503) {
    earlyBody = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    earlyBodyRead = true;
    const envelope = earlyBody?.error as { code?: string; message?: string } | undefined;
    const code = envelope && typeof envelope === "object" ? envelope.code : undefined;
    if (fixtureFallbackEnabled() && (code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE")) return fallback();
    if (code === "SERVICE_UNCONFIGURED" || code === "SERVICE_UNREACHABLE") {
      return serviceError<T>(svc, res.status, code, envelope?.message);
    }
  }
  if (!res.ok) {
    // Surface the service's structured error body (e.g. a subscription gate's
    // { locked, requiredSku, detectedSubject }) so callers can branch on it
    // instead of only seeing a generic SVC_<status> code.
    const body = earlyBodyRead
      ? earlyBody
      : ((await res.json().catch(() => null)) as Record<string, unknown> | null);
    if (body && typeof body === "object") {
      if (init.accessMutation) {
        const marker = [body.code, body.error].some((v) => typeof v === "string" && v.toLowerCase() === "step_up_required");
        if (marker && (res.status === 401 || res.status === 403)) {
          return serviceError<T>(svc, res.status, "STEP_UP_REQUIRED", undefined, { ...body, httpStatus: res.status });
        }
        if (res.status !== 401 && typeof body.code === "string") {
          return serviceError<T>(svc, res.status, body.code, undefined, { ...body, httpStatus: res.status });
        }
      }
      const contractError = init.contractErrors ? learningExperienceError(body) : null;
      if (contractError) return serviceError<T>(svc, res.status, contractError.code, undefined, contractError.details);
      // Preserve structured server codes so callers can branch:
      //   - subscription gate     → SUBSCRIPTION_REQUIRED
      //   - step-up gate          → STEP_UP_REQUIRED (scope carried in details)
      //   - If-Match precondition → VERSION_CONFLICT (412; details carries
      //     serverRecord + serverUpdatedAt for the yours/theirs resolver)
      //   - stale-state gate      → STATE_CHANGED (409; e.g. a quiz published
      //     since the delete dialog's impact read — the caller must re-gate)
      //   - already-covered state → SUBSCRIPTION_ACTIVE (409 typed by
      //     billing-svc; details name the plan and whose coverage — P05)
      // otherwise fall back to the generic SVC_<status>.
      const code =
        body.locked === true
          ? "SUBSCRIPTION_REQUIRED"
          : body.code === "assessment_capability_denied" || body.error === "assessment_capability_denied"
            ? "assessment_capability_denied"
          : body.code === "access_revoked" ||
              body.code === "relationship_not_found" ||
              body.code === "learner_not_permitted"
            ? (body.code as string)
          : body.code === "STEP_UP_REQUIRED"
            ? "STEP_UP_REQUIRED"
            : res.status === 412 && body.error === "version_conflict"
              ? "VERSION_CONFLICT"
              : res.status === 409 && body.error === "state_changed"
                ? "STATE_CHANGED"
                : res.status === 409 && body.code === "SUBSCRIPTION_ACTIVE"
                  ? "SUBSCRIPTION_ACTIVE"
                  : learnerAccessDenied(svc, res.status, body)
                    ? LEARNER_ACCESS_DENIED
                    : `SVC_${res.status}`;
      const message = typeof body.message === "string" ? body.message : typeof body.error === "string" ? body.error : undefined;
      // C01 (fix round 4): a learner-scoped WRITE that family-svc refuses on
      // the canonical decision carries the same stable reason as the reads
      // (`policy.*` / `authorization_unavailable`); keep it on
      // `details.policy` beside the raw body so `isAuthoritativePolicyDenial`
      // tells "your relationship ended" apart from any other 403.
      const policy =
        typeof body.code === "string" && (body.code.startsWith("policy.") || body.code === "authorization_unavailable")
          ? body.code
          : undefined;
      return serviceError<T>(svc, res.status, code, message, policy ? { ...body, policy } : body);
    }
    return serviceError<T>(svc, res.status, `SVC_${res.status}`);
  }
  if (res.status === 204) return { status: "success", data: adapt(null as W) };
  const wire = (await res.json().catch(() => null)) as W;
  return { status: "success", data: adapt(wire) };
}
