/**
 * AIVO's own LTI 1.3 tool keys (message signing + first-party JWKS).
 *
 * Key material comes from the environment:
 *
 *   LTI_PRIVATE_KEY           — CURRENT RS256 private key (PKCS8 PEM). Used to
 *                               sign deep-linking responses and the OAuth2
 *                               access tokens minted by POST /api/lti/token.
 *   LTI_KID                   — kid of the current key (default aivo-lti-key-1).
 *   LTI_PRIVATE_KEY_PREVIOUS  — optional PREVIOUS private key, kept during a
 *                               rotation overlap so platforms whose JWKS cache
 *                               is stale can still verify older messages.
 *   LTI_KID_PREVIOUS          — kid of the previous key (default aivo-lti-key-0).
 *
 *   A blank kid (set but empty / whitespace) counts as unset: the advertised
 *   JWKS drops kid-less keys (src/lti/tool-jwks.ts), so signing with kid ""
 *   would leave nothing a platform could verify against.
 *
 * Rotation runbook (zero-downtime):
 *   1. Move the live LTI_PRIVATE_KEY/LTI_KID values to
 *      LTI_PRIVATE_KEY_PREVIOUS/LTI_KID_PREVIOUS.
 *   2. Install a freshly generated PEM under LTI_PRIVATE_KEY with a NEW
 *      LTI_KID, then restart/roll the service.
 *   3. GET /.well-known/jwks.json now serves BOTH public keys while every new
 *      signature uses the CURRENT key/kid; once consuming platforms have
 *      refreshed their JWKS cache, drop the *_PREVIOUS pair.
 *
 * Everything here is cached per (env-material) so route handlers can call it
 * per-request; `_resetLtiKeyCache()` lets tests swap keys.
 */
import * as jose from "jose";

export interface LtiSigningKey {
  key: jose.CryptoKey | Uint8Array;
  kid: string;
}

const DEFAULT_CURRENT_KID = "aivo-lti-key-1";
const DEFAULT_PREVIOUS_KID = "aivo-lti-key-0";

interface KeyCache {
  material: string;
  current: LtiSigningKey | null;
  previous: LtiSigningKey | null;
  publicJwks: jose.JWK[];
  localSet: ReturnType<typeof jose.createLocalJWKSet> | null;
}

let cache: KeyCache | null = null;

function envKid(name: "LTI_KID" | "LTI_KID_PREVIOUS", fallback: string): string {
  return process.env[name]?.trim() || fallback;
}

/** The kid every new tool signature names — keys.ts and the AGS assertion share it. */
export function currentLtiKid(): string {
  return envKid("LTI_KID", DEFAULT_CURRENT_KID);
}

function envMaterial(): string {
  return [
    process.env.LTI_PRIVATE_KEY ?? "",
    process.env.LTI_KID ?? "",
    process.env.LTI_PRIVATE_KEY_PREVIOUS ?? "",
    process.env.LTI_KID_PREVIOUS ?? "",
  ].join("|");
}

async function importPem(pem: string): Promise<jose.CryptoKey | Uint8Array> {
  return jose.importPKCS8(pem, "RS256", { extractable: true });
}

/** Public-only JWK derived from a private key (private members stripped). */
async function toPublicJwk(key: jose.CryptoKey | Uint8Array, kid: string): Promise<jose.JWK> {
  const full = await jose.exportJWK(key as jose.CryptoKey);
  return {
    kty: full.kty,
    n: full.n,
    e: full.e,
    alg: "RS256",
    use: "sig",
    kid,
  } as jose.JWK;
}

async function loadKeys(): Promise<KeyCache> {
  const material = envMaterial();
  if (cache && cache.material === material) return cache;

  const currentPem = process.env.LTI_PRIVATE_KEY;
  const previousPem = process.env.LTI_PRIVATE_KEY_PREVIOUS;
  const currentKid = currentLtiKid();
  const previousKid = envKid("LTI_KID_PREVIOUS", DEFAULT_PREVIOUS_KID);

  const current = currentPem ? { key: await importPem(currentPem), kid: currentKid } : null;
  const previous = previousPem ? { key: await importPem(previousPem), kid: previousKid } : null;

  const publicJwks: jose.JWK[] = [];
  if (current) publicJwks.push(await toPublicJwk(current.key, current.kid));
  if (previous) publicJwks.push(await toPublicJwk(previous.key, previous.kid));

  cache = {
    material,
    current,
    previous,
    publicJwks,
    localSet: publicJwks.length > 0 ? jose.createLocalJWKSet({ keys: publicJwks }) : null,
  };
  return cache;
}

