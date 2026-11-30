/**
 * BE-01 — Verified provider identity for district learner instant login.
 *
 * The instant-login route used to resolve a roster row from an email or
 * external ID supplied in the request body and then mint a learner session.
 * A roster match is not proof of identity, so the route now requires an
 * OIDC id_token issued by the district's configured Clever, ClassLink or
 * Google Workspace for Education client and verifies it here before any
 * roster lookup. Only claims from the verified token are used to match the
 * roster; request-body identifiers are never trusted.
 *
 * Configuration lives in `district_settings.sso_config.learnerInstant`,
 * keyed by provider, so no migration is needed:
 *
 *   {
 *     "learnerInstant": {
 *       "google":    { "enabled": true, "clientId": "...", "hostedDomains": ["district.edu"] },
 *       "clever":    { "enabled": true, "clientId": "...", "issuer": "...", "jwksUri": "...",
 *                      "districtClaim": "...", "districtValues": ["..."] },
 *       "classlink": { "enabled": true, "clientId": "...", "issuer": "...", "jwksUri": "...",
 *                      "districtClaim": "...", "districtValues": ["..."] }
 *     }
 *   }
 *
 * Every provider must be bound to the district: Google through the
 * Workspace `hd` claim, Clever and ClassLink through an operator-configured
 * district claim. A configuration without a district binding fails closed.
 * Google's issuer and JWKS endpoint are public, documented constants; for
 * Clever and ClassLink the issuer and JWKS URI must be configured
 * explicitly from the district's provider sandbox/production application.
 */
import { createHash } from "node:crypto";
import * as jose from "jose";
import type { LearnerSsoProvider } from "./learner-sso.js";

export type InstantProvider = Extract<LearnerSsoProvider, "clever" | "classlink" | "google">;

export interface LearnerInstantProviderConfig {
  enabled?: boolean;
  /** OAuth client ID registered for this district; must equal the token `aud`. */
  clientId?: string;
  /** Expected `iss`. Required for clever/classlink; defaults for google. */
  issuer?: string;
  /** JWKS endpoint. Required for clever/classlink; defaults for google. */
  jwksUri?: string;
  /** Google only: Workspace domains (`hd` claim) owned by this district. */
  hostedDomains?: string[];
  /** Clever/ClassLink: claim carrying the provider's district/tenant identifier. */
  districtClaim?: string;
  /** Clever/ClassLink: accepted values of `districtClaim` for this tenant. */
  districtValues?: string[];
}

export interface ResolvedProviderConfig {
  provider: InstantProvider;
  clientId: string;
  issuers: string[];
  jwksUri: string;
  hostedDomains: string[];
  districtClaim: string | null;
  districtValues: string[];
}

export type ProviderConfigResult =
  | { ok: true; config: ResolvedProviderConfig }
  | { ok: false; code: "provider_not_configured"; reason: string };

const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const GOOGLE_JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs";

/** Max accepted age of an id_token at the time of exchange. */
export const MAX_ID_TOKEN_AGE_SECONDS = 5 * 60;
const ACCEPTED_ALGS = ["RS256", "RS384", "RS512", "ES256", "ES384", "PS256"];

function cleanList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean);
}

function cleanString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * Resolve and validate the stored configuration for one provider. Fails
 * closed on any missing piece needed to authenticate AND district-bind the
 * learner.
 */
export function resolveInstantProviderConfig(
  ssoConfig: unknown,
  provider: InstantProvider,
): ProviderConfigResult {
  const root = (ssoConfig && typeof ssoConfig === "object" ? (ssoConfig as any) : {}) as Record<string, any>;
  const raw = root.learnerInstant?.[provider] as LearnerInstantProviderConfig | undefined;
  const fail = (reason: string): ProviderConfigResult => ({ ok: false, code: "provider_not_configured", reason });

  if (!raw || raw.enabled !== true) return fail("provider_disabled");
  const clientId = cleanString(raw.clientId);
  if (!clientId) return fail("client_id_missing");

  if (provider === "google") {
    const hostedDomains = cleanList(raw.hostedDomains).map((d) => d.toLowerCase());
    if (hostedDomains.length === 0) return fail("district_binding_missing");
    const issuer = cleanString(raw.issuer);
    return {
      ok: true,
      config: {
        provider,
        clientId,
        issuers: issuer ? [issuer] : GOOGLE_ISSUERS,
        jwksUri: cleanString(raw.jwksUri) ?? GOOGLE_JWKS_URI,
        hostedDomains,
        districtClaim: null,
        districtValues: [],
      },
    };
  }

  const issuer = cleanString(raw.issuer);
  const jwksUri = cleanString(raw.jwksUri);
  if (!issuer || !jwksUri) return fail("issuer_or_jwks_missing");
  const districtClaim = cleanString(raw.districtClaim);
  const districtValues = cleanList(raw.districtValues);
  if (!districtClaim || districtValues.length === 0) return fail("district_binding_missing");
  return {
    ok: true,
    config: { provider, clientId, issuers: [issuer], jwksUri, hostedDomains: [], districtClaim, districtValues },
  };
}

