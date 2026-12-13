import { isPlatformRole } from "@aivo/security/platform";

/**
 * identity-svc integration for the platform plane. Normalises the upstream
 * login / MFA-verify responses and ENFORCES the platform role gate (§9): a
 * district/school/consumer identity is rejected here even with valid
 * credentials — those users belong on district.aivolearning.com.
 */

export interface IdentityLoginInput {
  email: string;
  password: string;
}

export interface IdentityLoginOptions {
  /** Correlation id forwarded as x-request-id; identity-svc adopts it as req.id. */
  requestId?: string;
  /** Upstream budget. Kept below the edge's own proxy timeout so the BFF answers first. */
  timeoutMs?: number;
}

/**
 * Internal failure causes. Operators read these in logs; the route maps them
 * onto the small public code set the sign-in form understands.
 */
export type PlatformLoginFailure =
  | "IDENTITY_UNCONFIGURED"
  | "IDENTITY_UNREACHABLE"
  | "IDENTITY_TIMEOUT"
  | "INVALID_CREDENTIALS"
  | "ROLE_NOT_AUTHORIZED"
  | "RATE_LIMITED"
  | "MFA_DELIVERY_FAILED"
  | "UPSTREAM_ERROR"
  | "UNEXPECTED_STATUS"
  | "MALFORMED_LOGIN";

export type IdentityLoginResult =
  | { ok: true; mfaPending: false; userId: string; role: string; tenantId?: string | null; accessToken: string; permissions?: string[]; name?: string }
  | { ok: true; mfaPending: true; challengeToken: string; method: string }
  | {
      ok: false;
      status: number;
      error: PlatformLoginFailure;
      /** identity-svc's HTTP status, when it answered at all. */
      upstreamStatus?: number;
      /** identity-svc's machine `code`, when it sent one (never its prose). */
      upstreamCode?: string;
      retryAfter?: string;
    };

const UPSTREAM_CODE_RE = /^[A-Za-z0-9_.-]{1,64}$/;

/** Only a short identifier-shaped `code` is kept from an upstream error body. */
async function upstreamCodeOf(res: Response): Promise<string | undefined> {
  try {
    const data = (await res.json()) as { code?: unknown } | null;
    const code = data && typeof data === "object" ? data.code : undefined;
    return typeof code === "string" && UPSTREAM_CODE_RE.test(code) ? code : undefined;
  } catch {
    return undefined;
  }
}

function isTimeout(e: unknown): boolean {
  return e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
}

function baseUrl(): string | null {
  const u = process.env.IDENTITY_SVC_URL;
  return u ? u.replace(/\/$/, "") : null;
}

// The wire/JWT role dialect is UPPERCASE (e.g. "PLATFORM_ADMIN"), matching the
// @aivo/security Role enum and the backend admin-svc authorization. The platform
// plane speaks this dialect end-to-end (unlike apps/web's lowercase frontend
// convention) so RBAC checks line up with the shared authority and the services.
function normaliseRole(role: unknown): string {
  return typeof role === "string" ? role.toUpperCase() : "";
}

