/**
 * Client-side interpretation of POST /api/auth/login. Every outcome — JSON
 * envelope, edge HTML/plain-text page, empty/malformed body, network failure
 * — resolves to exactly one typed result; nothing here throws and nothing
 * from the response body other than a known code, a same-origin path, and a
 * shape-valid request id is ever surfaced.
 */
import { isSafeInAppPath } from "@/lib/auth/safe-next";

export type LoginMessageKey =
  | "staffSsoRequired"
  | "fieldsRequired"
  | "invalidCredentials"
  | "notAuthorized"
  | "rateLimited"
  | "mfaDeliveryFailed"
  | "unavailable"
  | "network"
  | "blocked"
  | "unexpected";

export type LoginOutcome =
  | { kind: "navigate"; to: string }
  | { kind: "error"; key: LoginMessageKey; requestId?: string };

const CODE_KEYS: Record<string, LoginMessageKey> = {
  STAFF_SSO_REQUIRED: "staffSsoRequired",
  FIELDS_REQUIRED: "fieldsRequired",
  INVALID_CREDENTIALS: "invalidCredentials",
  ROLE_NOT_AUTHORIZED: "notAuthorized",
  RATE_LIMITED: "rateLimited",
  MFA_DELIVERY_FAILED: "mfaDeliveryFailed",
  UNAVAILABLE: "unavailable",
};

const REQUEST_ID_RE = /^[A-Za-z0-9._-]{8,64}$/;

function safeId(v: unknown): string | undefined {
  return typeof v === "string" && REQUEST_ID_RE.test(v) ? v : undefined;
}

/** Only in-app absolute paths are followed — never another origin. */
function safePath(v: unknown): string | undefined {
  return isSafeInAppPath(v) ? v : undefined;
}

/** Status-only mapping, for responses whose body the BFF did not write. */
function keyForStatus(status: number, fromBff: boolean): LoginMessageKey {
  if (status === 401) return "invalidCredentials";
  if (status === 403) return fromBff ? "notAuthorized" : "blocked";
  if (status === 429) return "rateLimited";
  if (status >= 500) return "unavailable";
  return "unexpected";
}

export async function interpretLoginResponse(res: Response): Promise<LoginOutcome> {
  // The BFF always sets x-request-id; an edge page usually carries cf-ray instead.
  const headerId = safeId(res.headers.get("x-request-id")) ?? safeId(res.headers.get("cf-ray"));
  const isJson = (res.headers.get("content-type") ?? "").toLowerCase().includes("application/json");

  let data: Record<string, unknown> | null = null;
  if (isJson) {
    try {
      const parsed: unknown = await res.json();
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) data = parsed as Record<string, unknown>;
    } catch {
      data = null;
    }
  }
  const requestId = safeId(data?.requestId) ?? headerId;
  const withId = (key: LoginMessageKey): LoginOutcome => ({ kind: "error", key, ...(requestId ? { requestId } : {}) });

  if (!data) return withId(keyForStatus(res.status, false));

  if (res.ok) {
    const to = safePath(data.next);
    return to ? { kind: "navigate", to } : withId("unexpected");
  }
  const key = typeof data.error === "string" ? CODE_KEYS[data.error] : undefined;
  return withId(key ?? keyForStatus(res.status, false));
}

export interface LoginAttempt {
  email: string;
  password: string;
  next?: string;
}

/** The whole submit round-trip; resolves (never rejects) to one outcome. */
export async function submitLogin(attempt: LoginAttempt, fetchImpl: typeof fetch = fetch): Promise<LoginOutcome> {
  let res: Response;
  try {
    res = await fetchImpl("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(attempt),
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    return { kind: "error", key: "network" };
  }
  try {
    return await interpretLoginResponse(res);
  } catch {
    return { kind: "error", key: "unexpected" };
  }
}

/** `/login?error=` codes written by the SSO start/callback routes and middleware. */
export const LOGIN_QUERY_ERROR_KEYS = {
  unauthorized: "notAuthorized",
  sso_unavailable: "ssoUnavailable",
  sso_unconfigured: "ssoUnavailable",
  sso_denied: "ssoDenied",
  sso_invalid: "ssoInvalid",
  sso_expired: "ssoExpired",
  sso_not_authorized: "ssoNotAuthorized",
  sso_unreachable: "ssoUnreachable",
} as const;

export type LoginQueryErrorKey = (typeof LOGIN_QUERY_ERROR_KEYS)[keyof typeof LOGIN_QUERY_ERROR_KEYS];

export function queryErrorKey(code: string | undefined): LoginQueryErrorKey | undefined {
  if (!code || !Object.prototype.hasOwnProperty.call(LOGIN_QUERY_ERROR_KEYS, code)) return undefined;
  return LOGIN_QUERY_ERROR_KEYS[code as keyof typeof LOGIN_QUERY_ERROR_KEYS];
}