export interface VerifiedLearnerIdentity {
  provider: InstantProvider;
  subject: string;
  /** Lower-cased email, only when the provider asserts it as verified. */
  email: string | null;
  issuer: string;
  tokenHash: string;
}

export type VerifyIdentityResult =
  | { ok: true; identity: VerifiedLearnerIdentity }
  | {
      ok: false;
      code: "identity_proof_required" | "identity_proof_invalid" | "district_mismatch" | "identity_proof_replayed";
      reason: string;
    };

/**
 * Single-use cache of accepted tokens, bounded by token lifetime. This
 * blocks replay within one replica; multi-replica replay protection needs a
 * shared store and is tracked as an open item.
 */
const acceptedTokens = new Map<string, number>();

function pruneAccepted(nowSec: number): void {
  for (const [hash, exp] of acceptedTokens) {
    if (exp <= nowSec) acceptedTokens.delete(hash);
  }
}

export function _resetInstantSsoReplayCacheForTests(): void {
  acceptedTokens.clear();
}

const remoteJwks = new Map<string, jose.JWTVerifyGetKey>();
function jwksFor(uri: string): jose.JWTVerifyGetKey {
  let set = remoteJwks.get(uri);
  if (!set) {
    set = jose.createRemoteJWKSet(new URL(uri));
    remoteJwks.set(uri, set);
  }
  return set;
}

function claimValues(payload: jose.JWTPayload, claim: string): string[] {
  // Support dotted paths for nested claims (e.g. "district.id").
  let cur: unknown = payload;
  for (const part of claim.split(".")) {
    if (!cur || typeof cur !== "object") return [];
    cur = (cur as Record<string, unknown>)[part];
  }
  if (typeof cur === "string" || typeof cur === "number") return [String(cur)];
  if (Array.isArray(cur)) return cur.filter((v) => typeof v === "string" || typeof v === "number").map(String);
  return [];
}

/**
 * Verify a provider id_token for this district. Checks signature, issuer,
 * audience, expiry, token age, district binding and single use. Returns
 * only identity claims from the verified payload.
 */
export async function verifyLearnerProviderIdentity(
  idToken: unknown,
  config: ResolvedProviderConfig,
  opts: { jwks?: jose.JWTVerifyGetKey; nowSec?: number } = {},
): Promise<VerifyIdentityResult> {
  if (typeof idToken !== "string" || idToken.trim().split(".").length !== 3) {
    return { ok: false, code: "identity_proof_required", reason: "id_token_missing" };
  }
  const token = idToken.trim();
  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);

  let payload: jose.JWTPayload;
  try {
    const verified = await jose.jwtVerify(token, opts.jwks ?? jwksFor(config.jwksUri), {
      issuer: config.issuers,
      audience: config.clientId,
      algorithms: ACCEPTED_ALGS,
      requiredClaims: ["sub", "exp", "iat"],
      maxTokenAge: `${MAX_ID_TOKEN_AGE_SECONDS}s`,
      currentDate: new Date(nowSec * 1000),
    });
    payload = verified.payload;
  } catch (err: any) {
    return { ok: false, code: "identity_proof_invalid", reason: String(err?.code || "verify_failed") };
  }

  const subject = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!subject) return { ok: false, code: "identity_proof_invalid", reason: "sub_missing" };

  // District binding.
  if (config.provider === "google") {
    const hd = typeof payload.hd === "string" ? payload.hd.trim().toLowerCase() : "";
    if (!hd || !config.hostedDomains.includes(hd)) {
      return { ok: false, code: "district_mismatch", reason: "hosted_domain_mismatch" };
    }
  } else {
    const values = claimValues(payload, config.districtClaim!);
    if (!values.some((v) => config.districtValues.includes(v))) {
      return { ok: false, code: "district_mismatch", reason: "district_claim_mismatch" };
    }
  }

  // Email is used for roster matching only when the provider asserts it is verified.
  // Google sets email_verified; for the other providers an explicit `false` is
  // honored and absence is treated as unverified.
  const rawEmail = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const emailVerified = (payload as any).email_verified === true || (payload as any).email_verified === "true";
  const email = rawEmail && emailVerified ? rawEmail : null;

  const tokenHash = createHash("sha256").update(token).digest("hex");
  pruneAccepted(nowSec);
  if (acceptedTokens.has(tokenHash)) {
    return { ok: false, code: "identity_proof_replayed", reason: "token_already_used" };
  }
  acceptedTokens.set(tokenHash, typeof payload.exp === "number" ? payload.exp : nowSec + MAX_ID_TOKEN_AGE_SECONDS);

  return {
    ok: true,
    identity: { provider: config.provider, subject, email, issuer: String(payload.iss), tokenHash },
  };
}
