/**
 * Session-cookie integrity for the help center (mirrors apps/web F-01).
 *
 * The shared `aivo_session` cookie is an HS256 JWS produced by the main app's
 * `sealSession` (payload nested under `s`, keyed by COOKIE_SECRET/AUTH_SECRET).
 * The help center READS but never mints it, so it only needs the verify half.
 * Any tamper/forgery/wrong-key/malformed token returns null → the reader falls
 * back to the public viewer. Previously this cookie was parsed as UNSIGNED
 * base64(JSON), so a hand-crafted `{role:"PLATFORM_ADMIN"}` cookie granted the
 * help-center admin/content-management area — this closes that bypass.
 */
import * as jose from "jose";

const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";
const PLACEHOLDER_SECRETS = new Set([
  "dev-cookie-secret-change-me-000000000000",
  "aivo-dev-cookie-secret-change-me",
  DEV_SECRET,
]);
const ALG = "HS256";

/**
 * Resolve the same HMAC key bytes as apps/web. Fails closed in production when
 * the secret is missing or a known placeholder (throws), so we never verify
 * with a guessable key; returns the dev default only outside production.
 */
export function sessionSecret(env: NodeJS.ProcessEnv = process.env): Uint8Array {
  const configured = env.COOKIE_SECRET || env.AUTH_SECRET || "";
  const isPlaceholder = !configured || PLACEHOLDER_SECRETS.has(configured);
  if (isPlaceholder) {
    if (env.NODE_ENV === "production") {
      throw new Error(
        "COOKIE_SECRET (or AUTH_SECRET) must be set to a non-placeholder value in production — " +
          "the help center cannot verify session cookies with a guessable key.",
      );
    }
    return new TextEncoder().encode(DEV_SECRET);
  }
  return new TextEncoder().encode(configured);
}

/** Verify + unwrap a sealed `aivo_session` cookie. Returns null on any failure. */
export async function openSession<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  let key: Uint8Array;
  try {
    key = sessionSecret();
  } catch {
    return null; // missing prod secret → reject rather than accept unverifiable cookie
  }
  try {
    const { payload } = await jose.jwtVerify(token, key, { algorithms: [ALG] });
    const inner = (payload as { s?: unknown }).s;
    return (inner ?? null) as T | null;
  } catch {
    return null;
  }
}

/**
 * Help-center-minted short-lived tokens (HS256, same key family as the shared
 * session). Used for the post-submit confirmation cookie: the submit route
 * seals { purpose: "hc-request-owner", rid } for one hour, and the success
 * page renders attachment details only when the cookie's rid matches the ?id
 * in the URL — the requestId alone never unlocks the record.
 */
export async function sealHcToken(
  claims: Record<string, unknown>,
  ttlSeconds: number,
): Promise<string | null> {
  let key: Uint8Array;
  try {
    key = sessionSecret();
  } catch {
    return null; // missing prod secret → mint nothing rather than something forgeable
  }
  return new jose.SignJWT(claims)
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .sign(key);
}

/** Verify a help-center-minted token and require an exact purpose match. */
export async function openHcToken<T extends Record<string, unknown>>(
  token: string | undefined,
  purpose: string,
): Promise<T | null> {
  if (!token) return null;
  let key: Uint8Array;
  try {
    key = sessionSecret();
  } catch {
    return null;
  }
  try {
    const { payload } = await jose.jwtVerify(token, key, { algorithms: [ALG] });
    if ((payload as { purpose?: unknown }).purpose !== purpose) return null;
    return payload as unknown as T;
  } catch {
    return null;
  }
}
