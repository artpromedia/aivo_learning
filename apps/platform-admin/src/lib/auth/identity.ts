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

export type IdentityLoginResult =
  | { ok: true; mfaPending: false; userId: string; role: string; tenantId?: string | null; accessToken: string; permissions?: string[]; name?: string }
  | { ok: true; mfaPending: true; challengeToken: string; method: string }
  | { ok: false; status: number; error: string };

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

export async function platformLogin(input: IdentityLoginInput): Promise<IdentityLoginResult> {
  const url = baseUrl();
  if (!url) return { ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" };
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
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { ok: false, status: 502, error: "IDENTITY_UNREACHABLE" };
  }
  if (res.status === 401) return { ok: false, status: 401, error: "INVALID_CREDENTIALS" };
  if (!res.ok) return { ok: false, status: res.status, error: "LOGIN_FAILED" };

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  // identity-svc's admin-login emits the MFA challenge as `mfaToken` (not
  // `challengeToken`), and the `mfaMethod` enum is one of "email" | "totp" |
  // "webauthn". The challenge is short-lived; the platform plane stashes it
  // in a strict-secure cookie so the /login/mfa step can redeem it.
  if (data.mfaPending === true && typeof data.mfaToken === "string") {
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
  const userObj = (data.user ?? {}) as Record<string, unknown>;
  const claims = decodeJwt(accessToken) ?? {};
  const role = normaliseRole(userObj.role ?? claims.role);
  if (!accessToken || !role) return { ok: false, status: 500, error: "MALFORMED_LOGIN" };

  // Platform role gate — the door of the control plane.
  if (!isPlatformRole(role)) return { ok: false, status: 403, error: "ROLE_NOT_AUTHORIZED" };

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

export async function platformVerifyMfa(challengeToken: string, code: string): Promise<MfaVerifyResult> {
  const url = baseUrl();
  if (!url) return { ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" };
  const internalKey = process.env.INTERNAL_SERVICE_KEY;
  if (!internalKey) return { ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" };
  let res: Response;
  try {
    // Red-team round 3: platform MFA completes ONLY on the internal-key-gated
    // control-plane door. The public /api/auth/verify-mfa refuses platform-
    // stamped challenges outright, so this BFF must present the shared
    // x-internal-key (same secret the SSO callback already uses). Body is the
    // same `{ mfaToken, code }`; `challengeToken` is the opaque string from
    // /api/auth/admin-login, round-tripped via the MFA cookie.
    res = await fetch(`${url}/api/auth/admin/verify-mfa`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-internal-key": internalKey },
      body: JSON.stringify({ mfaToken: challengeToken, code }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { ok: false, status: 502, error: "IDENTITY_UNREACHABLE" };
  }
  if (!res.ok) return { ok: false, status: res.status, error: "MFA_FAILED" };
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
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
