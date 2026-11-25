import { NextResponse, type NextRequest } from "next/server";
import { ALLOWED_HOSTS } from "@/lib/env";
import { isHostAllowed, normaliseHost } from "@/lib/host";
import { buildTxCookie, generatePkce, platformSsoConfigured, randomState } from "@/lib/auth/sso";
import { safeNextPath } from "@/lib/auth/safe-next";

/**
 * Begin the SSO (OIDC) sign-in. Redirects the browser to the configured IdP
 * authorize endpoint (Okta/Entra) with PKCE + a fresh state/nonce. The IdP
 * returns to /api/auth/sso/callback. When no IdP is configured (local/preview),
 * fail gracefully back to /login so the email/password fallback stays usable —
 * never silently "succeed".
 *
 * SECURITY:
 *   - PKCE (S256) prevents authorization-code interception from being usable
 *     without the BFF-held verifier.
 *   - State + nonce are stored in a signed httpOnly cookie (5-min TTL) — the
 *     callback compares the redirect's `state` to the cookie's `state` to
 *     reject CSRF, and the `nonce` to the ID-token's `nonce` claim to reject
 *     replay.
 *   - `next` lives in the cookie, not the URL — so an attacker can't smuggle
 *     an open-redirect by tampering with the IdP redirect.
 */
function origin(req: NextRequest): string {
  const host =
    normaliseHost(req.headers.get("x-forwarded-host")) || normaliseHost(req.headers.get("host"));
  const proto =
    (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase() || "https";
  if (host && isHostAllowed(host, ALLOWED_HOSTS)) return `${proto}://${host}`;
  return `https://${ALLOWED_HOSTS[0] ?? "admin.aivolearning.com"}`;
}

export async function GET(req: NextRequest) {
  // Only a same-origin in-app path survives into the signed transaction. The
  // old check here refused only a leading `//`, so `/\evil.example` passed
  // and resolved to another host on the way back (red team 4 Nov 2026, P1 #2).
  // This is the same rule the password door applies (lib/auth/safe-next.ts).
  const next = safeNextPath(req.nextUrl.searchParams.get("next"));
  const authorize = process.env.PLATFORM_SSO_AUTHORIZE_URL;
  const clientId = process.env.PLATFORM_SSO_CLIENT_ID;
  const base = origin(req);

  if (!authorize || !clientId || !platformSsoConfigured()) {
    return NextResponse.redirect(new URL("/login?error=sso_unavailable", base));
  }

  const { codeVerifier, codeChallenge } = await generatePkce();
  const state = randomState();
  const nonce = randomState();

  const phishingResistantAcr = process.env.WORKFORCE_PHISHING_RESISTANT_ACR;
  if (!phishingResistantAcr) return NextResponse.redirect(new URL("/login?error=sso_unavailable", base));
  const tx = await buildTxCookie({ state, nonce, codeVerifier, next });
  if (!tx) {
    // No signing key — refuse to start an SSO transaction that can't be
    // verified on callback.
    return NextResponse.redirect(new URL("/login?error=sso_unavailable", base));
  }

  const redirectUri = `${base}/api/auth/sso/callback`;
  const url = new URL(authorize);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("max_age", "0");
  url.searchParams.set("acr_values", phishingResistantAcr);
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");

  const res = NextResponse.redirect(url.toString());
  res.cookies.set(tx.name, tx.value, tx.options);
  return res;
}
