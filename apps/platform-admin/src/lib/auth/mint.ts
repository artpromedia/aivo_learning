/**
 * Platform-admin BFF service-token minter.
 *
 * Mirrors apps/web/src/lib/services/auth.ts: same RS256 key, same issuer
 * "aivo:identity-svc", same claim shape — so admin-svc/identity-svc's shared
 * `verifyJWT` accepts tokens minted here on behalf of the logged-in platform
 * session. We sign with `jose` directly (no `@aivo/security` import) to keep
 * its AWS SDK out of the Next.js bundle.
 *
 * Why this exists (platform-admin specifically): identity-svc issues short-lived
 * (15m) access tokens but the platform session cookie lives 30m. Without a
 * refresh path, the page renders (session valid) but every BFF→backend call
 * 401s the moment the original token expires. apps/web has carried this
 * pattern since M4; the platform-admin app was missing it — see the matching
 * comment in apps/web's BFF route.
 *
 * Platform-admin twist: platform operators are NOT tenant-bound (see
 * apps/platform-admin/src/lib/auth/claims.ts: "Platform operators are not
 * tenant-bound; null/absent for cross-tenant scope."). admin-svc's
 * `requirePlatformActor` only requires `isPlatformRole(role)` — no tenantId —
 * so we mint WITHOUT a tenantId claim when the session has none. That keeps
 * the cross-tenant scope intact while still satisfying the platform-namespace
 * guard.
 */
import * as jose from "jose";
import type { PlatformSession } from "@/lib/auth/claims";

let cachedKey: jose.CryptoKey | Uint8Array | null | undefined;

async function loadPrivateKey(): Promise<jose.CryptoKey | Uint8Array | null> {
  if (cachedKey !== undefined) return cachedKey;
  const pem = process.env.JWT_PRIVATE_KEY;
  cachedKey = pem ? await jose.importPKCS8(pem, "RS256") : null;
  return cachedKey;
}

/**
 * Decode the `exp` claim from a JWT (no signature verification — we just need
 * to know if it's already expired, with a 30s clock-skew buffer matching the
 * shared jose validator allowance). Returns `true` when the token is
 * missing/malformed/expired/about-to-expire.
 */
export function isJwtExpired(token: string | undefined): boolean {
  if (!token) return true;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return true;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { exp?: unknown };
    if (typeof payload.exp !== "number") return true;
    return Date.now() / 1000 >= payload.exp - 30;
  } catch {
    return true;
  }
}

/**
 * Mint a fresh 15-minute access token for the validated platform session.
 * Returns `null` when no signing key is configured (dev without keys) — caller
 * falls through with no Authorization header and the backend cleanly 401s.
 */
export async function mintPlatformServiceToken(session: PlatformSession): Promise<string | null> {
  // Clerk-origin sessions never re-mint (red-team P1-3): Clerk is the
  // durable credential on that rail, and this BFF cannot verify the live
  // Clerk session server-side yet, so a re-mint could outlive a Clerk
  // sign-out/revocation. Returning null surfaces the typed session_expired
  // → the operator re-exchanges against the live Clerk session instead.
  // (The original identity-svc token, validated at exchange time, keeps
  // serving until its own 15-minute expiry — the cookie is capped to match.)
  // Re-enable only behind a fresh host-side Clerk-binding validation once
  // the control-plane Clerk UI is mounted.
  if (session.provider === "clerk") return null;
  const key = await loadPrivateKey();
  if (!key) return null;
  const payload: Record<string, unknown> = {
    sub: session.userId,
    role: session.role,
    availableRoles: [session.role],
  };
  // Platform admins have no tenantId; only include it when present (e.g. an
  // operator scoped to a tenant for a specific impersonation/support session).
  if (session.tenantId) payload.tenantId = session.tenantId;
  if (session.email) payload.email = session.email;
  // Canonical policy (Phase 1): an explicit permission set survives minting
  // VERBATIM — including an explicitly empty one, which means "no permissions"
  // downstream. The old `length > 0` guard dropped the empty bag here, so a
  // fully-narrowed operator's minted token regained the role baseline.
  if (session.permissions != null) {
    payload.permissions = session.permissions;
  }
  return new jose.SignJWT(payload)
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .setIssuer("aivo:identity-svc")
    .sign(key);
}

/**
 * Mint a short-lived (5-minute), single-purpose step-up grant for a high-risk
 * operation. The token carries the verified actor, the step-up `scope`, and the
 * specific `action` it was issued for — the backend (admin-svc / identity-svc)
 * verifies BOTH the signature and that the scope/action match the operation
 * before allowing the mutation. The frontend never trusts a client-asserted
 * step-up; this token is only minted AFTER a fresh factor is verified upstream.
 * Returns null when no signing key is configured.
 */
export async function mintStepUpToken(
  userId: string,
  scope: string,
  action: string,
): Promise<string | null> {
  const key = await loadPrivateKey();
  if (!key) return null;
  return new jose.SignJWT({ sub: userId, scope, action, purpose: "step-up" })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .setIssuer("aivo:identity-svc")
    .sign(key);
}
