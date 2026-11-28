/**
 * Server-only Clerk session-token verifier (ADR 0022, Phase 3).
 *
 * Wraps the official @clerk/backend verifyToken — never hand-rolled signature
 * code. Networkless verification with the configured instance public key
 * (CLERK_JWT_KEY) is preferred; the secret-key/JWKS path is the fallback and
 * the documented key-rotation strategy (rotate the instance key in the Clerk
 * Dashboard, update CLERK_JWT_KEY from the new JWKS, roll pods; during the
 * overlap the JWKS fallback keeps verification working).
 *
 * Verified here, in order: signature, exp/nbf (bounded skew), issuer, azp
 * against CLERK_AUTHORIZED_PARTIES *when the token carries one*, aud when
 * configured, and session-token shape (user subject + session id —
 * machine/OAuth tokens are refused).
 *
 * WHY azp is enforced HERE and not by passing authorizedParties to
 * verifyToken: @clerk/backend's assertAuthorizedPartiesClaim rejects a token
 * whose azp is ABSENT as soon as the allowlist is non-empty
 * (`if (!azp || !authorizedParties.includes(azp)) throw`). Clerk sets azp
 * from the browser Origin, so NATIVE sessions (Expo/React Native) carry no
 * azp at all — which made every mobile exchange fail with 401 twice and
 * strand the app on "Your session expired" (Mobile E2E run #83, Android
 * reached the exchange and terminated there). The claim exists to stop a
 * token minted for one browser origin being replayed from another; a token
 * with no origin has nothing to confuse, is still fully signature/issuer
 * verified, and travels as a Bearer credential rather than ambient cookie
 * authority. So: azp present → it MUST be allowlisted (unchanged for web);
 * azp absent → accept (native). azp is inside the signed payload, so it
 * cannot be stripped by an attacker to take this path.
 *
 * Hard rules: never decode without verifying, never accept a user id from a
 * request body, never read authorization from Clerk metadata, and never log
 * the raw token.
 */
import { verifyToken } from "@clerk/backend";
import { clerkConfig } from "./config.js";

/** Bounded clock skew for exp/nbf/iat (ms). */
const CLOCK_SKEW_MS = 5_000;
/**
 * Refuse a Clerk token this close to expiry (s) — a proof that will die
 * mid-request is no proof at all.
 *
 * MEASURED, NOT ASSUMED. This was 60, which silently closed the Clerk door
 * everywhere: a Clerk SESSION TOKEN lives exactly 60 seconds (verified against
 * a live instance — `exp - iat == 60` on a freshly minted token), so
 * `remaining` is 59 or less the instant any real request arrives, and EVERY
 * exchange was refused `token_expiring` → 401. On mobile that surfaced as the
 * terminal "Your session expired" card (Mobile E2E run #87 reached exactly
 * that hierarchy); on web as the same expired state after the one token
 * refresh. The old value confused the 60-second BEARER PROOF with the Clerk
 * SESSION behind it, which lasts days.
 *
 * 5 s is the real requirement: enough that the token cannot expire between
 * this check and the mint a few milliseconds later, small enough that a
 * normal-latency request always passes.
 */
export const MIN_REMAINING_SECONDS = 5;

export interface VerifiedClerkToken {
  /** Clerk user id (user_…). NEVER an AIVO identifier. */
  subject: string;
  /** Clerk session id (sess_…). */
  sessionId: string;
  /** Verified issuer — scopes the subject in identity_links. */
  issuer: string;
  /** Signed token issue time, used as the clock reference for factor age. */
  issuedAt?: number;
  /** Epoch seconds. */
  expiresAt: number;
  /** Seconds of validity remaining at verification time. */
  remainingSeconds: number;
  /** azp claim when present. */
  authorizedParty: string | null;
  /** Signed age in minutes of the first and second factor, when supplied by Clerk. */
  factorAge?: readonly [number, number];
}

export type ClerkVerifyFailure =
  | "token_invalid"
  | "token_expired"
  | "token_expiring"
  | "issuer_mismatch"
  | "authorized_party_mismatch"
  | "wrong_token_type"
  | "clerk_unconfigured";

export type ClerkVerifyResult =
  | { ok: true; token: VerifiedClerkToken }
  | { ok: false; reason: ClerkVerifyFailure };

/**
 * Verify a Clerk session token. Returns a discriminated result — the failure
 * reason feeds metrics/audit but the HTTP surface stays enumeration-safe
 * (a single 401 body for every token failure).
 */
