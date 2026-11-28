/**
 * Signed auth-context preservation (ADR 0022 Phase 6, design contract §3).
 *
 * `/signin` accepts `returnTo`, `plan`, `invite`, `org`, `locale` query params
 * that must survive the whole Clerk journey (OTP steps, social redirects, MFA)
 * WITHOUT ever being trusted from a raw URL on the way back. At `/signin` entry
 * the middleware captures them into a compact HMAC-SHA256-signed state written
 * to the httpOnly `aivo_auth_state` cookie (10-minute TTL); the exchange route
 * (`/api/auth/clerk/session`) consumes + clears it and only honours `returnTo`
 * when it still validates as a same-site absolute path.
 *
 * Keyed by COOKIE_SECRET || AUTH_SECRET via the exact same resolution as the
 * session cookie (cookie-crypto.ts `sessionSecret`). Uses WebCrypto so it runs
 * both in the edge middleware and in Node route handlers.
 */
import { sessionSecret } from "./cookie-crypto";

export const AUTH_STATE_COOKIE = "aivo_auth_state";
/** State lifetime: long enough for an OTP/social round trip, short enough to go stale safely. */
export const AUTH_STATE_TTL_SECONDS = 600;

export interface AuthReturnState {
  /** Post-auth destination — same-site absolute path only. */
  returnTo?: string;
  /** Pricing plan selected pre-auth (validated against the catalog server-side later). */
  plan?: string;
  /** Invitation token — survives OTP/social/MFA so /invite/:token can resume. */
  invite?: string;
  /** Tenant hint for SSO discovery. */
  org?: string;
  /** Locale active at entry. */
  locale?: string;
  intent?: string;
}

const STATE_KEYS = ["returnTo", "plan", "invite", "org", "locale", "intent"] as const;
const MAX_FIELD_LENGTH = 512;

/**
 * Same-site returnTo rule, identical to actions.ts `safeReturnToRaw`: absolute
 * path, not protocol-relative. Anything else is dropped, never rewritten.
 */
export function safeSameSitePath(raw: string | undefined | null): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  return trimmed;
}

function sanitize(state: AuthReturnState): AuthReturnState {
  const out: AuthReturnState = {};
  const returnTo = safeSameSitePath(state.returnTo);
  if (returnTo && returnTo.length <= MAX_FIELD_LENGTH) out.returnTo = returnTo;
  for (const key of ["plan", "invite", "org", "locale"] as const) {
    const value = state[key];
    if (typeof value === "string" && value.length > 0 && value.length <= MAX_FIELD_LENGTH) {
      out[key] = value;
    }
  }
  if (state.intent === "signup") out.intent = "signup";
  return out;
}

const b64url = {
  encode(bytes: Uint8Array): string {
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  decode(text: string): Uint8Array | null {
    try {
      const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch {
      return null;
    }
  },
};

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    sessionSecret() as unknown as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

/**
 * Sign a state payload into the compact cookie value `base64url(json).base64url(hmac)`.
 * `iat` is embedded so expiry is tamper-proof (the cookie Max-Age alone would
 * trust the client's clock/jar). Throws only on a missing production secret —
 * the same fail-closed rule as the session cookie.
 */
export async function encodeAuthState(
  state: AuthReturnState,
  now: number = Date.now(),
): Promise<string> {
  const payload = { ...sanitize(state), iat: Math.floor(now / 1000) };
  const body = new TextEncoder().encode(JSON.stringify(payload));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(), body as unknown as BufferSource);
  return `${b64url.encode(body)}.${b64url.encode(new Uint8Array(sig))}`;
}

/**
 * Verify + unwrap a state cookie value. Returns null on ANY failure — bad
 * signature, malformed, expired, unknown shape — so callers fail closed to
 * "no preserved context" rather than trusting a tampered value.
 */
export async function decodeAuthState(
  raw: string | undefined | null,
  now: number = Date.now(),
): Promise<AuthReturnState | null> {
  if (!raw) return null;
  const dot = raw.indexOf(".");
  if (dot <= 0) return null;
  const body = b64url.decode(raw.slice(0, dot));
  const sig = b64url.decode(raw.slice(dot + 1));
  if (!body || !sig) return null;
  let valid = false;
  try {
    valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(),
      sig as unknown as BufferSource,
      body as unknown as BufferSource,
    );
  } catch {
    return null;
  }
  if (!valid) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const record = parsed as Record<string, unknown>;
  const iat = record.iat;
  if (typeof iat !== "number") return null;
  const age = Math.floor(now / 1000) - iat;
  if (age < -60 || age > AUTH_STATE_TTL_SECONDS) return null;
  const state: AuthReturnState = {};
  for (const key of STATE_KEYS) {
    const value = record[key];
    if (typeof value === "string") state[key] = value;
  }
  // Re-validate returnTo on the way OUT too: the signature proves we wrote it,
  // but the same-site rule is cheap defense-in-depth against a signing-path bug.
  const cleaned = sanitize(state);
  return cleaned;
}

/** True when the query string carries anything worth preserving. */
export function hasPreservableAuthContext(params: URLSearchParams): boolean {
  return STATE_KEYS.some((key) => {
    const v = params.get(key);
    return typeof v === "string" && v.length > 0;
  });
}

/** Build the state payload from /signin entry query params. */
export function authStateFromParams(params: URLSearchParams): AuthReturnState {
  const state: AuthReturnState = {};
  for (const key of STATE_KEYS) {
    const v = params.get(key);
    if (typeof v === "string" && v.length > 0) state[key] = v;
  }
  return sanitize(state);
}
