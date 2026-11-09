/**
 * Session-cookie integrity (F-01).
 *
 * The session cookie used to be plain base64(JSON) — trivially forgeable: any
 * client could hand-craft `{"userId":"…","role":"platform_admin"}`, base64 it,
 * and the BFF would mint a privileged service token from it. We now sign the
 * session payload as an HS256 JWS with `jose` (already a dep). `sealSession`
 * produces a compact JWS; `openSession` verifies the signature and returns the
 * payload, or `null` on ANY failure (bad signature, tampering, malformed,
 * expired) so callers fail closed.
 *
 * Keyed by `COOKIE_SECRET` (falling back to `AUTH_SECRET`). In production a
 * missing/placeholder secret FAILS CLOSED — `sessionSecret()` throws so we never
 * sign with a guessable key, and reads reject. In dev a clearly-marked default
 * keeps the mock sign-in ergonomic.
 */
import * as jose from "jose";

/** Dev-only fallback — never used in production (sessionSecret throws there). */
const DEV_SECRET = "aivo-dev-cookie-secret-do-not-use-in-prod-0000";

/** Placeholders that must never be trusted as a real signing key. */
const PLACEHOLDER_SECRETS = new Set([
  "dev-cookie-secret-change-me-000000000000",
  "aivo-dev-cookie-secret-change-me",
  DEV_SECRET,
]);

/**
 * Resolve the HMAC key bytes. Fails closed in production when the secret is
 * missing or still a known placeholder, so we never sign/verify with a
 * guessable key. Returns the dev default only outside production.
 */
export function sessionSecret(env: NodeJS.ProcessEnv = process.env): Uint8Array {
  const configured = env.COOKIE_SECRET || env.AUTH_SECRET || env.SESSION_SECRET || "";
  const isPlaceholder = !configured || PLACEHOLDER_SECRETS.has(configured);
  if (isPlaceholder) {
    if (env.NODE_ENV === "production") {
      throw new Error(
        "COOKIE_SECRET (or AUTH_SECRET) must be set to a non-placeholder value in production — " +
          "session cookies cannot be signed with a guessable key.",
      );
    }
    return new TextEncoder().encode(DEV_SECRET);
  }
  return new TextEncoder().encode(configured);
}

const ALG = "HS256";

/**
 * Sign an arbitrary JSON-serialisable session payload into a compact JWS.
 * The payload is nested under `s` so the standard JWT registered-claim
 * handling never collides with the app's own fields.
 */
export async function sealSession(data: unknown): Promise<string> {
  const key = sessionSecret();
  return new jose.SignJWT({ s: data as jose.JWTPayload })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .sign(key);
}

/**
 * Verify + unwrap a sealed session cookie. Returns the original payload, or
 * `null` on any failure (bad/absent signature, tamper, malformed, wrong key).
 */
export async function openSession<T>(token: string | undefined): Promise<T | null> {
  if (!token) return null;
  let key: Uint8Array;
  try {
    key = sessionSecret();
  } catch {
    // Missing secret in production → reject rather than accept an unverifiable cookie.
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
