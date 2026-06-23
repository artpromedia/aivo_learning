import type { Role } from "@/lib/contracts/types";

/**
 * Demo credentials for the role picker, read from the `IDENTITY_DEMO_LOGINS` env
 * (a JSON map of role → {email,password}). When set alongside IDENTITY_SVC_URL,
 * the role picker performs a REAL identity-svc login (real token + tenant UUID)
 * instead of minting a mock session. Returns null when unconfigured/malformed.
 */
export function demoLoginForRole(role: Role): { email: string; password: string } | null {
  try {
    const raw = typeof process !== "undefined" ? process.env.IDENTITY_DEMO_LOGINS : undefined;
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { email?: string; password?: string }>;
    const entry = map[role];
    if (entry?.email && entry?.password) return { email: entry.email, password: entry.password };
  } catch {
    /* malformed env → no real login, fall back to mock */
  }
  return null;
}
