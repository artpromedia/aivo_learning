import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION } from "@/lib/env";
import { validatePlatformClaims, type PlatformSession } from "./claims";
import { actorFromSession, can, Permission, type PlatformActor } from "./rbac";
import { sealPlatformSession, openPlatformSession } from "./cookie-crypto";
import { isJwtExpired, mintPlatformServiceToken } from "./mint";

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
export async function readPlatformSession(): Promise<PlatformSession | null> {
  const store = await cookies();
  const raw = store.get(SESSION.cookieName)?.value;
  const session = await openPlatformSession<PlatformSession>(raw);
  if (!session) return null;
  const base = process.env.IDENTITY_SVC_URL;
  if (!base) throw Object.assign(new Error("Identity authority is not configured."), { status: 503 });
  const bearer = isJwtExpired(session.accessToken) ? await mintPlatformServiceToken(session) : session.accessToken;
  if (!bearer) return null;
  const response = await fetch(`${base.replace(/\/$/, "")}/api/auth/platform/session`, {
    headers: { authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(5000),
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw Object.assign(new Error("Identity authority is unavailable."), { status: 503 });
  return session;
}

/** A fully validated platform user, or null when the session is absent/invalid. */
export async function getCurrentPlatformUser(): Promise<PlatformUser | null> {
  const session = await readPlatformSession();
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
 * Server route guard. Redirects to /login when there is no valid platform
 * session. When `required` permissions are given, the actor must hold them; this
 * is enforced again at the backend. Throws to a denied state via `redirect`.
 */
export async function requirePlatform(
  required?: (Permission | string)[],
): Promise<PlatformGuardResult> {
  const session = await readPlatformSession();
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
