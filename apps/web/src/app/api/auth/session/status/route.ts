import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Minimal, cache-proof session probe for the auth re-entry guard (red-team
 * §E). The browser cannot inspect the httpOnly aivo_session cookie, so a
 * /signin page restored from the back-forward cache (or any client cache)
 * asks THIS endpoint whether a live session exists and where it belongs.
 *
 * Contract:
 *   - the verdict comes from getCurrentUser() — the same sealed-cookie +
 *     Clerk-backed verification every server guard uses, fail-closed;
 *   - the body is {authenticated} plus, when signed in, {next}: the ROLE
 *     HOME path only. Never a token, a Clerk identifier, an email, or a
 *     user id — a cached or shoulder-read response must disclose nothing;
 *   - private/no-store so no cache between the browser and this handler can
 *     ever serve a stale verdict.
 */
const NO_STORE = "private, no-store, max-age=0, must-revalidate";

function respond(body: { authenticated: boolean; next?: string }): NextResponse {
  const res = NextResponse.json(body);
  res.headers.set("Cache-Control", NO_STORE);
  return res;
}

export async function GET(): Promise<NextResponse> {
  try {
    const user = await getCurrentUser();
    if (!user) return respond({ authenticated: false });
    return respond({ authenticated: true, next: roleHome(user.role) });
  } catch {
    // Verification trouble is an unauthenticated answer, never a 500 the
    // guard would have to special-case — the server route guards remain the
    // enforcing layer for fresh document loads.
    return respond({ authenticated: false });
  }
}
