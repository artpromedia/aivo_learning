/**
 * identity-svc calls from the parent onboarding routes, and the ONE rule for
 * turning their outcome into a BFF response:
 *
 *   - identity-svc answered 4xx: it refused for certain and wrote nothing.
 *     The status and its code pass through, `retryable: false`. Never 503:
 *     a refusal reported as "unavailable" made the client retry a request
 *     that could never succeed (an invalid date of birth looped as a 503).
 *   - identity-svc answered 5xx, was unreachable, or answered 2xx with a body
 *     we cannot read: the outcome is unknown, so `503 IDENTITY_UNAVAILABLE`,
 *     `retryable: true` (retry the same operation, same idempotency key).
 *
 * The table lives in docs/onboarding/dob-grade-wire-contract.md.
 */
import { NextResponse } from "next/server";
import { failTyped } from "@/server/core/http";
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";

export type IdentityCall =
  | { kind: "unconfigured" }
  | { kind: "unavailable" }
  | { kind: "response"; status: number; json: unknown; retryAfter: string | null };

/**
 * One JSON call to identity-svc with the actor's service token. Never throws.
 *
 * `timeoutMs` bounds the wait for callers that can carry on without the
 * answer (a read that only enriches): past it the call is `unavailable`.
 * Saves leave it unset, so a slow write is never abandoned half-known here.
 */
export async function callIdentity(
  actor: { id: string; role: string },
  method: "GET" | "POST",
  segments: string[],
  opts: { body?: unknown; headers?: Record<string, string>; timeoutMs?: number } = {},
): Promise<IdentityCall> {
  const base = serviceBaseUrl("identity");
  if (!base) return { kind: "unconfigured" };
  const session = await getServiceSession();
  if (!session) return { kind: "unavailable" };
  const token = session.accessToken ?? (await mintServiceToken(session));
  if (!token) return { kind: "unavailable" };
  let res: Response;
  try {
    res = await fetch(buildUpstreamUrl(base, segments, ""), {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
        "x-aivo-user": actor.id,
        "x-aivo-active-role": actor.role,
        ...(opts.headers ?? {}),
      },
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
      ...(opts.timeoutMs !== undefined ? { signal: AbortSignal.timeout(opts.timeoutMs) } : {}),
    });
  } catch {
    return { kind: "unavailable" };
  }
  if (res.status >= 500) return { kind: "unavailable" };
  const json = await res.json().catch(() => null);
  return { kind: "response", status: res.status, json, retryAfter: res.headers.get("retry-after") };
}

export interface IdentityRejection {
  status: number;
  code: string;
  message: string;
  detail?: string;
  retryAfter?: string | null;
}

const CODE = /^[A-Z][A-Z0-9_]{1,63}$/;
/** A token, never free text: `not_a_date`, `location_shape`, or a range code such as `preK_k`. */
const DETAIL = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;

/**
 * Read identity-svc's 4xx body. The onboarding contract sends
 * `{ code, error, detail?, retryable: false }`; older routes send
 * `{ error: "message" }` and Fastify validation sends `{ code, message }`.
 */
export function readIdentityRejection(status: number, json: unknown, retryAfter?: string | null): IdentityRejection {
  const body = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  const nested = body.error && typeof body.error === "object" ? (body.error as Record<string, unknown>) : null;
  const rawCode = nested?.code ?? body.code ?? (typeof body.error === "string" && CODE.test(body.error) ? body.error : undefined);
  const code = typeof rawCode === "string" && CODE.test(rawCode) ? rawCode : `IDENTITY_REJECTED_${status}`;
  const rawMessage = nested?.message ?? body.message ?? (typeof body.error === "string" && !CODE.test(body.error) ? body.error : undefined);
  const message = typeof rawMessage === "string" && rawMessage.trim() ? rawMessage.trim().slice(0, 300) : "The account service refused this request.";
  const rawDetail = nested?.detail ?? body.detail;
  return {
    status,
    code,
    message,
    ...(typeof rawDetail === "string" && DETAIL.test(rawDetail) ? { detail: rawDetail } : {}),
    ...(retryAfter ? { retryAfter } : {}),
  };
}

/** The pass-through response for an identity-svc 4xx: same status and code, never retryable. */
export function identityRejectedResponse(rejection: IdentityRejection): NextResponse {
  const res = failTyped(rejection.code, rejection.message, rejection.status, {
    retryable: false,
    ...(rejection.detail ? { detail: rejection.detail } : {}),
  });
  if (rejection.retryAfter) res.headers.set("retry-after", rejection.retryAfter);
  return res;
}

/** identity-svc 5xx or unreachable: the outcome is unknown, retry the same operation. */
export function identityUnavailableResponse(message = "We could not confirm this save yet. Retry with the same operation reference."): NextResponse {
  return failTyped("IDENTITY_UNAVAILABLE", message, 503, { retryable: true });
}
