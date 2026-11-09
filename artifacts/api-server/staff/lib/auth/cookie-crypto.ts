/**
 * Platform-session cookie integrity (F-27) — mirror of apps/web's cookie-crypto.
 *
 * The platform session cookie used to be plain base64(JSON): forgeable, so a
 * hand-crafted `{"role":"PLATFORM_ADMIN","audience":"aivo:platform-admin",...}`
 * would sail through `readPlatformSession` + `validatePlatformClaims` (which only
 * checked field SHAPES, not authenticity). We now sign the platform session as an
 * HS256 JWS with `jose`. `sealPlatformSession` produces a compact JWS;
 * `openPlatformSession` verifies the signature and returns the payload, or `null`
 * on ANY failure so reads fail closed.
 *
 * Keyed by `COOKIE_SECRET` (falling back to `AUTH_SECRET`). In production a
 * missing/placeholder secret FAILS CLOSED — signing throws, reads reject.
 */
import * as jose from "jose";

/** Dev-only fallback — never used in production (platformSessionSecret throws there). */
const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";

/** Placeholders that must never be trusted as a real signing key. */
const PLACEHOLDER_SECRETS = new Set([
  "dev-cookie-secret-change-me-000000000000",
  "aivo-dev-cookie-secret-change-me",
  DEV_SECRET,
]);

/**
 * True when a real (non-empty, non-placeholder) platform-session signing key is
 * configured. The readiness probe uses this so a pod that would 500 every
 * MFA/login request (missing COOKIE_SECRET) never becomes Ready and never takes
 * traffic — the F-27 failure mode behind the 2026-07-18 admin outage.
 */
export function hasValidPlatformSessionSecret(env: NodeJS.ProcessEnv = process.env): boolean {
  const configured = env.COOKIE_SECRET || env.AUTH_SECRET ||
    (env.NODE_ENV !== "production" ? env.PLATFORM_SESSION_KEY : "") || "";
  return Boolean(configured) && !PLACEHOLDER_SECRETS.has(configured);
}

export function platformSessionSecret(env: NodeJS.ProcessEnv = process.env): Uint8Array {
  const configured = env.COOKIE_SECRET || env.AUTH_SECRET ||
    (env.NODE_ENV !== "production" ? env.PLATFORM_SESSION_KEY : "") || "";
  const isPlaceholder = !configured || PLACEHOLDER_SECRETS.has(configured);
  if (isPlaceholder) {
    if (env.NODE_ENV === "production") {
      throw new Error(
        "COOKIE_SECRET (or AUTH_SECRET) must be set to a non-placeholder value in production — " +
          "platform session cookies cannot be signed with a guessable key.",
      );
    }
    return new TextEncoder().encode(DEV_SECRET);
  }
  return new TextEncoder().encode(configured);
}

const ALG = "HS256";

/** Sign a platform-session payload into a compact JWS (payload nested under `s`). */
export async function sealPlatformSession(data: unknown): Promise<string> {
  const key = platformSessionSecret();
  return new jose.SignJWT({ s: data as jose.JWTPayload })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .sign(key);
}

/** Verify + unwrap a sealed platform-session cookie. Returns null on any failure. */
export async function openPlatformSession<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  let key: Uint8Array;
  try {
    key = platformSessionSecret();
  } catch {
    return null;
  }
  try {
    const { payload } = await jose.jwtVerify(token, key, { algorithms: [ALG] });
    const inner = (payload as { s?: unknown }).s;
    return (inner ?? null) as T | null;
  } catch {
    return null;
  }
}
