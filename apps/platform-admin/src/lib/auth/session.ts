import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION } from "@/lib/env";
import { validatePlatformClaims, type PlatformSession } from "./claims";
import { actorFromSession, can, Permission, type PlatformActor } from "./rbac";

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
  store.set(SESSION.cookieName, Buffer.from(JSON.stringify(data)).toString("base64"), {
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

/** Decode the raw cookie. Returns null on any malformed input (fail closed). */
export async function readPlatformSession(): Promise<PlatformSession | null> {
  const store = await cookies();
  const raw = store.get(SESSION.cookieName)?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as PlatformSession;
    return parsed;
  } catch {
    return null;
  }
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
