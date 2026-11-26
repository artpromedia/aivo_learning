/**
 * Server-side Clerk → AIVO exchange helpers (ADR 0022 Phase 6).
 *
 * Shared by the session-bridge route (/api/auth/clerk/session) and getSession's
 * silent re-exchange: POST the verified Clerk session token to identity-svc's
 * /api/auth/clerk/exchange and translate the response into the web SessionData
 * shape. identity-svc remains the ONLY authority for the AIVO UUID, role,
 * tenant, and permissions — nothing here reads role/tenant from client input
 * or Clerk metadata; it is all decoded from identity-svc's own response/token.
 */
import type { Role } from "@/lib/contracts/types";
import { mapIdentityRole } from "./identity";
import type { SessionData } from "./session";

/** Success envelope from identity-svc POST /api/auth/clerk/exchange. */
export interface ClerkExchangeSuccess {
  accessToken: string;
  expiresIn: number;
  tokenType: "Bearer";
  user: {
    id: string;
    email: string | null;
    name: string | null;
    role: string;
    tenantId: string | null;
    schoolId?: string;
  };
  availableRoles: string[];
  activeContext: {
    tenantId: string | null;
    tenantType: string | null;
    role: string;
    schoolId?: string;
  };
  contexts: {
    workspaces: Array<{
      tenantId: string;
      tenantName?: string;
      type?: string;
      role: string;
      current?: boolean;
    }>;
    learners?: Array<{ id: string; name: string }>;
    schools?: string[];
  };
  onboarding: {
    state: "parent_onboarding" | "active";
    requiredActions?: string[];
    emailVerified: boolean;
    isNewUser: boolean;
    resolution: string;
    plan?: string;
  };
}

export type ClerkExchangeResult =
  | { ok: true; data: ClerkExchangeSuccess }
  | {
      ok: false;
      status: number;
      error: string;
      /** identity-svc's typed operator code (e.g. schema_missing) — infrastructure only. */
      code?: string;
      /** identity-svc's support reference (short hash of the shared request id). */
      ref?: string;
      /** True when identity-svc marked the fault deterministic (never auto-retry). */
      deterministic?: boolean;
      /** Parsed Retry-After seconds on 429 responses. */
      retryAfterSeconds?: number;
      /** The supported door on a platform_surface_required refusal (WS-R1). */
      next?: string;
    };

/** identity-svc roles are UPPERCASE; the web Role union is lowercase. */
export function roleFromExchange(raw: string): Role {
  return mapIdentityRole(String(raw ?? "").toUpperCase());
}

/**
 * Decode a JWT payload WITHOUT verifying — only to read claim fields from a
 * token identity-svc just minted for us over a trusted server-to-server call
 * (the services re-verify the signature themselves; same pattern as the
 * switch-workspace route).
 */
function decodeClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1] ?? "";
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const parsed = JSON.parse(json) as unknown;
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/**
 * Decode a string-array claim. An EMPTY array is preserved as `[]` — for the
 * `permissions` claim an explicitly empty bag means "no permissions"
 * (`@aivo/security` `effectivePermissions`; red-team P0-02) and must never be
 * collapsed into "claim absent → role baseline".
 */
function stringArray(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((v): v is string => typeof v === "string");
}

/**
 * Build the aivo_session payload from an exchange success. `provider: "clerk"`
 * marks the cookie as Clerk-backed so getSession requires a live Clerk session
 * for it (the cookie alone is no longer proof of auth).
 */
export function sessionFromClerkExchange(data: ClerkExchangeSuccess): SessionData {
  const claims = decodeClaims(data.accessToken);
  const permissions = stringArray(claims.permissions);
  const availableSchoolIds = stringArray(claims.availableSchoolIds);
  const schoolId =
    data.user.schoolId ?? (typeof claims.schoolId === "string" ? claims.schoolId : undefined);
  return {
    userId: data.user.id,
    role: roleFromExchange(data.user.role),
    accessToken: data.accessToken,
    provider: "clerk",
    ...(data.user.tenantId ? { tenantId: data.user.tenantId } : {}),
    ...(data.user.email ? { email: data.user.email } : {}),
    ...(data.user.name ? { name: data.user.name } : {}),
    ...(permissions != null ? { permissions } : {}),
    ...(schoolId ? { schoolId } : {}),
    ...(availableSchoolIds && availableSchoolIds.length > 0 ? { availableSchoolIds } : {}),
  };
}

/** Session-cookie lifetime for a Clerk-backed session: token TTL + 5-minute re-exchange grace. */
export function clerkSessionMaxAgeSeconds(expiresIn: number): number {
  const ttl = Number.isFinite(expiresIn) && expiresIn > 0 ? Math.floor(expiresIn) : 60;
  return ttl + 300;
}

/**
 * POST the Clerk token to identity-svc's exchange. Network/parse failures are
 * reported as status 0 so callers can distinguish "identity said no" from
 * "couldn't reach identity".
 */
export async function exchangeClerkToken(
  baseUrl: string,
  clerkToken: string,
  body: { plan?: string; requestId?: string; intent?: "family_signup" | "sign_in" } = {},
  fetchImpl: typeof fetch = fetch,
): Promise<ClerkExchangeResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl.replace(/\/+$/, "")}/api/auth/clerk/exchange`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${clerkToken}`,
        "content-type": "application/json",
        // Correlation (workstream 6): the bridge's request id becomes
        // identity-svc's req.id, so ONE id (and one support ref) resolves
        // both tiers' logs for this exchange.
        ...(body.requestId ? { "x-request-id": body.requestId } : {}),
      },
      body: JSON.stringify({ ...(body.plan ? { plan: body.plan } : {}), ...(body.intent ? { intent: body.intent } : {}) }),
      cache: "no-store",
    });
  } catch {
    return { ok: false, status: 0, error: "identity_unreachable" };
  }
  let parsed: unknown = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }
  if (!res.ok) {
    const rec =
      typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
    const error = typeof rec.error === "string" ? rec.error : "exchange_failed";
    const retryAfterRaw = res.headers.get("retry-after");
    const retryAfterSeconds =
      retryAfterRaw !== null && /^\d+$/.test(retryAfterRaw.trim())
        ? Number.parseInt(retryAfterRaw.trim(), 10)
        : undefined;
    return {
      ok: false,
      status: res.status,
      error,
      ...(typeof rec.code === "string" ? { code: rec.code } : {}),
      ...(typeof rec.ref === "string" ? { ref: rec.ref } : {}),
      ...(typeof rec.deterministic === "boolean" ? { deterministic: rec.deterministic } : {}),
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      ...(typeof rec.next === "string" ? { next: rec.next } : {}),
    };
  }
  const data = parsed as ClerkExchangeSuccess | null;
  if (
    !data ||
    typeof data.accessToken !== "string" ||
    typeof data.user?.id !== "string" ||
    typeof data.user?.role !== "string"
  ) {
    return { ok: false, status: 502, error: "exchange_malformed" };
  }
  return { ok: true, data };
}

/**
 * True when the embedded identity access token is expired (or expires within
 * `skewSeconds`). Tokens without a readable `exp` are treated as NOT expired —
 * the mock/dev session has no real token to refresh against.
 */
export function isAccessTokenExpired(accessToken: string, skewSeconds = 10, now = Date.now()): boolean {
  const exp = decodeClaims(accessToken).exp;
  if (typeof exp !== "number") return false;
  return exp * 1000 <= now + skewSeconds * 1000;
}