export async function verifyClerkSessionToken(token: string): Promise<ClerkVerifyResult> {
  let cfg;
  try {
    cfg = clerkConfig();
  } catch {
    return { ok: false, reason: "clerk_unconfigured" };
  }
  if (cfg.mode === "legacy") return { ok: false, reason: "clerk_unconfigured" };

  let payload: Record<string, unknown>;
  try {
    payload = (await verifyToken(token, {
      ...(cfg.jwtKey ? { jwtKey: cfg.jwtKey } : {}),
      secretKey: cfg.secretKey,
      // authorizedParties is deliberately NOT delegated — see the note above.
      ...(cfg.audience ? { audience: cfg.audience } : {}),
      clockSkewInMs: CLOCK_SKEW_MS,
    })) as unknown as Record<string, unknown>;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/expired/i.test(msg)) return { ok: false, reason: "token_expired" };
    if (/azp|authorized part/i.test(msg)) {
      return { ok: false, reason: "authorized_party_mismatch" };
    }
    return { ok: false, reason: "token_invalid" };
  }

  // verifyToken with jwtKey cannot know which instance the key belongs to, so
  // the issuer binding is enforced here explicitly.
  const iss = typeof payload.iss === "string" ? payload.iss.replace(/\/+$/, "") : "";
  if (!iss || iss !== cfg.issuer) return { ok: false, reason: "issuer_mismatch" };

  // azp binding (browser tokens only — native sessions omit the claim).
  const azp = typeof payload.azp === "string" ? payload.azp : "";
  if (azp && cfg.authorizedParties.length > 0 && !cfg.authorizedParties.includes(azp)) {
    return { ok: false, reason: "authorized_party_mismatch" };
  }

  const sub = typeof payload.sub === "string" ? payload.sub : "";
  const sid = typeof payload.sid === "string" ? payload.sid : "";
  // Session tokens carry a user subject and a session id. Anything else
  // (machine tokens, oauth access tokens, api keys) is refused.
  if (!sub.startsWith("user_") || !sid) return { ok: false, reason: "wrong_token_type" };

  const exp = typeof payload.exp === "number" ? payload.exp : 0;
  const remaining = Math.floor(exp - Date.now() / 1000);
  if (remaining <= 0) return { ok: false, reason: "token_expired" };
  if (remaining < MIN_REMAINING_SECONDS) return { ok: false, reason: "token_expiring" };

  return {
    ok: true,
    token: {
      subject: sub,
      sessionId: sid,
      issuer: iss,
      expiresAt: exp,
      ...(typeof payload.iat === "number" && Number.isSafeInteger(payload.iat) ? { issuedAt: payload.iat } : {}),
      remainingSeconds: remaining,
      ...(Array.isArray(payload.fva) && payload.fva.length === 2 &&
        payload.fva.every((age: unknown) => typeof age === "number" && Number.isSafeInteger(age))
        ? { factorAge: [payload.fva[0], payload.fva[1]] as const } : {}),
      authorizedParty: typeof payload.azp === "string" ? payload.azp : null,
    },
  };
}

/**
 * AIVO access-token TTL for a Clerk-authenticated adult: the existing adult
 * maximum (15 min), unchanged from the legacy password path.
 *
 * This used to be capped by the verified token's REMAINING lifetime
 * (`min(900, remaining - 30)`, floored at 60). That read the wrong clock. A
 * Clerk session token is a 60-second bearer proof of a session that lasts
 * days; its residual life says nothing about how long the person stays signed
 * in. With the real 60-second lifetime the cap collapsed to its 60 s floor, so
 * every adult would have held a 60-second AIVO token — a web cookie good for
 * six minutes and a mobile app re-exchanging every minute.
 *
 * What the verification actually establishes is "this Clerk session was alive
 * within the last minute", and that is exactly what a short-lived AIVO adult
 * token is for. The Clerk session's own lifetime is still enforced, just not
 * from this claim: web `getSession` re-verifies against a LIVE Clerk session
 * on every read, mobile refreshes by re-exchanging (no adult refresh token is
 * issued in Clerk mode), and revocation propagates through the webhook +
 * reconciliation path.
 */
export function aivoTokenTtlSeconds(): number {
  const ADULT_MAX_SECONDS = 15 * 60;
  return ADULT_MAX_SECONDS;
}
