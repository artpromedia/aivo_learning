import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role, User } from "@/lib/contracts/types";
import { sealSession, openSession } from "./cookie-crypto";
import { authProviderMode } from "./provider-mode";

export const SESSION_COOKIE = "aivo_session";

export interface SessionData {
  userId: string;
  role: Role;
  /**
   * Real identity-svc access token (M4). Present after a live login; the BFF forwards it verbatim
   * to the services (identity-svc is the token authority). Absent for the mock/dev session, where
   * the BFF mints a stand-in token instead.
   */
  accessToken?: string;
  /** Real tenant UUID from identity-svc (matches the services' `tenant_id`). */
  tenantId?: string;
  /** Identity-svc email claim — used by services for email-keyed lookups (invite acceptance, etc.). */
  email?: string;
  /** Display name from identity-svc, when available. */
  name?: string;
  /**
   * Effective permissions decoded from the access-token claims (or supplied
   * by a custom flow). When present, the BFF's `getActor` forwards them to
   * `Actor.permissions`, making `can()` grant-aware (ADMIN-RBAC-002 /
   * section 2.5 of the admin-review plan). When absent, callers fall back
   * to the role default. Stored as opaque strings to interoperate with the
   * `@aivo/security` Permission enum values.
   */
  permissions?: readonly string[];
  /**
   * The admin's primary school (identity token `schoolId` claim) and their
   * FULL durable in-tenant school-assignment set (`availableSchoolIds`,
   * minted for SCHOOL_ADMIN / SPED_LEAD from school_admin_assignments —
   * Round 3). Decoded from the identity-svc token at session mint, the
   * same trust path as `permissions`; every consumer that ACTS on a school
   * id still re-verifies against `hasSchoolAssignment` server-side. The
   * campus scope switcher renders only when this set truly has ≥2 entries.
   */
  schoolId?: string;
  availableSchoolIds?: readonly string[];
  /**
   * Set while this admin is impersonating another user ("View As", M4). `accessToken`/`role`/
   * `userId`/`tenantId` above describe the SUBJECT (so the BFF forwards the impersonation token and
   * the UI renders as them); `impersonator` snapshots the admin's own session so /impersonate/stop
   * can restore it. `impSessionId` is the identity-svc session id for the stop call.
   * `permissions` snapshots the admin's grant-aware permission set too — without it, restoring an
   * admin who had session-supplied grants would lose those grants and fall back to the role default
   * (ADMIN-RBAC-002).
   */
  impersonator?: {
    userId: string;
    role: Role;
    accessToken?: string;
    tenantId?: string;
    permissions?: readonly string[];
  };
  impSessionId?: string;
  /**
   * Which upstream authenticated this session (ADR 0022 Phase 6). Absent or
   * "legacy" = identity-svc password/SSO/PIN flows (unchanged behaviour —
   * additive so the e2e cookie forge keeps working). "clerk" = minted by the
   * Clerk exchange bridge; getSession then REQUIRES a live Clerk session and
   * silently re-exchanges an expired embedded access token.
   */
  provider?: "legacy" | "clerk";
}

/**
 * Write the session cookie. Signed (HS256 JWS via cookie-crypto) so it cannot be
 * forged/tampered — `getSession` rejects anything whose signature doesn't verify
 * (F-01). httpOnly always; `secure` in production so it never rides plain HTTP
 * (F-51). Shared by the mock actions and the real login route.
 */
export async function writeSession(
  data: SessionData,
  opts?: {
    /**
     * Cookie lifetime override. Clerk-backed sessions pass the identity token
     * TTL + a short re-exchange grace (NOT the 7-day default) so the cookie
     * can never outlive its token authority by more than minutes.
     */
    maxAgeSeconds?: number;
  },
): Promise<void> {
  const store = await cookies();
  const sealed = await sealSession(data);
  store.set(SESSION_COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: opts?.maxAgeSeconds ?? 60 * 60 * 24 * 7,
  });
}

/**
 * Read + VERIFY the session cookie (server components / actions). Returns null on
 * any signature/verification failure so a forged or tampered cookie is rejected
 * (F-01, fail closed).
 */
export async function getSession(): Promise<SessionData | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  const parsed = await openSession<SessionData>(raw);
  if (parsed && typeof parsed.userId === "string" && typeof parsed.role === "string") {
    if (parsed.provider === "clerk") return verifyClerkBackedSession(parsed);
    return parsed;
  }
  return null;
}

/**
 * A Clerk-backed cookie is only proof of auth while the Clerk session it was
 * minted from is still alive (ADR 0022 §session-bridge). Signing out of Clerk
 * (this tab, another tab, or an admin revocation) must kill the AIVO session
 * too, so:
 *   - live Clerk session + fresh access token → session is valid;
 *   - live Clerk session + EXPIRED access token → ONE silent server-side
 *     re-exchange (Clerk token → identity-svc exchange → rewritten cookie);
 *   - no Clerk session / Clerk unavailable → null (fail closed).
 * Under AUTH_PROVIDER=legacy the check is skipped entirely (emergency rollback:
 * existing Clerk cookies keep working as plain sessions until they expire).
 */
async function verifyClerkBackedSession(parsed: SessionData): Promise<SessionData | null> {
  if (authProviderMode() === "legacy") return parsed;

  let clerkUserId: string | null = null;
  let getToken: (() => Promise<string | null>) | null = null;
  try {
    const { auth } = await import("@clerk/nextjs/server");
    const state = await auth();
    clerkUserId = state.userId;
    getToken = state.getToken;
  } catch {
    // clerkMiddleware didn't run / Clerk unresolvable → the cookie cannot be
    // re-anchored to a live Clerk session; treat as signed out.
    return null;
  }
  if (!clerkUserId) return null;

  const { isAccessTokenExpired } = await import("./clerk-session");
  if (!parsed.accessToken || !isAccessTokenExpired(parsed.accessToken)) return parsed;

  // Access token expired but Clerk is live: one re-exchange, then give up.
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl || !getToken) return null;
  try {
    const clerkToken = await getToken();
    if (!clerkToken) return null;
    const { exchangeClerkToken, sessionFromClerkExchange, clerkSessionMaxAgeSeconds } =
      await import("./clerk-session");
    const result = await exchangeClerkToken(baseUrl, clerkToken);
    if (!result.ok) return null;
    // Platform-plane identities never hold a customer session (WS-R1); the
    // exchange refuses them upstream, and this mirrors it if that regresses.
    const { isPlatformRole } = await import("@aivo/security");
    if (isPlatformRole(result.data.user.role)) return null;
    const refreshed = sessionFromClerkExchange(result.data);
    try {
      await writeSession(refreshed, {
        maxAgeSeconds: clerkSessionMaxAgeSeconds(result.data.expiresIn),
      });
    } catch {
      // Server components may not write cookies — the refreshed session still
      // serves THIS request; the next route-handler/action call persists it.
    }
    return refreshed;
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  if (!session) return null;
  const name = session.name ?? session.email ?? session.userId;
  const initialsSource = (name || session.userId).trim();
  return {
    id: session.userId,
    name,
    email: session.email ?? "",
    role: session.role,
    initials: initialsSource.slice(0, 1).toUpperCase(),
    tenantId: session.tenantId,
    locale: "en",
  };
}

/**
 * Route guard. Redirects to /signin when unauthenticated; otherwise returns
 * the user and whether their role is permitted (the caller renders the
 * PermissionDenied state when `allowed` is false).
 */
export async function requireRole(allowed: Role[]): Promise<{ user: User; allowed: boolean }> {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return { user, allowed: allowed.includes(user.role) };
}
