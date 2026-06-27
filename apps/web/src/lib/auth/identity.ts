/**
 * identity-svc login client (M4 auth). Pure + injectable fetch so it unit-tests without a network.
 * Exchanges email/password for the real identity-svc access token + tenant UUID, which the session
 * then carries and the BFF forwards. This is what resolves the session → tenant-UUID gap: the token
 * identity-svc mints already carries the services' UUID `tenant_id`.
 */
import type { Role } from "@/lib/contracts/types";

/** identity-svc roles are UPPERCASE; map to the frontend's lowercase Role union. */
const ROLE_MAP: Record<string, Role> = {
  PARENT: "parent",
  CAREGIVER: "caregiver",
  TEACHER: "teacher",
  THERAPIST: "therapist",
  LEARNER: "learner",
  PLATFORM_ADMIN: "platform_admin",
  DISTRICT_ADMIN: "district_admin",
  SCHOOL_ADMIN: "school_admin",
  SPED_LEAD: "sped_lead",
};

export function mapIdentityRole(role: string): Role {
  return ROLE_MAP[role] ?? "parent";
}

export interface IdentityLoginOk {
  ok: true;
  userId: string;
  role: Role;
  tenantId: string;
  accessToken: string;
  /**
   * Effective permissions decoded from the access-token claims. identity-svc
   * mints every token with `permissions: permissionsForCurrentRole(role)`; we
   * extract them here so the session cookie can carry them without forcing
   * every request handler to decode the JWT (ADMIN-RBAC-002).
   */
  permissions?: readonly string[];
}
export interface IdentityLoginErr {
  ok: false;
  status: number;
  error: string;
}
export type IdentityLoginResult = IdentityLoginOk | IdentityLoginErr;

/**
 * Which identity surface to hit.
 *
 * identity-svc strictly partitions login endpoints by audience: family/learner
 * roles use `/api/auth/login`, internal staff (PLATFORM_ADMIN, SALES, SUPPORT,
 * …) MUST use `/api/auth/admin-login`, and DISTRICT_ADMIN MUST use
 * `/api/auth/district-login`. Posting to the wrong surface returns a 403 with
 * "Staff accounts must sign in at admin.aivolearning.com." — even when the
 * request originates from admin.aivolearning.com — so the web app picks the
 * endpoint up front based on the requested role.
 */
export type LoginSurface = "public" | "admin" | "district";

const LOGIN_PATH_BY_SURFACE: Record<LoginSurface, string> = {
  public: "/api/auth/login",
  admin: "/api/auth/admin-login",
  district: "/api/auth/district-login",
};

export async function loginWithIdentity(
  baseUrl: string,
  email: string,
  password: string,
  fetchImpl: typeof fetch = fetch,
  surface: LoginSurface = "public",
): Promise<IdentityLoginResult> {
  const path = LOGIN_PATH_BY_SURFACE[surface] ?? LOGIN_PATH_BY_SURFACE.public;
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    return { ok: false, status: 502, error: "identity-svc unreachable" };
  }
  const body = (await res.json().catch(() => null)) as
    | { user?: { id: string; role: string; tenantId: string }; accessToken?: string; error?: string; mfaPending?: boolean }
    | null;
  if (!res.ok || !body) {
    return { ok: false, status: res.status, error: body?.error ?? "Login failed" };
  }
  if (body.mfaPending) {
    return { ok: false, status: 401, error: "MFA required — not yet wired in the web client" };
  }
  if (!body.user || !body.accessToken) {
    return { ok: false, status: 502, error: "identity-svc returned an unexpected response" };
  }
  const permissions = extractTokenPermissions(body.accessToken);
  return {
    ok: true,
    userId: body.user.id,
    role: mapIdentityRole(body.user.role),
    tenantId: body.user.tenantId,
    accessToken: body.accessToken,
    ...(permissions && permissions.length > 0 ? { permissions } : {}),
  };
}

/**
 * Decode the unverified payload of a JWT to peek at its `permissions` claim.
 * No signature check — we just received the token over a trusted call to
 * identity-svc (which we authenticated by URL), and we re-verify the token
 * proper anywhere it's actually USED (BFF forward, `verifyServiceToken`,
 * service-side `verifyJWT`). Returns undefined on any decode failure or
 * when the claim is missing/malformed.
 */
function extractTokenPermissions(token: string): readonly string[] | undefined {
  try {
    const part = token.split(".")[1];
    if (!part) return undefined;
    const padded = part.replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof Buffer !== "undefined"
      ? Buffer.from(padded, "base64").toString("utf8")
      : atob(padded);
    const payload = JSON.parse(json) as { permissions?: unknown };
    if (!Array.isArray(payload.permissions)) return undefined;
    const strings = payload.permissions.filter((p): p is string => typeof p === "string");
    return strings.length > 0 ? strings : undefined;
  } catch {
    return undefined;
  }
}
