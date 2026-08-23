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
 * Claims preserved from the ORIGINAL identity-svc access token stored on the
 * validated platform session (round 9): `sid` is the stable login-session id
 * that step-up challenges and grants bind to, and amr/acr/auth_time are the
 * assurance context identity-svc established at login. Copying them into
 * every re-mint keeps the re-minted token the SAME login session — a
 * re-mint must never look like a different session (that broke step-up) or
 * silently upgrade/downgrade assurance. Decode-only (no verify): the token
 * came out of the sealed, host-only session cookie this BFF wrote after
 * identity-svc issued it — its integrity rides on the cookie seal; expiry
 * is irrelevant for copying identity claims forward.
 */
function sessionContextClaims(accessToken: string | undefined): Record<string, unknown> {
  if (!accessToken) return {};
  try {
    const parts = accessToken.split(".");
    if (parts.length < 2) return {};
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      sid?: unknown;
      amr?: unknown;
      acr?: unknown;
      auth_time?: unknown;
    };
    return {
      ...(typeof payload.sid === "string" && payload.sid ? { sid: payload.sid } : {}),
      ...(Array.isArray(payload.amr) && payload.amr.every((m) => typeof m === "string")
        ? { amr: payload.amr }
        : {}),
      ...(typeof payload.acr === "string" && payload.acr ? { acr: payload.acr } : {}),
      ...(typeof payload.auth_time === "number" ? { auth_time: payload.auth_time } : {}),
    };
  } catch {
    return {};
  }
}

/**
 * Mint a fresh 15-minute access token for the validated platform session.
 * Returns `null` when no signing key is configured (dev without keys) — caller
 * falls through with no Authorization header and the backend cleanly 401s.
 */
export async function mintPlatformServiceToken(session: PlatformSession): Promise<string | null> {
  const key = await loadPrivateKey();
  if (!key) return null;
  const payload: Record<string, unknown> = {
    sub: session.userId,
    role: session.role,
    availableRoles: [session.role],
    // Explicit token family (round 9) + preserved session identity and
    // assurance context from the identity-issued token this session holds.
    token_use: "access",
    ...sessionContextClaims(session.accessToken),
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

// NOTE (round 9): the local step-up minter that used to live here is GONE
// on purpose. identity-svc's /api/auth/step-up/verify returns the ONLY
// legitimate step-up grant — jti-bound, sid-bound, factor-stamped — and the
// BFF forwards that exact token (see app/api/auth/step-up/route.ts and the
// BFF proxy). A parallel minter here produced grants without any of those
// bindings, which identity-svc's own doors reject; re-minting "equivalent"
// tokens is exactly the confused-deputy path this app must not have.
