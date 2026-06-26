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
    res = await fetch(`${url}/api/auth/login`, {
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

  if (data.mfaPending === true && typeof data.challengeToken === "string") {
    return { ok: true, mfaPending: true, challengeToken: data.challengeToken, method: String(data.mfaMethod ?? "totp") };
  }

  const accessToken = typeof data.accessToken === "string" ? data.accessToken : "";
  const role = normaliseRole(data.role);
  if (!accessToken || !role) return { ok: false, status: 500, error: "MALFORMED_LOGIN" };

  // Platform role gate — the door of the control plane.
  if (!isPlatformRole(role)) return { ok: false, status: 403, error: "ROLE_NOT_AUTHORIZED" };

  const claims = decodeJwt(accessToken) ?? {};
  const permissions = Array.isArray(claims.permissions) ? (claims.permissions as string[]) : undefined;
  return {
    ok: true,
    mfaPending: false,
    userId: typeof data.userId === "string" ? data.userId : String(claims.sub ?? ""),
    role,
    tenantId: typeof data.tenantId === "string" ? data.tenantId : null,
    accessToken,
    permissions,
    name: typeof data.name === "string" ? data.name : undefined,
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
    res = await fetch(`${url}/api/auth/mfa/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ challengeToken, code }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return { ok: false, status: 502, error: "IDENTITY_UNREACHABLE" };
  }
  if (!res.ok) return { ok: false, status: res.status, error: "MFA_FAILED" };
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const accessToken = typeof data.accessToken === "string" ? data.accessToken : "";
  const role = normaliseRole(data.role);
  if (!accessToken || !role) return { ok: false, status: 500, error: "MALFORMED_MFA" };
  if (!isPlatformRole(role)) return { ok: false, status: 403, error: "ROLE_NOT_AUTHORIZED" };
  const claims = decodeJwt(accessToken) ?? {};
  const permissions = Array.isArray(claims.permissions) ? (claims.permissions as string[]) : undefined;
  return {
    ok: true,
    userId: typeof data.userId === "string" ? data.userId : String(claims.sub ?? ""),
    role,
    tenantId: typeof data.tenantId === "string" ? data.tenantId : null,
    accessToken,
    permissions,
    name: typeof data.name === "string" ? data.name : undefined,
  };
}
