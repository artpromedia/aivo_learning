/**
 * Session lifetime policy (red team 4 Nov 2026, S1 and S6).
 *
 * Pure and edge-safe (no Buffer, no node: imports) so the middleware can
 * apply the same rules as getSession()/getActor().
 *
 * Before this, the sealed `aivo_session` cookie had no server-side expiry:
 * the browser's maxAge was the only limit, and because the BFF re-mints an
 * identity token whenever the stored one has expired, a copied cookie kept
 * working indefinitely. Now every cookie carries an absolute expiry and an
 * idle stamp, and both are checked on every read.
 *
 * Staff and admin roles get shorter lifetimes than family and learner
 * sessions. Each limit can be tightened per deployment through env, and
 * values above the built-in ceiling are ignored (a typo cannot make
 * sessions eternal again).
 */

const HOUR = 60 * 60;
const DAY = 24 * HOUR;

/** Roles that act on other people's data: shorter absolute and idle limits. */
export const STAFF_SESSION_ROLES: ReadonlySet<string> = new Set([
  "platform_admin",
  "district_admin",
  "school_admin",
  "sped_lead",
  "teacher",
  "therapist",
]);

const DEFAULTS = {
  staff: { absolute: 12 * HOUR, idle: 2 * HOUR },
  family: { absolute: 7 * DAY, idle: 3 * DAY },
} as const;

/** The idle stamp is rewritten at most this often (bounds cookie churn). */
export const LAST_SEEN_REFRESH_SECONDS = 5 * 60;

/** Clock skew tolerated when comparing token expiries. */
const SKEW_SECONDS = 5;

function envSeconds(raw: string | undefined, fallback: number): number {
  const n = raw ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n <= 0) return fallback;
  // Tighten only: an env value can shorten a lifetime, never extend it.
  return Math.min(Math.floor(n), fallback);
}

export interface SessionLifetime {
  absoluteSeconds: number;
  idleSeconds: number;
}

export function sessionLifetime(role: string, env: Record<string, string | undefined> = process.env): SessionLifetime {
  if (STAFF_SESSION_ROLES.has(role)) {
    return {
      absoluteSeconds: envSeconds(env.AIVO_STAFF_SESSION_ABSOLUTE_TTL_SECONDS, DEFAULTS.staff.absolute),
      idleSeconds: envSeconds(env.AIVO_STAFF_SESSION_IDLE_TTL_SECONDS, DEFAULTS.staff.idle),
    };
  }
  return {
    absoluteSeconds: envSeconds(env.AIVO_SESSION_ABSOLUTE_TTL_SECONDS, DEFAULTS.family.absolute),
    idleSeconds: envSeconds(env.AIVO_SESSION_IDLE_TTL_SECONDS, DEFAULTS.family.idle),
  };
}

/** The longest lifetime any session can have: the revocation store keeps entries this long. */
export function maxSessionLifetimeSeconds(): number {
  return Math.max(DEFAULTS.staff.absolute, DEFAULTS.family.absolute);
}

export type EnvelopeVerdict =
  | { ok: true; touch: boolean }
  | { ok: false; reason: "absolute_expired" | "idle_expired" | "legacy_expired" | "malformed" };

/**
 * Decide whether an opened envelope may still serve. jose has already
 * refused an `exp` in the past; this adds the idle timeout and the rule for
 * cookies sealed before envelopes existed (no `sid`): they are accepted only
 * within one absolute lifetime of their `iat`, then refused, so a deploy
 * signs nobody out and no pre-envelope cookie outlives the new limit.
 * `touch` says the idle stamp is old enough to rewrite.
 */
export function evaluateEnvelope(
  envelope: { sid: string | null; issuedAt: number | null; expiresAt: number | null; lastSeenAt: number | null },
  role: string,
  nowSeconds: number,
  env: Record<string, string | undefined> = process.env,
): EnvelopeVerdict {
  const { absoluteSeconds, idleSeconds } = sessionLifetime(role, env);
  if (envelope.issuedAt == null) return { ok: false, reason: "malformed" };
  if (nowSeconds - envelope.issuedAt > absoluteSeconds) {
    return { ok: false, reason: envelope.sid ? "absolute_expired" : "legacy_expired" };
  }
  if (!envelope.sid) return { ok: true, touch: true };
  if (envelope.expiresAt == null || envelope.expiresAt <= nowSeconds) return { ok: false, reason: "absolute_expired" };
  const lastSeen = envelope.lastSeenAt ?? envelope.issuedAt;
  if (nowSeconds - lastSeen > idleSeconds) return { ok: false, reason: "idle_expired" };
  return { ok: true, touch: nowSeconds - lastSeen >= LAST_SEEN_REFRESH_SECONDS };
}

/** Decode a JWT payload without verifying it (edge-safe). Null when malformed. */
export function decodeJwtPayload(token: string | undefined): Record<string, unknown> | null {
  if (!token) return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = decodeURIComponent(
      Array.from(atob(padded), (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0")).join(""),
    );
    const parsed = JSON.parse(json) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** True when a token payload carries any impersonation claim. */
export function carriesImpersonationClaims(payload: Record<string, unknown> | null): boolean {
  if (!payload) return false;
  return payload.imp === true || "imp_exp" in payload || "imp_sid" in payload || typeof payload.act === "string";
}

/**
 * The hard end of an impersonation session, from the identity-svc token it
 * holds: `imp_exp`, bounded by the token's own `exp`. Null when the token is
 * missing or carries neither (treated as already over by callers).
 */
export function impersonationEndsAt(accessToken: string | undefined): number | null {
  const payload = decodeJwtPayload(accessToken);
  if (!payload) return null;
  const candidates = [payload.imp_exp, payload.exp].filter((v): v is number => typeof v === "number");
  return candidates.length ? Math.min(...candidates) : null;
}

export function impersonationExpired(accessToken: string | undefined, nowSeconds: number): boolean {
  const endsAt = impersonationEndsAt(accessToken);
  return endsAt == null || nowSeconds >= endsAt - SKEW_SECONDS;
}
