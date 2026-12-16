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
import { headers } from "next/headers";
import { getSession, normalizeLegacySponsorSession, type SessionData } from "@/lib/auth/session";
import { mapIdentityRoleStrict } from "@/lib/auth/identity";
import type { Role } from "@/lib/contracts/types";
import { isImpersonationSessionData } from "@/lib/auth/impersonation-policy";

let cachedKey: jose.CryptoKey | Uint8Array | null | undefined;

async function loadPrivateKey(): Promise<jose.CryptoKey | Uint8Array | null> {
  if (cachedKey !== undefined) return cachedKey;
  const pem = process.env.JWT_PRIVATE_KEY;
  cachedKey = pem ? await jose.importPKCS8(pem, "RS256") : null;
  return cachedKey;
}

/**
 * Claims preserved from the ORIGINAL identity-svc access token stored on the
 * session (round 9): `sid` is the stable login-session id step-up bindings
 * key on, and amr/acr/auth_time are the assurance context identity-svc
 * established at login — a re-mint must stay the SAME login session and
 * never invent or drop assurance. Decode-only (no verify): the token came
 * out of this BFF's own sealed session cookie; expiry is irrelevant for
 * carrying identity claims forward.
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
 * The canonical identity-svc role from the identity-issued access token on the
 * session, only when it maps to the session's own web role (decode-only, same
 * trust as sessionContextClaims). Null when there is no token, it is
 * malformed, or its role does not map to `session.role`.
 */
function identityRoleClaim(session: SessionData): string | null {
  const effective = normalizeLegacySponsorSession(session);
  const accessToken = effective.accessToken;
  if (!accessToken) return null;
  try {
    const parts = accessToken.split(".");
    if (parts.length < 2) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { role?: unknown };
    if (typeof payload.role !== "string") return null;
    return mapIdentityRoleStrict(payload.role) === effective.role ? payload.role : null;
  } catch {
    return null;
  }
}

export async function mintServiceToken(session: SessionData): Promise<string | null> {
  // Never for a "View As" session (red team 4 Nov 2026, S1): a stand-in copies
  // only sid/amr/acr, so it would turn a time-boxed, read-only impersonation
  // into an ordinary token for the subject. Impersonation tokens come only
  // from identity-svc and end at their imp_exp.
  if (isImpersonationSessionData(session)) return null;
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
  //
  // Two identity roles share one web role (NONPROFIT_ADMIN / FOUNDATION_ADMIN
  // → district_admin), so upper-casing alone would turn a sponsor admin's
  // stand-in into DISTRICT_ADMIN, which identity-svc, admin-svc and billing-svc
  // now refuse because it no longer matches users.role (per-request access-
  // token authority, docs/security/access-token-authority.md). Use the role
  // claim of the identity-issued token this session holds when it maps to the
  // session's web role; it can never name a role the session does not have.
  const role = identityRoleClaim(session) ?? session.role.toUpperCase();
  return new jose.SignJWT({
    sub: session.userId,
    tenantId,
    role,
    availableRoles: [role],
    // Explicit token family (round 9) + preserved session identity and
    // assurance context from the identity-issued token this session holds.
    token_use: "access",
    ...sessionContextClaims(session.accessToken),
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
    // School-scope claims (school-scope canonicalization): the stand-in
    // token must carry the same primary school + durable assignment set the
    // identity-issued token carried, or every school-scoped guard downstream
    // loses its default campus the moment the real token expires. Services
    // still re-verify against school_admin_assignments — these claims are a
    // default, never the authority.
    ...(session.schoolId ? { schoolId: session.schoolId } : {}),
    ...(session.availableSchoolIds && session.availableSchoolIds.length > 0
      ? { availableSchoolIds: session.availableSchoolIds }
      : {}),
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
    // Token-family enforcement (round 10): only ACCESS-family tokens may act
    // as a bearer here. identity-svc signs every intermediate artifact with
    // this same keypair — MFA challenges, step-up challenges (which carry a
    // REAL top-level role/tenant before any proof is presented), WebAuthn
    // ceremony tokens, step-up grants — and each one carries a `purpose`
    // claim, so any token with one is refused outright. A present
    // `token_use` must be exactly "access", refusing foreign families even
    // if they lack `purpose`. Only a rollout-era access token (which
    // predates BOTH claims) is admitted bare: neither claim present.
    if ("purpose" in payload) return null;
    const tokenUse = (payload as { token_use?: unknown }).token_use;
    if (tokenUse !== undefined && tokenUse !== "access") return null;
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

/**
 * The session a route should FORWARD to a service, resolved from either
 * transport: the httpOnly cookie (web, same-origin) or a verified
 * `Authorization: Bearer` header (cookieless native clients, which can never
 * present the cookie). The Bearer variant mirrors what the BFF passthrough
 * builds — the verified identity token rides along as `accessToken` so the
 * downstream call presents the caller's REAL token, and the role is mapped to
 * the web vocabulary so a Bearer session is indistinguishable from the same
 * user's cookie session.
 *
 * Use this — not `getSession()` — in any route handler that mints or forwards
 * a service token after `authorize()`: reading only the cookie silently turned
 * every such fallback into a no-op for the mobile app (empty rosters, dead PIN
 * setup) even though the request itself was fully authenticated.
 */
export async function getServiceSession(): Promise<SessionData | null> {
  const session = await getSession();
  if (session) return session;
  try {
    const presented = (await headers()).get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!presented) return null;
    const claims = await verifyServiceToken(presented);
    if (!claims) return null;
    const role = mapIdentityRoleStrict(claims.role) ?? claims.role;
    return {
      userId: claims.userId,
      role,
      tenantId: claims.tenantId,
      email: claims.email,
      accessToken: presented,
      ...(claims.permissions != null ? { permissions: claims.permissions } : {}),
    };
  } catch {
    return null; // no header context → unauthenticated
  }
}
