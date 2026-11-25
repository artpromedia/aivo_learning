import { NextResponse, type NextRequest } from "next/server";
import { clearPlatformSession, readWorkforceSession } from "@/lib/auth/session";
import { ALLOWED_HOSTS } from "@/lib/env";
import { isHostAllowed, normaliseHost } from "@/lib/host";

/**
 * Host-scoped logout (§10). Clears ONLY the platform session cookie on this
 * host; it does not (and cannot) clear the customer app's session on
 * district.aivolearning.com — the cookies are independent and host-only.
 *
 * Redirect target is derived from `X-Forwarded-Host` / `X-Forwarded-Proto` and
 * validated against ALLOWED_HOSTS. Falls back to the request `Host` header.
 * We do NOT use `new URL("/login", req.url)` because in the Next.js standalone
 * server `req.url` is built from the bind address (`HOSTNAME=0.0.0.0:3000`),
 * which produces a cross-origin `Location` that the browser's `connect-src
 * 'self'` CSP would refuse to follow.
 */
function resolveOrigin(req: NextRequest): string {
  const xfHost = normaliseHost(req.headers.get("x-forwarded-host"));
  const host = xfHost || normaliseHost(req.headers.get("host"));
  const proto =
    (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase() || "https";
  if (host && isHostAllowed(host, ALLOWED_HOSTS)) return `${proto}://${host}`;
  // Defence-in-depth: middleware already enforces ALLOWED_HOSTS, but if a
  // request somehow reaches here without a recognised host, refuse to emit a
  // redirect that names an attacker-controlled origin. The first allowlisted
  // host is the canonical public origin.
  const canonical = ALLOWED_HOSTS[0];
  if (canonical) return `https://${canonical}`;
  return "https://admin.aivolearning.com";
}

async function handle(req: NextRequest) {
  const workforce = await readWorkforceSession();
  if (workforce?.accessToken && process.env.IDENTITY_SVC_URL) {
    try {
      await fetch(new URL("/api/staff/v1/auth/end", process.env.IDENTITY_SVC_URL), {
        method:"POST", headers:{authorization:`Bearer ${workforce.accessToken}`},
        redirect:"error", cache:"no-store", signal:AbortSignal.timeout(4000),
      });
    } catch { /* Clearing the local cookie still signs this browser out during an identity outage. */ }
  }
  await clearPlatformSession();
  return NextResponse.redirect(new URL("/login", resolveOrigin(req)));
}

export const GET = handle;
export const POST = handle;
