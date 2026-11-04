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
  const configured = env.COOKIE_SECRET || env.AUTH_SECRET || "";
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
 * Server-side lifetime of a sealed SESSION cookie (red team 4 Nov 2026, S6).
 * `sid` is a random session id (the JWS `jti`) that revocation keys on;
 * `exp` is the absolute expiry jose enforces on every open; `lastSeenAt`
 * (`lst`) drives the idle timeout. All epoch seconds.
 */
export interface SessionEnvelopeMeta {
  sid: string;
  issuedAt: number;
  expiresAt: number;
  lastSeenAt: number;
}

export function newSessionId(): string {
  // Web Crypto + hex so this also runs in the edge middleware (no Buffer).
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Seal a session payload with its lifetime claims. Unlike `sealSession`
 * (used for short-lived notice/probe cookies) the result carries `jti`,
 * `exp` and `lst`, so a stolen or forgotten cookie stops working on the
 * server at `expiresAt` no matter what the browser does with it.
 */
export async function sealSessionEnvelope(data: unknown, meta: SessionEnvelopeMeta): Promise<string> {
  const key = sessionSecret();
  return new jose.SignJWT({ s: data as jose.JWTPayload, lst: meta.lastSeenAt })
    .setProtectedHeader({ alg: ALG })
    .setJti(meta.sid)
    .setIssuedAt(meta.issuedAt)
    .setExpirationTime(meta.expiresAt)
    .sign(key);
}

/**
 * Verify a sealed session cookie and return the payload with its lifetime
 * claims. Cookies sealed before the envelope existed have no `jti`/`exp`;
 * they come back with `sid: null` so the caller can apply the legacy rule
 * (accepted only within one absolute lifetime of their `iat`). An `exp` in
 * the past is rejected here by jose.
 */
export async function openSessionEnvelope<T>(token: string | undefined): Promise<{
  data: T;
  sid: string | null;
  issuedAt: number | null;
  expiresAt: number | null;
  lastSeenAt: number | null;
} | null> {
  if (!token) return null;
  let key: Uint8Array;
  try {
    key = sessionSecret();
  } catch {
    return null;
  }
  try {
    const { payload } = await jose.jwtVerify(token, key, { algorithms: [ALG] });
    const inner = (payload as { s?: unknown }).s;
    if (inner == null) return null;
    const lst = (payload as { lst?: unknown }).lst;
    return {
      data: inner as T,
      sid: typeof payload.jti === "string" && payload.jti ? payload.jti : null,
      issuedAt: typeof payload.iat === "number" ? payload.iat : null,
      expiresAt: typeof payload.exp === "number" ? payload.exp : null,
      lastSeenAt: typeof lst === "number" ? lst : null,
    };
  } catch {
    return null;
  }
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
