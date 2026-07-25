/**
 * BFF service-token minting (M4 auth).
 *
 * Mirrors `@aivo/security` `signJWT` EXACTLY — RS256, issuer "aivo:identity-svc", claims
 * {sub, tenantId, role, availableRoles} — so the migrated services' `verifyJWT` accepts tokens the
 * BFF mints on behalf of the logged-in session. We sign with `jose` directly rather than importing
 * @aivo/security to keep its AWS SDK dependency out of the web bundle; parity is proven by booting a
 * real service against the shared keypair (see docs/migration/WIRING-REPORT.md).
 *
 * Keys are shared with the services via JWT_PRIVATE_KEY (this side) / JWT_PUBLIC_KEY (services),
 * or a common JWT_KEY_DIR. With no signing key configured we mint nothing — public routes still
 * work and authenticated ones get a clean 401, exactly as before.
 *
 * Tenant/email come from the real session (identity-svc populates them at login). If the session
 * has no resolved tenantId we refuse to mint — a token without a tenant claim cannot be
 * authoritatively scoped downstream, so failing closed is safer than guessing.
 */
import * as jose from "jose";
import type { SessionData } from "@/lib/auth/session";
import type { Role } from "@/lib/contracts/types";

let cachedKey: jose.CryptoKey | Uint8Array | null | undefined;

async function loadPrivateKey(): Promise<jose.CryptoKey | Uint8Array | null> {
  if (cachedKey !== undefined) return cachedKey;
  const pem = process.env.JWT_PRIVATE_KEY;
  cachedKey = pem ? await jose.importPKCS8(pem, "RS256") : null;
  return cachedKey;
}

export async function mintServiceToken(session: SessionData): Promise<string | null> {
  const key = await loadPrivateKey();
  if (!key) return null;
  const tenantId = session.tenantId;
  if (!tenantId) return null;
  // identity-svc stores roles as the UPPERCASE `user_role` enum, and every REAL
  // access token it mints carries the uppercase role claim (e.g. DISTRICT_ADMIN).
  // The web session normalises roles to lowercase for its own UI. This stand-in
  // token must mirror identity-svc EXACTLY, so re-uppercase the role — otherwise
  // role guards that match the canonical enum (e.g. identity-svc
  // `requireDistrictAdmin`, which admits only DISTRICT_ADMIN/PLATFORM_ADMIN)
  // reject the stand-in with a 403 the moment the real 15m token expires and the
  // BFF falls back to minting this one. Lowercase `district_admin` !== enum.
  const role = session.role.toUpperCase();
  return new jose.SignJWT({
    sub: session.userId,
    tenantId,
    role,
    availableRoles: [role],
    // Email is required by the email-keyed collaboration endpoints (accept-invite,
    // pending-invites): family-svc matches a pending teacher/caregiver/therapist invite
    // to the signed-in user by email. Mirrors @aivo/security's optional `email` claim.
    ...(session.email ? { email: session.email } : {}),
    // Forward session-supplied permissions into the minted token VERBATIM so
    // the grant-aware `can()` path works across the BFF boundary too. Mirrors
    // identity-svc's `buildAccessTokenClaims` (ADMIN-RBAC-002). Canonical
    // policy (Phase 1): an explicitly EMPTY bag survives — it means "no
    // permissions", and dropping it here let a fully-narrowed session regain
    // the role baseline the moment its token was re-minted.
    ...(session.permissions != null ? { permissions: session.permissions } : {}),
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .setIssuer("aivo:identity-svc")
    .sign(key);
}

let cachedPublicKey: jose.CryptoKey | Uint8Array | null | undefined;

async function loadPublicKey(): Promise<jose.CryptoKey | Uint8Array | null> {
  if (cachedPublicKey !== undefined) return cachedPublicKey;
  const pem = process.env.JWT_PUBLIC_KEY;
  cachedPublicKey = pem ? await jose.importSPKI(pem, "RS256") : null;
  return cachedPublicKey;
}

export interface VerifiedToken {
  userId: string;
  role: Role;
  tenantId?: string;
  email?: string;
  /**
   * Effective permissions decoded from the access-token claims. When present
   * (identity-svc puts the role's effective permission set in every minted
   * token), `getActor` forwards them to `Actor.permissions` so `can()` can
   * resolve grant-aware authorization instead of recomputing the static
   * role default.
   */
  permissions?: readonly string[];
}

/**
 * Verify a client-presented Bearer token (mobile/native clients, which can't carry the httpOnly
 * session cookie). Uses the SAME shared public key + issuer the migrated services verify with, so a
 * token good enough for a service is good enough here. Returns null on any failure → callers fail
 * closed (the BFF then forwards no authorization).
 */
export async function verifyServiceToken(token: string): Promise<VerifiedToken | null> {
  const key = await loadPublicKey();
  if (!key) return null;
  try {
    const { payload } = await jose.jwtVerify(token, key, { issuer: "aivo:identity-svc" });
    if (typeof payload.sub !== "string" || typeof payload.role !== "string") return null;
    const rawPerms = (payload as { permissions?: unknown }).permissions;
    const permissions = Array.isArray(rawPerms)
      ? rawPerms.filter((p): p is string => typeof p === "string")
      : undefined;
    return {
      userId: payload.sub,
      role: payload.role as Role,
      tenantId: typeof payload.tenantId === "string" ? payload.tenantId : undefined,
      email: typeof payload.email === "string" ? payload.email : undefined,
      // Canonical policy (Phase 1): an explicitly empty bag survives verification.
      ...(permissions != null ? { permissions } : {}),
    };
  } catch {
    return null;
  }
}
