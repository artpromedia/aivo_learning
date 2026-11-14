import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import * as jose from "jose";
import { ALLOWED_HOSTS, SESSION } from "@/lib/env";
import { isHostAllowed, normaliseHost } from "@/lib/host";
import { writePlatformSession } from "@/lib/auth/session";
import { TX_COOKIE_NAME, verifyTxCookie } from "@/lib/auth/sso";
import { safeNextPath } from "@/lib/auth/safe-next";
import type { PlatformSession } from "@/lib/auth/claims";
import { isPlatformRole } from "@aivo/security/platform";

/**
 * OIDC authorization-code callback for the platform control plane.
 * ------------------------------------------------------------------
 * The browser is redirected here by the IdP (Okta / Entra ID / etc.) carrying
 * `code` + `state`. We:
 *   1. Recover the signed transaction cookie set by /start (state, nonce,
 *      PKCE verifier, next).
 *   2. Compare the cookie state to the query state to defeat CSRF.
 *   3. Exchange the code at the IdP token endpoint with the PKCE verifier.
 *   4. Validate the ID token against the IdP's JWKS — issuer, audience,
 *      nonce, exp.
 *   5. Hand the verified email to identity-svc /api/auth/admin-sso-exchange
 *      (gated by x-internal-key); identity-svc resolves the operator AND
 *      enforces the PLATFORM_ADMIN_ROLES allow-list (no JIT provisioning).
 *   6. Write the audience-pinned, host-only platform session and redirect to
 *      the `next` from the tx cookie.
 *
 * Any failure → /login?error=sso_invalid (no detail leaked).
 */

interface ExchangedToken {
  accessToken: string;
  user: { id: string; email: string; name?: string | null; role: string; tenantId?: string | null };
}

