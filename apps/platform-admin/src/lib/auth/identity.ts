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
  | {
      ok: true;
      mfaPending: true;
      challengeToken: string;
      method: string;
      /** Clerk rail only: the verified control-plane Clerk identity the
       *  eventual session must be anchored to (red-team P1-3). */
      clerk?: { issuer: string; subject: string; sessionId: string };
    }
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
    // /api/auth/login endpoint rejects every staff role with a 403 + "Staff
    // accounts must sign in at admin.aivolearning.com." — even when the
    // request originates from admin.aivolearning.com — so we MUST target the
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

/**
 * WS-R2: dedicated CONTROL-PLANE Clerk exchange. Forwards the Clerk session
 * token (from the admin host's own Clerk instance — never the customer app's)
 * to identity-svc's platform exchange, which enforces instance pinning, the
 * pre-existing privileged link, the platform role, and forced MFA. The
 * response contract matches platformLogin exactly, so the MFA-challenge and
 * session rails downstream are shared with the password path.
 */
export async function platformClerkExchange(clerkToken: string): Promise<IdentityLoginResult> {
  const url = baseUrl();
  if (!url) return { ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" };
  let res: Response;
  try {
    res = await fetch(`${url}/api/auth/platform/clerk-exchange`, {
      method: "POST",
      headers: { authorization: `Bearer ${clerkToken}` },
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { ok: false, status: 502, error: "IDENTITY_UNREACHABLE" };
  }
  // 404 = the platform Clerk door is not provisioned (dark by default).
  if (res.status === 404) return { ok: false, status: 404, error: "CLERK_NOT_ENABLED" };
  if (res.status === 401) return { ok: false, status: 401, error: "INVALID_CREDENTIALS" };
  if (res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    // platform_link_required: Clerk verified the operator, but no sanctioned
    // identity link exists — provisioning (CLI/SCIM), never sign-in, fixes it.
    return {
      ok: false,
      status: 403,
      error: body.error === "platform_link_required" ? "LINK_REQUIRED" : "ROLE_NOT_AUTHORIZED",
    };
  }
  if (!res.ok) return { ok: false, status: res.status, error: "LOGIN_FAILED" };

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (data.mfaPending === true && typeof data.mfaToken === "string") {
    const clerkRaw = (data.clerk ?? null) as Record<string, unknown> | null;
    const clerk =
      clerkRaw &&
      typeof clerkRaw.issuer === "string" &&
      typeof clerkRaw.subject === "string" &&
      typeof clerkRaw.sessionId === "string"
        ? { issuer: clerkRaw.issuer, subject: clerkRaw.subject, sessionId: clerkRaw.sessionId }
        : undefined;
    return {
      ok: true,
      mfaPending: true,
      challengeToken: data.mfaToken,
      method: typeof data.mfaMethod === "string" ? data.mfaMethod : "email",
      ...(clerk ? { clerk } : {}),
    };
  }
  const accessToken = typeof data.accessToken === "string" ? data.accessToken : "";
  const userObj = (data.user ?? {}) as Record<string, unknown>;
  const claims = decodeJwt(accessToken) ?? {};
  const role = normaliseRole(userObj.role ?? claims.role);
  if (!accessToken || !role) return { ok: false, status: 500, error: "MALFORMED_LOGIN" };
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
  let res: Response;
  try {
    // identity-svc exposes /api/auth/verify-mfa (not /api/auth/mfa/verify) and
    // expects `{ mfaToken, code }`. `challengeToken` here is the same opaque
    // string returned by /api/auth/admin-login above and round-tripped via the
    // MFA cookie set by the /api/auth/login route handler.
    res = await fetch(`${url}/api/auth/verify-mfa`, {
      method: "POST",
      headers: { "content-type": "application/json" },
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
