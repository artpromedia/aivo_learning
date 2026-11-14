/**
 * "View As" (impersonation) session policy (red team 4 Nov 2026, S1).
 *
 * Pure and edge-safe (no Buffer, no node: imports) so the middleware, the BFF
 * and getSession share one rule:
 *
 *   - A session is an impersonation session when it snapshots an
 *     `impersonator`, names an identity-svc `impSessionId`, or holds a token
 *     that carries any impersonation claim (`imp`, `imp_exp`, `imp_sid`, `act`).
 *   - Such a session ends at its hard expiry: the earlier of the token's
 *     `imp_exp` and its own `exp`. A session whose end cannot be read (no
 *     token, undecodable token, no expiry claim) is treated as ended: fail
 *     closed.
 *   - The BFF never mints a stand-in token for it (lib/services/auth.ts):
 *     a re-mint copies only sid/amr/acr, so it would silently turn a
 *     time-boxed, read-only impersonation into an ordinary 15-minute token
 *     for the subject, renewable for the life of the cookie.
 *   - It is read-only: every unsafe request is refused except ending it
 *     (IMPERSONATION_WRITE_ALLOWLIST).
 */

/** Decode a JWT payload WITHOUT verifying it. Null on any malformed input. */
export function decodeJwtPayload(token: string | undefined | null): Record<string, unknown> | null {
  if (typeof token !== "string" || token.length === 0) return null;
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
    const parsed = JSON.parse(json) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** True when a token payload carries any impersonation claim. */
export function carriesImpersonationClaims(payload: Record<string, unknown> | null): boolean {
  if (!payload) return false;
  return payload.imp === true || "imp_exp" in payload || "imp_sid" in payload || typeof payload.act === "string";
}

/** The fields of a session that decide whether it is a "View As" session. */
export interface ImpersonationShape {
  impersonator?: unknown;
  impSessionId?: unknown;
  accessToken?: string;
}

export function isImpersonationSessionData(session: ImpersonationShape | null | undefined): boolean {
  if (!session) return false;
  return !!session.impersonator || !!session.impSessionId || carriesImpersonationClaims(decodeJwtPayload(session.accessToken));
}

/**
 * The hard end (epoch seconds) of an impersonation token: its `imp_exp`,
 * bounded by its own `exp`. Null when neither claim is readable.
 */
export function impersonationEndsAt(accessToken: string | undefined): number | null {
  const payload = decodeJwtPayload(accessToken);
  if (!payload) return null;
  const candidates = [payload.imp_exp, payload.exp].filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return candidates.length ? Math.min(...candidates) : null;
}

/** True when the impersonation has ended, or its end cannot be read (fail closed). */
export function impersonationExpired(accessToken: string | undefined, nowSeconds: number = Date.now() / 1000): boolean {
  const endsAt = impersonationEndsAt(accessToken);
  return endsAt === null || nowSeconds >= endsAt;
}

/** The only unsafe requests a "View As" session may make. */
export const IMPERSONATION_WRITE_ALLOWLIST: ReadonlySet<string> = new Set(["/api/auth/impersonate/stop"]);

export function impersonationMayWrite(pathname: string): boolean {
  return IMPERSONATION_WRITE_ALLOWLIST.has(pathname.replace(/\/+$/, ""));
}