function origin(req: NextRequest): string {
  const host =
    normaliseHost(req.headers.get("x-forwarded-host")) || normaliseHost(req.headers.get("host"));
  const proto =
    (req.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase() || "https";
  if (host && isHostAllowed(host, ALLOWED_HOSTS)) return `${proto}://${host}`;
  return `https://${ALLOWED_HOSTS[0] ?? "admin.aivolearning.com"}`;
}

function fail(req: NextRequest, code = "sso_invalid"): NextResponse {
  const res = NextResponse.redirect(new URL(`/login?error=${code}`, origin(req)));
  // Best-effort cleanup so a stale tx cookie can't poison the next attempt.
  res.cookies.delete(TX_COOKIE_NAME);
  return res;
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const queryState = url.searchParams.get("state");
  const idpError = url.searchParams.get("error");
  if (idpError) return fail(req, "sso_denied");
  if (!code || !queryState) return fail(req);

  // 1. Recover + verify the signed transaction cookie.
  const txStore = await cookies();
  const txValue = txStore.get(TX_COOKIE_NAME)?.value;
  const tx = await verifyTxCookie(txValue);
  if (!tx) return fail(req, "sso_expired");

  // 2. Constant-time-ish equality on the OAuth state (random UUID, no need
  //    for true CT — but compare full lengths first).
  if (tx.state.length !== queryState.length || tx.state !== queryState) return fail(req);

  // 3. Exchange the authorization code with PKCE verifier.
  const tokenUrl = process.env.PLATFORM_SSO_TOKEN_URL;
  const clientId = process.env.PLATFORM_SSO_CLIENT_ID;
  const clientSecret = process.env.PLATFORM_SSO_CLIENT_SECRET;
  const jwksUrl = process.env.PLATFORM_SSO_JWKS_URL;
  const issuer = process.env.PLATFORM_SSO_ISSUER;
  const internalKey = process.env.INTERNAL_SERVICE_KEY;
  const identityUrl = process.env.IDENTITY_SVC_URL;
  if (!tokenUrl || !clientId || !jwksUrl || !issuer || !internalKey || !identityUrl) {
    return fail(req, "sso_unconfigured");
  }

  const redirectUri = `${origin(req)}/api/auth/sso/callback`;
  const tokenBody = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    code_verifier: tx.codeVerifier,
  });
  const tokenHeaders: Record<string, string> = {
    "content-type": "application/x-www-form-urlencoded",
    accept: "application/json",
  };
  if (clientSecret) {
    // Default to client_secret_basic per RFC 6749 §2.3.1; IdPs that want
    // client_secret_post can fall back to the body field below.
    tokenHeaders.authorization =
      "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    if (process.env.PLATFORM_SSO_CLIENT_AUTH === "client_secret_post") {
      delete tokenHeaders.authorization;
      tokenBody.set("client_secret", clientSecret);
    }
  }

  let idToken: string | undefined;
  try {
    const tokenRes = await fetch(tokenUrl, {
      method: "POST",
      headers: tokenHeaders,
      body: tokenBody.toString(),
      signal: AbortSignal.timeout(10_000),
    });
    if (!tokenRes.ok) return fail(req);
    const payload = (await tokenRes.json()) as { id_token?: string };
    idToken = payload.id_token;
  } catch {
    return fail(req, "sso_unreachable");
  }
  if (!idToken) return fail(req);

  // 4. Validate the ID token. The RemoteJWKSet caches the JWKS keys; the
  //    jwtVerify call enforces issuer + audience + exp signature.
  let claims: jose.JWTPayload;
  try {
    const jwks = jose.createRemoteJWKSet(new URL(jwksUrl));
    const verified = await jose.jwtVerify(idToken, jwks, {
      issuer,
      audience: clientId,
      clockTolerance: 30,
    });
    claims = verified.payload;
  } catch {
    return fail(req);
  }
  if (claims.nonce !== tx.nonce) return fail(req);

  const email = typeof claims.email === "string" ? claims.email.toLowerCase() : null;
  if (!email) return fail(req);
  const externalId = typeof claims.sub === "string" ? claims.sub : undefined;
  const name = typeof claims.name === "string" ? claims.name : undefined;

  // 5. Bind the asserted email to a pre-provisioned platform operator.
  let exchanged: ExchangedToken;
  try {
    const xRes = await fetch(`${identityUrl.replace(/\/$/, "")}/api/auth/admin-sso-exchange`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-key": internalKey,
      },
      body: JSON.stringify({ email, externalId, name }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!xRes.ok) return fail(req, xRes.status === 403 ? "sso_not_authorized" : "sso_invalid");
    exchanged = (await xRes.json()) as ExchangedToken;
  } catch {
    return fail(req, "sso_unreachable");
  }
  if (!exchanged?.user || !exchanged.accessToken) return fail(req);
  // Defense-in-depth role check on the BFF side — identity-svc already
  // enforces this, but never trust a single boundary check for an auth path.
  if (!isPlatformRole(exchanged.user.role)) return fail(req, "sso_not_authorized");

  // 6. Write the audience-pinned platform session. We treat the IdP-asserted
  //    sign-in as MFA-satisfied at AAL2 when PLATFORM_SSO_ASSUMES_MFA=1 OR
  //    when the ID token's `amr` claim asserts a hardware/MFA factor. This
  //    keeps step-up gating intact while honoring the IdP's MFA enforcement.
  const amr = Array.isArray(claims.amr) ? (claims.amr as string[]) : [];
  const idpAssertsMfa = amr.some((a) =>
    ["mfa", "hwk", "otp", "swk", "fido", "u2f", "x509"].includes(a),
  );
  const assumesMfa = process.env.PLATFORM_SSO_ASSUMES_MFA === "1";
  const mfa = idpAssertsMfa || assumesMfa;
  const session: PlatformSession = {
    userId: exchanged.user.id,
    role: exchanged.user.role,
    tenantId: exchanged.user.tenantId ?? null,
    accessToken: exchanged.accessToken,
    name: exchanged.user.name ?? name ?? exchanged.user.email,
    email: exchanged.user.email,
    audience: SESSION.audience,
    issuer: SESSION.issuer,
    mfa,
    assuranceLevel: mfa ? "aal2" : "aal1",
    issuedAt: Math.floor(Date.now() / 1000),
  };
  await writePlatformSession(session);

  // Strip the transaction cookie — single-use only. `next` is checked again
  // here: a transaction cookie signed before the start route applied the
  // shared rule may still carry a path that resolves to another host.
  const res = NextResponse.redirect(new URL(safeNextPath(tx.next), origin(req)));
  res.cookies.delete(TX_COOKIE_NAME);
  return res;
}
