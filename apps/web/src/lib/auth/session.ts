import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role, User } from "@/lib/contracts/types";
import { MOCK_USERS } from "./users";

export const SESSION_COOKIE = "aivo_session";

export interface SessionData {
  userId: string;
  role: Role;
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
  const known = MOCK_USERS[session.userId];
  if (known) return known;
  // Synthesize for ad-hoc ids (keeps the contract shape intact)
  return {
    id: session.userId,
    name: session.userId,
    email: "",
    role: session.role,
    initials: session.userId.slice(0, 1).toUpperCase(),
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
