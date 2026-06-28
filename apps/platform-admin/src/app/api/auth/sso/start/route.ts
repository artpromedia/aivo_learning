import { NextResponse, type NextRequest } from "next/server";
import { ALLOWED_HOSTS } from "@/lib/env";
import { isHostAllowed, normaliseHost } from "@/lib/host";

/**
 * Begin the SSO (OIDC) sign-in. Redirects the browser to the configured IdP
 * authorize endpoint (Okta/Entra) carrying the `next` hint; the IdP returns to
 * /api/auth/sso/callback. When no IdP is configured (local/preview), fail
 * gracefully back to /login so the email/password fallback stays usable —
 * never silently "succeed".
 */
function origin(req: NextRequest): string {
  const host = normaliseHost(req.headers.get("x-forwarded-host")) || normaliseHost(req.headers.get("host"));
  const proto = (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase() || "https";
  if (host && isHostAllowed(host, ALLOWED_HOSTS)) return `${proto}://${host}`;
  return `https://${ALLOWED_HOSTS[0] ?? "admin.aivolearning.com"}`;
}

export async function GET(req: NextRequest) {
  const next = req.nextUrl.searchParams.get("next") ?? "/platform";
  const authorize = process.env.PLATFORM_SSO_AUTHORIZE_URL;
  const clientId = process.env.PLATFORM_SSO_CLIENT_ID;

  if (!authorize || !clientId) {
    return NextResponse.redirect(new URL("/login?error=sso_unavailable", origin(req)));
  }

  const redirectUri = `${origin(req)}/api/auth/sso/callback`;
  const url = new URL(authorize);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", Buffer.from(JSON.stringify({ next })).toString("base64url"));
  return NextResponse.redirect(url.toString());
}
