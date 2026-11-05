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
import { createHash, createPrivateKey, createPublicKey, randomUUID } from "node:crypto";
import * as jose from "jose";
import { PLATFORM_PLANE_AUDIENCE } from "@aivo/security/audience";
import type { PlatformSession } from "@/lib/auth/claims";
import { HUMAN_DELEGATION_HEADER } from "@/lib/platform-api/model-program-operations";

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
    // Platform-plane audience (red team 4 Nov 2026, SEC-2): only the services
    // the console calls accept it; set last so nothing above can override it.
    aud: PLATFORM_PLANE_AUDIENCE,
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

// ── C02: the human delegation assertion for model-serving governance ──────
//
// A workload token proves WHICH SERVICE calls model-serving-svc; it never
// proves which human decided. For every allowlisted governance mutation the
// BFF mints, per request, a 60-second RS256 assertion from the VALIDATED
// session and sends it as `x-aivo-human-delegation`. model-serving-svc
// (`human_delegation.py`) verifies it against the `aivo:platform-admin`
// issuer in its trust document (the JWKS of THIS key, published by the
// operator), and binds it to the request:
//
//   iss  "aivo:platform-admin"          sub  <session.userId>
//   aud  "model-serving:human-delegation"
//   act  <operation id>                 htm  <METHOD>   htu  <upstream path>
//   bh   "sha256:<hex of the exact body bytes forwarded>"
//   role <session.role>                 sid  <login session id, when known>
//   sut  "sha256:<hex of x-step-up-token>"   (step-up operations only)
//   jti  single-use                     iat / exp (60 s)
//
// Signed with the SAME `JWT_PRIVATE_KEY` as the access-token re-mint above.
// The `kid` is `PLATFORM_ADMIN_DELEGATION_KID` when set, otherwise the
// RFC 7638 thumbprint of the public key — the JWKS the operator mounts for
// the gateway must carry the same kid (docs/aivo-model-program/
// PRODUCTION_AUTH_MIGRATION.md §9). This is NOT a step-up minter: the
// step-up grant is still identity-svc's alone; the delegation only binds
// the grant's digest so it cannot be swapped between requests.

export const HUMAN_DELEGATION_ISSUER = "aivo:platform-admin";
export const HUMAN_DELEGATION_AUDIENCE = "model-serving:human-delegation";
export { HUMAN_DELEGATION_HEADER };
export const HUMAN_DELEGATION_TTL_SECONDS = 60;
export const HUMAN_DELEGATION_KID_ENV = "PLATFORM_ADMIN_DELEGATION_KID";

export interface HumanDelegationInput {
  session: PlatformSession;
  /** Canonical operation id (model-program-operations.ts). */
  operationId: string;
  method: string;
  /** Upstream request path WITHOUT query — what the gateway sees as `request.url.path`. */
  path: string;
  /** `sha256:<hex>` of the exact body bytes forwarded upstream (empty body ⇒ sha256 of ""). */
  bodyDigest: string;
  /** The `x-step-up-token` forwarded with this request (step-up operations). */
  stepUpToken?: string | null;
}

let cachedKid: string | undefined;

/** `sha256:<hex>` of a UTF-8 string (the step-up token digest `sut`). */
export function sha256Hex(value: string): string {
  return `sha256:${createHash("sha256").update(value, "utf8").digest("hex")}`;
}

/**
 * The `kid` the delegation header carries: an explicit
 * `PLATFORM_ADMIN_DELEGATION_KID`, else the RFC 7638 thumbprint of the
 * public half of JWT_PRIVATE_KEY (computed once; the PEM is parsed with
 * node:crypto because the jose CryptoKey is imported non-extractable).
 */
export async function humanDelegationKid(env: NodeJS.ProcessEnv = process.env): Promise<string | null> {
  const explicit = env[HUMAN_DELEGATION_KID_ENV]?.trim();
  if (explicit) return explicit;
  if (cachedKid !== undefined) return cachedKid;
  const pem = env.JWT_PRIVATE_KEY;
  if (!pem) return null;
  const jwk = createPublicKey(createPrivateKey(pem)).export({ format: "jwk" }) as {
    kty?: string;
    n?: string;
    e?: string;
  };
  if (jwk.kty !== "RSA" || !jwk.n || !jwk.e) return null;
  cachedKid = await jose.calculateJwkThumbprint({ kty: "RSA", n: jwk.n, e: jwk.e });
  return cachedKid;
}

/**
 * Mint the per-request human delegation assertion. `null` when no signing
 * key is configured — the caller must then REFUSE the governance call (a
 * mutation without a verifiable human is exactly what C02 closes), never
 * fall through to a body-supplied actor.
 */
export async function mintHumanDelegation(input: HumanDelegationInput): Promise<string | null> {
  const key = await loadPrivateKey();
  if (!key) return null;
  const kid = await humanDelegationKid();
  if (!kid) return null;
  const { session } = input;
  const context = sessionContextClaims(session.accessToken);
  const claims: Record<string, unknown> = {
    act: input.operationId,
    htm: input.method.toUpperCase(),
    htu: input.path,
    bh: input.bodyDigest,
    role: session.role,
  };
  if (typeof context.sid === "string") claims.sid = context.sid;
  if (input.stepUpToken) claims.sut = sha256Hex(input.stepUpToken);
  return new jose.SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid, typ: "JWT" })
    .setIssuedAt()
    .setNotBefore("0s")
    .setExpirationTime(`${HUMAN_DELEGATION_TTL_SECONDS}s`)
    .setIssuer(HUMAN_DELEGATION_ISSUER)
    .setSubject(session.userId)
    .setAudience(HUMAN_DELEGATION_AUDIENCE)
    .setJti(randomUUID())
    .sign(key);
}

// NOTE (round 9): the local step-up minter that used to live here is GONE
// on purpose. identity-svc's /api/auth/step-up/verify returns the ONLY
// legitimate step-up grant — jti-bound, sid-bound, factor-stamped — and the
// BFF forwards that exact token (see app/api/auth/step-up/route.ts and the
// BFF proxy). A parallel minter here produced grants without any of those
// bindings, which identity-svc's own doors reject; re-minting "equivalent"
// tokens is exactly the confused-deputy path this app must not have.
