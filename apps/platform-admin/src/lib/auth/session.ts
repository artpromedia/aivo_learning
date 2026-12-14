import { staffSsoRequired } from "./sso-config";
import { isWorkforceSession, currentWorkforceSession } from "./workforce-session";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION } from "@/lib/env";
import { validatePlatformClaims, type PlatformSession } from "./claims";
import { actorFromSession, can, Permission, type PlatformActor } from "./rbac";
import { sealPlatformSession, openPlatformSession } from "./cookie-crypto";

/**
 * Isolated platform session (§10). The cookie is:
 *   - host-only (no Domain attribute) — never sent to district.aivolearning.com
 *     or any other *.aivolearning.com host;
 *   - distinctly named (`aivo_platform_session`, not `aivo_session`);
 *   - pinned to the platform audience, validated on every read.
 * A district-admin session therefore cannot become a platform session simply by
 * navigating to admin.aivolearning.com.
 */

export interface PlatformUser {
  id: string;
  role: string;
  email: string;
  name: string;
  tenantId: string | null;
  mfa: boolean;
  assuranceLevel: PlatformSession["assuranceLevel"];
}

const claimPolicy = { audience: SESSION.audience, issuer: SESSION.issuer };

export async function writePlatformSession(data: PlatformSession): Promise<void> {
  const store = await cookies();
  // Signed (HS256 JWS via cookie-crypto) so the platform cookie is tamper-evident:
  // readPlatformSession rejects any forged/tampered value BEFORE validatePlatformClaims
  // ever sees it, so a hand-crafted cookie with the right shape can't become a
  // platform session (F-27).
  const sealed = await sealPlatformSession(data);
  store.set(SESSION.cookieName, sealed, {
    httpOnly: true,
    secure: true,
    sameSite: "strict", // tighter than the customer app's "lax": no cross-site sends at all
    path: "/",
    maxAge: SESSION.maxAgeSeconds,
    // NOTE: deliberately NO `domain` attribute → host-only cookie.
  });
}

export async function clearPlatformSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION.cookieName);
  store.delete(SESSION.impersonatorCookieName);
}

/**
 * Verify + decode the signed cookie. Returns null on any malformed/forged/tampered
 * input (fail closed) — the JWS signature is checked before the payload is trusted,
 * so this is the authenticity gate that validatePlatformClaims relied on (F-27).
 */
async function openedCookie(): Promise<PlatformSession | null> {
  const store = await cookies();
  const raw = store.get(SESSION.cookieName)?.value;
  const session = await openPlatformSession<PlatformSession>(raw);
  if (session && staffSsoRequired() && !isWorkforceSession(session)) return null;
  return session;
}

/** Ordinary legacy consumers never receive a workforce bearer or a locally promotable workforce session. */
export async function readPlatformSession(use?: "reviewed-owner"): Promise<PlatformSession | null> {
  const session = await openedCookie();
  if (!session || !isWorkforceSession(session)) return session;
  if (use !== "reviewed-owner" || !validatePlatformClaims(session, claimPolicy).ok) return null;
  return currentWorkforceSession(session, process.env.IDENTITY_SVC_URL);
}

/** Used only by staff-owner facades; legacy login and customer tokens are refused. */
export async function readWorkforceSession(): Promise<PlatformSession | null> {
  const session = await openedCookie();
  if (!session || !validatePlatformClaims(session, claimPolicy).ok) return null;
  return currentWorkforceSession(session, process.env.IDENTITY_SVC_URL);
}

async function readShellSession(): Promise<PlatformSession | null> {
  const session = await openedCookie();
  if (!session || !isWorkforceSession(session)) return session;
  if (!validatePlatformClaims(session, claimPolicy).ok) return null;
  const current = await currentWorkforceSession(session, process.env.IDENTITY_SVC_URL);
  // This drives navigation and display. Existing server actions cannot forward or mint from shell metadata.
  return current && { ...current, accessToken: undefined };
}

/** A fully validated platform user, or null when the session is absent/invalid. */
export async function getCurrentPlatformUser(): Promise<PlatformUser | null> {
  const session = await readShellSession();
  const verdict = validatePlatformClaims(session, claimPolicy);
  if (!verdict.ok || !session) return null;
  return {
    id: session.userId,
    role: session.role,
    email: session.email ?? "",
    name: session.name ?? session.email ?? session.userId,
    tenantId: session.tenantId ?? null,
    mfa: session.mfa,
    assuranceLevel: session.assuranceLevel,
  };
}

export interface PlatformGuardResult {
  user: PlatformUser;
  actor: PlatformActor;
  session: PlatformSession;
}

/**
 * Non-redirecting variant of `requirePlatform` for error/forbidden boundaries
 * (such as `app/forbidden.tsx`) that need the authenticated operator's shell
 * chrome when a valid session exists without triggering a login redirect.
 */
export async function readOptionalPlatform(): Promise<PlatformGuardResult | null> {
  const session = await readShellSession();
  const verdict = validatePlatformClaims(session, claimPolicy);
  if (!verdict.ok || !session) return null;
  const actor = actorFromSession(session);
  const user: PlatformUser = {
    id: session.userId,
    role: session.role,
    email: session.email ?? "",
    name: session.name ?? session.email ?? session.userId,
    tenantId: session.tenantId ?? null,
    mfa: session.mfa,
    assuranceLevel: session.assuranceLevel,
  };
  return { user, actor, session };
}

/**
 * Server route guard. Redirects to /login when there is no valid platform
 * session. When `required` permissions are given, the actor must hold them; this
 * is enforced again at the backend. Throws to a denied state via `redirect`.
 */
export async function requirePlatform(
  required?: (Permission | string)[],
): Promise<PlatformGuardResult> {
  const session = await readShellSession();
  const verdict = validatePlatformClaims(session, claimPolicy);
  if (!verdict.ok || !session) {
    // mfa-required → send to the step-up/MFA surface; everything else → login.
    redirect(verdict.ok ? "/login" : verdict.reason === "mfa-required" ? "/login/mfa" : "/login");
  }
  const actor = actorFromSession(session);
  if (required && required.length > 0) {
    const ok = required.every((p) => can(actor, p));
    if (!ok) redirect("/platform/denied");
  }
  const user: PlatformUser = {
    id: session.userId,
    role: session.role,
    email: session.email ?? "",
    name: session.name ?? session.email ?? session.userId,
    tenantId: session.tenantId ?? null,
    mfa: session.mfa,
    assuranceLevel: session.assuranceLevel,
  };
  return { user, actor, session };
}
