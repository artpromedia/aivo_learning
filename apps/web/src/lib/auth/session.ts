import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role, User } from "@/lib/contracts/types";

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
   * Set while this admin is impersonating another user ("View As", M4). `accessToken`/`role`/
   * `userId`/`tenantId` above describe the SUBJECT (so the BFF forwards the impersonation token and
   * the UI renders as them); `impersonator` snapshots the admin's own session so /impersonate/stop
   * can restore it. `impSessionId` is the identity-svc session id for the stop call.
   */
  impersonator?: { userId: string; role: Role; accessToken?: string; tenantId?: string };
  impSessionId?: string;
}

/** Write the session cookie (httpOnly). Shared by the mock actions and the real login route. */
export async function writeSession(data: SessionData): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, Buffer.from(JSON.stringify(data)).toString("base64"), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

/** Read + decode the mock session cookie (server components / actions). */
export async function getSession(): Promise<SessionData | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as SessionData;
    if (parsed && typeof parsed.userId === "string" && typeof parsed.role === "string") {
      return parsed;
    }
  } catch {
    /* malformed cookie → treat as signed out */
  }
  return null;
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
