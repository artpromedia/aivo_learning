/**
 * Platform-admin SSO helpers — PKCE + signed state-cookie transaction.
 *
 * The /api/auth/sso/start handler signs a short-lived "transaction JWT" that
 * carries the OAuth `state`, the OIDC `nonce`, the PKCE `code_verifier`, and
 * the post-login `next` hint. We stash that JWT in a httpOnly cookie scoped to
 * /api/auth/sso/ so the callback can recover the verifier + nonce in a way
 * the IdP redirect URL can't tamper with.
 *
 * SECURITY:
 *   - 5-minute TTL — covers normal IdP latency, expires fast on abandonment.
 *   - SameSite=Lax (required for cross-origin top-level redirect-back from IdP).
 *   - HttpOnly + Secure in prod — never readable from JS.
 *   - `purpose` claim pinned to "platform-sso-tx" so this token can't be
 *     reused as a session/service token, and vice-versa.
 *   - State + nonce are random UUIDs; we compare the cookie's `state` to the
 *     query-string `state` on callback, so CSRF on the redirect is impossible.
 */
import * as jose from "jose";

/**
 * Every server-side setting the SSO start + callback routes need to complete
 * a sign-in. The login page offers SSO only when all are present, so the
 * button never leads to a dead /login?error=sso_unavailable round trip.
 */
const SSO_REQUIRED_ENV = [
  "PLATFORM_SSO_AUTHORIZE_URL",
  "PLATFORM_SSO_TOKEN_URL",
  "PLATFORM_SSO_CLIENT_ID",
  "PLATFORM_SSO_JWKS_URL",
  "PLATFORM_SSO_ISSUER",
  "JWT_PRIVATE_KEY",
  "JWT_PUBLIC_KEY",
  "INTERNAL_SERVICE_KEY",
  "IDENTITY_SVC_URL",
] as const;

export function platformSsoConfigured(env: Partial<NodeJS.ProcessEnv> = process.env): boolean {
  return SSO_REQUIRED_ENV.every((k) => typeof env[k] === "string" && env[k]!.trim() !== "");
}

const COOKIE_NAME = "aivo_platform_sso_tx";
const COOKIE_TTL_SECONDS = 300;
const PURPOSE = "platform-sso-tx";
const ISSUER = "aivo:platform-admin";

let cachedPrivate: jose.CryptoKey | Uint8Array | null | undefined;
let cachedPublic: jose.CryptoKey | Uint8Array | null | undefined;

async function loadPrivateKey(): Promise<jose.CryptoKey | Uint8Array | null> {
  if (cachedPrivate !== undefined) return cachedPrivate;
  const pem = process.env.JWT_PRIVATE_KEY;
  cachedPrivate = pem ? await jose.importPKCS8(pem, "RS256") : null;
  return cachedPrivate;
}

async function loadPublicKey(): Promise<jose.CryptoKey | Uint8Array | null> {
  if (cachedPublic !== undefined) return cachedPublic;
  const pem = process.env.JWT_PUBLIC_KEY;
  cachedPublic = pem ? await jose.importSPKI(pem, "RS256") : null;
  return cachedPublic;
}

export interface SsoTxClaims {
  state: string;
  nonce: string;
  codeVerifier: string;
  next: string;
}

export interface PkceMaterial {
  codeVerifier: string;
  codeChallenge: string;
}

/**
 * Generate a fresh RFC 7636 PKCE pair (S256). Verifier is 32 random bytes
 * encoded base64url (43 chars, well within the RFC's [43,128] window).
 */
export async function generatePkce(): Promise<PkceMaterial> {
  const codeVerifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const codeChallenge = await pkceChallengeFor(codeVerifier);
  return { codeVerifier, codeChallenge };
}

async function pkceChallengeFor(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64url(new Uint8Array(digest));
}

export function randomState(): string {
  return base64url(crypto.getRandomValues(new Uint8Array(16)));
}

function base64url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64url");
}

/**
 * Sign the transaction JWT and return the cookie value + attributes the
 * route handler should attach to the response. Falls back to null when the
 * platform signing key isn't configured (dev) so the start handler can fail
 * closed and bounce back to /login.
 */
export async function buildTxCookie(
  claims: SsoTxClaims,
): Promise<{ name: string; value: string; options: TxCookieOptions } | null> {
  const key = await loadPrivateKey();
  if (!key) return null;
  const value = await new jose.SignJWT({ ...claims, purpose: PURPOSE })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime(`${COOKIE_TTL_SECONDS}s`)
    .setIssuer(ISSUER)
    .setAudience(ISSUER)
    .sign(key);
  return {
    name: COOKIE_NAME,
    value,
    options: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      // Lax is REQUIRED — the IdP redirects back via a top-level GET and
      // Strict would strip the cookie on that navigation.
      sameSite: "lax",
      // Scope tightly so the cookie never leaks to other handlers.
      path: "/api/auth/sso",
      maxAge: COOKIE_TTL_SECONDS,
    },
  };
}

export const TX_COOKIE_NAME = COOKIE_NAME;

export interface TxCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
}

/**
 * Verify the transaction JWT (signature, issuer, audience, exp, purpose).
 * Returns null on any tamper / expiry / wrong-purpose so the callback can
 * uniformly fail closed.
 */
export async function verifyTxCookie(token: string | undefined): Promise<SsoTxClaims | null> {
  if (!token) return null;
  const key = await loadPublicKey();
  if (!key) return null;
  try {
    const { payload } = await jose.jwtVerify(token, key, {
      issuer: ISSUER,
      audience: ISSUER,
    });
    if (payload.purpose !== PURPOSE) return null;
    const { state, nonce, codeVerifier, next } = payload as Record<string, unknown>;
    if (
      typeof state !== "string" ||
      typeof nonce !== "string" ||
      typeof codeVerifier !== "string" ||
      typeof next !== "string"
    ) {
      return null;
    }
    return { state, nonce, codeVerifier, next };
  } catch {
    return null;
  }
}
