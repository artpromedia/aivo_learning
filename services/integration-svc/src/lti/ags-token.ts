/**
 * LTI 1.3 AGS access-token mint (client-credentials, IMS Security Framework).
 *
 * AIVO (the tool) authenticates to the platform's token endpoint with a
 * private_key_jwt client assertion signed by LTI_PRIVATE_KEY — the same key
 * the deep-linking response uses — requesting the AGS score scope. Minting
 * lives HERE (the service that owns the key and the platform registry), not
 * in callers: the web BFF passes a resource-link reference and this module
 * resolves platform → token endpoint → assertion → access token.
 *
 * Every failure throws; callers must treat "no token" as "score NOT posted".
 */
import * as jose from "jose";
import { and, eq } from "drizzle-orm";
import { ltiPlatforms, ltiDeployments, ltiContexts, ltiResourceLinks } from "@aivo/db";
import { assertSafeOutboundUrl, type OutboundLookup } from "@aivo/security/outbound-url";
import { currentLtiKid } from "./keys.js";

export const AGS_SCORE_SCOPE = "https://purl.imsglobal.org/spec/lti-ags/scope/score";

export interface FetchLike {
  (url: string, init?: RequestInit): Promise<Response>;
}

export interface PlatformTokenTarget {
  platformId: string;
  issuer: string;
  clientId: string;
  authTokenUrl: string;
}

/** A registered platform as the AGS score route needs it: token target plus
 *  the owning tenant and every origin the registration vouches for. */
export interface PlatformScoreTarget extends PlatformTokenTarget {
  tenantId: string;
  jwksUrl: string;
  authLoginUrl: string;
  agsEndpoints: string[] | null;
}

const platformScoreColumns = {
  platformId: ltiPlatforms.id,
  tenantId: ltiPlatforms.tenantId,
  issuer: ltiPlatforms.issuer,
  clientId: ltiPlatforms.clientId,
  authTokenUrl: ltiPlatforms.authTokenUrl,
  jwksUrl: ltiPlatforms.jwksUrl,
  authLoginUrl: ltiPlatforms.authLoginUrl,
  agsEndpoints: ltiPlatforms.agsEndpoints,
};

/**
 * The AGS scores URL for a line item. Per IMS AGS §3.3 the scores container
 * lives at the line item URL with "/scores" appended to the PATH — a line
 * item URL that carries a query string (Canvas appends ?type_id=…) must keep
 * it after the path suffix, not have "/scores" glued onto the query. Naive
 * string concatenation produced ".../lineitems/7?type_id=x/scores", which the
 * platform 404s.
 */
export function agsScoresUrl(lineitemUrl: string): string {
  const url = new URL(lineitemUrl);
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/scores`;
  return url.toString();
}

/** `https:` origin of `value`, or null. */
export function httpsOrigin(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.origin : null;
  } catch {
    return null;
  }
}

/** Origins an AGS line item for this platform may live on: the origins of the
 *  registration's issuer / token / login / JWKS URLs plus `ags_endpoints`. */
export function allowedAgsOrigins(platform: PlatformScoreTarget): Set<string> {
  const origins = new Set<string>();
  for (const v of [platform.issuer, platform.authTokenUrl, platform.authLoginUrl, platform.jwksUrl]) {
    const o = httpsOrigin(v);
    if (o) origins.add(o);
  }
  for (const v of platform.agsEndpoints ?? []) {
    const o = httpsOrigin(v);
    if (o) origins.add(o);
  }
  return origins;
}

/**
 * G-017: the score route POSTs a platform-scoped bearer to `${lineitem_url}/scores`.
 * The URL must be https, on an origin the platform registration vouches for,
 * and resolve to a public address; otherwise no token is minted or sent.
 */
export async function isAllowedAgsLineitemUrl(
  lineitemUrl: string,
  platform: PlatformScoreTarget,
  lookup?: OutboundLookup,
): Promise<boolean> {
  const origin = httpsOrigin(lineitemUrl);
  if (!origin || !allowedAgsOrigins(platform).has(origin)) return false;
  try {
    await assertSafeOutboundUrl(lineitemUrl, { requireHttps: true, lookup });
    return true;
  } catch {
    return false;
  }
}

/** Resolve the registered platform for a persisted resource link (launch chain:
 *  resource link → context → deployment → platform). */
export async function resolvePlatformForResourceLink(
  db: any,
  resourceLinkDbId: string,
): Promise<PlatformScoreTarget | null> {
  const rows = await db
    .select(platformScoreColumns)
    .from(ltiResourceLinks)
    .innerJoin(ltiContexts, eq(ltiResourceLinks.contextId, ltiContexts.id))
    .innerJoin(ltiDeployments, eq(ltiContexts.deploymentId, ltiDeployments.id))
    .innerJoin(ltiPlatforms, eq(ltiDeployments.platformId, ltiPlatforms.id))
    .where(eq(ltiResourceLinks.id, resourceLinkDbId))
    .limit(1);
  return rows[0] ?? null;
}

/** Resolve a registered platform directly by tenant + issuer/clientId. */
export async function resolvePlatformByIssuer(
  db: any,
  tenantId: string,
  issuer: string,
): Promise<PlatformScoreTarget | null> {
  const rows = await db
    .select(platformScoreColumns)
    .from(ltiPlatforms)
    .where(and(eq(ltiPlatforms.tenantId, tenantId), eq(ltiPlatforms.issuer, issuer)))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Mint an AGS score access token from the platform's token endpoint.
 * grant_type=client_credentials with a private_key_jwt client assertion
 * (RS256, iss=sub=clientId, aud=token endpoint) per the IMS spec.
 */
export async function mintAgsAccessToken(
  target: PlatformTokenTarget,
  opts: { fetchImpl?: FetchLike; privateKeyPem?: string; kid?: string; deadlineMs?: number } = {},
): Promise<string> {
  const pem = opts.privateKeyPem ?? process.env.LTI_PRIVATE_KEY;
  if (!pem) {
    throw new Error("LTI_PRIVATE_KEY not configured — cannot mint an AGS access token");
  }
  const fetchImpl = opts.fetchImpl ?? fetch;
  const key = await jose.importPKCS8(pem, "RS256");
  const assertion = await new jose.SignJWT({})
    .setProtectedHeader({ alg: "RS256", kid: opts.kid ?? currentLtiKid() })
    .setIssuer(target.clientId)
    .setSubject(target.clientId)
    .setAudience(target.authTokenUrl)
    .setIssuedAt()
    .setJti(`ags-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)
    .setExpirationTime("5m")
    .sign(key);

  const res = await fetchImpl(target.authTokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      client_assertion: assertion,
      scope: AGS_SCORE_SCOPE,
    }).toString(),
    signal: AbortSignal.timeout(opts.deadlineMs ?? 10_000),
  });
  if (!res.ok) {
    throw new Error(`platform token endpoint rejected client-credentials grant (HTTP ${res.status})`);
  }
  const payload = (await res.json().catch(() => null)) as { access_token?: string } | null;
  if (!payload?.access_token) {
    throw new Error("platform token endpoint returned no access_token");
  }
  return payload.access_token;
}
