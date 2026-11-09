/**
 * Browser-side session reader. The sealed, httpOnly `aivo_session` cookie is
 * verified ONLY by the API server (session.server.ts); the browser asks
 * GET /api/auth/session/me, which answers { session } with every secret
 * (access tokens, Clerk identifiers) stripped. Fail-closed: any transport or
 * verification failure reads as signed-out.
 */
import { redirect } from "next/navigation";
import { displayNameFor, initialsFrom } from "@aivo/identity-display";
import type { Role, User } from "@/lib/contracts/types";
import type { SessionData } from "./session.server";

export type { SessionData, LtiSessionLink } from "./session.server";

export const SESSION_COOKIE = "aivo_session";

const TTL_MS = 5_000;
let cache: { at: number; promise: Promise<SessionData | null> } | null = null;

export function invalidateSessionCache(): void {
  cache = null;
}

async function fetchSession(): Promise<SessionData | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/auth/session/me`, {
      credentials: "include",
      cache: "no-store",
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { session?: SessionData | null };
    const s = body.session;
    if (s && typeof s.userId === "string" && typeof s.role === "string") return s;
    return null;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionData | null> {
  const now = Date.now();
  if (!cache || now - cache.at > TTL_MS) {
    cache = { at: now, promise: fetchSession() };
  }
  return cache.promise;
}

export async function getCurrentUser(): Promise<User | null> {
  const session = await getSession();
  if (!session) return null;
  const name =
    displayNameFor({ name: session.name, email: session.email, userId: session.userId }) ?? "";
  const initials = initialsFrom(name) || initialsFrom(session.email) || "?";
  return {
    id: session.userId,
    name,
    email: session.email ?? "",
    role: session.role,
    initials,
    tenantId: session.tenantId,
    locale: "en",
  };
}

/**
 * Route guard. Redirects to /signin when unauthenticated; otherwise returns
 * the user and whether their role is permitted (the caller renders the
 * PermissionDenied state when `allowed` is false). The API remains the
 * enforcing layer for every data read.
 */
export async function requireRole(allowed: Role[]): Promise<{ user: User; allowed: boolean }> {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  return { user, allowed: allowed.includes(user.role) };
}

export async function writeSession(): Promise<never> {
  throw new Error("writeSession is server-only");
}