/** Decode a JWT payload without verifying (peek at claims). Server-side only. */
function decodeJwt(token: string): Record<string, unknown> | null {
  try {
    const part = token.split(".")[1];
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

/**
 * Upstream status → internal cause. Credential-shaped refusals (401, and a
 * schema 400/422 on the email field) collapse to INVALID_CREDENTIALS so the
 * response never distinguishes an unknown account from a wrong password.
 * identity-svc answers 403 only AFTER the password verified (wrong-surface
 * district admin), so it maps to the role refusal.
 */
async function failureFor(res: Response): Promise<Extract<IdentityLoginResult, { ok: false }>> {
  const upstreamStatus = res.status;
  const upstreamCode = await upstreamCodeOf(res);
  const base = { upstreamStatus, ...(upstreamCode ? { upstreamCode } : {}) };
  if (upstreamStatus === 401 || upstreamStatus === 400 || upstreamStatus === 422) {
    return { ok: false, status: 401, error: "INVALID_CREDENTIALS", ...base };
  }
  if (upstreamStatus === 403) return { ok: false, status: 403, error: "ROLE_NOT_AUTHORIZED", ...base };
  if (upstreamStatus === 429) {
    const retryAfter = res.headers.get("retry-after") ?? undefined;
    return { ok: false, status: 429, error: "RATE_LIMITED", ...base, ...(retryAfter ? { retryAfter } : {}) };
  }
  if (upstreamCode === "MFA_DELIVERY_FAILED") {
    return { ok: false, status: 503, error: "MFA_DELIVERY_FAILED", ...base };
  }
  if (upstreamStatus >= 500) return { ok: false, status: 503, error: "UPSTREAM_ERROR", ...base };
  return { ok: false, status: 503, error: "UNEXPECTED_STATUS", ...base };
}

export async function platformLogin(
  input: IdentityLoginInput,
  opts: IdentityLoginOptions = {},
): Promise<IdentityLoginResult> {
  const url = baseUrl();
  if (!url) return { ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" };
  // admin-login is internal-key-gated in identity-svc (like the admin MFA
  // doors below), so it cannot be reached from the public customer hosts.
  const internalKey = process.env.INTERNAL_SERVICE_KEY;
  if (!internalKey) return { ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" };
  let res: Response;
  try {
    // /api/auth/admin-login is the staff-only login surface. The public
    // /api/auth/login endpoint refuses every platform role with the typed
    // 403 platform_surface_required contract — even when the request
    // originates from admin.aivolearning.com — so we MUST target the
    // admin endpoint here. Same {email, password} body and same success shape
    // ({ user: { id, email, name, role, tenantId }, accessToken }).
    res = await fetch(`${url}/api/auth/admin-login`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-key": internalKey,
        ...(opts.requestId ? { "x-request-id": opts.requestId } : {}),
      },
      body: JSON.stringify({ email: input.email, password: input.password }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 10000),
    });
  } catch (e) {
    return isTimeout(e)
      ? { ok: false, status: 503, error: "IDENTITY_TIMEOUT" }
      : { ok: false, status: 503, error: "IDENTITY_UNREACHABLE" };
  }
  if (!res.ok) return failureFor(res);

  let data: Record<string, unknown>;
  try {
    const parsed: unknown = await res.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
    data = parsed as Record<string, unknown>;
  } catch {
    return { ok: false, status: 503, error: "MALFORMED_LOGIN", upstreamStatus: res.status };
  }

  // identity-svc's admin-login emits the MFA challenge as `mfaToken` (not
  // `challengeToken`), and the `mfaMethod` enum is one of "email" | "totp" |
  // "webauthn". The challenge is short-lived; the platform plane stashes it
  // in a strict-secure cookie so the /login/mfa step can redeem it.
  if (data.mfaPending === true) {
    if (typeof data.mfaToken !== "string" || !data.mfaToken) {
      return { ok: false, status: 503, error: "MALFORMED_LOGIN", upstreamStatus: res.status };
    }
    return {
      ok: true,
      mfaPending: true,
      challengeToken: data.mfaToken,
      method: typeof data.mfaMethod === "string" ? data.mfaMethod : "email",
    };
  }

  const accessToken = typeof data.accessToken === "string" ? data.accessToken : "";
  // identity-svc nests identity fields under `user`. Fall back to JWT claims
  // for resilience (the access token always carries `role`/`tenantId`/`sub`),
  // so a missing/changed wire field does not lock staff out of the console.
  const userObj = (data.user && typeof data.user === "object" ? data.user : {}) as Record<string, unknown>;
  const claims = decodeJwt(accessToken) ?? {};
  const role = normaliseRole(userObj.role ?? claims.role);
  if (!accessToken || !role) {
    return { ok: false, status: 503, error: "MALFORMED_LOGIN", upstreamStatus: res.status };
  }

  // Platform role gate — the door of the control plane.
  if (!isPlatformRole(role)) return { ok: false, status: 403, error: "ROLE_NOT_AUTHORIZED", upstreamStatus: res.status };

  const permissions = Array.isArray(claims.permissions) ? (claims.permissions as string[]) : undefined;
  const userIdRaw = userObj.id ?? claims.sub;
  const tenantIdRaw = userObj.tenantId ?? claims.tenantId;
  const nameRaw = userObj.name ?? claims.name;
  return {
    ok: true,
    mfaPending: false,
    userId: typeof userIdRaw === "string" ? userIdRaw : "",
    role,
    tenantId: typeof tenantIdRaw === "string" ? tenantIdRaw : null,
    accessToken,
    permissions,
    name: typeof nameRaw === "string" ? nameRaw : undefined,
  };
}

export type MfaVerifyResult =
  | { ok: true; userId: string; role: string; tenantId?: string | null; accessToken: string; permissions?: string[]; name?: string }
  | { ok: false; status: number; error: string };

/**
 * Normalise an identity-svc platform MFA SUCCESS body (shared by the code
 * door and the WebAuthn door — both return the same contract) and re-enforce
 * the platform role gate on the RAW role, exactly like platformLogin.
 */
function normalisePlatformMfaSuccess(data: Record<string, unknown>): MfaVerifyResult {
  const accessToken = typeof data.accessToken === "string" ? data.accessToken : "";
  const userObj = (data.user ?? {}) as Record<string, unknown>;
  const claims = decodeJwt(accessToken) ?? {};
  const role = normaliseRole(userObj.role ?? claims.role);
  if (!accessToken || !role) return { ok: false, status: 500, error: "MALFORMED_MFA" };
  if (!isPlatformRole(role)) return { ok: false, status: 403, error: "ROLE_NOT_AUTHORIZED" };
  const permissions = Array.isArray(claims.permissions) ? (claims.permissions as string[]) : undefined;
  const userIdRaw = userObj.id ?? claims.sub;
  const tenantIdRaw = userObj.tenantId ?? claims.tenantId;
  const nameRaw = userObj.name ?? claims.name;
  return {
    ok: true,
    userId: typeof userIdRaw === "string" ? userIdRaw : "",
    role,
    tenantId: typeof tenantIdRaw === "string" ? tenantIdRaw : null,
    accessToken,
    permissions,
    name: typeof nameRaw === "string" ? nameRaw : undefined,
  };
}

/** POST one of identity-svc's internal-key-gated control-plane MFA doors. */
async function postAdminMfaDoor(
  path: string,
  body: Record<string, unknown>,
): Promise<{ ok: true; data: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const url = baseUrl();
  if (!url) return { ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" };
  const internalKey = process.env.INTERNAL_SERVICE_KEY;
  if (!internalKey) return { ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" };
  let res: Response;
  try {
    res = await fetch(`${url}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { ok: false, status: 502, error: "IDENTITY_UNREACHABLE" };
  }
  if (!res.ok) return { ok: false, status: res.status, error: "MFA_FAILED" };
  return { ok: true, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

export async function platformVerifyMfa(challengeToken: string, code: string): Promise<MfaVerifyResult> {
  // Red-team round 3: platform MFA completes ONLY on the internal-key-gated
  // control-plane door. The public /api/auth/verify-mfa refuses platform-
  // stamped challenges outright, so this BFF must present the shared
  // x-internal-key (same secret the SSO callback already uses). Body is the
  // same `{ mfaToken, code }`; `challengeToken` is the opaque string from
  // /api/auth/admin-login, round-tripped via the MFA cookie.
  const res = await postAdminMfaDoor("/api/auth/admin/verify-mfa", {
    mfaToken: challengeToken,
    code,
  });
  if (!res.ok) return res;
  return normalisePlatformMfaSuccess(res.data);
}

export type WebauthnOptionsResult =
  | { ok: true; options: Record<string, unknown>; ceremonyToken: string }
  | { ok: false; status: number; error: string };

/**
 * Open a platform passkey ceremony (red-team round 4, gap B): identity-svc's
 * internal-key-gated door returns the browser assertion options plus a
 * ceremony token that carries the platform authSurface through to verify.
 */
export async function platformWebauthnOptions(challengeToken: string): Promise<WebauthnOptionsResult> {
  const res = await postAdminMfaDoor("/api/auth/admin/mfa/webauthn/login/options", {
    mfaToken: challengeToken,
  });
  if (!res.ok) return res;
  const options = res.data.options;
  const ceremonyToken = res.data.challengeToken;
  if (!options || typeof options !== "object" || typeof ceremonyToken !== "string" || !ceremonyToken) {
    return { ok: false, status: 500, error: "MALFORMED_MFA" };
  }
  return { ok: true, options: options as Record<string, unknown>, ceremonyToken };
}

/**
 * Complete a platform passkey ceremony. Same success contract as
 * platformVerifyMfa — the caller mints the host-only aivo_platform_session
 * (and nothing else) from it.
 */
export async function platformWebauthnVerify(
  ceremonyToken: string,
  response: Record<string, unknown>,
): Promise<MfaVerifyResult> {
  const res = await postAdminMfaDoor("/api/auth/admin/mfa/webauthn/login/verify", {
    challengeToken: ceremonyToken,
    response,
  });
  if (!res.ok) return res;
  return normalisePlatformMfaSuccess(res.data);
}