/** The CURRENT signing key — all new signatures (deep-linking, access tokens) use this. */
export async function getCurrentLtiSigningKey(): Promise<LtiSigningKey | null> {
  return (await loadKeys()).current;
}

/** Public JWKS served by /.well-known/jwks.json — current + previous during rotation overlap. */
export async function getLtiPublicJwks(): Promise<{ keys: jose.JWK[] }> {
  return { keys: (await loadKeys()).publicJwks };
}

/**
 * Issuer for tokens AIVO signs as an LTI tool/authorization-server. Platforms
 * see this as the `iss` of access tokens; it also doubles as the accepted
 * audience for client assertions when LTI_TOKEN_AUDIENCE is unset.
 */
export function ltiToolIssuer(): string {
  return process.env.LTI_TOOL_ISSUER ?? "aivo-lti-tool";
}

const SUPPORTED_SCOPES = new Set([
  "https://purl.imsglobal.org/spec/lti-nrps/scope/contextmembership.readonly",
  "https://purl.imsglobal.org/spec/lti-ags/scope/score",
  "https://purl.imsglobal.org/spec/lti-ags/scope/lineitem",
  "https://purl.imsglobal.org/spec/lti-ags/scope/result.readonly",
]);

export const NRPS_MEMBERSHIP_SCOPE =
  "https://purl.imsglobal.org/spec/lti-nrps/scope/contextmembership.readonly";
export const AGS_SCORE_SCOPE = "https://purl.imsglobal.org/spec/lti-ags/scope/score";

/** Filter a requested scope string down to the scopes this deployment supports. */
export function filterSupportedScopes(requested: string): string[] {
  return requested
    .split(/\s+/)
    .filter(Boolean)
    .filter((s) => SUPPORTED_SCOPES.has(s));
}

export interface LtiAccessTokenClaims {
  /** OAuth client_id of the platform the token was issued to. */
  clientId: string;
  scopes: string[];
  platformId: string;
  tenantId?: string;
}

/** Mint a short-lived scoped bearer for a platform (client-credentials grant). */
export async function mintLtiAccessToken(
  input: LtiAccessTokenClaims,
  expiresInSeconds = 3600,
): Promise<string> {
  const signing = await getCurrentLtiSigningKey();
  if (!signing) throw new Error("LTI_PRIVATE_KEY not configured");
  return new jose.SignJWT({
    scope: input.scopes.join(" "),
    platform_id: input.platformId,
    ...(input.tenantId ? { tenant_id: input.tenantId } : {}),
  })
    .setProtectedHeader({ alg: "RS256", kid: signing.kid })
    .setIssuer(ltiToolIssuer())
    .setAudience(ltiToolIssuer())
    .setSubject(input.clientId)
    .setIssuedAt()
    .setExpirationTime(`${expiresInSeconds}s`)
    .sign(signing.key);
}

/**
 * Verify a bearer we minted. Accepts signatures by the current OR previous
 * key (rotation overlap). Returns null on any failure — callers decide the
 * HTTP shape.
 */
export async function verifyLtiAccessToken(token: string): Promise<LtiAccessTokenClaims | null> {
  const keys = await loadKeys();
  if (!keys.localSet) return null;
  try {
    const { payload } = await jose.jwtVerify(token, keys.localSet, {
      issuer: ltiToolIssuer(),
      audience: ltiToolIssuer(),
    });
    if (typeof payload.sub !== "string" || typeof payload.platform_id !== "string") return null;
    const scope = typeof payload.scope === "string" ? payload.scope : "";
    return {
      clientId: payload.sub,
      scopes: scope.split(/\s+/).filter(Boolean),
      platformId: payload.platform_id,
      tenantId: typeof payload.tenant_id === "string" ? payload.tenant_id : undefined,
    };
  } catch {
    return null;
  }
}

/** Test-only — drop the cached key material so env swaps take effect. */
export function _resetLtiKeyCache(): void {
  cache = null;
}
